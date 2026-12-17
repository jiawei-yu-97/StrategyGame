# StrategyGame · 游戏设计资料库

双击 [design.html](design.html) 离线阅读。先看 [定位](docs/00-vision.md)、[回合](docs/01-combat.md) 和 [人物](docs/03-characters.md)，再用 [路线图](docs/09-roadmap.md) 安排推演。

根据设计讨论重建，未取得原附件。已确认目标仅指模块方向。所有数值、样例和试验规则均待验证。[汉中之战](play.html) 从阳平对峙开始，可选双方与三档难度。刘军在南郑邻格取得兵力优势且保持通粮三个完整轮次可胜，双方均可全歼取胜。点击小地图定位，点部队查看属性并选择行动。默认使用丹青甲骑与汉中山河，点击[军阵与地形小样](styles.html) 可切换其他组合。离线保留 battle.js、battle-art.js 与 assets/field/、assets/portraits/ 目录（工作台也使用此目录）。运行 node tools/simulate.cjs 可直接模拟底层规则。[河谷争夺战](river.html) 保留旧规则作对照。

编辑 docs 内的 UTF-8 Markdown，保留首行标题、状态、关联编号、摘要和末尾待决问题。正文按二级标题分节，用空行分段。项目根目录运行 Python 3.9+ 命令 `python tools/build_design.py`，再刷新页面。图表与速查表由 tools/dashboard_template.html 维护，变更示例时同步检查对应文档。网页入口为 index.html，离线可直接打开 design.html。
