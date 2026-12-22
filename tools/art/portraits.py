#!/usr/bin/env python3
"""Officer portrait schemes and batch generation.

A portrait prompt = FRAME (identical for every officer, keeps framing consistent)
              + SCHEME style (one of the schemes below)
              + the officer's LOOK (signature features that make them recognisable).

Recognisability comes from the LOOK lines: face colour, beard, headwear, costume colour
and one prop, following the costume and make-up tradition of the 1994 CCTV drama
《三国演义》 and the novel's descriptions. Prompts describe costume and make-up only;
they never name or imitate an actor's face.

Usage:
  python3 tools/art/portraits.py gen <scheme|all> [name ...]   # 8 parallel calls, logged
  python3 tools/art/portraits.py sheet                         # contact sheets per scheme
Batch for all officers: add each officer to LOOK (or a CSV with the same fields), pick one
scheme, generate with --ref <approved anchor portrait> so every new portrait copies the
anchor's lighting, crop and background (see tools/art/README.md).
"""
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.expanduser("~/Documents/Personal/ArtAssets/portrait-schemes")

FRAME = ("Character portrait for a Three Kingdoms strategy game officer card, 3:4 vertical. Head and upper chest, "
         "three-quarter view facing slightly left, eyes at about 38% from the top, the full headwear inside the frame, "
         "one person only, no text, no border, no watermark. ")

SCHEMES = {
    "S1": ("三国志11 厚涂写实",
           "Style: in the manner of Koei's Romance of the Three Kingdoms XI officer portraits: realistic digital oil painting, "
           "strong chiaroscuro from a single warm key light, rich saturated costume colours, crisp detail on the face and armour, "
           "plain dark textured background with a faint warm glow behind the head."),
    "S2": ("94版剧照质感",
           "Style: like a still from a classic 1990s Chinese historical TV drama: photographic realism, studio three-point lighting, "
           "slight 35mm film grain and soft warm colour, opera-influenced stage make-up, real fabric, real armour, "
           "plain dark studio backdrop."),
    "S3": ("工笔重彩",
           "Style: Chinese gongbi heavy-colour figure painting on aged silk: fine even ink outlines, flat mineral pigments "
           "(cinnabar, malachite, azurite, gold), delicate facial shading, plain warm silk background."),
    "S4": ("L3-A 游戏统一",
           "Style: matches the game's L3-A art: painterly realism with visible soft brush texture, muted jade green and warm "
           "ochre palette, soft light from the upper left, background a soft blurred wash of jade mountains, slightly "
           "desaturated so the face and costume colour read first."),
}

# Signature features. Faction colours: Shu red, Wei dark blue, Wu crimson-gold, Qun neutral.
LOOK = {
    "曹操": "Cao Cao, ruler of Wei, about 50: pale face, narrow sharp shrewd eyes, thick dark eyebrows, a short neat black "
            "moustache and short beard, black gauze official cap with a jade ornament, dark purple-black brocade robe over "
            "armour, a hint of a cunning smile. Commanding and calculating.",
    "刘备": "Liu Bei, ruler of Shu, about 50: broad kind face, very long earlobes, gentle eyes, a long three-strand black beard, "
            "golden-ochre court robe with a red collar, a simple gold crown cap, a twin-sword hilt at the shoulder. Benevolent and calm.",
    "孙权": "Sun Quan, ruler of Wu, about 30: square jaw, green-tinted eyes, a distinctive purplish-red beard and moustache, "
            "gold crown, crimson and gold dragon-pattern robe over light armour. Young, proud, determined.",
    "诸葛亮": "Zhuge Liang, chancellor of Shu, about 45: lean scholarly face, calm wise eyes, a neat long three-strand black beard, "
             "a dark blue silk turban (guan jin), a white Taoist crane-feather robe with black trim, holding a white feather fan. Serene and brilliant.",
    "关羽": "Guan Yu, about 50: deep red jujube-coloured face, long narrow phoenix eyes, thick silkworm eyebrows, a magnificent very "
            "long flowing black beard reaching the chest, green headscarf and a green battle robe over golden armour, the "
            "Green Dragon Crescent Blade behind him. Majestic and righteous.",
    "张飞": "Zhang Fei, about 45: dark tanned face, round fierce wide eyes, a bristling black beard like steel needles all around "
            "the jaw, black iron helmet and black lamellar armour, a serpent spear. Ferocious, shouting.",
    "赵云": "Zhao Yun, about 35: handsome youthful face, clean-shaven or a faint moustache, bright steady eyes, a silver helmet with "
            "a white plume, white battle robe over silver armour, a spear. Heroic, loyal, composed.",
    "司马懿": "Sima Yi, Wei strategist, about 55: long gaunt face, deep-set hawk-like eyes glancing sideways, a long grey-black beard, "
             "black official hat, dark grey-black official robe. Patient, cold, scheming.",
    "周瑜": "Zhou Yu, Wu commander, about 33: very handsome refined face, fair skin, a slight moustache, a golden hair crown, "
            "white robe under crimson and gold armour, a red cape. Elegant, confident, a little proud.",
    "吕布": "Lu Bu, about 35: handsome fierce face, sharp arrogant eyes, a purple-gold hair crown with two very long pheasant tail "
            "feathers curving up, ornate beast-face armour and a hundred-flower red battle robe, a halberd. The mightiest warrior.",
}


def prompt(scheme, name):
    return FRAME + SCHEMES[scheme][1] + " Character: " + LOOK[name]


def gen(job):
    scheme, name = job
    d = os.path.join(OUT, scheme)
    os.makedirs(d, exist_ok=True)
    out = os.path.join(d, name + ".png")
    if os.path.exists(out):
        return out
    r = subprocess.run([sys.executable, os.path.join(HERE, "gen.py"), f"portrait-{scheme}-{name}", prompt(scheme, name),
                        "--aspect", "3:4"], capture_output=True, text=True).stdout.strip()
    if r.startswith("/"):
        shutil.copy(r, out)
        return out
    return r


def sheet():
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.truetype("/System/Library/Fonts/STHeiti Medium.ttc", 26)
    for s, (title, _) in SCHEMES.items():
        names = list(LOOK)
        im = Image.new("RGB", (5 * 300, 2 * 440), "#1b1512")
        dr = ImageDraw.Draw(im)
        for i, n in enumerate(names):
            p = os.path.join(OUT, s, n + ".png")
            if not os.path.exists(p):
                continue
            t = Image.open(p).convert("RGB").resize((300, 400), Image.LANCZOS)
            im.paste(t, ((i % 5) * 300, (i // 5) * 440))
            dr.text(((i % 5) * 300 + 10, (i // 5) * 440 + 404), n, fill="#eadcc0", font=font)
        im.save(os.path.join(OUT, f"sheet-{s}.jpg"), quality=86)


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "sheet":
        sheet()
    else:
        schemes = list(SCHEMES) if sys.argv[2] == "all" else [sys.argv[2]]
        names = sys.argv[3:] or list(LOOK)
        with ThreadPoolExecutor(8) as ex:
            for r in ex.map(gen, [(s, n) for s in schemes for n in names]):
                print(r)
