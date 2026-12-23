# 地理区域地形风格

每个区域的六种地形（水域、平原、林地、丘陵、山地、险峰）在同一张合成底图上的画法，2026-12-23 由 `tools/art/region_terrain.py` 生成。文字描述和区域划分规则在 `tools/art/regions.json`（`regions`、`assign`），渲染地图时 `tools/art/render_regions.py` 按区域取用。开发新地图时，在 `assign.rules` 里为新地图的经纬度范围指定区域；需要新的区域时，在 `regions` 里加一条描述，再用 `region_terrain.py <outdir> <id>` 出一张样图放进本目录。

## 关中·渭河平原

Loess-covered Wei River plain: yellow-brown dry soil, river terraces 50 to 100 m above the channel, loess tablelands and gullies at the edges, Qinling mountains to the south.

![关中·渭河平原](regions/guanzhong.jpg)

- 水域：Wei River: wide, muddy yellow-brown channel with low loess banks and sandbars, calm and silty.
- 平原：flat river terraces and irrigated fields: a patchwork of wheat and maize plots in pale yellow-brown and ochre, almost no shadow, a few poplar windbreak lines.
- 林地：dense tree canopy on flat ground: poplar and locust windbreak groves and orchards, dark green clustered crowns, individual crowns visible; little natural forest here.
- 丘陵：loess hills and gullies: low rounded loess hills (yuan and mao) close together, pale yellow-brown, short soft shadows, scrub and terraced fields on the slopes.
- 山地：Qinling foothill massif: dark forested slopes of pine and deciduous oak, long ridges, deep valleys, strong shadows.
- 险峰：bare grey granite and rock spires on the Qinling crest, sheer cliffs and sharp ridges, snow only on the highest tops, almost no vegetation, the deepest shadows.

## 秦巴山地

Qinling and Daba mountains: deep gorges and long forested ridges, deciduous broadleaf and pine forest on the north side, evergreen broadleaf and mixed forest on the south side, Han River valley and Hanzhong basin.

![秦巴山地](regions/qinba.jpg)

- 水域：Han River in narrow gorges: clear green-blue water with rapids, and a calm lake with a natural shoreline.
- 平原：narrow valley floors and the Hanzhong basin: small flat paddy and dry-field patchwork, yellow-green, almost no shadow.
- 林地：continuous canopy of deciduous oak, birch and pine on the north slopes, and evergreen broadleaf chestnut and Cyclobalanopsis on the south slopes: dark mixed green, clustered crowns, individual crowns visible.
- 丘陵：low forested-to-scrub hills at the basin edge: small rounded hills close together, lighter green and tan scrub and terraced fields, short shadows.
- 山地：Qinling-Daba massifs with deep gorges: long continuous ridges, steep slopes of dark green conifer and deciduous forest, V-shaped valleys, strong shadows.
- 险峰：Qinling high crest: bare grey granite spires and knife-edge ridges, sheer cliffs, snow on the highest tops, almost no vegetation, the strongest shadows.

## 四川盆地

Sichuan Basin: humid and misty, red and purple sandstone with purple soil, paddy terraces, square hills and ridge-and-valley country, evergreen broadleaf forest and bamboo groves, mountains around the rim.

![四川盆地](regions/sichuan.jpg)

- 水域：Yangtze tributary: wide muddy-green river with sandbars and a calm reservoir with natural shorelines.
- 平原：Chengdu plain: flat paddy fields in bright green and yellow-green, divided by dikes and canals, almost no shadow.
- 林地：subtropical evergreen broadleaf forest and bamboo groves: dense dark glossy green canopy, clustered crowns, bamboo clumps visible.
- 丘陵：red basin hills: low rounded red-purple sandstone hills close together, terraced paddy and citrus slopes, lighter colours, soft short shadows.
- 山地：basin-rim mountains: dark forested massifs with long ridges and deep valleys, evergreen broadleaf forest and conifers, strong shadows.
- 险峰：western Sichuan high peaks: bare grey rock spires and cliffs, snow on the highest tops, almost no vegetation, the strongest shadows.

## 中原·华北平原

North China Plain: very flat wheat and cotton land, braided sandy Yellow River channels above the plain, windbreak poplars, Taihang foothills to the west.

![中原·华北平原](regions/zhongyuan.jpg)

- 水域：Yellow River: wide braided channels with pale sandy bars and muddy yellow water; a shallow lake with a reed-fringed shore.
- 平原：flat wheat and cotton fields: a grid of large plots in pale yellow-green and ochre, dirt roads, almost no shadow; the flattest class.
- 林地：windbreak poplar and locust groves: dense rows and clusters of dark green poplar crowns over flat land, individual crowns visible.
- 丘陵：low hills at the plain edge (Taihang and Shandong foothills): rounded hills close together, grass, orchards and terraced fields, pale green-tan, short shadows.
- 山地：Taihang massif: dark forested ridges and deep valleys of oak and pine, strong shadows.
- 险峰：Taihang crest: bare grey rock cliffs and spires, sharp ridges, snow on the highest tops, almost no vegetation, the strongest shadows.

## 江南·长江中下游

Middle and lower Yangtze and Jiangnan: many lakes (Poyang, Dongting, Taihu), dense waterways, rice paddies, red-earth low hills, bamboo groves, mountain massifs in Jiangxi and Anhui.

![江南·长江中下游](regions/jiangnan.jpg)

- 水域：broad lake (Poyang or Taihu type) and dense river network: calm blue-green water with reflections and natural shorelines.
- 平原：paddy field plain: bright green paddy patchwork with dikes, canals and farm villages, almost no shadow.
- 林地：bamboo and camphor groves: dense dark green clustered canopy on hill slopes, individual crowns visible.
- 丘陵：low red-earth hills: small rounded hills close together, tea gardens, terraced paddies and scrub, light yellow-green and red-tan, soft short shadows.
- 山地：Jiangxi and Anhui mountain massifs: long continuous forested ridges, deep valleys, dark green, strong shadows.
- 险峰：granite peaks of the Huangshan type: bare grey stone pillars and sheer cliffs, sharp spires, almost no vegetation, the strongest shadows.

## 荆襄·汉水

Han River valley and Jianghan lowland: flat land with shallow lakes and meandering Han River channels, low hills in the northwest, Wudang and Shennongjia massifs on the rim.

![荆襄·汉水](regions/jingxiang.jpg)

- 水域：Han River and Jianghan lakes: wide calm river with sandbars, many shallow lakes with irregular shorelines.
- 平原：Jianghan lowland fields: flat paddy, cotton and rapeseed plots with dense ditches, pale green and ochre, almost no shadow.
- 林地：woodlots and bamboo clumps: dark green clustered canopy on the valley edge and hill slopes, individual crowns visible.
- 丘陵：low hills of the northwest: small rounded hills close together, grass and terraced scrub, light tan and olive, soft short shadows.
- 山地：Wudang and Shennongjia massifs: dark forested massif with long ridges and deep valleys, strong shadows.
- 险峰：Shennongjia crest: bare grey rock spires and cliffs, snow only on the highest tops, almost no vegetation, strong shadows.

## 西北·陇右河西

Hexi Corridor and Longyou: dry gobi and steppe, oasis poplars and willows along irrigation ditches, Qilian snow ranges with glaciers and spruce forest on the slopes, bare desert ranges.

![西北·陇右河西](regions/xibei.jpg)

- 水域：glacier-fed river in a pale gravel bed: turquoise water, and a small lake with bare shores.
- 平原：gobi and oasis flat: pale yellow gravel gobi with sparse steppe grass, and irrigated oasis fields in green and ochre; almost no shadow.
- 林地：oasis poplar stands and Qinghai spruce belts: dense dark green clustered crowns along ditches and on shaded slopes, individual crowns visible.
- 丘陵：steppe knolls and grassland hills: rounded tan hills close together, steppe grass and scrub, light ochre, soft short shadows.
- 山地：Qilian massif: dark grey-green spruce-forested and alpine meadow slopes, long ridges and deep valleys, strong shadows.
- 险峰：Qilian and Altun crest: bare grey and dark rock spires and cliffs, snow and glaciers on the highest tops, almost no vegetation, the strongest shadows.

## 南中·云贵

Yunnan-Guizhou plateau: karst fenglin tower peaks, fengcong cone hills, shilin stone forest, red plateau, subtropical evergreen forest and monsoon jungle in deep valleys.

![南中·云贵](regions/nanzhong.jpg)

- 水域：plateau lake and river gorge: calm lake with natural shorelines and green river water in a canyon.
- 平原：karst valley floors and paddy basins: flat yellow-green paddy and maize patches between limestone, almost no shadow.
- 林地：subtropical evergreen forest and jungle valleys: dense dark green canopy with clustered crowns, individual crowns visible; bamboo and banana in the valleys.
- 丘陵：fengcong cone hills: small round cone-shaped karst hills close together, grass and scrub, light yellow-green, soft short shadows.
- 山地：plateau massifs with deep gorges: dark evergreen forest on long ridges and steep valleys, strong shadows.
- 险峰：fenglin tower karst and shilin stone forest: bare grey limestone towers and knife-edge ridges, sharp spires, almost no vegetation, the strongest shadows.

## 幽燕·辽东

Yanshan and Liaodong: cold mixed forest of oak and pine, rounded grassy hills of the Bashang plateau at the steppe edge, rocky mountains with the Great Wall on the crests, Liao River plain.

![幽燕·辽东](regions/youyan.jpg)

- 水域：reservoir and river in a rocky valley: calm blue water with natural shorelines, and a coastal-lagoon style lake.
- 平原：Hebei and Liao River plain: flat maize and wheat fields in tan and yellow-green, almost no shadow; steppe grassland to the north.
- 林地：mixed conifer and oak forest: dense dark green canopy of Mongolian oak and pine, clustered crowns visible, cold-climate forest.
- 丘陵：Bashang plateau and low Yanshan hills: rounded grassland knolls close together, steppe grass and scrub, light green-tan, soft short shadows.
- 山地：Yanshan massifs: long dark forested ridges of oak and pine, deep valleys, strong shadows; rocky outcrops along the crests.
- 险峰：rocky peaks of the Yanshan crest: bare grey rock spires and cliffs, snow on the highest tops in winter, almost no vegetation, the strongest shadows.
