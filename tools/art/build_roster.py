#!/usr/bin/env python3
"""Officer roster for portraits: every officer in the game plus the major 《三国演义》 characters, deduplicated.

Writes tools/art/roster.json: [{"name", "faction", "in_game", "suggest"}]. "suggest" is the default branch on the
plan sheet (stills = 查图生成 when the 1994 series gives the role real screen time, direct = 自动生成); Charlie decides.
Usage: python3 tools/art/build_roster.py
"""
import json, os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Major 《三国演义》 characters not yet in the game, by faction.
EXTRA = {
    "汉": "汉献帝 汉灵帝 刘辩 何进 何太后 王允 貂蝉 卢植 皇甫嵩 朱儁 丁原 张让 伏完 董承 吉平",
    "群": "董卓 李儒 华雄 李傕 郭汜 张济 张绣 胡车儿 陈宫 高顺 袁绍 袁术 袁谭 袁尚 颜良 文丑 田丰 沮授 审配 郭图 许攸 高览 淳于琼 "
          "公孙瓒 刘表 刘琮 蔡瑁 张允 蒯越 黄祖 陶谦 孔融 陈登 刘焉 张松 马腾 张角 张宝 张梁 孟获 祝融夫人 孟优 兀突骨 "
          "华佗 左慈 于吉 管辂 祢衡 司马徽 黄承彦 韩玄 邢道荣",
    "魏": "徐庶 曹植 曹冲 曹爽 杨修 蒋干 文聘 钟繇 诸葛诞 夏侯楙 牛金 司马炎 羊祜 杜预 王濬",
    "蜀": "刘禅 孙乾 糜竺 糜芳 周仓 甘夫人 糜夫人 黄月英 孙尚香 李恢 吴班 黄皓 谯周 诸葛瞻 刘谌 沙摩柯",
    "吴": "大乔 小乔 吴国太 孙亮 孙休 孙皓 孙綝 孙峻 吕岱",
}
# Roles with real screen time in the 1994 CCTV series; everyone else defaults to 自动生成.
STILLS = set("""曹操 司马懿 张辽 张郃 徐晃 曹仁 夏侯惇 夏侯渊 曹真 郭淮 邓艾 钟会 司马师 司马昭 贾诩 荀彧 荀攸 郭嘉 程昱 刘晔 华歆 王朗
于禁 庞德 典韦 许褚 曹洪 曹丕 曹叡 夏侯霸 郝昭 韩遂 张鲁 刘备 诸葛亮 庞统 法正 关羽 张飞 赵云 马超 黄忠 魏延 姜维 王平 严颜 关平
廖化 马岱 关兴 张苞 马谡 孟达 刘封 刘璋 张任 简雍 李严 黄权 马良 杨仪 蒋琬 费祎 邓芝 冷苞 孙坚 孙策 孙权 周瑜 鲁肃 吕蒙 陆逊
甘宁 太史慈 周泰 黄盖 程普 韩当 凌统 徐盛 丁奉 张昭 诸葛瑾 阚泽 虞翻 吕布 汉献帝 何进 王允 貂蝉 董卓 李儒 华雄 李傕 郭汜 张绣
陈宫 高顺 袁绍 袁术 颜良 文丑 田丰 沮授 审配 许攸 公孙瓒 刘表 蔡瑁 陶谦 孔融 陈登 张松 马腾 张角 孟获 祝融夫人 华佗 左慈 祢衡
司马徽 徐庶 曹植 杨修 蒋干 文聘 诸葛诞 刘禅 孙乾 糜竺 周仓 孙尚香 黄皓 谯周 吴国太 大乔 小乔 董承 曹爽 司马炎 羊祜""".split())

def game_officers():
    js = subprocess.run(["node", "-e", "const fs=require('fs');eval(fs.readFileSync('officers.js','utf8').replace('const officers','globalThis.officers'));"
                         "console.log(JSON.stringify(Object.fromEntries(Object.entries(officers).map(([k,v])=>[k,v.faction]))))"],
                        cwd=ROOT, capture_output=True, text=True, check=True).stdout
    out = json.loads(js)
    for f in os.listdir(os.path.join(ROOT, "assets/portraits")):
        if f.endswith(".jpg"):
            out.setdefault(f[:-4], "")
    return out

game = game_officers()
roster = [{"name": n, "faction": f or "其他", "in_game": True} for n, f in game.items()]
for fac, names in EXTRA.items():
    for n in names.split():
        if n not in game and n not in {r["name"] for r in roster}:
            roster.append({"name": n, "faction": fac, "in_game": False})
for r in roster:
    r["suggest"] = "stills" if r["name"] in STILLS else "direct"
json.dump(roster, open(os.path.join(ROOT, "tools/art/roster.json"), "w"), ensure_ascii=False, indent=0)
print(len(game), "in game,", len(roster), "total,", sum(r["suggest"] == "stills" for r in roster), "suggested 查图生成")
