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

## Sprites and textures

`python3 tools/art/sprites.py gen` generates every item in `ITEMS` that has no raw file yet; `python3 tools/art/sprites.py install` writes them into `assets/`. Each sprite prompt uses two references: the old sprite (subject, camera angle, framing) and the L3 keyframe (style). Sprites are drawn on flat magenta, keyed to alpha, and fitted into the old file's canvas and content box, bottom-centre aligned, so the drawing offsets in `battle-art.js` stay valid.

## Officer portraits

`portraits.py` builds each prompt from three parts:

- `FRAME`: the same crop and pose for every officer (head and upper chest, three-quarter view, eyes at about 38% from the top, 3:4).
- `SCHEMES`: the style. S1 三国志11 厚涂写实, S2 94版剧照质感, S3 工笔重彩, S4 L3-A 游戏统一, S5 三国志11 画法 × 94版造型（提示词点名 94 版演员）, S6 同 S5 但只描述造型、不点名.
- `LOOK`: the officer's signature features: face colour, beard, headwear, costume colour and one prop. These follow the costume and make-up tradition of the 1994 CCTV drama 《三国演义》 and the novel. The prompts describe costume and make-up only and never name an actor.

Results for the 10 test officers are in `ArtAssets/portrait-schemes/<scheme>/` with a contact sheet per scheme (`python3 tools/art/portraits.py sheet`).

### Recipe that works (tested 2026-12-22 on 刘备, 曹操, 诸葛亮)

Text alone cannot reproduce the 1994 actors' faces, in English or Chinese (schemes S5 to S7). Passing a 三国志11 portrait as a second reference makes the model copy that face (S8a, S8b). What works is two edits of one 1994 still, with no other image (assets `portrait-S8c-*` and `portrait-S8d-*` in `prompts.jsonl`):

1. Find one clear front-facing still per character with a Bing image search in a background Chrome tab (curl and DuckDuckGo are blocked by bot checks). Stills and their source titles are in `ArtAssets/refs/` (`*.urls`).
2. Edit 1 (`S8c`): repaint the still as a painting, keeping the person. This keeps the face.
3. Edit 2 (`S8d`): the 三国志11 look in text only: standard neutral expression, three-quarter pose, crisp painting, cloudy blue-violet and brown background.

### Candidate workflow (agreed by Charlie, 2026-12-22)

1. 查图生成 officers: `python3 tools/art/still_search.py <ArtAssets/stills> <names...>`: Bing "94版三国演义 <name>", top 15 images per officer.
0. `python3 tools/art/plan_ui.py <names...>`, open http://127.0.0.1:8741/: a sheet of names only; Charlie marks each officer 查图生成 or 自动生成. 保存 writes `ArtAssets/stills/plan.json`. No image search at this step.
2. 自动生成 officers skip the search: `python3 tools/art/direct.py <out> <names...>` makes 3 versions from 3 Chinese prompts: name, role and age plus one short hint from personality (1), life experience (2) or best-known deed (3). Prompts for direct generation are always in Chinese (Charlie, 2026-12-22).
3. Stills officers: the agent drops images that are not the actor in the role and writes the 3 best still numbers to `ArtAssets/stills/picks.json` (`{"<name>": ["05", "10", "04"]}`).
4. `python3 tools/art/portrait_candidates.py <stills> <picks.json> <out> <plan.json>`: stills officers get 2 image calls per still (repaint keeping the face, then the 三国志11 look with a calm expression and natural angle); direct officers get 3 text-only images. Every prompt ends with a facial-hair rule: keep the still's facial hair, never add a beard.
5. Charlie picks one of the 3 candidates per officer on the pick page.

### Batch generation for all officers

1. Pick one scheme and one approved "anchor" portrait in that scheme.
2. Write a `LOOK` line for every officer in `officers.js` (171 officers). A language model can draft them from the novel and the 1994 drama costumes, grouped by faction colour (Shu red, Wei dark blue, Wu crimson and gold, others neutral); a person checks the famous ones.
3. Run `python3 tools/art/portraits.py gen <scheme> <names...>` with the anchor added as `--ref` in `gen()`, so every portrait copies the anchor's light, crop and background. Eight calls run in parallel. The 40 test portraits all finished within 79 seconds of the first one, so 171 portraits should take about 10 to 15 minutes (estimate).
4. Check each portrait: face colour and beard match `LOOK`, one person only, no text. Regenerate failures.
5. Crop to 272×272 for the map plaques (current size) and keep the 3:4 file for the officer card.
