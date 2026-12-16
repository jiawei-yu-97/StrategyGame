# 设计协作规范

先读 README.md、docs/decisions.md 和受影响模块。区分玩家已确认的目标、初步提案、待讨论和暂缓项。保留既有结论的理由，避免把示例数值当作定案。

每次设计变更同步修改相关 Markdown，在决策日志摘要下按新到旧追加日期、取舍、影响和验证方法。检查关联编号。未确定的问题保留在文末。

使用 Python 3 运行 tools/build_design.py，检查生成结果、检索和关联跳转。界面改动写入 tools/dashboard_template.html。设计阶段按用户要求推进，进入实现前明确本轮范围。
