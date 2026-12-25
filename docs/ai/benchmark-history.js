// 版本评测历史（tools/record_ai.cjs 维护）。设计工作台直接加载此文件，避免 file:// 下 fetch 失败。
const aiHistory=[
  {
    "date": "2026-12-21",
    "kind": "baseline",
    "version": "v0.4",
    "baseline": "v0.3",
    "behavior": [
      {
        "tag": "v0.4",
        "changes": 478,
        "reversals": 85,
        "idle": 38,
        "shortages": 489,
        "assigned": 5303,
        "arrived": 552
      },
      {
        "tag": "v0.3",
        "changes": 604,
        "reversals": 100,
        "idle": 38,
        "shortages": 343,
        "assigned": 5774,
        "arrived": 1017
      }
    ],
    "rules": "grain-4.1",
    "scenarioVersion": "7",
    "difficulty": 0,
    "aggression": 1,
    "seed": 42,
    "vary": true,
    "maxRounds": 48,
    "rows": [
      {
        "scenario": "hanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "hanzhong",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "qishan",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "qishan",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 1,
        "unresolved": 1
      },
      {
        "scenario": "shu",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "shu",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "jiang",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jiang",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "guanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "guanzhong",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "jieting",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jieting",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "caozhen",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "caozhen",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      }
    ]
  },
  {
    "date": "2026-12-21",
    "kind": "baseline",
    "version": "v0.4",
    "baseline": "v0.3",
    "behavior": [
      {
        "tag": "v0.4",
        "changes": 483,
        "reversals": 93,
        "idle": 38,
        "shortages": 489,
        "assigned": 5270,
        "arrived": 532
      },
      {
        "tag": "v0.3",
        "changes": 608,
        "reversals": 101,
        "idle": 38,
        "shortages": 343,
        "assigned": 5772,
        "arrived": 1016
      }
    ],
    "rules": "grain-4",
    "scenarioVersion": "7",
    "difficulty": 0,
    "aggression": 1,
    "seed": 42,
    "vary": true,
    "maxRounds": 48,
    "rows": [
      {
        "scenario": "hanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "hanzhong",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "qishan",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "qishan",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 1,
        "unresolved": 1
      },
      {
        "scenario": "shu",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "shu",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "jiang",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jiang",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "guanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "guanzhong",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "jieting",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jieting",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "caozhen",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "caozhen",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      }
    ]
  },
  {
    "date": "2026-12-21",
    "kind": "baseline",
    "version": "v0.4",
    "baseline": "v0.3",
    "behavior": [
      {
        "tag": "v0.4",
        "changes": 190,
        "reversals": 36,
        "idle": 4,
        "shortages": 213,
        "assigned": 1581,
        "arrived": 244
      },
      {
        "tag": "v0.3",
        "changes": 205,
        "reversals": 48,
        "idle": 6,
        "shortages": 131,
        "assigned": 1789,
        "arrived": 366
      }
    ],
    "rules": "grain-4",
    "scenarioVersion": "7",
    "difficulty": 0,
    "aggression": 1,
    "seed": 87,
    "vary": true,
    "maxRounds": 48,
    "rows": [
      {
        "scenario": "hanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 1,
        "unresolved": 1
      },
      {
        "scenario": "qishan",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "shu",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jiang",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "guanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jieting",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "caozhen",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      }
    ]
  },
  {
    "date": "2026-12-21",
    "kind": "baseline",
    "version": "v0.4",
    "baseline": "v0.2",
    "behavior": [
      {
        "tag": "v0.4",
        "changes": 500,
        "reversals": 58,
        "idle": 6,
        "shortages": 261,
        "assigned": 3666,
        "arrived": 435
      },
      {
        "tag": "v0.2",
        "changes": 208,
        "reversals": 367,
        "idle": 10,
        "shortages": 317,
        "assigned": 3409,
        "arrived": 358
      }
    ],
    "rules": "grain-4",
    "scenarioVersion": "7",
    "difficulty": 0,
    "aggression": 1,
    "seed": 73,
    "vary": true,
    "maxRounds": 24,
    "rows": [
      {
        "scenario": "hanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 0,
        "unresolved": 1
      },
      {
        "scenario": "hanzhong",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "qishan",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 2,
        "losses": 0,
        "unresolved": 0
      },
      {
        "scenario": "qishan",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "shu",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 2,
        "losses": 0,
        "unresolved": 0
      },
      {
        "scenario": "shu",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "jiang",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jiang",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "guanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 0,
        "unresolved": 1
      },
      {
        "scenario": "guanzhong",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "jieting",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 2,
        "unresolved": 0
      },
      {
        "scenario": "jieting",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "caozhen",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 2,
        "losses": 0,
        "unresolved": 0
      },
      {
        "scenario": "caozhen",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      }
    ]
  },
  {
    "date": "2026-12-20",
    "kind": "baseline",
    "version": "v0.3",
    "baseline": "v0.2",
    "rules": "grain-3",
    "scenarioVersion": "3",
    "difficulty": 0,
    "aggression": 1,
    "seed": 42,
    "vary": true,
    "maxRounds": 24,
    "rows": [
      {
        "scenario": "hanzhong",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 0,
        "unresolved": 1
      },
      {
        "scenario": "hanzhong",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 0,
        "unresolved": 2
      },
      {
        "scenario": "qishan",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 2,
        "losses": 0,
        "unresolved": 0
      },
      {
        "scenario": "qishan",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 0,
        "unresolved": 1
      },
      {
        "scenario": "shu",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 0,
        "losses": 1,
        "unresolved": 1
      },
      {
        "scenario": "shu",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 0,
        "unresolved": 1
      },
      {
        "scenario": "jiang",
        "full": false,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 1,
        "losses": 1,
        "unresolved": 0
      },
      {
        "scenario": "jiang",
        "full": true,
        "split": "train",
        "mapFamily": "qinchuan",
        "wins": 2,
        "losses": 0,
        "unresolved": 0
      }
    ]
  }
];
