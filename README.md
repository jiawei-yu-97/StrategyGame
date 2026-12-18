# StrategyGame · 游戏设计资料库

双击 [design.html](design.html) 离线打开设计工作台。六个系统先用流程图说明机制，再用案例和附录展示细节。点击图中节点可跳转到说明，全局搜索可定位规则与武将。

[汉中之战（完全版）](full.html) 从城内开始。点内政管理驻军、建设与调将。南郑初属曹军，刘军可夺城并连续通粮三轮，三十轮末由控城方取胜。离线请保留 battle.html、officers.js、domestic.js、domestic.css 及战斗版资源。运行 node tools/test_campaign.cjs 验证内政与战斗联动。

根据设计讨论重建，未取得原附件。已确认目标仅指模块方向。所有数值、样例和试验规则均待验证。[汉中之战（战斗版）](battle.html) 从阳平对峙开始，可选双方与三档难度。刘军在南郑邻格取得兵力优势且保持通粮三个完整轮次可胜，双方均可全歼取胜。点击小地图定位，点部队查看属性并选择行动。默认使用写实军阵与青绿山水，点击[军阵与地形小样](styles.html) 可切换其他组合。离线保留 battle.js、battle-art.js 与 assets/field/、assets/portraits/ 目录（工作台也使用此目录）。运行 node tools/simulate.cjs 可直接模拟底层规则。[河谷争夺战](river.html) 保留旧规则作对照。

工作台由 tools/dashboard_template.html 和 tools/build_design.py 生成。内政规则读取 domestic_system_v1.md，汉中参数与名册读取 battle.js，剧本附录读取 docs/07-scenarios.md，V3 人物与候选特技读取 officers.js，历史方案和增补名册读取 docs/03-characters.md。调整规则时同步检查模板中的示意与函数。docs 内的 UTF-8 Markdown 保留首行标题、状态、关联编号、摘要和末尾待决问题。项目根目录运行 Python 3.9+ 命令 `python tools/build_design.py`，再刷新页面。
