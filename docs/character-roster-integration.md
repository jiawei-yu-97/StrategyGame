# 历史人物名录集成说明

当前 `officers.js` 保留旧场景与存档所需的姓名，兼容旧人物不再代表新历史名录的合格条目。`game-data.js` 的 `legacyOfficerNames` 明确标记 53 名旧场景/演示或尚未通过正文标准的人物；`historicalOfficerNames` 是新入口应使用的筛选结果。场景仍按 `officers[name]` 解析，不强换开局阵容。

评分使用四维 `command`、`strength`、`intelligence`、`politics`；兵种适性仍为步兵、骑兵、弓兵、水军四键。新增人物默认四项适性 C、无特技、无头像，缺头像由现有界面 fallback。低置信评分保留在研究中间文件并须审计，未作为高置信史实结论。三国志正文卷次索引与评分来源见 `.codex-roster-*-index.json` / `.codex-roster-*-ratings.json`，不发布为运行时数据。
