# L3-A art pipeline

L3-A is the art direction chosen on 2026-12-22: painterly realism (realistic forms with visible soft brush texture, muted jade greens and warm ochres) with a dark lacquer and brass interface. The style reference is the L3 keyframe in `~/Documents/Personal/ArtAssets/proposal-L3-painterly/keyframe.png`.

Every AI image is made through `gen.py`, which appends one line to `prompts.jsonl`: asset id, time, model, aspect, resolution, reference images, the full prompt and the raw output path. To reproduce an asset, run `gen.py` again with the logged prompt and references. The image script `~/.agents/skills/util-image-gen/scripts/generate_image.py` adds "Do not include any text, words, labels, or typography in the image." to a prompt that does not mention text; the log stores the prompt before that suffix. The model is `gemini-3.1-flash-image` through the GenAI Gateway. The model has no seed, so a rerun gives a new image in the same style, not the same pixels.

## Asset status

| Asset in the game | Made by | Status |
|---|---|---|
| `maps/qinchuan-10km-v2.webp` (battle map, 2448×2160) | 20 AI tiles plus `stitch_map.py` | Redone |
| `assets/field/shu0-2.png`, `wei0-2.png` (army sprites) | `sprites.py` | Redone |
| `assets/field/v03/*.png` (city, gate, depot, pier, six buildings) | `sprites.py` | Redone |
| `assets/field/water.jpg`, `grass.jpg`, `meadow.jpg`, `farm.jpg` (ground textures) | `sprites.py` | Redone |
| `assets/field/qinling.jpg`, `valley.jpg` (menu backdrops) | `sprites.py` | Redone |
| `assets/field/ui/lacquer.jpg`, `ui/brass-corner.png` and `theme-l3a.css` (interface) | `sprites.py` plus CSS | New |
| `assets/portraits/*.jpg` (174 officer portraits) | `portraits.py` | Schemes made, not replaced yet |
| `assets/field/crag*`, `knoll*`, `grove*`, `hill`, `peak`, `ridge`, `pine`, `bridge`, `city`, `gate`, `depot`, `assets/generals.png` | none | Not redone: no page shows them (`grep` over all HTML, JS and CSS, 2026-12-22; crag, knoll and grove appear only in a `battle-art.js` branch that the default terrain style never reaches) |

The previous files are kept in `~/Documents/Personal/ArtAssets/production-v0.4/` for rollback: copy them back over `assets/` and `maps/`.

## Battle map

The AI cannot restyle the whole map in one image, and a styled prompt with a style reference redraws the geography (tile test: edge correlation 0.32 with the source). An edit prompt with only the source tile keeps the geography: on 128 px patches the measured shift is 0 px for 18 of 20 tiles. Two tiles (21 and 40) shifted 28 to 63 px; they were regenerated and the retries shifted 0 and 2 px. The rejected images are kept as `map-tile-21-rejected.png` and `map-tile-40-rejected.png` in `ArtAssets/L3A-dev/raw/`.

1. `python3 tools/art/stitch_map.py --cut maps/qinchuan-10km-v2.webp <tiledir>` cuts 20 tiles (4 columns × 5 rows, 720×540, step 576×405) from the original map in `ArtAssets/production-v0.4/maps/`.
2. Each tile is repainted with the prompt in `map-tile-prompt.txt` (assets `map-tile-RC` in the log; tile 12 is logged as `map-tile-test2-12`).
3. `python3 tools/art/stitch_map.py <original.webp> <tiledir> <rawdir> <out.webp> <L3 keyframe>` checks the shift of every tile, blends the overlaps, removes colour differences between tiles, and grades the result halfway toward the L3 keyframe colours.

`paint_map.py` is an earlier procedural attempt (colour lookup learned from one AI tile). It is kept for reference; its result was flatter than the stitched AI tiles.

## Map workflow

A battle map goes through four steps. The editor (`editor.html`) edits the map file (`<name>.map`), and the art is rendered from that file.

1. **Select the area (框选建网).** In the editor, choose the 框选 mode and drag a box on the map, then open the 建网 tab, set the cell size and generate the grid. The grid reads the real elevation (Copernicus WorldDEM-90) and land cover (ESA WorldCover). Save the file with 保存, or with 完整导出, which also embeds the base image.
2. **Edit the cells.** Select a cell in the 格子 tab, set 地貌 (平原, 丘陵, 山地, 险峰) and 覆盖, and press 应用到选格. Use 增加水域 and 移除水域 for water, and 可进入, 不可进入 or 恢复自动 for passage. 险峰 (sheer peak) is closed to movement by default, like 山地. A 可进入 override on a 险峰 cell makes it passable, and it renders as 山地 in the battle map.
3. **Build the procedural render and the cell data.** `tools/build_battle_map.py <map> [outdir]` opens `editor.html` in Chrome through Playwright, writes `<stem>.webp` (the terrain render) and `<stem>.js` (the battle data), and, when `outdir` is given, `<stem>.cells.json` (one entry per cell: 海拔, 地貌, 覆盖, 水域, 通行, 已修改, class). Without `outdir` it writes into `maps/`.
4. **Render the map art by region (production, chosen 2026-12-23).** `python3 tools/art/render_regions.py <map> [--out file.webp] [--plan]` builds a base from the real altitude (`qinshu.js`), the land type of every cell (warped and feathered borders) and the rivers (`rivers.js`), with its own relief per type: 平原 and 水域 flatten the DEM, 林地 smooths it, 丘陵 adds small mounds, 山地 adds branching ridges, 险峰 exaggerates the DEM and adds sharp ridges and snow. A water cell crossed by a mapped river is painted as a river reach, not a lake. The base is cut into the 20 tiles of `stitch_map.py`; each tile gets one edit call (`gen.py`, gemini-3.1-flash-image, $0.101) whose prompt names the tile's region from `regions.json` (`assign` rules by lon/lat; the second region too when it covers at least 25%) and that region's description of each land type. A tile is accepted when at most 25% of its textured 128 px patches moved more than 3 px (up to 4 tries); tiles are cached by a hash of base tile and prompt, so after an editor change only changed tiles are repainted. Full render of `qinchuan-10km-v2.map`: about 30 image calls, about 2 minutes. Since 2026-12-25 (`regions-v3`): 险峰 is 山地 that cannot be entered, so both are painted as ridged massifs (the grid outline shows which cells can be entered); relief per class no longer copies the local DEM (hills are ochre mounds everywhere); a tile is also rejected when the model adds a lake where the base has none (`added_water`, 1500 px); after stitching, `paint_water` draws all water cells and rivers on the painting from the battle data, so water always matches the cells, and fills any other water the model painted from the land around it. `--tiles 01,03` paints only some tiles for a test, `--base-only` and `--water-only` need no image calls. The game draws no extra water layer. Regional styles and example images: `docs/art/regions.md`.
5. **Local edits on an existing painting (earlier method, kept).** `edit_map.py`, below.

   **Apply the edits to the L3-A art.** `python3 tools/art/edit_map.py <map> [--out file.webp] [--plan] [--stem <painted map>]` (built by the main session on 2026-12-22, after the two approaches below failed review).
   - Base: the approved painting of the unedited map, copied once to `~/Documents/Personal/ArtAssets/L3A-dev/mapedits/<stem>/pristine.webp`. Every pixel outside the edited cells stays exactly this painting.
   - Changed cells: `build_battle_map.py` runs twice (with and without `edits`); cells whose class (平原, 林地, 丘陵, 山地, 险峰, 水域) differs are grouped into windows of at least 384×288 px with a 4:3, 1:1 or 3:4 shape.
   - Per window, one image call (`gen.py`, gemini-3.1-flash-image, $0.101): references are the painted crop and a colour-coded mask of the changed cells (险峰 white, 山地 brown, 丘陵 orange, 平原 yellow, 林地 green, 水域 blue). The prompt, `PROMPT` and `CLASSES` in `edit_map.py`, asks to repaint only the masked area as each class in the map's style, straight top-down, blended so ridges and rivers continue.
   - The output is aligned to the crop on the unmasked part (phase correlation), colour-matched (40 px low-frequency correction measured outside the mask) and blended in through the cell mask feathered by about 0.35 cell.
   - Cache: each window result is stored as `win-<hash>.png`; the hash covers the window, its changed cells and classes, and the prompt. A rerun calls the model only for changed windows (tested: second run 0 calls, identical output).
   - Test (2026-12-22): 12 cells to 险峰 in the 四川 basin and 12 cells to 平原 in the 秦岭, 2 image calls per run, about 40 s. Before and after: `ArtAssets/L3A-dev/map-edit-test.jpg`.
   - Class showcase: `python3 tools/art/class_showcase.py <outdir>` sets the same four 3×3-cell blocks (渭河 plain, 四川 basin forest, 汉中 hills, 秦岭 mountains) to each of the six classes and builds `class-showcase.jpg` (rows: setting, columns: original painting and the six classes). Run of 2026-12-22 (prompt `edit-v2`, 20 image calls): `ArtAssets/L3A-dev/class-showcase/`.
   - Mask: one class per window gets a white mask; the outline is warped with smooth noise (about 0.35 cell) so it follows no cell edge.
   - `--plan` lists the windows and which are cached, with no image calls. Without `--out` the result replaces `maps/<stem>.webp`.
   - A new area that has no painting yet: render the procedural map with `build_battle_map.py` and paint it once with `render_map.py --force` (tile repaint, below); that painting becomes the pristine base for later edits.

Superseded, kept for reference: `paint_terrain.py` (procedural texture painter, Sonnet 5.5, 2026-12-22: blotchy plains, blurred mountains, edits read as pasted rectangles) and the per-class tint of `render_map.py` (Haiku 5.5, 2026-12-22: hard cell squares, 3 drifting tiles).

Status of the tile method (superseded, 2026-12-22). The full render of `qinchuan-10km-v2.map` used 20 tile images plus 3 retries (23 calls, about $2.32). Tiles 03, 40 and 41 still shifted after the retry (56, 4 and 51 px), so `stitch_map.py` uses their source tiles unpainted. The `--plan` run on a copy with 5 cells changed to 险峰 (row 0, columns 16 to 20) repainted only tiles 00 and 01 (2 image calls). The output of both runs is in the session temp folder, not in `maps/`.

Commands (run with the Python that has Playwright, numpy and Pillow, for example `/Users/jiaweiyu/Documents/Technical/.venv/bin/python3`):

- `python3 tools/art/render_map.py <map> --plan`: list the tiles to repaint, with the reason for each. No image calls.
- `python3 tools/art/render_map.py <map> --out <file.webp>`: render, and write the output to `<file.webp>` (without `--out`, the output goes to `maps/<stem>.webp`, which replaces the game's map).
- `python3 tools/art/render_map.py <map> --force`: repaint all 20 tiles.

Files:

- Prompt: `tools/art/map-tile-prompt.txt`. It names each class with the tint colour and says how to paint it. It is the edit prompt: the source tile is the only reference, so the geography stays.
- Cache: `~/Documents/Personal/ArtAssets/L3A-dev/maptiles/<stem>/`. It holds `source.png` (the tinted render), `src-RC.png` (the 20 source tiles), `map-tile-RC.png` (the raw AI tiles) and `manifest.json` (per tile: hash, asset id, drift, shift check). Every image call is also logged in `prompts.jsonl` and kept in `ArtAssets/L3A-dev/raw/`.
- Model: `gemini-3.1-flash-image` through `gen.py`, 2K, aspect 4:3, $0.101 per image (Google list price, 2026-12-22).

Changed-tile rule. The hash of a tile covers the cells that overlap it (海拔, 地貌, 覆盖, 水域, 通行, 已修改 and class), the prompt and the tint. A tile is repainted only when its hash changed or it has no raw tile. A tile that shifts more than 3 px is retried once; `stitch_map.py` then uses the source tile for a tile that still shifts. One cell touches up to four tiles, so `--plan` shows how many a given edit needs.

Cost. A full render is 20 image calls, about $2.02. An edit that touches 2 tiles costs about $0.20. The agent that runs the workflow is Claude Haiku 5.5 high (`geotab-anthropic/claude-haiku-5-5#high`).

Production files. `maps/qinchuan-10km-v2.webp` and `.js` are the game's copies; test renders go to a temp path with `--out`. The previous files are in `ArtAssets/production-v0.4/`.

### Regional terrain proposals (2026-12-22, built by the main session)

`python3 tools/art/region_terrain.py <outdir> [region ids]` draws the six land types from geographic features only, without the existing painting. A synthetic layout puts 水域, 平原, 林地, 丘陵, 山地 and 险峰 next to each other with a river from the peaks to the lake. Each type gets its own synthetic relief (flat plain with field patches, flat forest with crowns, small rounded hills, branching ridged mountains from multi-octave ridged noise, higher and sharper peaks with snow). The shaded base is the only reference for one edit call per region (`gen.py`, gemini-3.1-flash-image, $0.101), with the region text from `regions.json`; the labels are drawn at the layout's zone centres, so they match the painting. Output and overview: `ArtAssets/L3A-dev/region-v2/` (9 regions, 11 calls). The first attempt by a worker (`region_sheet.py`, `region-proposals/`) used the L3 keyframe as a reference; the model copied its composition, buildings and interface, so it is superseded.

## Sprites and textures

`python3 tools/art/sprites.py gen` generates every item in `ITEMS` that has no raw file yet; `python3 tools/art/sprites.py install` writes them into `assets/`. Each sprite prompt uses two references: the old sprite (subject, camera angle, framing) and the L3 keyframe (style). Sprites are drawn on flat magenta, keyed to alpha, and fitted into the old file's canvas and content box, bottom-centre aligned, so the drawing offsets in `battle-art.js` stay valid.

## Interface icons

- In use: red seal squares with one character (民 繁 钱 粮 备 甲 马 弓, and 攻 防), drawn in CSS by `resourceIcon` in `game-ui.js` (class `gui-chop`). Charlie chose these on 2026-12-23 as the current set.
- Reserve: the painted-object set J1 (Koei 三国志11 item-icon style), kept for a later switch. 128 px PNGs per key in `~/Documents/Personal/ArtAssets/ui-icons/J1/`, source sheet `ArtAssets/L3A-dev/raw/ui-icons-J1.png`, prompt `ui-icons-J1` in `prompts.jsonl`. The other proposals (J2 to J4) are in the same folder, compared on `ArtAssets/ui-icons/index.html`.

## Officer portraits

Agreed with Charlie on 2026-12-22. Every officer gets up to 3 candidate portraits; Charlie picks one. Style: Koei 三国志11 officer portraits. Faces come from the 1994 CCTV series 《三国演义》 where usable stills exist.

### Workflow

1. **Plan sheet.** `python3 tools/art/plan_ui.py <officers...>`, open http://127.0.0.1:8741/. The sheet lists names only. Charlie marks each officer 查图生成 (still branch) or 自动生成 (direct branch) and clicks 保存, which writes `ArtAssets/stills/plan.json`.
2. **Still branch (查图生成)**, run end to end by one worker on Haiku 5.5 high with [brief_stills.md](brief_stills.md):
   1. `still_search.py` searches Bing for "94版三国演义 <name>" in Charlie's Chrome (one background tab) and downloads the top 15 results with a numbered contact sheet.
   2. The worker drops every image that is not the 1994 actor in this role (posters, other characters, unclear group shots, black and white, heavy captions, other TV versions), using the result titles to confirm the actor.
   3. It picks up to 3 sharp, fairly frontal stills into `picks.json` (`{"<name>": ["05", "10", "04"]}`, numbers only). No stills if none is clearly the role.
   4. `portrait_candidates.py` makes one candidate per still in 2 image calls: repaint keeping the face, then the 三国志11 look with a calm expression and the still's natural head angle. Both prompts end with the facial-hair rule (keep the still's facial hair, never add a beard).
   5. The worker checks each result for a second person, text, a watermark or an added beard, swaps in its next-best still and reruns once.
3. **Direct branch (自动生成)**, run end to end by one worker on Haiku 5.5 high with [brief_direct.md](brief_direct.md): the worker follows [meta_prompt.md](meta_prompt.md) (prompt 1). It researches the officer with sources, then writes one Chinese Gemini prompt: the fixed 三国志11 opening, the beard rule, and one paragraph that merges personality, life story and best-known deeds into visible features, with an explicit beard, faction colours (蜀 red, 魏 dark blue and black, 吴 crimson and gold) and plain looks stated strongly when the sources say so. It generates 3 images from that prompt.
4. **Pick.** Charlie picks one candidate per officer on a pick page (example: `ArtAssets/portrait-schemes/pick-S11.html`).
5. **Install**: resize the whole picked 3:4 image to 240×320 for `assets/portraits/<name>.jpg` (no crop) and keep the full file for the officer card.

### Cost (measured 2026-12-22, Google list price $0.101 per 2K image)

- Still branch: about 6 image calls per officer; with Haiku about $0.51 per officer, about $510 per 1,000 (S17).
- Direct branch: 3 image calls plus research; with Haiku about $0.31 per officer (S16 measured $0.01 of agent cost per officer for one image).
- The agent is under 10% of the cost on Haiku. Sonnet medium and Opus medium were compared: their agent cost was 8 to 18 times Haiku's and their total 1.3 to 2.2 times, with similar results (S16, S17); Charlie chose Haiku for both branches.

### Where things are

- Prompts: every image call is logged in `prompts.jsonl` (asset id, prompt, references, output). Fixed prompts live in `meta_prompt.md`, `portrait_candidates.py` (C and FREE in Chinese since 2026-12-23; the earlier English versions C_EN and FREE_EN are read from the log entries `portrait-S8c-zhuge` and `portrait-S10-free-combined`, plus the beard rule) and `direct.py`.
- Experiments S1 to S17 and their comparison notes: `ArtAssets/portrait-schemes/` (`S9-comparison.md`, `S16-comparison.md`, `S17-comparison.md`).
- Running a worker on a model other than the default: the subagent tool keeps a named model only when Charlie's latest message names it; otherwise start a session with `opencode run --model <provider/model#variant> --agent worker --auto "<brief>"` (binary under `~/.cache/gia/runtime/*/clis/node_modules/@opencode/cli-darwin-arm64/bin/opencode`).

### Open items

- Stills with a pointing hand or a hand on the chin carry that pose into the portrait (S17). A check for hands in front of the face or pointing out of frame is not in the brief yet.
- Direct branch: the beard rule is followed only when the prompt states the beard explicitly (S13 versus S14).

### Batch run (281 officers, 2026-12-22)

The run folder is `~/Documents/Personal/ArtAssets/portraits-v1`. The orchestrator brief is `~/Documents/Personal/ArtAssets/portraits-v1/orchestrator-brief.md`, outside the repo. The phases:

1. Still search, one Chrome tab at a time: `python3 tools/art/still_search.py <run>/stills <names...>` (54 stills officers).
2. Batch workers on Haiku 5.5 high, started with the OpenCode CLI. Stills run in batches of 9 (`brief_stills.md`); direct officers run in batches of 10 (`brief_direct.md`).
3. Collect: each officer gets 3 candidates in `<run>/candidates/<name>/1.png` to `3.png`, listed in `<run>/manifest.json` (843 files). A stills officer with fewer than 3 usable stills got the missing candidates from one more direct batch: 37 officers, 72 images. The manifest records each candidate's source (`still NN`, `direct` or `direct top-up`). The collection step was a one-off script in the run folder, not part of the repo.
4. Pick: `python3 tools/art/pick_ui.py <run>`, then open http://127.0.0.1:8742/. Each row is tagged 剧照 (stills officer) or prompt (generated officer), and each image shows its own source (剧照 NN or prompt). An officer you do not click defaults to candidate 1, marked 默认 with a dimmer border; the counter reads 已选 X · 默认 Y. The 保存 button writes `<run>/choices.json` as `{name: 1|2|3}` with real picks only.
5. Install: `python3 tools/art/install_portraits.py --run <run>` installs every officer in the manifest: the real pick if present, else candidate 1, and prints how many used the default. It writes `assets/portraits/<name>.jpg` (the whole 3:4 image at 240×320, no crop; the pages show it in 4:5 frames aligned to the top, so only a little of the chest is hidden) and `assets/portraits/full/<name>.jpg` (600×800, opened by clicking the portrait on the officer card) and copies the full image to `<run>/final/<name>.png`. The old portraits stay in `~/Documents/Personal/ArtAssets/production-v0.4/`. Run again after changing picks.
6. Framing fix: `tools/art/zoom_portraits.py [--mode stills|direct|all] [--apply]` finds candidates whose face is under 0.31 of the image height (median 0.36), crops a 3:4 window that brings the face to 0.36, and records each box in `<run>/zoom.json` (originals in `<run>/replaced/zoom/`). Run on the 162 still-based candidates on 2026-12-23: 47 zoomed. New candidates get a close-framing line in the prompts (`FRAMING` in `portrait_candidates.py`, the fixed opening in `direct.py` and `meta_prompt.md`).

Cost (gemini-3.1-flash-image at $0.101 per image): 1,111 image calls, counted with `grep -c '"portrait-v1-' tools/art/prompts.jsonl`, which is about $112. That is above the $100 guide. The agent cost was not measured.

### Portrait editor (武将头像编辑器, 2026-12-23)

Charlie uses this page to replace one officer's portrait at a time. It runs on a local server, because it calls the image script through the server.

- Start: `python3 tools/art/portrait_editor.py [--port 8791]`, then open http://127.0.0.1:8791/portrait-editor.html. The 武将头像 tab in `editor.html` opens the same page. Opened as a file or on GitHub Pages, the page shows only the server message.
- 剧照模式 (still mode): upload a still with the file picker, drag and drop, or Ctrl/Cmd+V. 「AI 处理」 runs the two still-pipeline calls from `portrait_candidates.py`: C (repaints the still and keeps the face), then FREE (zooms the step-1 image to a head-and-shoulders portrait and changes nothing else, since 2026-12-24; the earlier 三国志11 restyle is kept as FREE_S11). Two 1K image calls, about $0.13 ($0.067 each; 1K is enough because the largest installed copy is 600×800).
- AI模式 (AI mode): the textarea holds the officer's prompt. 「恢复原 prompt」 restores the logged prompt. 「生成」 makes one 1K image, about $0.07, and saves the prompt to `ArtAssets/portrait-editor/prompts.json`. The original prompt is the newest `portrait-v1` record with no references, for the installed pick, or a default prompt (`direct.FRAME` plus `direct.BEARD`).
- 接受 backs up the current `assets/portraits/<name>.jpg`, `full/<name>.jpg` and `<run>/final/<name>.png` to `ArtAssets/portrait-editor/replaced/`, then writes the three files as `install_portraits.py` does. The result is center-cropped to 3:4 when needed. 拒绝 changes no portrait. Each decision is appended to `ArtAssets/portrait-editor/history.jsonl`. Accepted portraits are not committed to git.
- Every image call goes through `gen.py`, so it is logged in `prompts.jsonl`.
- Caveat: `install_portraits.py` rewrites the portraits from `choices.json` and the manifest, so running it after an accept undoes that accept. Use the backup in `replaced/` to restore.
- Options: `--assets` (portrait folder, default `assets/portraits`), `--final` (default `<run>/final`), `--work` (uploads, backups, `prompts.json`, `history.jsonl`; default `ArtAssets/portrait-editor`).
- Test without spending money: `PORTRAIT_EDITOR_FAKE=1 python3 tools/art/portrait_editor.py --assets <tmp>/portraits --final <tmp>/final --work <tmp>/work`. Every job returns candidate 2 after a 2 s wait per step, and no image call or `prompts.jsonl` line is written.
- Log: each job keeps a timed log (upload saved, step 1/2 and 2/2 start and finish, failure text, 完成 with the seconds taken). The page shows it under the progress line, and it stays visible until the result is accepted or rejected.
- Enlarge: click the current portrait, the 现在 and 新头像 images, the 第 1 步结果 and the uploaded still. The lightbox closes on click, Esc or ×. 「在新标签打开」 opens the full file: `ArtAssets/portraits-v1/final/<name>.png` when it exists, else `assets/portraits/full/<name>.jpg`.
- Persistence: every job is written to `ArtAssets/portrait-editor/jobs.json` (file paths and log, no image bytes) on each change and loaded at startup. A job that was running when the server stopped loads as failed with 「服务器重启，处理中断」. A finished job not yet accepted or rejected shows again when its officer is selected, and the grid marks that officer 待定.
- Recovery: a result lost before `jobs.json` existed can be added by hand to `jobs.json` as a done job (`state`, `output` for the final image, `intermediate` for step 1), with a log line 「从服务器重启前的结果恢复」.

### 东亚 V2 · regions-v3 分块绘制

使用 Python 3.10+、NumPy、SciPy、Pillow，以及游戏底图脚本所需的 Node、Playwright 和 Chrome。脚本沿用编辑器存档、兰伯特投影和河线。汉中叠加精细高程瓦片与人工修订，全幅沿用游戏全图的格级高程。

```sh
python tools/art/render_asia_regions.py maps/东亚地图V2.asia dist/hzart --hanzhong
python tools/art/render_asia_regions.py maps/东亚地图V2.asia dist/hzart --hanzhong --out dist/hz.webp
```

第一次导出重叠参考图和 prompt.txt。汉中按每格 42 × 36 像素直接采样精细地形，90 × 102 格加错列半格共 3780 × 3690 像素。默认分为 4 × 4 块，每块 1152 像素见方。将重绘结果放到参考图旁，文件名在 .png 前加 -paint，再执行第二行。已配置原有 gia 的环境可加 --generate 自动生成缺失或不合格的图块，最多尝试四次。默认不请求付费服务。汉中使用内置绘图工具，以第一张分块图确定地形，以刘备入蜀的南郑局部作为第二张画风参考。

去掉 --hanzhong 使用全幅。每块先按参考分辨率检查位移和新增水域，再按余弦权重拼接，最后从无损底图恢复水系。汉中按分块原尺寸校验，拒绝放大低分辨率画稿。交付前检查接缝和河岸。

汉中模式从指定存档读取裁剪区水域，按战斗画面的奇数列半格偏移生成水面蒙版。先以弯曲岸线连接相邻水格，再重绘、拼接、校水，对过满的格子从靠岸处恢复岸线。水域格的目标水面比例为 70%～90%。按解码后像素蓝色通道比红色高 15 以上且绿色高于红色统计，任一格未超过一半就拒绝写入。逐格比例保存在工作目录 coverage.json。此规则只影响地形绘制，不改变通行和战斗规则。

汉中战役现使用东亚主地图裁切。准备或合成图块时，将输入改为 `maps/东亚主地图.asia` 并同时指定 `--hanzhong --master`，输出写入 `maps/asia-hanzhong-game.webp`。确认使用与新参考图对应的画稿，水格变化时须检查受影响画稿并修复旧水面。运行 `python tools/art/test_hanzhong_surface.py` 检查战斗页面实际引用的图片尺寸及每个战役水格的覆盖率。

### 东亚主地图全幅高分辨率分片

```sh
python tools/render_asia_full_tiles.py maps/东亚主地图.asia dist/asia-master-full-42x36 3
```

每格 42×36 像素，按 64×64 格分片，保留邻格重叠绘制水系后裁切输出 WebP。生成的 manifest.json 保存源文件 SHA-256、全幅行列和各分片坐标。脚本使用 `tools/render_asia_game.cjs --tile --master --art` 共享地形渲染及 `asia_water.py` 水域处理，参数 3 是并发数。主地图原始存档和输出目录均须指定，示例输出到 dist。生成文件较大，图像基于地形资料与地图水域程序化绘制，水域岸线仍受地图水格分辨率限制。
