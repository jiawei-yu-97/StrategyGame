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
5. **Install** (not done yet): crop the picked image to 272×272 for `assets/portraits/<name>.jpg` and keep the 3:4 file for the officer card.

### Cost (measured 2026-12-22, Google list price $0.101 per 2K image)

- Still branch: about 6 image calls per officer; with Haiku about $0.51 per officer, about $510 per 1,000 (S17).
- Direct branch: 3 image calls plus research; with Haiku about $0.31 per officer (S16 measured $0.01 of agent cost per officer for one image).
- The agent is under 10% of the cost on Haiku. Sonnet medium and Opus medium were compared: their agent cost was 8 to 18 times Haiku's and their total 1.3 to 2.2 times, with similar results (S16, S17); Charlie chose Haiku for both branches.

### Where things are

- Prompts: every image call is logged in `prompts.jsonl` (asset id, prompt, references, output). Fixed prompts live in `meta_prompt.md`, `portrait_candidates.py` (read from the log entries `portrait-S8c-zhuge` and `portrait-S10-free-combined`, plus the beard rule) and `direct.py`.
- Experiments S1 to S17 and their comparison notes: `ArtAssets/portrait-schemes/` (`S9-comparison.md`, `S16-comparison.md`, `S17-comparison.md`).
- Running a worker on a model other than the default: the subagent tool keeps a named model only when Charlie's latest message names it; otherwise start a session with `opencode run --model <provider/model#variant> --agent worker --auto "<brief>"` (binary under `~/.cache/gia/runtime/*/clis/node_modules/@opencode/cli-darwin-arm64/bin/opencode`).

### Open items

- Stills with a pointing hand or a hand on the chin carry that pose into the portrait (S17). A check for hands in front of the face or pointing out of frame is not in the brief yet.
- Direct branch: the beard rule is followed only when the prompt states the beard explicitly (S13 versus S14).
