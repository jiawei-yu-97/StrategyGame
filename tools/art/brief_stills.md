# Brief: 查图生成 branch, end to end (run by a Haiku 5.5 high worker)

The dispatch message gives <OUT> (output folder) and the officer list. You own every step below.
Officers: as listed in the dispatch message.
Repo (tools only; do not edit or commit): /Users/jiaweiyu/Documents/Personal/StrategyGame
Your folder: D=<OUT>

1. Search: cd <repo> && python3 tools/art/still_search.py $D/stills <officers...>
   It searches Bing for "94版三国演义 <name>" in Charlie's Chrome (one background tab, closed at the end), downloads the top 15 results to $D/stills/<name>/NN.png and writes $D/stills/<name>/sheet.jpg (numbered contact sheet) and results.json (url, title).
2. Filter: for each officer, look at sheet.jpg (open single NN.png files when unsure). Drop every image that is not the 1994 CCTV 《三国演义》 actor playing this role: posters, other characters, group shots where the person is unclear, black-and-white photos, heavy captions, other TV versions. Use results.json titles to confirm the actor.
3. Pick up to 3: from what is left, pick the 3 stills best suited for a portrait (clear face, fairly frontal, sharp). Fewer than 3 if fewer are good. If none is clearly the role, give that officer no stills.
   Write $D/picks.json: {"诸葛亮": ["03", "02", "14"], ...} (still numbers only, no reasons).
4. Generate: cd <repo> && ART_TAG=<TAG> python3 tools/art/portrait_candidates.py $D/stills $D/picks.json $D/out
   Each still gives one candidate $D/out/<name>-<NN>-free.png (2 image calls). Rerun the same command once if any line says FAILED (it skips finished ones).
5. Check: look at each -free.png. If one has a second person, text, a watermark, or a beard the still does not have, replace that still with your next best one in picks.json and rerun step 4 once.

Write $D/report.md: per officer, the chosen still numbers and the actor named in the titles; officers with no stills; FAILED lines; replacements made in step 5.
Rules: no destructive commands (no rm -rf, git reset --hard, git clean -f, git branch -D, force-push); do not commit; write only inside $D (gen.py writes the prompt log by itself). Do not start subagents.
Return max 3 lines: report path, image call count, failures.
