# 跨剧本 AI 评测

`node tools/ai_suite.cjs --split all --pairs 1 --maxRounds 10 --difficulty 0` 调用 `ai_compare.cjs`，每对按相同种子交换 AI 阵营。`--split train|holdout|all` 选择集合，默认全部；另支持 `--a`、`--b`、`--pairs`、`--seed`、`--difficulty`、`--aggression`、`--maxRounds` 和 `--vary`。默认仅跑一轮，适合冒烟检查，不能据此判断胜率；正式评估应提高上限并报告未决比例。`--vary` 只作用于战斗版，完全版保持原始开局；不加时不同种子不会改变当前确定性开局。

内置七个剧本各含战斗版和完全版：全部使用秦川，均已参与开发调试。清单按地图家族整体分组，同源变体、不同战役及模式保持在同一集合。独立地图使用 holdout。更换设计或调参时，应在训练集完成，再使用留出集；反复根据留出结果调参也会使其失去独立性。

`--manifest 文件.json` 替换内置清单，文件为 JSON 数组，例如：

```json
[
  {"scenario":"shu","full":false,"mapFamily":"qin","split":"train"},
  {"scenario":"qishan","full":false,"mapFamily":"new-region","mapFile":"maps/other.json","split":"holdout"},
  {"scenario":"qishan","full":true,"mapFamily":"new-region","mapFile":"maps/other.json","split":"holdout"}
]
```

`scenario` 为 `""`、`qishan`、`shu`、`jiang`、`guanzhong`、`jieting` 或 `caozhen`；`full` 为布尔值；`mapFamily` 是地图家族标签，`split` 为 `train` 或 `holdout`。省略 `mapFile` 使用当前默认地图；指定时由模拟器加载本地 JSON 地图，相对路径相对于清单文件。清单作者应将相似或衍生地图归为同一真实家族，并自行保证训练与留出地图的独立性；程序不能推断地图之间的相似性。同一文件不得使用多个家族标签；不支持的地图或剧本站点由模拟器拒绝。

JSON 输出 `groups` 按 scenario、mapFamily 和 split 分组，合并同组模式及种子；`versions` 给出胜、负、未决次数及各自占全部对局的比例，并给出战损、轮次和整局耗时。`macro` 分别按训练和留出集合，对各组指标等权平均；两集合不混合。`games` 保留每局原始结果和 case，便于复核。战损定义和确定性时钟限制见 `tools/ai_compare.md`，耗时是双方共享的整局墙钟时间。


## 训练后归档

每次大训练固定候选版本，把训练前的控制器归档到 tools/ai-baselines，再按旧版分别运行换边套件，覆盖所有可玩剧本和模式。记录使用相同规则与部署的版本对战结果。训练和开发用图归入 train，盲测图归入 holdout。仅有开发图时照常记录，跨地图结论留待独立地图验证。

将套件 JSON 保存到仓库外。使用 `node tools/record_ai.cjs <评测文件> training <YYYY-MM-DD> <新版本> <旧版本>` 追加汇总，再运行 `python tools/build_design.py`。版本以 v 起头，旧版与 --a 一致，新版对应 --b current。未训练的对照记录使用 baseline。胜率为胜场除以所有场次，达到模拟上限的未决局单列。工作台从 docs/ai/benchmark-history.json 读取历次记录，只发布汇总。

## V0.4 对照

使用 `--a v0.3 --b current` 在同规则、同部署下换边；也应对照 v0.2。旧战报不作为本轮回归依据。小样本只用于冒烟，不应视为胜率结论。

规则 grain-4.1 增加败军武将归城。比较同一组规则下的新旧控制器，跨规则记录分开呈现。
