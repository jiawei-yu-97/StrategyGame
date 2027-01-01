# 汉水河谷地形实验

这是独立视觉实验，不改变游戏数据或底图。选区为东亚主图左上格 (607, 317)，12 × 12 格，每格 128 像素，输出 1536 × 1536。现代参考河线是示意，并非古代河岸复原。地形结合本地 DEM 和主图中明确修改过的地形、高程；未编辑格仍使用细节 DEM。默认主图缺失时按无编辑格运行；显式指定的存档不存在时会报错。

需要 Node.js、Python、NumPy、Pillow、本地主图 `maps/东亚主地图.asia` 及 `maps/asia-tiles/`。从项目根目录运行：

```powershell
dist/pyart/python.exe tools/art/han_build.py
# 也可以指定其他兼容的地图存档
dist/pyart/python.exe tools/art/han_build.py --source dist/example.asia
```

结果为 `experiment/han/valley.webp`，无树版本为 `relief.webp`，第一版秦川底图对应范围为 `before.webp`，缩略图为 `dist/han-preview.png`。第一版按原图每格 48 像素裁切、放大，并应用相同的水平投影视角；它没有高度数据，无法与有起伏的新图逐像素对齐。

河道和地形阶段分别缓存在 `dist/han-cache/`，缓存键包含相关算法、河流来源、瓦片与选区内明确编辑的格子。输入完全不变且输出存在时跳过合成和编码；否则水面、投影和树木重新合成。正交投影中近处行遮挡远处行，投影前后留出视野余量并对稀疏采样间隙按列填充；极陡地形仍可能有采样近似。随机纹理和树木使用固定种子，输入相同时结果可复现。修改存档后的重建将使用选区内的编辑，原存档不会被脚本修改。
