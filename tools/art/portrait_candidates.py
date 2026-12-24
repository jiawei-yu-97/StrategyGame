#!/usr/bin/env python3
"""Three portrait candidates per officer, one from each chosen 94版 still.

Workflow (Charlie, 2026-12-22):
1. still_search.py: Bing "94版三国演义 <name>", top 15 images, contact sheet.
0. plan_ui.py: Charlie marks each officer "stills" or "direct" (with a prompt) -> plan.json.
2. For "stills" officers the agent drops images that are not the actor in the role and picks
   the 3 best stills (picks.json: {"<name>": ["05", "10", "04"]}).
   "direct" officers get 3 text-only candidates from their plan.json prompt.
3. For each still: edit c (repaint, keep the face) then edit "free" (三国志11 look and calm
   expression, natural head angle and gaze kept). Prompts are read from prompts.jsonl
   (assets portrait-S8c-zhuge and portrait-S10-free-combined) so they stay identical.
4. Charlie picks one of the 3 on the review page.

Usage: python3 tools/art/portrait_candidates.py <stills_dir> <picks.json> <out_dir> [plan.json]
"""
import json
import os
import shutil
import subprocess
import sys

TAG = os.environ.get("ART_TAG", "S12")  # asset-id prefix in prompts.jsonl, e.g. S17-haiku
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, "prompts.jsonl")


def logged(asset):
    for line in open(LOG):
        r = json.loads(line)
        if r["asset"] == asset:
            return r["prompt"]
    raise KeyError(asset)


# Facial hair rule (Charlie, 2026-12-22): the model added beards to clean-shaven stills.
BEARD = (" Facial hair must match the reference exactly: if he has no beard or moustache in the reference, keep him "
         "clean-shaven; never add, lengthen or thicken a beard or moustache.")
ETHNIC = (" He is a Han Chinese man of the late Eastern Han: keep the East Asian face of the actor in the reference and a natural"
          " East Asian skin tone (warm yellow-beige, sunburnt bronze at most); never darken the skin. Painted portrait, not a photo.")
# Framing (Charlie, 2026-12-23): some candidates (曹操) were too zoomed out.
FRAMING = (" Frame a close head-and-shoulders portrait: the head, with its hat or helmet, fills about half of the"
           " image height, the top of the headwear near the top edge, cut at the upper chest; no waist, hands or arms.")
C_EN = logged("portrait-S8c-zhuge") + BEARD + ETHNIC
FREE_EN = logged("portrait-S10-free-combined") + BEARD + ETHNIC + FRAMING
# Chinese versions of the same two prompts (Charlie, 2026-12-23); these are the ones in use.
BEARD_ZH = "胡须必须和参考图完全一致：参考图里没有胡子就保持无须，绝不添加、加长或加浓胡须。"
ETHNIC_ZH = ("他是东汉末年的汉族男子：保留参考图中演员的东亚面孔和自然的东亚肤色（暖黄米色，最多是日晒后的古铜色），"
             "不要把皮肤画黑。这是绘画头像，不是照片。")
FRAMING_ZH = "镜头贴近，画成头肩像：头部（连同帽子或头盔）占画面高度约一半，帽顶接近上边缘，画面在上胸截止，不露出腰、手和手臂。"
C = ("编辑这张图片。把这张电视剧剧照改画成光荣《三国志11》风格的武将头像：写实的数字油画，笔触柔和，暖色主光从左上方照来，"
     "色彩浓郁但略微收敛，用纯色的深色绘画背景替换照片背景。人物要像描摹一样保持不变：脸型、眼睛、眉毛、鼻子、嘴、年龄、胡须、"
     "帽子或头盔、服饰和姿势都和原图一样。去掉所有台标、字幕和水印。画面里只有一个人。" + BEARD_ZH + ETHNIC_ZH)
FREE_S11 = ("编辑这张头像。保持同一个人：脸型、眼睛、眉毛、鼻子、嘴形、年龄、胡须、帽子或头盔和服饰都不变；只要他大致面向观者，"
        "就保留图中自然的头部角度和视线。只改两点，使其符合光荣《三国志11》的武将头像：1）表情沉稳镇定，嘴自然闭合、放松，"
        "不惊讶、不皱眉、不笑；2）《三国志11》的画风：精细的数字绘画，笔触明确，脸部有强烈的暖色高光，阴影偏冷且深，"
        "服饰色彩浓郁，背景是柔和的云雾状笔触，带蓝紫和暖褐色。画头部和上胸，只有一个人，没有文字。"
        + BEARD_ZH + ETHNIC_ZH + FRAMING_ZH)


def gen(asset, prompt, ref=None):
    cmd = [sys.executable, os.path.join(HERE, "gen.py"), asset, prompt, "--aspect", "3:4"] + (["--ref", ref] if ref else [])
    r = subprocess.run(cmd, capture_output=True, text=True).stdout.strip()
    return r if r.startswith("/") else None


def job(args):
    stills, out, name, sid = args
    base = os.path.join(out, f"{name}-{sid}")
    if isinstance(sid, tuple):  # direct: ("direct", k, prompt)
        _, k, prompt = sid
        base = os.path.join(out, f"{name}-direct{k}")
        if not os.path.exists(base + "-free.png"):
            f = gen(f"portrait-{TAG}-direct-{name}-{k}", prompt)
            if not f:
                return base + " FAILED direct"
            shutil.copy(f, base + "-free.png")
        return base
    if os.path.exists(base + "-free.png"):
        return base
    c = gen(f"portrait-{TAG}-c-{name}-{sid}", C, os.path.join(stills, name, f"{sid}.png"))
    if not c:
        return base + " FAILED c"
    shutil.copy(c, base + "-c.png")
    f = gen(f"portrait-{TAG}-free-{name}-{sid}", FREE, base + "-c.png")
    if not f:
        return base + " FAILED free"
    shutil.copy(f, base + "-free.png")
    return base


def main():
    stills, picks, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    p = json.load(open(picks)) if os.path.exists(picks) else {}
    plan = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else {}
    jobs = [(stills, out, n, s) for n, v in p.items() if plan.get(n, {}).get("mode", "stills") == "stills"
            for s in (v["stills"] if isinstance(v, dict) else v)]
    jobs += [(stills, out, n, ("direct", k, v["prompt"])) for n, v in plan.items() if v.get("mode") == "direct" for k in (1, 2, 3)]
    with ThreadPoolExecutor(8) as ex:
        for r in ex.map(job, jobs):
            print(r)


if __name__ == "__main__":
    main()
# Step 2 since 2026-12-24 (Charlie chose S18 variant B): only zoom step 1 in to a head-and-shoulders portrait and keep
# everything else, because the 三国志11 restyle (FREE_S11) lost the likeness. Comparison: ArtAssets/portrait-schemes/S18/.
FREE = ("编辑这张图。只做一件事：把画面放大裁成头肩像。" + FRAMING_ZH +
        "人物的脸、表情、五官、胡须、帽子、服饰、颜色、光线和画风都保持完全不变，不要重画、不要美化。只有一个人，没有文字。")
