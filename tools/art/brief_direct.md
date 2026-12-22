# Brief: 自动生成 branch, end to end (run by a Haiku 5.5 high worker)

The dispatch message gives <OUT> (output folder), <TAG> (asset-id prefix) and the officer list.

1. Read tools/art/meta_prompt.md and follow it for each officer: research with web search or web fetch (record sources), then write the full Chinese prompt.
2. Generate 3 images per officer from that prompt (calls may run in parallel in the background, then wait):
   cd /Users/jiaweiyu/Documents/Personal/StrategyGame && python3 tools/art/gen.py portrait-<TAG>-<人名>-<1|2|3> "<完整提示词>" --aspect 3:4
   Copy each printed path to <OUT>/<人名>-<1|2|3>.png. Retry a call once only if no image was produced.
3. Write <OUT>/report.md: per officer, the research notes with sources and the full prompt.

Rules: no destructive commands (no rm -rf, git reset --hard, git clean -f, git branch -D, force-push); do not commit; write only inside <OUT> (gen.py writes the prompt log by itself). Do not start subagents.
Return max 3 lines: report path, image call count, failures.
