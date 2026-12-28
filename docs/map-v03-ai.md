# 地图 V0.3 · AI 接口与交付

状态：地图接口版本 1。地图按约 10 公里格网裁切，六向邻接。历史郡属与交通辖区分别保存，战时归属由运行时决定。

## 读取地图

扩大版地图为 `maps/asia-v03.js`，脚本加载后从 `globalThis.AsiaV03Map` 读取。小型样本为 `maps/asia-v03-longyou.js`，对应 `globalThis.AsiaV03LongyouMap`。战斗运行时使用 `activeMap`。原地图可继续不提供 `strategicGeography`。生成和重放共用 `asia-strategic.js`，静态成本从 `game-data.js` 的 `rules.terrain` 读取。

```js
const map = globalThis.AsiaV03Map;
const geo = map.strategicGeography;
if (geo && geo.version === 1) {
  const regionId = geo.regionByTile[localTile];
  const city = map.sites.find(site => site.id === regionId);
  const outgoing = geo.edges.filter(edge => edge.from === city?.id);
  // edge.to 是目标城市 ID，route.tiles 是局部格号数组。
}
```

- `sites` 保留 `name`、`type`、`tiles`，并提供稳定字符串 `id`。城市七格，城寨与关隘一格。`localLookup[localTile]` 映射主图格号。
- `version` 为 1。`mapId` 标识地图和裁切范围。`revision` 随静态地形、城关、规则及通道变化，缓存应同时匹配两者。
- `regionByTile` 长度为 `n * m`，值为城市 ID 或 `null`。不可达地与无中心区域可能为空。关寨不创建辖区。
- `edges` 为有向数组，`{from,to,routes}` 的端点为城市 ID。每条 `{id,tiles,via,costByKind}` 路线以起城外缘通行格为首、目标城外缘通行格为尾。`via` 按行进顺序记录关寨 ID。每个兵种的成本按游戏索引排列，起格免费，进入后继格计费，无法通行时为 `null`。出入城、敌军阻挡和回合消耗由运行时另算。
- 静态线路按邻城辖区生成，允许人工校订。河渡、关隘与敌占的动态处理仍需运行时检查。路线成本不能直接当作抵达轮数。
- `siteFragments` 标记裁切边缘残缺城墙。残片不生成城池或交通端点。`diagnostics` 记录孤城、未归属陆地、路线数和被拒绝的校订。

当前生成物如下，计数以生成地图为准。

| 地图 | 格网 | 城市 / 城寨 / 关隘 | 有向路线 | 修订 |
| --- | --- | --- | --- | --- |
| 西部三国与中原 | 187 × 136 | 46 / 14 / 7 | 416 | `xcisvk` |
| 陇右样本 | 66 × 48 | 8 / 3 / 5 | 48 | `p1zp1b` |

两图均无孤城。扩大图有 20 格可通行陆地未归属，样本为 0。位置考证和未纳入地点见[覆盖清单](map-v03-geography.md)。

## 验证与生成

在项目根目录运行 `node tools/build_asia_v03.cjs` 重建地图，运行 `node tools/test_asia_strategic.cjs` 验证辖区、线路重放及旧图兼容。`AsiaStrategic.validate(map, rules, map.strategicGeography)` 返回错误数组。`AsiaStrategic.build(map, rules, {mapId, overrides})` 使用 `{from,to,tiles}` 校订数组，格号为裁切后的局部格号。

在 `studio.html?tab=map` 打开全国地图编辑器。新建本次编辑时点击「西部 V0.3」载入预设。「使用 V0.3 范围」也会重新载入整个预设，因此继续编辑已有草稿时请用「打开主图」读取先前保存的 `.asia`。

在「编辑」页点「编辑格」，点击地图选格，按 Ctrl（Mac 用 ⌘）点击可增减选择。在「格子属性」选择地形或通行后立即应用到选格，格边颜色和紫红色不可进入方块随即更新。水陆转换也使用地形选项，选择陆地类型会清除该格的水域记录。选择「可进入」或「不可进入」可覆盖自动通行，选择「自动」可恢复默认规则。旧图中的险峰以山地显示，原来的默认阻挡仍保留。要开放这些格子，请明确选择「可进入」。海拔修改需点「应用海拔」。点「保存主图」下载 `.asia`，下次打开会恢复裁切范围。

在「交通」页点「计算交通」可预览更新后的辖区、邻城、路线和成本。选取两城后可校订路线，依次点击外缘相邻格并保存。切到「裁切」页，确认范围、战役名称和朝代配置，再点「导出战役」下载 `.js`。V0.3 交通已启用时，导出会按当前地形和规则重算辖区、路线及各兵种静态成本，修订值随结果更新。裁切外的城市不再作为端点。

`.asia` 保存编辑状态，导出的战役 `.js` 包含本次地图与交通数据。仓库里的正式 V0.3 地图由生成脚本和源数据维护，更新正式版本时需将确认后的修改纳入生成源并重新生成。

AI 读取时先核对契约版本与地图修订。旧图无交通字段时继续使用现有格网逻辑。战时控制、阻塞与补给状态每回合从实际游戏状态读取。

## 编辑器验证

`node tools/test_asia_editor_v03.cjs` 检查桌面与手机的工作台布局、真实拖动时的地形格边、三种图层底图、手工路线、保存重开与裁切。另运行 `node tools/test_asia_editor.cjs --browser` 和 `node tools/test_asia_detail.cjs --browser` 检查原编辑流程及按需底图。

工作台将地图视图和快速图层控件合并，地图画布使用首屏剩余高度。浏览器测试测得 1440 × 900 桌面画布为 1120 × 724 像素，390 × 844 手机为 390 × 472 像素，320 × 568 手机为 320 × 239 像素，844 × 390 横屏为 614 × 203 像素。页面无纵向滚动，地图可拖动平移和缩放。布局尺寸随窗口和面板宽度调整。

现有 `tools/test_map_navigation.cjs` 的标题断言仍期待「山河志 本地编辑器」。基线 `bdd5048` 的工作台已经显示「山河志 创作坊」。V0.3 浏览器测试直接检查实际工作台嵌入地图。

## 运行与性能基线

完整验证入口为 `battle.html?scenario=asia-v03`。运行 `node tools/test_asia_v03_campaign.cjs --browser` 检查城市、政策、第二轮及存读档。`node tools/test_asia_strategic.cjs` 检查静态契约。

以下为旧修订 `8a4kzt` 在 Chrome 159.0.8154.113、Node 24.22.3 下的单次粗测。当前地图修订尚未复测性能。堆内存为浏览器测试采样，结果随设备和局面变化。

| 场景 | 设置 | 开局 | 一轮 | 堆内存 |
| --- | ---: | ---: | ---: | ---: |
| 扩大版完全版桌面 | 598 ms | 1101 ms | 5791 ms | 20.8 → 93.8 MB |
| 扩大版完全版手机 | 859 ms | 946 ms | 5238 ms | 21.3 → 54.7 MB |
| 两基地战斗版试玩 | 905 ms | 2303 ms | 6146 ms | 68.8 → 104.8 MB |

两基地试玩使用同一张 187 × 136 地图，每方一队，经 `window.name` 导入，不保存战局。完整验证场景使用常规存读档。
