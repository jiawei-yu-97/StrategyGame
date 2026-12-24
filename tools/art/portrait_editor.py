#!/usr/bin/env python3
"""武将头像编辑器: local server for portrait-editor.html.

It serves the repo as static files plus a small JSON API. For one officer at a time, Charlie makes a new
portrait in one of two ways:
- 剧照模式 (still): an uploaded still goes through the two still-pipeline calls of portrait_candidates.py:
  C (repaint, keeps the face) with the still as reference, then FREE (zoom to head-and-shoulders, nothing else changed; since 2026-12-24) with the first result.
- AI模式 (ai): one call with the officer's prompt, as logged in prompts.jsonl or as edited in the page.
Every call goes through gen.py, which logs it in prompts.jsonl. Accepting a result backs up the current
portrait, then writes the same three files as install_portraits.py: assets/portraits/<name>.jpg (240×320),
assets/portraits/full/<name>.jpg (600×800) and the full 3:4 png in the run's final folder.

Usage: python3 tools/art/portrait_editor.py [--port 8791] [--assets DIR] [--final DIR] [--work DIR]
  --assets  folder with the officer portraits (default: <repo>/assets/portraits). The page reads them at /assets/portraits/.
  --final   folder for the full 3:4 png (default: <run>/final).
  --work    folder for uploads, backups, prompts.json and history.jsonl (default: ArtAssets/portrait-editor).
Environment PORTRAIT_EDITOR_FAKE=1: no image calls and no prompts.jsonl writes. Each job waits briefly and
returns candidate 2 of the officer. Use it to test the page without spending money.
"""
import argparse
import base64
import datetime
import io
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import quote, unquote, parse_qs, urlsplit

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import direct  # noqa: E402  (FRAME and BEARD for the default prompt)
import portrait_candidates as pc  # noqa: E402  (C and FREE; reads prompts.jsonl at import)

ART = os.path.expanduser("~/Documents/Personal/ArtAssets")
RUN = os.path.join(ART, "portraits-v1")
WORK = os.path.join(ART, "portrait-editor")
LOG = os.path.join(HERE, "prompts.jsonl")
GEN = os.path.join(HERE, "gen.py")
FAKE = os.environ.get("PORTRAIT_EDITOR_FAKE") == "1"
MAX_BODY = 40 * 1024 * 1024
IMAGE_EXT = (".png", ".jpg", ".jpeg", ".webp")
SMALL = (240, 320)
FULL = (600, 800)

CFG = {}  # set in main(): assets, final, work, run
MANIFEST = {}
JOBS = {}
LOCK = threading.Lock()  # guards JOBS, prompts.json and history.jsonl


def stamp():
    return datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")[:-3]


def default_prompt(name):
    return direct.FRAME + direct.BEARD + f"人物：{name}。"


def load_choices():
    path = os.path.join(CFG["run"], "choices.json")
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}


def logged_prompts():
    """Prompts of the batch runs (ok, no references), keyed by (name, pick) and by name.

    Asset ids look like portrait-v1-direct-02-<name>-<k>, portrait-v1fix-<name>-<k>, portrait-v1dark-<name>-<k>.
    Later lines win, so the newest prompt is kept.
    """
    rx = re.compile(r"^portrait-v1[a-z]*(-[a-z]+)?(-\d+r?)?-(.+)-(\d+)$")
    by_pick, by_name = {}, {}
    if not os.path.exists(LOG):
        return by_pick, by_name
    with open(LOG, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            if not r.get("ok") or r.get("references"):
                continue
            m = rx.match(r["asset"])
            if not m:
                continue
            name, k = m.group(3), int(m.group(4))
            by_pick[(name, k)] = r["prompt"]
            by_name[name] = r["prompt"]
    return by_pick, by_name


def original_prompt(name, k, by_pick, by_name):
    return by_pick.get((name, k)) or by_name.get(name) or default_prompt(name)


def load_edits():
    path = os.path.join(CFG["work"], "prompts.json")
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}


def save_edit(name, prompt, original):
    """Store the prompt used for an AI generation. A prompt equal to the original removes the override."""
    with LOCK:
        edits = load_edits()
        if prompt == original:
            edits.pop(name, None)
        else:
            edits[name] = prompt
        os.makedirs(CFG["work"], exist_ok=True)
        path = os.path.join(CFG["work"], "prompts.json")
        with open(path + ".tmp", "w", encoding="utf-8") as f:
            json.dump(edits, f, ensure_ascii=False, indent=1)
        os.replace(path + ".tmp", path)


def append_history(row):
    with LOCK:
        os.makedirs(CFG["work"], exist_ok=True)
        with open(os.path.join(CFG["work"], "history.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def portrait_path(name):
    return os.path.join(CFG["assets"], f"{name}.jpg")


def portrait_url(name):
    p = portrait_path(name)
    t = int(os.path.getmtime(p)) if os.path.exists(p) else 0
    return f"/assets/portraits/{quote(name)}.jpg?t={t}"


def list_officers():
    choices = load_choices()
    by_pick, by_name = logged_prompts()
    edits = load_edits()
    out = []
    for name, entry in MANIFEST.items():
        k = int(choices.get(name, 1))
        orig = original_prompt(name, k, by_pick, by_name)
        out.append({
            "name": name,
            "faction": entry["faction"],
            "mode": entry["mode"],
            "pick": k,
            "portrait": portrait_url(name),
            "full": full_url(name),
            "prompt": edits.get(name, orig),
            "originalPrompt": orig,
            "edited": name in edits,
            "job": pending_job(name),
        })
    return out


def decode_image(data_url):
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    raw = base64.b64decode(data_url)
    img = Image.open(io.BytesIO(raw))
    img.load()
    img = img.convert("RGB")
    long_side = max(img.size)
    if long_side > 2048:  # keep the still small; the model does not need more
        scale = 2048 / long_side
        img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    return img


def center_crop_34(img):
    """Return (image, cropped?) with a 3:4 centre crop."""
    w, h = img.size
    if w * 4 == h * 3:
        return img, False
    if w * 4 > h * 3:
        nw = round(h * 3 / 4)
        left = (w - nw) // 2
        return img.crop((left, 0, left + nw, h)), True
    nh = round(w * 4 / 3)
    top = (h - nh) // 2
    return img.crop((0, top, w, top + nh)), True


def gen_image(asset, prompt, ref=None):
    """One gen.py call. Returns the output path, or None when gen.py reports FAILED."""
    cmd = [sys.executable, GEN, asset, prompt, "--aspect", "3:4", "--res", "1K"]
    if ref:
        cmd += ["--ref", ref]
    r = subprocess.run(cmd, capture_output=True, text=True)
    lines = r.stdout.strip().splitlines()
    out = lines[-1].strip() if lines else ""
    return out if out.startswith("/") and os.path.exists(out) else None


def fake_candidate(name):
    return MANIFEST[name]["files"][1]


def log_entry(text):
    return {"time": datetime.datetime.now().strftime("%H:%M:%S"), "text": text}


def save_jobs_locked():
    """Write every job (no image bytes, only file paths) to <work>/jobs.json. The caller holds LOCK."""
    os.makedirs(CFG["work"], exist_ok=True)
    path = os.path.join(CFG["work"], "jobs.json")
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(JOBS, f, ensure_ascii=False, indent=1)
    os.replace(path + ".tmp", path)


def load_jobs():
    """Load jobs.json at startup. A job that was running when the server stopped is failed."""
    path = os.path.join(CFG["work"], "jobs.json")
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    with LOCK:
        for jid, job in data.items():
            job.setdefault("log", [])
            if job["state"] == "running":
                job.update(state="failed", step="失败", error="服务器重启，处理中断", finished=time.time())
                job["log"].append(log_entry("服务器重启，处理中断"))
            JOBS[jid] = job
        save_jobs_locked()


def set_job(job, log=None, **kw):
    """Update a job, add an optional log line, and persist it."""
    with LOCK:
        job.update(kw)
        if log:
            job["log"].append(log_entry(log))
        save_jobs_locked()


def finish(job, state, **kw):
    """Mark the job done or failed. The log gets the elapsed time, or the error text."""
    if state == "done":
        log = f"完成，用时 {round(time.time() - job['started'])} 秒"
        step = "完成"
    else:
        log = kw["error"]
        step = "失败"
    set_job(job, state=state, step=step, finished=time.time(), log=log, **kw)


def run_still(job, still_path):
    name, ts = job["name"], job["ts"]
    try:
        set_job(job, step="第 1/2 步：重绘（保留脸部）", log="第 1/2 步：重绘（保留脸部）开始")
        if FAKE:
            time.sleep(2)
            c_out = fake_candidate(name)
        else:
            c_out = gen_image(f"portrait-edit-c-{name}-{ts}", pc.C, ref=still_path)
        if not c_out:
            return finish(job, "failed", error="第 1 步失败：gen.py 没有返回图片")
        set_job(job, intermediate=c_out, log="第 1/2 步完成")
        set_job(job, step="第 2/2 步：放大成头肩像", log="第 2/2 步：放大成头肩像 开始")
        if FAKE:
            time.sleep(2)
            f_out = fake_candidate(name)
        else:
            f_out = gen_image(f"portrait-edit-free-{name}-{ts}", pc.FREE, ref=c_out)
        if not f_out:
            return finish(job, "failed", error="第 2 步失败：gen.py 没有返回图片")
        finish(job, "done", output=f_out)
    except Exception as e:  # report the error in the page, do not kill the server
        finish(job, "failed", error=str(e))


def run_ai(job):
    name, ts = job["name"], job["ts"]
    try:
        set_job(job, step="第 1/1 步：生成", log="生成开始")
        if FAKE:
            time.sleep(2)
            out = fake_candidate(name)
        else:
            out = gen_image(f"portrait-edit-ai-{name}-{ts}", job["prompt"])
        if not out:
            return finish(job, "failed", error="生成失败：gen.py 没有返回图片")
        finish(job, "done", output=out)
    except Exception as e:
        finish(job, "failed", error=str(e))


def start_job(name, mode, prompt=None, still_path=None):
    job = {"id": uuid.uuid4().hex[:12], "name": name, "mode": mode, "ts": stamp(), "state": "running",
           "step": "排队中", "output": None, "intermediate": None, "error": None, "decision": None,
           "prompt": prompt, "started": time.time(), "finished": None, "log": []}
    if mode == "still":
        job["log"].append(log_entry("上传剧照已保存"))
    with LOCK:
        JOBS[job["id"]] = job
        save_jobs_locked()
    if mode == "still":
        target, args = run_still, (job, still_path)
    else:
        target, args = run_ai, (job,)
    threading.Thread(target=target, args=args, daemon=True).start()
    return job


def backup_current(name, ts):
    """Copy the current three files to the work folder. Nothing is deleted."""
    rep = os.path.join(CFG["work"], "replaced")
    os.makedirs(rep, exist_ok=True)
    pairs = [
        (portrait_path(name), os.path.join(rep, f"{name}-{ts}-portrait.jpg")),
        (os.path.join(CFG["assets"], "full", f"{name}.jpg"), os.path.join(rep, f"{name}-{ts}-full.jpg")),
        (os.path.join(CFG["final"], f"{name}.png"), os.path.join(rep, f"{name}-{ts}-final.png")),
    ]
    done = []
    for src, dst in pairs:
        if os.path.exists(src):
            shutil.copy2(src, dst)
            done.append(dst)
    return done


def write_atomic(img, path, **save_kw):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp" + os.path.splitext(path)[1]
    img.save(tmp, **save_kw)
    os.replace(tmp, path)


def accept_job(name, jid):
    with LOCK:
        job = JOBS.get(jid)
    if not job or job["name"] != name:
        raise ValueError("没有这个任务")
    if job["state"] != "done" or job["decision"] is not None:
        raise ValueError("这个任务不能接受：状态是 " + str(job["state"]) + "，结果是 " + str(job["decision"]))
    src = job["output"]
    im0 = Image.open(src).convert("RGB")
    im, cropped = center_crop_34(im0)
    ts = stamp()
    backups = backup_current(name, ts)
    write_atomic(im.resize(SMALL, Image.LANCZOS), portrait_path(name), format="JPEG", quality=90)
    write_atomic(im.resize(FULL, Image.LANCZOS), os.path.join(CFG["assets"], "full", f"{name}.jpg"),
                 format="JPEG", quality=82)
    final_path = os.path.join(CFG["final"], f"{name}.png")
    if cropped:
        write_atomic(im, final_path, format="PNG")
    else:
        os.makedirs(CFG["final"], exist_ok=True)
        shutil.copyfile(src, final_path)
    with LOCK:
        job["decision"] = "accepted"
        save_jobs_locked()
    append_history({"time": datetime.datetime.now().isoformat(timespec="seconds"), "decision": "accepted",
                    "name": name, "mode": job["mode"], "job": jid, "output": src, "prompt": job["prompt"],
                    "cropped": cropped, "backups": backups})
    return {"name": name, "portrait": portrait_url(name), "full": full_url(name), "backups": backups}


def reject_job(name, jid):
    with LOCK:
        job = JOBS.get(jid)
    if not job or job["name"] != name:
        raise ValueError("没有这个任务")
    if job["state"] != "done" or job["decision"] is not None:
        raise ValueError("这个任务不能拒绝")
    with LOCK:
        job["decision"] = "rejected"
        save_jobs_locked()
    append_history({"time": datetime.datetime.now().isoformat(timespec="seconds"), "decision": "rejected",
                    "name": name, "mode": job["mode"], "job": jid, "output": job["output"],
                    "prompt": job["prompt"]})
    return {"name": name}


def job_view(job):
    result = None
    if job["state"] == "done" and job["output"]:
        result = "/api/file?path=" + quote(job["output"])
    mid = "/api/file?path=" + quote(job["intermediate"]) if job.get("intermediate") else None
    return {"id": job["id"], "name": job["name"], "mode": job["mode"], "state": job["state"],
            "step": job["step"], "result": result, "intermediate": mid, "error": job["error"],
            "decision": job["decision"], "prompt": job["prompt"], "started": job["started"],
            "finished": job["finished"], "log": list(job["log"])}


def pending_job(name):
    """The officer's newest job, if it is still running or done and not yet accepted or rejected. Else None."""
    with LOCK:
        mine = [j for j in JOBS.values() if j["name"] == name]
        if not mine:
            return None
        job = mine[-1]
        if job["decision"] is None and job["state"] in ("running", "done"):
            return job_view(job)
    return None


def full_url(name):
    """Full-resolution current portrait: the 3:4 final png if it is inside ArtAssets, else the 600×800 jpg, else the small one."""
    final = os.path.join(CFG["final"], f"{name}.png")
    if os.path.exists(final) and os.path.realpath(final).startswith(os.path.realpath(ART) + os.sep):
        return "/api/file?path=" + quote(final) + "&t=" + str(int(os.path.getmtime(final)))
    full = os.path.join(CFG["assets"], "full", f"{name}.jpg")
    if os.path.exists(full):
        return f"/assets/portraits/full/{quote(name)}.jpg?t={int(os.path.getmtime(full))}"
    return portrait_url(name)


class Handler(SimpleHTTPRequestHandler):
    server_version = "PortraitEditor/1.0"

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, code, msg):
        self.send_json({"error": msg}, code)

    def send_path(self, path, root):
        real, base = os.path.realpath(path), os.path.realpath(root)
        if not real.startswith(base + os.sep) or not os.path.isfile(real):
            return self.send_error_json(404, "not found")
        if not real.lower().endswith(IMAGE_EXT) and not real.lower().endswith((".html", ".js", ".css", ".json")):
            return self.send_error_json(404, "not found")
        ctype = mimetypes.guess_type(real)[0] or "application/octet-stream"
        with open(real, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlsplit(self.path)
        p = unquote(url.path)
        try:
            if p == "/api/officers":
                return self.send_json(list_officers())
            if p == "/api/config":
                return self.send_json({"stillPrompts": {"c": pc.C, "free": pc.FREE}, "fake": FAKE})
            if p.startswith("/api/job/"):
                with LOCK:
                    job = JOBS.get(p[len("/api/job/"):])
                    view = job_view(job) if job else None
                if not view:
                    return self.send_error_json(404, "没有这个任务")
                return self.send_json(view)
            if p == "/api/file":
                path = parse_qs(url.query).get("path", [""])[0]
                if not path.lower().endswith(IMAGE_EXT):
                    return self.send_error_json(403, "只能读取图片")
                return self.send_path(path, ART)
            if p.startswith("/assets/portraits/"):
                rel = p[len("/assets/portraits/"):]
                return self.send_path(os.path.join(CFG["assets"], rel), CFG["assets"])
            if p.startswith("/api/"):
                return self.send_error_json(404, "not found")
            if any(seg.startswith(".") for seg in p.split("/")):
                return self.send_error_json(404, "not found")
            return super().do_GET()
        except (BrokenPipeError, ConnectionResetError):  # the browser closed the page mid-response
            return
        except Exception as e:
            return self.send_error_json(500, str(e))

    def do_POST(self):
        p = urlsplit(self.path).path
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            return self.send_error_json(413, "请求太大")
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except ValueError:
            return self.send_error_json(400, "请求不是 JSON")
        try:
            if p == "/api/generate":
                return self.send_json(self.generate(body))
            if p == "/api/accept":
                return self.send_json(accept_job(body.get("name", ""), body.get("job", "")))
            if p == "/api/reject":
                return self.send_json(reject_job(body.get("name", ""), body.get("job", "")))
            return self.send_error_json(404, "not found")
        except ValueError as e:
            return self.send_error_json(400, str(e))
        except Exception as e:
            return self.send_error_json(500, str(e))

    def generate(self, body):
        name, mode = body.get("name", ""), body.get("mode", "")
        if name not in MANIFEST:
            raise ValueError("没有这个武将")
        if mode == "still":
            img = decode_image(body.get("image", ""))
            if min(img.size) < 64:
                raise ValueError("图片太小")
            ts = stamp()
            up = os.path.join(CFG["work"], "uploads")
            os.makedirs(up, exist_ok=True)
            path = os.path.join(up, f"{name}-{ts}.png")
            img.save(path, format="PNG")
            job = start_job(name, "still", prompt=None, still_path=path)
        elif mode == "ai":
            prompt = (body.get("prompt") or "").strip()
            if not prompt:
                raise ValueError("提示词是空的")
            by_pick, by_name = logged_prompts()
            choices = load_choices()
            orig = original_prompt(name, int(choices.get(name, 1)), by_pick, by_name)
            save_edit(name, prompt, orig)
            job = start_job(name, "ai", prompt=prompt)
        else:
            raise ValueError("模式只能是 still 或 ai")
        return {"job": job["id"]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8791)
    ap.add_argument("--run", default=RUN, help="portraits-v1 run folder (manifest.json, choices.json)")
    ap.add_argument("--assets", default=os.path.join(REPO, "assets", "portraits"))
    ap.add_argument("--final", default=None)
    ap.add_argument("--work", default=WORK)
    a = ap.parse_args()
    CFG.update(run=a.run, assets=os.path.abspath(a.assets), work=os.path.abspath(a.work),
               final=os.path.abspath(a.final or os.path.join(a.run, "final")))
    MANIFEST.update(json.load(open(os.path.join(a.run, "manifest.json"), encoding="utf-8")))
    load_jobs()
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), partial(Handler, directory=REPO))
    mode = "FAKE (no image calls)" if FAKE else "live (gen.py makes images, costs money)"
    print(f"武将头像编辑器 {mode}")
    print(f"  officers: {len(MANIFEST)}  assets: {CFG['assets']}  work: {CFG['work']}")
    print(f"打开: http://127.0.0.1:{a.port}/portrait-editor.html", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
