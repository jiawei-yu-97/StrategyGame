#!/usr/bin/env python3
"""自动生成：不用剧照，只用中文提示词，每个武将 3 个版本，供 Charlie 挑选。

每个提示词 = 共用画面要求（FRAME）+ 胡须规则 + 人物：姓名、身份、年纪，再加一两句根据性格和生平的小提示。
三个版本的提示各取一个侧重：1 性格，2 生平经历留下的痕迹，3 最有名的事迹带来的气质。
不写"原著描写""94版造型"之类的来源（Charlie, 2026-12-22）。

Usage: python3 tools/art/direct.py <out_dir> <name> [<name> ...]
"""
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))

FRAME = ("三国策略游戏的武将头像，竖幅 3:4，头部和上胸，镜头贴近：头部（连同帽子或头盔）占画面高度约一半，帽顶接近上边缘，画面在上胸截止，不露出腰和手，人物大致面向前方，只有一个人，画面里没有任何文字、边框和水印。"
         "画风：光荣《三国志11》武将头像，精细的数字绘画，笔触明确，脸部有强烈的暖色高光，阴影偏冷且深，服饰色彩浓郁，"
         "背景是柔和的云雾状笔触，带蓝紫和暖褐色。表情沉稳镇定，嘴自然闭合，不笑、不皱眉、不惊讶。"
         "人物是东汉末年的中国人，东亚人的五官和肤色（黄色调的肤色）；下文的“黝黑”“肤色深”“面黑”只表示日晒后的古铜色或红褐色，人种不变。")
BEARD = "胡须严格按照下面的描述；如果没有写胡须，就画成没有胡须。"

LOOK = {
    "魏延": {
        "1": "人物：蜀汉大将魏延，四十岁左右，勇猛善战的武将。性格骄傲自负、不肯服人，眼神里带着傲气和锋芒，嘴角紧绷。",
        "2": "人物：蜀汉大将魏延，四十多岁，独自镇守汉中十余年的边关大将。常年驻守边地，脸上有风霜的痕迹，肤色黝黑，神情坚毅。",
        "3": "人物：蜀汉大将魏延，四十多岁，曾向诸葛亮献子午谷奇谋却未被采用的猛将。眼神里有不甘和自信，像一个心有大志却被压着的人。",
    },
    "张辽": {
        "1": "人物：曹魏名将张辽，四十五岁左右。性格沉着冷静、果断，治军严整，眼神平稳而锐利，不怒自威。",
        "2": "人物：曹魏名将张辽，四十多岁，原是吕布部将，降曹后成为一代名将，身经百战。脸上有饱经沙场的沧桑，神情内敛。",
        "3": "人物：曹魏名将张辽，四十多岁，曾在逍遥津以八百人冲破孙权十万大军、威震江东。气质勇烈无畏，目光如刀。",
    },
}

def gen(job):
    out, name, k = job
    p = FRAME + BEARD + LOOK[name][k]
    r = subprocess.run([sys.executable, os.path.join(HERE, "gen.py"), f"portrait-S13-direct-{name}-{k}", p, "--aspect", "3:4"],
                       capture_output=True, text=True).stdout.strip()
    if r.startswith("/"):
        shutil.copy(r, os.path.join(out, f"{name}-{k}.png"))
        return f"{name}-{k} ok"
    return f"{name}-{k} FAILED"


if __name__ == "__main__":
    out, names = sys.argv[1], sys.argv[2:]
    os.makedirs(out, exist_ok=True)
    with ThreadPoolExecutor(6) as ex:
        for r in ex.map(gen, [(out, n, k) for n in names for k in "123"]):
            print(r)
