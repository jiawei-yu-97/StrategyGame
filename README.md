# StrategyGame · 游戏设计资料库

## 山河志创作坊 · 本地游戏编辑器

使用 Node.js 20 或更新版本。在 Windows 双击 `studio.cmd`，或在项目根目录运行 `node tools/studio.cjs` 并打开 [本地工作台](http://127.0.0.1:8792/studio.html)。启动后保留服务窗口，结束时按 Ctrl+C。服务只监听本机，直接双击 HTML 或从 GitHub Pages 打开无法写入项目。

- **武将**可切换名单和头像画廊，筛选缺失头像。点选名单后用 ↑ ↓ 切换武将。勾选多人后展开「批量修改」，可统一设置势力、单项属性和特技。支持搜索、排序、四维、步兵 / 骑兵 / 弓兵 / 水军适性、军事和内政特技、创建和复制。特技效果以游戏已实现的逻辑为准。选择本机图片、拖入图片或在武将详情中粘贴图片后，可并排对比当前头像和新图，拖动、缩放并确认裁切，头像立即写入项目。新武将先保存再上传头像。头像提示词分有参考图和无参考图两套。有参考图时可选一段版，一次完成改绘和头肩取景。两段版先改绘，再用第一步结果调整头肩构图。无参考图时直接生成。每段均可单独复制到自选工具，生成后再导入。
- **游戏机制**可修改兵种、各档适性攻防倍率、克制、地形、战斗和粮草参数。所有地形都计算兵种克制。草地与戈壁在两版地图编辑器中可分别绘制，移动与攻防统一在草地下调整。查找规则时按 Enter 定位下一项。交战试算支持交换攻守，对比上次保存值与草稿，按独立部队计算，不含友军光环。可调整智力修正的中性值、跨度、幅度和兵种防御权重，并在试算中查看四项修正。
- **剧本**按势力、城关、武将、部队、基本信息与胜利条件编辑。城关表维护经济、兵力和太守，武将表维护归属和位置，部队表指定主将。可在下拉列表打开全部剧本，包括隐藏剧本、新版东汉汉中和保留的旧版。支持新建空白剧本、另存为、保存草稿、试玩当前剧本，以及显式发布、更新发布、下架和调整已发布剧本顺序。草稿保存在本地服务，独立于正式内容；剧本名称不能重复，新建和另存为会自动避开已有名称。发布前会检查配置，所有剧本均可下架，但须至少保留一个已发布剧本。试玩在独立窗口开始新局。
- **地图与势力**从工作台「地图」进入全国地图，秦川旧图可在地图页签切换。主图保存为 .asia，旧图保存为 .map。切换页签保留各自的编辑页面。选中旧图城关可查看关联剧本。势力颜色保存到当前浏览器并下载配置。

创作坊「编辑器指南」与[设计工作台的编辑器指南](design.html#editor)说明剧本开发流程、各类文件、地图版本和发布排错。

顶部「未保存」显示跨页的修改数，点击可审阅。武将、规则和剧本页使用 Ctrl / ⌘ + F 搜索，Ctrl / ⌘ + S 打开保存审阅，Ctrl / ⌘ + Z 撤销，加入 Shift 重做。输入框保留原生撤销。发现旧版本草稿时，可在顶部导出备份。

武将和规则共用撤销、重做与本机浏览器草稿。打开「修改记录」可导出或导入同一项目版本的草稿。确认保存后更新对应的 `officers.js`、`game-data.js` 和 `grain.js`。剧本正式数据保存在 `scenarios/<id>.js`，目录由 `scenarios/catalog.js` 维护；草稿保存在项目的 `.studio-drafts/` 下。剧本的草稿和发布操作见剧本页。原文件备份在项目的 `.studio-backups/` 下。保存不会自动提交或发布。若其他程序同时改过数据文件，先导出草稿再刷新。

新克隆若需浏览器测试，在项目外准备 Playwright：例如 `npm install --prefix "$env:TEMP/strategy-test" playwright`，安装 Google Chrome，并设置 `$env:PLAYWRIGHT_MODULE="$env:TEMP/strategy-test/node_modules/playwright"`。测试使用 Chrome channel。

运行 `node tools/test_studio.cjs` 检查本地保存和试算，运行 `node tools/test_studio_scenarios.cjs` 检查开局、复制和模式覆盖。装有 Playwright 与 Chrome 时可追加 `--browser`。测试用临时副本或独立内存环境，不改项目数据。

打开 [选择剧本 / 战役](index.html) 进入全部试玩。双击 [design.html](design.html) 离线打开设计工作台。七个系统先用图示说明机制，再用案例和附录展示细节。点击图中节点可跳转到说明，全局搜索可定位规则与武将。

AI V0.4 由战略与军团两级指挥。开局可选难度和独立的进攻倾向。部队实时预计配给，黄「缺」表示部分供给，红「断」表示没有供给。每方回合开始结算一次。敌军临城停产停购，己方可在未封锁的城市购粮。

菜单中的战报可按轮次、阵营、部队筛选。默认下载 gzip 压缩战报，也可点「导出 JSON」。试玩时每个玩家回合展示敌军计划，可在菜单关闭或重看。URL 加 release 移除观察入口。己方回合可手动保存，重开同一剧本和模式继续。战局另有独立自动存档：玩家行动后及回合交接前后保存，刷新或同一标签页被回收后恢复战局与地图视野；电脑行动中断时恢复到交回合前。重新从首页进入也可用「继续上次战局」读取自动档，或选择新局与手动存档，结束战役会清除自动档。浏览器存储不可用或空间不足时自动存档可能失败。沿用 V0.3 存档位置，读入旧档时重建指挥计划。

离线请保留所有运行脚本，包括 grain.js、ai-plan.js、ai-tactics.js、ai-economy.js、battle-log.js 和 campaign-save.js。战役 URL 添加 legacy 可使用旧单队 AI。运行 node tools/simulate.cjs --rules-only 和 tools/test_*.cjs 检查规则。参见[配对模拟与快照复盘](tools/ai_compare.md)，V0.2 和 V0.3 基准保存在 tools/ai-baselines。[跨剧本评测与训练归档](tools/ai_suite.md)对应[工作台版本评测](design.html#ai/evaluation)。界面检查用 Playwright 和 Chrome 运行 tools/test_ai_view.py、tools/test_supply_view.py 和 tools/test_combat_view.py。

秦川战役点选即进入固定玩法。正式剧本顺序由 `scenarios/live.js` 管理，链接使用 battle.html?scenario=编号。旧链接的 full 参数不再切换玩法。

完全版从城关出发，可施政、营建、调将。菜单可查看阶段目标或主动结算。玩家控制全部城市且其他势力部队清零后自动结束。入蜀的张鲁和曹操各自守土，旧版入蜀存档保留在原位置，与新局分开。雒城与街亭为一格城寨，按关隘规则整编、调将，无收入。调将每轮 12 点步兵移动力。运行 node tools/test_scenarios.cjs 检查开局和终局，安装 Playwright 和 Chrome 后运行 node tools/test_scenario_menu.cjs 检查页面。

汉中之战（战斗版） 分金牛道和米仓道两路展开，可选双方与三档难度。刘军连续占领南郑三个完整轮次可胜，曹军攻占成都即胜，刘军也可占长安并全歼曹军取胜。两版均可攻占无主城关、进驻多队、调整驻军和任命太守。战斗版关闭政策和营建，城市不新增预备役和装备。点远处格子或城关可委托普通行军，确认后立即行军，后续回合结束时继续。点击小地图定位，点部队查看属性并选择行动。默认使用写实军阵与青绿山水。离线保留 battle.js、battle-art.js 与 assets/field/、assets/portraits/ 目录（工作台也使用此目录）。运行 node tools/simulate.cjs 可直接模拟底层规则。

「汉中之战（美术v2）」沿用同一战役和规则，使用独立的程序化地形底图；手动和自动存档与原版分开。底图由 `tools/art/han_campaign_build.py` 根据正式汉中战场范围、地形高程、游戏水域和参考河线生成，输出 `maps/asia-hanzhong-art-v2.webp`。需要 Node.js、Python、NumPy、SciPy、Pillow 和 `maps/asia-tiles/`；在仓库根目录运行 `python tools/art/han_campaign_build.py`。河线是现代参考，非古代河岸复原。

工作台由 tools/dashboard_template.html 和 tools/build_design.py 生成。汉中参数与名册读取 battle.js，地图系统读取 battle.html 指定的战役地图，V3 人物与候选特技读取 officers.js，增补名册读取 docs/03-characters.md。调整规则时同步检查模板中的示意与函数。docs 内的 UTF-8 Markdown 保留首行标题、状态、关联编号、摘要和末尾待决问题。项目根目录运行 Python 3.9+ 命令 `python tools/build_design.py`，再刷新页面。

### 东亚主地图与战役裁切

人工校订通行的地图另存为 `maps/东亚地图V2.asia`，可用[新版试玩](battle.html?scenario=asia-v03&map=v2)进入同一验证场景。旧版入口和地图保持可用。新版按主图通行数据重新计算战略路线，沿用 V0.3 城关与剧本配置。修改新版主图后，在项目根目录运行 `node tools/build_asia_v2_game.cjs`，再运行 `node tools/test_asia_v2_game.cjs` 检查通行和路线。

V2 补绘汉水并标出襄阳北岸的樊城。襄樊附近保留一格陆路作为简化渡口，部队可经该格往来。水域按约十公里格网近似，渡口不模拟季节和渡河时间。运行 `node tools/test_han_fancheng.cjs` 检查城关占格、汉水连通与渡口通行。

后续生成战役地图以 `maps/东亚主地图.asia` 为基础。在地图编辑器用「打开」载入主图，裁切所需范围并导出战役。校订地形、通行或路线后，将保存的 `.asia` 更新到该路径。

在地图工具栏点击「西部 V0.3」载入约 190 年的西部三国与中原范围。交通页可计算和查看辖区、邻城与路线，校订路线随主图保存。各地理图层以格边颜色标示游戏地形，图层底图在平移时持续显示。地图覆盖与争议见[地点清单](docs/map-v03-geography.md)，AI 读取方式见[地图接口与交付](docs/map-v03-ai.md)。

扩大版完全版验证场景可从[战斗入口](battle.html?scenario=asia-v03)打开。地图编辑可使用[主图](asia.html)或本地创作坊的地图页。

本地服务打开 [全国地图编辑器](http://127.0.0.1:8792/studio.html?tab=map)，也可直接打开 [东亚主地图](asia.html)。[秦川旧图](editor.html?map=qinchuan) 保留原编辑器。主图采用约 10 公里格网，覆盖东经 60–145°、北纬 10–57°。投影矩形为 1105 × 581 格，地理范围内有 462,813 个格心。投影与邻接由 `asia-grid.js` 统一提供，地形与高程读取 `asia-terrain.js`。

打开时适配完整主图，并载入秦川迁移数据。「秦川」按钮定位秦川区域。使用图层查看待检查格，逐格核对合并、断流、道路连接、城关占地和地形差异，核对后可移除标记。保存与打开使用下载的 `.asia` 文件。拖框裁切战役范围后可导出 battleMap JS，包含地形、通行、水域、城关、地名、朝代配置及主图与局部格号映射。奇数列起始的裁切会向左补一列以保持错列邻接。

点击「中原」定位并裁切参考范围，在「历史地理参考」选择洛阳、许等城市，分别点「设为第一方基地」「设为第二方基地」。编辑双方势力、武将、兵种和兵力，选择互夺基地或全歼条件并设置期限，点击「打开试玩」进入现有战斗版。期限届满由第二方获胜。两座基地需连通，试玩范围最多四万格。自定义试玩不保存战局，也不覆盖旧战役存档。历史道路和现代河流仅供参考，城关需手动加入。

运行 `node tools/test_asia_editor.cjs --browser` 检查桌面、手机、保存重开与试玩，运行 `node tools/test_asia_trial.cjs` 检查试玩配置。

修改 `qinchuan-10km-v2.map` 后，在项目根目录运行 `node tools/migrate_asia.cjs` 重建迁移结果，再运行 `node tools/test_asia_migration.cjs` 核对。主图迁移后的自动定位需要人工检查。

地形由 [Mapzen Terrain Tiles / AWS Open Data](https://registry.opendata.aws/terrain-tiles/) 的 Terrarium z5 瓦片生成。源数据和署名信息见该目录。每格取中心与周围六点，按高程和局部高差估计地貌。海域依据与瓦片边界连通的负高程识别。地表覆盖另用 [ESA CCI / Copernicus 2020 分类](https://cds.climate.copernicus.eu/datasets/satellite-land-cover)，林地占优的平原映射为林地，一般裸地单独显示，不能据此判为沙漠。现代覆盖仅供参考，低分辨率采样可能遗漏细小地形。

主图以错列四边形显示，格心与六个邻格相连。坡度按 Mapzen z5 高程梯度估计，平坦占比为采样点中坡度小于 5° 的比例。地表覆盖显示 ESA CCI 占优类别，保留原分类代码。格网统计保持原样。放大后，原始海拔、地表覆盖和坡度按视野加载每度 360 个采样点的底图。高程来自 Mapzen Terrarium z9，地表覆盖取 ESA CCI 2020 的 300 米分类并归并为大类，坡度按当地纬度换算邻近像素的水平距离。秦川优先使用原有 Copernicus DEM 和 WorldCover 2021，两种来源在边界可能有差异。分析图层不改变游戏地形、格子属性、存档和导出。

重建精细底图时，准备下文的土地覆盖栅格，另安装 requests。运行 `python tools/cache_asia_detail.py` 缓存 z9 高程，再运行 `python tools/build_asia_detail.py` 生成 `maps/asia-tiles/`。每块覆盖 2° × 2°，四边各保留一像素计算坡度。无损 WebP 包装为脚本，支持直接打开本地 HTML。运行 `python tools/test_asia_tiles.py` 检查分块及接缝，运行 `node tools/test_asia_detail.cjs --browser` 检查浏览器显示。

重建需要 Python 3、numpy、Pillow、rasterio 和 Node.js。将 [Terrarium 瓦片](https://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/21/9.png)下载至 `dist/geo/asia/5/{x}/{y}.png`，其中 x 为 21–28，y 为 9–15。将 [ESA CCI 土地覆盖栅格](https://data.naturalcapitalalliance.stanford.edu/dataset/sts-1fbca90a60162980aa8b3c4fb9881f47b5281f40ddf1277cc2293ae1e64d9068)保存为 `dist/geo/asia/landcover.tif`。运行 `python tools/build_asia.py` 生成 `asia-terrain.js`，再运行迁移命令。缓存仅用于本地重建。运行 `node tools/test_asia_grid.cjs` 检查投影、边界和邻接。

### 汉中之战换图

汉中之战读取由东亚主地图裁切的 `maps/asia-hanzhong.js` 和 `maps/asia-hanzhong-game.webp`。离线使用时保留 maps 内对应文件。生成工具为 `node tools/build_asia_hanzhong.cjs`，源为本地 `maps/东亚主地图.asia`。原始存档由地图作者本地保管，也可通过第一个参数指定存档路径、第二个参数指定生成的 JS 路径。裁切范围为 90 × 102 格，工具读取源地图的地形、通行、道路与城关数据。更换源档后重新生成并验证城关定位、行军与补给路线。人口估算依据见 [汉中之战人口依据](docs/hanzhong-population.md)。

秦蜀地图编辑器 V0.7：[打开旧建网编辑器](editor.html?legacy=1)，创建区域与战役共用底图；两个汉中试玩读取编译后的地图。

离线使用旧建网编辑器时保留 editor.html、editor.js、editor-terrain.js、editor-routes.js、editor-guide.js、editor-atlas.js、editor-corridors.js、qinchuan-map.js、places.js、rivers.js、qinshu.js 等文件，打开 `editor.html?legacy=1`。在「建网」选择「汉中」后点「生成格网」即可得到 45 × 33 战场。点格查看采样，填写要改的属性后应用或拖动笔刷。选择「格边」后可点选方向设置双向通行。保存的增量 .map 依赖同一版本的底图，完整导出会附带栅格。编辑格子不会改动原始阴影和等高线。

底图由 tools/build_qinshu.py 生成，需要 Python、numpy、rasterio、Pillow 和网络连接。原始下载缓存位于 dist/geo，不随仓库发布。采用北纬 32° 的近似等距圆柱投影，格宽为估算值。每格取平均高程和最常见覆盖，地貌综合坡度、平坦比例和高差。通行建议依据原始高程中的连通低缓区域，不会覆盖人工格边。地名坐标仅作定位参考，现代覆盖抽样可能遗漏窄河流。水系独立于栅格存档，默认显示选定的主要河道，可切换全部河道并标出相交格。线宽仅为示意，水面比例来自覆盖采样。

「地名示意」可放置、拖动、改名或删除文字，支持撤销与存档。秦川预设的山川、古道和古战场标注为示意，祁山取[祁山堡附近](https://gs.cnr.cn/lnzt/lyjq/200701/t20070124_504384993.html)。离线版需保留 editor-names.js 和 fonts/mashanzheng/。字体来自 [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng)，按 SIL OFL 1.1 随附许可。

在「格子」选空格添加城市或关隘，选已有城关可移动或删除。点选城市中心格即可定位。中心和六格城墙禁止部队停留，两版均可点选射程内的城墙攻城。移动或删除可恢复新版地图记录的城下水域。

在「格子」单选或 Ctrl 多选后，点击「增加水域」或「移除水域」即可批量编辑，跳过城关。移除后保留底层地形和原有通行设置。

在「格子」预览地貌和覆盖，再应用或使用笔刷。切换「图层」可检查坡度、平坦比例、谷道与格边通行建议。「河道」可按河名生成目标宽度 1–3 格的水域，用手绘水域和只擦水域局部调整。陆路直接用格子通行状态表示。旧档的装饰线路不再导出，道路格边转为普通。可打开 V0.5 和 V0.6 文件。旧格边河数据保留但不绘制。旧版无法读取新版存档。

[秦川 · 六城五关](editor.html?map=qinchuan) 采用 64 × 66 错列格，约 10 公里一格。可用「打开」导入 [qinchuan-10km.map](qinchuan-10km.map)，也可在「建网」里直接载入。「游戏渲染」按真实河线绘制，「游戏地形」核对占格。格子页可定位城关，分析视图的小圆点为历史参考点。汉中取南郑，天水郡取冀县，重庆取江州，绵阳取涪县。参考时代约为 220 年，关隘兼收三国时期要地，并非同年建成。地点说明及出处见 [城关资料](tools/qinchuan_places.json)。城关坐标为估算，贴格时尽量避水，游戏水域在城墙旁局部绕行。

在图层页选择陈仓道或褒斜道可查看分段核验。参考走向依据[陈仓道资料](https://esb.sxdaily.com.cn/pad/content/202504/02/content_902791.html)及[褒斜道资料](https://www.htq.gov.cn/hzshtqzf/zjht/lswh/202104/ad1c853e723f40e68b72aa961214665e.shtml)。在项目根目录使用 Playwright 和 Chrome 运行 python tools/build_qinchuan.py 重建预设，python tools/check_corridors.py 检查 5 和 10 公里网格。以格心判定节点范围，结果仅代表模型对自然低缓通道的识别能力。

河道文件 [rivers.js](rivers.js) 来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，经裁剪和简化，单独按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。重建查询见 tools/build_rivers.py。

- [Copernicus GLO-90](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) 降采样。produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
- [ESA WorldCover](https://esa-worldcover.org/en/data-access) 2021 分类抽样，适用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium
