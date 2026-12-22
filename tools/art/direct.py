#!/usr/bin/env python3
"""自动生成：不用剧照，只用中文提示词，每个武将 3 个版本（3 种写法），供 Charlie 挑选。

每个提示词 = 共用画面要求（FRAME）+ 一种写法（A/B/C）+ 胡须规则。
  A 原著外貌：按《三国演义》原著对此人的外貌描写。
  B 94版造型：按 1994 年央视《三国演义》中的装束和妆容（不点名演员）。
  C 三国志11 立绘：按光荣《三国志11》武将立绘的典型画法和人物气质。

Usage: python3 tools/art/direct.py <out_dir> <name> [<name> ...]
"""
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))

FRAME = ("三国策略游戏的武将头像，竖幅 3:4，头部和上胸，人物大致面向前方，只有一个人，画面里没有任何文字、边框和水印。"
         "画风：光荣《三国志11》武将头像，精细的数字绘画，笔触明确，脸部有强烈的暖色高光，阴影偏冷且深，服饰色彩浓郁，"
         "背景是柔和的云雾状笔触，带蓝紫和暖褐色。表情沉稳镇定，嘴自然闭合，不笑、不皱眉、不惊讶。")
BEARD = "胡须严格按照下面的描述；如果没有写胡须，就画成没有胡须。"

LOOK = {
    "魏延": {
        "A": "人物：蜀汉大将魏延，约四十岁。原著写他身长九尺，面如重枣，目若朗星：脸色深红如枣，双目明亮有神，浓眉，"
             "颧骨高，留短而浓密的黑色络腮胡。头戴铜盔，身穿镶红边的鳞甲，红色披风。神情骄傲勇猛。",
        "B": "人物：蜀汉大将魏延，按照 1994 年央视电视剧《三国演义》中魏延的造型：古铜色的方脸，浓黑的剑眉，眼神锐利，"
             "黑色短须，头戴尖顶铁盔，盔顶有红缨，身穿深色铁甲配红色战袍。沉稳中带着傲气。",
        "C": "人物：蜀汉大将魏延，按照《三国志11》武将立绘的典型形象：身材魁梧的猛将，脸色红黑，眼神凶悍而自负，"
             "下颌宽大，留整齐的黑色短须，头戴有兽面装饰的铜盔，身披厚重的红黑色铠甲，肩甲有兽首。气势咄咄逼人。",
    },
    "张辽": {
        "A": "人物：曹魏名将张辽，字文远，约四十五岁。原著写他威震逍遥津、勇冠三军：方正刚毅的脸，目光沉着坚定，"
             "留整齐的黑色短须和八字胡，头戴铁盔，身穿深蓝色布面衬底的铁札甲。神情严整，临危不惧。",
        "B": "人物：曹魏名将张辽，按照 1994 年央视电视剧《三国演义》中张辽的造型：肤色偏深的国字脸，浓眉，眼神沉稳，"
             "浓密的黑色短须，头戴银灰色头盔，盔顶有红缨，身穿银灰色鱼鳞甲配深蓝色战袍。军人气质，严肃干练。",
        "C": "人物：曹魏名将张辽，按照《三国志11》武将立绘的典型形象：英武的中年将领，轮廓分明的脸，眼神冷静锐利，"
             "黑色短须修剪整齐，头戴深色铁盔，身披深蓝与银色相间的重甲，披风是魏国的深蓝色。沉着而威严。",
    },
}


def gen(job):
    out, name, k = job
    p = FRAME + BEARD + LOOK[name][k]
    r = subprocess.run([sys.executable, os.path.join(HERE, "gen.py"), f"portrait-S12-direct-{name}-{k}", p, "--aspect", "3:4"],
                       capture_output=True, text=True).stdout.strip()
    if r.startswith("/"):
        shutil.copy(r, os.path.join(out, f"{name}-{k}.png"))
        return f"{name}-{k} ok"
    return f"{name}-{k} FAILED"


if __name__ == "__main__":
    out, names = sys.argv[1], sys.argv[2:]
    os.makedirs(out, exist_ok=True)
    with ThreadPoolExecutor(6) as ex:
        for r in ex.map(gen, [(out, n, k) for n in names for k in "ABC"]):
            print(r)
