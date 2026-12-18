# StrategyGame · 游戏设计资料库

打开 [选择剧本 / 战役](index.html) 进入全部试玩。双击 [design.html](design.html) 离线打开设计工作台。六个系统先用流程图说明机制，再用案例和附录展示细节。点击图中节点可跳转到说明，全局搜索可定位规则与武将。

汉中之战（完全版） 从城内开始。点内政管理驻军、建设与调将。南郑初属曹军，刘军连续占领南郑三个完整轮次，或占领长安并全歼曹军。曹军攻占成都即胜。离线请保留 battle.html、officers.js、domestic.js、domestic.css、siege.js、court.js、policy.js 与 policy.css、game-ui.js 与 game-ui.css 及战斗版资源。运行 node tools/test_campaign.cjs 验证内政与战斗联动。

根据设计讨论重建，未取得原附件。已确认目标仅指模块方向。所有数值、样例和试验规则均待验证。汉中之战（战斗版） 从阳平对峙开始，可选双方与三档难度。刘军在南郑邻格取得兵力优势且保持通粮三个完整轮次可胜，双方均可全歼取胜。点击小地图定位，点部队查看属性并选择行动。默认使用写实军阵与青绿山水。离线保留 battle.js、battle-art.js 与 assets/field/、assets/portraits/ 目录（工作台也使用此目录）。运行 node tools/simulate.cjs 可直接模拟底层规则。河谷争夺战 保留旧规则作对照。

工作台由 tools/dashboard_template.html 和 tools/build_design.py 生成。内政规则读取 domestic_system_v1.md，汉中参数与名册读取 battle.js，剧本附录读取 docs/07-scenarios.md，V3 人物与候选特技读取 officers.js，历史方案和增补名册读取 docs/03-characters.md。调整规则时同步检查模板中的示意与函数。docs 内的 UTF-8 Markdown 保留首行标题、状态、关联编号、摘要和末尾待决问题。项目根目录运行 Python 3.9+ 命令 `python tools/build_design.py`，再刷新页面。

秦蜀地图编辑器 V0.6：[打开编辑器](editor.html)，创建区域与战役共用底图；配置尚未接入战斗。

离线使用时把 editor.html、editor.js、editor-terrain.js、editor-routes.js、editor-guide.js、places.js、rivers.js、qinshu.js 放在同一目录，双击 editor.html。在「建网」选择「汉中」后点「生成格网」即可得到 45 × 33 战场。点格查看采样，填写要改的属性后应用或拖动笔刷。选择「格边」后可点选方向设置双向通行。保存的增量 .map 依赖同一版本的底图，完整导出会附带栅格。编辑格子不会改动原始阴影和等高线。

底图由 tools/build_qinshu.py 生成，需要 Python、numpy、rasterio、Pillow 和网络连接。原始下载缓存位于 dist/geo，不随仓库发布。采用北纬 32° 的近似等距圆柱投影，格宽为估算值。每格取平均高程和最常见覆盖，地貌综合坡度、平坦比例和高差。通行建议依据原始高程中的连通低缓区域，不会覆盖人工格边。地名坐标仅作定位参考，现代覆盖抽样可能遗漏窄河流。水系独立于栅格存档，默认显示选定的主要河道，可切换全部河道并标出相交格。线宽仅为示意，水面比例来自覆盖采样。

在「格子」预览地貌和覆盖，再应用或使用笔刷。切换「图层」可检查坡度、平坦比例、谷道与格边通行建议。「道路河流」可手绘道路、山道、栈道和格边河，或按河名生成格边河及目标宽度 1–3 格的水域。生成的线路随存档保存。可打开 V0.5 文件，未手动修改的格子会按新版重新采样。旧版编辑器不能读取 V0.6 存档。

河道文件 [rivers.js](rivers.js) 来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，经裁剪和简化，单独按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。重建查询见 tools/build_rivers.py。

- [Copernicus GLO-90](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) 降采样。produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
- [ESA WorldCover](https://esa-worldcover.org/en/data-access) 2021 分类抽样，适用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium
