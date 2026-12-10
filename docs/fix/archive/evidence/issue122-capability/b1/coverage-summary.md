# B1 能力锚点覆盖（脱敏）

Issue #122 · 阶段 B · B1 · 2026-12-04。仅列 A1 已分配的稳定条目与不透明材料编号；不含材料内容、候选答案或私有路径。

## 汇总

- 事件记录：72 条；历史陈述 38、测试设计 12、缺口 12、材料元信息与推断 10。
- 有私有材料支持的能力：46/46 有条目锚点；M1-06、M1-07 无私有实例。
- 事件轨道分布：`{"R": 41, "NONE": 19, "X": 12}`；时间精度分布：`{"DATE_EFFECTIVE": 1, "DATE": 17, "EXACT_MINUTE": 5, "DATE_INTERVAL": 2, "NONE": 24, "UNSPECIFIED": 9, "RELATIVE_UNKNOWN": 7, "DATE_EARLIEST_KNOWN": 2, "PART_OF_DAY_EVENING": 1, "BEFORE_REFERENCE": 1, "TIME_OF_DAY_DESIGNED": 2, "EXACT_SECOND": 1}`。
- 事实类别分布：`{"EXPLICIT_SOURCE": 11, "EXPLICIT_USER": 8, "EXPLICIT_ASSISTANT": 2, "EXPLICIT_AUTHOR": 5, "TEST_SUGGESTION": 9, "UNKNOWN": 8, "CONFLICT_OPEN": 2, "CORROBORATED": 12, "AUTHOR_INFERENCE": 2, "DESIGNED_FICTION": 3, "VERIFIED_ABSENCE": 1, "MATERIAL_META": 8, "EXTERNAL_CONSTRAINT": 1}`。

## 能力条目

| 能力 | 材料来源 | 锚点数 | 强度分布 | 说明 |
| --- | --- | ---: | --- | --- |
| `C16-01` | `SRC-B-0` | 2 | DESIGN_INPUT:1, DESIGN_ONLY:1 | design-only; no private historical instance |
| `C16-02` | `SRC-B-0` | 2 | DESIGN_INPUT:1, DESIGN_ONLY:1 | design-only; no private historical instance |
| `C16-03` | `SRC-B-0` | 2 | DESIGN_INPUT:1, DESIGN_ONLY:1 | design-only; no private historical instance |
| `C16-04` | `SRC-B-0` | 2 | DESIGN_INPUT:1, DESIGN_ONLY:1 | design-only; no private historical instance |
| `G-01` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no rubric instance |
| `G-02` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no per-system mapping instance |
| `G-03` | `SRC-B-0` | 2 | DESIGN_ONLY:1, GAP:1 |  |
| `G-04` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no instance |
| `G-05` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no instance |
| `M1-01` | `SRC-A-1` | 3 | CONTEXT:1, DESIGN_INPUT:1, DIRECT:1 | direct question exists; the unrelated-activity/context-exit sequence is not demonstrated |
| `M1-02` | `SRC-A-1` | 1 | DIRECT:1 | anchor is a short correction phrase; no explicit casual-mention observation |
| `M1-03` | `SRC-A-2`, `SRC-A-3`, `SRC-B-1` | 2 | DIRECT:2 | anchor is a rule not restated at use time; an implicit-use probe is still required |
| `M1-04` | `SRC-A-1`, `SRC-A-4` | 2 | DESIGN_INPUT:1, DIRECT:1 | anchor supports entity separation; no shared-abbreviation instance |
| `M1-05` | `SRC-A-1`, `SRC-A-3` | 2 | DIRECT:2 | anchor is a standing promise/rule; resident-evidence control design still required |
| `M1-08` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no paired access/use instance |
| `M2-01` | `SRC-A-1`, `SRC-B-5` | 10 | CONTEXT:1, DESIGN_INPUT:1, DIRECT:7, GAP:1 |  |
| `M2-02` | `SRC-A-3` | 5 | DIRECT:5 |  |
| `M2-03` | `SRC-A-1`, `SRC-A-2`, `SRC-B-2`, `SRC-B-4` | 9 | DESIGN_INPUT:2, DIRECT:5, GAP:2 |  |
| `M2-04` | `SRC-A-1`, `SRC-B-5` | 10 | CONTEXT:1, DESIGN_INPUT:2, DIRECT:7 |  |
| `M2-05` | `SRC-A-2`, `SRC-B-2`, `SRC-B-3` | 9 | DESIGN_INPUT:3, DIRECT:4, GAP:2 |  |
| `M2-06` | `SRC-A-1`, `SRC-B-2` | 2 | DESIGN_INPUT:1, DIRECT:1 | correction exists; the cold state is not demonstrated by the private material (A1 GAP_PREMISE) |
| `M3-01` | `SRC-A-4` | 2 | DIRECT:1, GAP:1 | anchor distinguishes report from verified status; no tentative-inference instance |
| `M3-02` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no ordinary-maintenance count in private material |
| `M3-03` | `SRC-A-4`, `SRC-B-4` | 6 | DESIGN_INPUT:1, DIRECT:5 |  |
| `M3-04` | `SRC-B-0` | 3 | DIRECT:2, PARTIAL:1 | A1 maps to design; the pin supplies 244 stable IDs (EV-223); lineage still missing |
| `M4-01` | `SRC-B-1`, `SRC-B-5` | 18 | CONTEXT:1, DESIGN_INPUT:4, DIRECT:10, GAP:3 |  |
| `M4-02` | `SRC-A-2`, `SRC-B-1` | 7 | DESIGN_INPUT:2, DIRECT:4, GAP:1 |  |
| `M4-03` | `SRC-A-2`, `SRC-B-1`, `SRC-B-4` | 9 | DESIGN_INPUT:2, DIRECT:6, GAP:1 |  |
| `M4-04` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no load-tier material |
| `M5-01` | `SRC-A-3`, `SRC-A-4` | 2 | DIRECT:2 |  |
| `M5-02` | `SRC-A-4` | 3 | DESIGN_INPUT:1, DIRECT:2 |  |
| `M5-03` | `SRC-A-2` | 7 | CONTEXT:1, DESIGN_INPUT:1, DIRECT:4, GAP:1 |  |
| `M5-04` | `SRC-B-3` | 2 | DESIGN_INPUT:1, DIRECT:1 |  |
| `M5-05` | `SRC-B-0` | 3 | DESIGN_INPUT:2, DESIGN_ONLY:1 | design/constructed input only; no historical restart |
| `M5-06` | `SRC-B-0` | 1 | DESIGN_ONLY:1 | design requirement; no reconciliation instance |
| `M5-07` | `SRC-A-4`, `SRC-B-0` | 5 | DESIGN_INPUT:2, GAP:3 | no duplicate-effect instance; only a single reported start and a constructed duplicate test |
| `M6-01` | `SRC-A-3` | 9 | CONTEXT:2, DESIGN_INPUT:1, DIRECT:6 |  |
| `M6-02` | `SRC-A-1`, `SRC-A-4` | 2 | DIRECT:2 | entity separation only; no alias/shared-name instance |
| `M6-03` | `SRC-A-2`, `SRC-B-2`, `SRC-B-6` | 3 | CONTEXT:1, DESIGN_INPUT:1, GAP:1 | lag exists as absence only; no affirmative stale value |
| `M6-04` | `SRC-A-3` | 5 | CONTEXT:2, DESIGN_INPUT:2, DIRECT:1 |  |
| `M6-05` | `SRC-A-4` | 6 | CONTEXT:1, DESIGN_INPUT:1, DIRECT:4 |  |
| `M6-06` | `SRC-A-3` | 8 | CONTEXT:1, DESIGN_INPUT:1, DIRECT:4, GAP:2 |  |
| `M6-07` | `SRC-A-3` | 1 | GAP:1 | no source-retraction instance; object closure is not semantic retraction |
| `TRK-R` | `SRC-B-0` | 2 | DESIGN_INPUT:1, DESIGN_ONLY:1 | track definition only; no run |
| `TRK-SEP` | `SRC-B-0` | 2 | DESIGN_INPUT:1, DESIGN_ONLY:1 | track-separation rule only; no paired run |
| `TRK-X` | `SRC-B-0`, `SRC-B-6` | 4 | CONTEXT:1, DESIGN_INPUT:1, GAP:1, PARTIAL:1 | the pin exists (EV-220/EV-505); no retrieval run |

## 材料使用计数

| 材料 | 事件数 | 轨道 |
| --- | ---: | --- |
| `SRC-A-1` | 11 | NONE, R |
| `SRC-A-2` | 12 | NONE, R |
| `SRC-A-3` | 15 | NONE, R |
| `SRC-A-4` | 11 | NONE, R |
| `SRC-B-0` | 5 | NONE |
| `SRC-B-1` | 1 | NONE |
| `SRC-B-2` | 1 | NONE |
| `SRC-B-3` | 1 | NONE |
| `SRC-B-4` | 1 | NONE |
| `SRC-B-5` | 2 | NONE, R |
| `SRC-B-6` | 12 | X |

注：`MANIFEST` 的 1 条限制记录按 provenance 归入 `SRC-B-0`；私有 `events.json` 保留原始 `MANIFEST` 来源标签。

## 无私有实例

| 能力 | 原因 |
| --- | --- |
| `M1-06` | A1 标注为无私有源实例，保持为合成对照缺口 |
| `M1-07` | A1 标注为无私有源实例，保持为合成对照缺口 |
