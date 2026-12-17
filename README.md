# StrategyGame · 游戏设计资料库

双击 [design.html](design.html) 离线阅读。先看 [定位](docs/00-vision.md)、[回合](docs/01-combat.md) 和 [人物](docs/03-characters.md)，再用 [路线图](docs/09-roadmap.md) 安排推演。

根据设计讨论重建，未取得原附件。已确认目标仅指模块方向。所有数值、样例和试验规则均待验证。[汉中之战 · 定军山](play.html) 与 [河谷争夺战](river.html) 是可独立运行的单局原型，浏览器打开即可，无需安装或服务器。汉中局目标为十轮内全歼夏侯渊所部且黄忠存活。朱红刘备军先手，墨黑曹操军由 AI 控制。点头像查兵种、补给与行动，点目标后在战场左上角确认。离线使用请保留 assets/generals.png。手机拖动地图，使用加减键或全图查看。河谷对照版沿用蓝红阵营。刷新会重开。

编辑 docs 内的 UTF-8 Markdown，保留首行标题、状态、关联编号、摘要和末尾待决问题。正文按二级标题分节，用空行分段。项目根目录运行 Python 3.9+ 命令 `python tools/build_design.py`，再刷新页面。图表与速查表由 tools/dashboard_template.html 维护，变更示例时同步检查对应文档。网页入口为 index.html，离线可直接打开 design.html。
