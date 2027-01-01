# 秦岭实验底图构建

这是独立实验，不改变战斗地图。依赖 Node.js、Python、NumPy、Pillow，以及本地 `maps/东亚主地图.asia` 和 `maps/asia-tiles/*.js`。地图数据和瓦片在其他检出中可能缺失；须使用已授权的本地来源。地形分类读取 `tools/asia-render-cover.cjs`，与 `tools/render_asia_game.cjs` 共用。选区来自主图格网 (584, 300)，宽 48 格、高 32 格，地名从存档的 sites / mapNames 读取。

在仓库根目录运行 `python tools/art/qin_build.py`。输出 `experiment/qin/terrain.webp` 和地点元数据，缩略图 `dist/qin-preview.png`，缓存 `dist/qin-cache/`。每块 16×16 格，四周使用四格真实地图数据；缓存键包含输入格数据、位置、画法及 DEM 脚本、格网脚本与瓦片内容。`--edit 8,8,100 --output experiment/qin/edited-check.webp` 可在内存中临时增加该格高度并观察增量重绘，不修改地图源文件。生成图是实验性可视化，地点为原始格中心。
