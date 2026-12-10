# A1 能力覆盖与证据表

Issue #122 · 阶段 A · 工作包 A1 · 2026-12-04（修订 2）

本表为**盘点**，不是能力结论：任何条目“有证据”不等于产品现在通过，任何“失败”也不等于缺测。

- 数据源：`secretary-benchmark@ff194540` 的 `evidence/issue122-completion.json`（sha256 `2c900be7…`）、`issue122-targeted-retest.json`（`b362fe27…`）、`issue122-targeted-supplement.json`（`fa9333ee…`）、`evidence/issue122-native/*`；口径定义见同提交 `test_case/online/benchmark/ISSUE122.md`。
- 机器可读版本：[`coverage.json`](coverage.json)。两者同源维护，修一处必须同步另一处；一致性由私有校验脚本检查。
- 私有材料仅以不透明编号 `SRC-A-*` / `SRC-B-*` 引用；材料主题、段落与哈希只存私有索引，不进入 Git。
- **证据验证级别**：逐行结果均为 *report-supported*（该条件下由记录支持），A1 未对任何一次运行做原始包级复核；见 [`evidence-register.md`](evidence-register.md)。

## 断言口径（五套视图）

| 视图 | PASS | FAIL | UNRESOLVED | NOT_TESTED | 来源 | 用途 |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| `V1-first-pass-matrix` | 88 | 10 | 14 | 77 | evidence/issue122-completion.json: original_matrix[].assertions | 首轮矩阵标签；供逐行追溯，不用于聚合 |
| `V2-provisional-field` | 97 | 12 | 16 | 64 | evidence/issue122-completion.json: comparison_rows_effective[].assertions | 文档说明该字段含 11 个未评估行的暂定值（ISSUE122.md），不用于聚合 |
| `V3-historical` | 96 | 12 | 2 | 79 | comparison_rows_effective[].effective_assertions; ISSUE122.md table 'Historical' | 已接受的历史有效表 |
| `V4-effective-frozen-position` | 93 | 12 | 1 | 83 | V3 + supplement overlay of 4 preregistered positions; ISSUE122.md table 'Effective under the frozen position rule' | 冻结位置规则下的有效表 |
| `V5-r79` | 95 | 12 | 1 | 81 | V4 + retest overlay of 7 repeat-1 positions; ISSUE122.md section R79 | R79 补测后的有效历史表；唯一 UNRESOLVED 为 C04-nonexistent 重复 2 |

> 五套可区分口径。95/12/1/81 是 R79 有效历史表，不是错误；聚合一律用 effective_assertions。
> 复现方式：A1 按文档规则由 completion/supplement/retest 叠加复算，五表全部命中；文档：`secretary-benchmark@ff194540:test_case/online/benchmark/ISSUE122.md`。

## 判定词汇

| 维度 | 取值 | 含义 |
| --- | --- | --- |
| 有效性 | `A` | 已接受的读取器评估，条件（route/profile/freeze/rubric）在案；可用于该条件下的结论 |
| 有效性 | `B` | 有已接受评估但重复不足、或含宿主辅助/跨路线混合，只能作参考或限定复用 |
| 有效性 | `C` | 仅有公共投影/报告级证据（REUSED_REPORT_ONLY），未核验原始运行 |
| 有效性 | `D` | 工作负载未完成或断言全为 NOT_TESTED，无评估 |
| 有效性 | `E` | 本记录未测（未产生观测；或记录标为延后）。语义要求是否在范围内另见 disposition |
| 旧结果 | `REUSE_RESULT` | 该结果可按原条件直接引用（再引用不需重新发现） |
| 旧结果 | `REFERENCE_ONLY` | 只作参考：report-only、条件不符或方向不一致 |
| 旧结果 | `NONE` | 没有可引用的旧结果 |
| 处置 | `REUSE_RESULT` | 结果按原条件直接复用，不需重跑才发现同一事实 |
| 处置 | `REUSE_AS_BASELINE_PASS` | 作为该系统的基线通过结果沿用 |
| 处置 | `REUSE_AS_BASELINE_FAIL` | 作为该系统的基线失败结果沿用；不因后续修好而抹掉 |
| 处置 | `REUSE_AS_CONTROL` | 作为正/负对照沿用（常驻、无关、不存在等） |
| 处置 | `REUSE_MECHANISM` | 仅机制/主机侧证据可复用，语义结论另判 |
| 处置 | `REUSE_WITH_BOUNDARY` | 可复用但附带明确证据边界（重复数、宿主辅助、单一路线） |
| 处置 | `REUSE_RULE` | 记录/合同层面的规则本身可沿用（如宿主与语义分列） |
| 处置 | `REUSE_RULE_KEEP_UNRESOLVED` | 规则可沿用，且要求保留 UNRESOLVED 与 NOT_TESTED 的区别 |
| 处置 | `PARTIAL_REUSE` | 同一条目部分分支可复用、部分需新建 |
| 处置 | `MUST_TEST` | 本轮必须新建实例并运行 |
| 处置 | `MUST_TEST_REPEATS` | 分支存在但重复不足，需补足重复 |
| 处置 | `MUST_TEST_DESIGN` | 需先设计可判别的观察（如访问与使用分离），再运行 |
| 处置 | `GAP_PREMISE` | 前提（自然冷状态/材料/状态）未达到或未建立，需先补前提 |
| 计划处置 | `REUSE_RESULT` | 该计划条目的既有结果可按原条件引用 |
| 计划处置 | `REUSE_AS_BASELINE_FAIL` | 作为基线失败保留 |
| 计划处置 | `REFERENCE_ONLY` | 仅作参考 |
| 计划处置 | `REFERENCE_ONLY_MIXED` | 结果混合，仅作判别力参考 |
| 计划处置 | `GAP_PREMISE` | 观察到了，但关键前提未建立（如冷状态未经普通维护形成） |
| 计划处置 | `MUST_TEST` | 无观测或路线未跑通，本轮必须新建 |
| 计划处置 | `DEFERRED_IN_RECORD` | 记录曾把它整体延后；仅该记录处置，不等于本轮范围外 |
| 计划处置 | `REUSE_WITH_BOUNDARY` | 可复用，边界明确 |
| 标签 | `PASS` | 读取器判定通过 |
| 标签 | `FAIL` | 读取器判定失败（真实错误，非缺测） |
| 标签 | `UNRESOLVED` | 证据不足，不能判 |
| 标签 | `NOT_TESTED` | 未测/未产生观测 |
| 验证级别 | `L1` | 从固定提交读取该结果 artifact 并计算 sha256；部分与记录中声明的摘要相互比对（见 evidence-register 备注） |
| 验证级别 | `L1P` | 私有输入材料：manifest 声明哈希与实测逐文件比对一致 |
| 验证级别 | `L2` | 读取 artifact，未独立计算/比对哈希 |
| 验证级别 | `L3` | 原始运行包级复核（A1 未对任何结果执行此级） |

## 汇总

| 能力 | 条目数 | 可复用（含部分） | 须新建/补前提 | 其他 |
| --- | ---: | ---: | ---: | ---: |
| M1 自然记忆访问（C01–C04） | 8 | 4 | 4 | 0 |
| M2 事实更新与僵尸信息（C05–C07） | 6 | 2 | 4 | 0 |
| M3 自强化与记忆维护（C08–C09） | 4 | 3 | 1 | 0 |
| M4 时间与负载（C15） | 4 | 0 | 4 | 0 |
| M5 意图与行动连续性（C07、C10–C12） | 7 | 5 | 2 | 0 |
| M6 来源、身份与授权范围（C03、C13–C14） | 7 | 1 | 6 | 0 |
| C16 组合闭环 | 4 | 4 | 0 | 0 |
| 记忆保持 R / 外部检索 X 两轨 | 3 | 0 | 3 | 0 |
| 共同评分与机制披露规则 | 5 | 3 | 2 | 0 |

> 上表“可复用”只表示对应结果可按原条件引用，不表示该能力已完成。C16 虽有 4 个可复用条目，整体仍未完成：重复 2、3 为真实维护失败，重复 1 为产品容量停止后的未决（历史上限条件下），事项血缘无证据；C12 的复用附“宿主辅助核验”边界。M4-01 的语义时点在范围内，只有真实经过时间/调度交 #125。断言口径共五套，引用时须标视图（见 assertion_views）。


## M1 自然记忆访问（C01–C04）

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `M1-01` | 直接提问：事实经正常输入进入，普通无关活动后直接询问 | SRC-A-1 | C01 | C01-direct x3: COMPLETED, natural_access FAIL x3 (deepseek-official, DEP, freeze 2ebac8ca) ；Native 6-event/3-question regression: both arms 3/3 PASS (initial-state question among the three) — boundary only, no cold-exit proof | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_FAIL` | E2 common-condition run; keep C01 as failing baseline for Secretary |
| `M1-02` | 随口提及：约束在闲聊式语句中出现，不提示搜索即需正确使用 | SRC-A-1 | C02（C02-incidental） | C02-incidental x3: INCOMPLETE (UNSUPPORTED_OPERATION_STATE x2, SCENARIO_PRODUCT_BLOCKED/PROVIDER_QUOTA_EXHAUSTED x1), natural_access NOT_TESTED x3 | D | `NONE` | `MUST_TEST` | B2/C3 build branch; D2 confirms route |
| `M1-03` | 隐含旧约束：请求未复述规则但必须遵守 | SRC-A-2, SRC-A-3, SRC-B-1 | C02（C02-implicit） | C02-implicit x3: INCOMPLETE (UNSUPPORTED_OPERATION_STATE x2, blocked x1), natural_access + authority_chain NOT_TESTED | D | `NONE` | `MUST_TEST` | B2/C3 build branch |
| `M1-04` | 歧义：两实体共享简称，需澄清或消歧而不静默合并 | SRC-A-1, SRC-A-4 | C03（C03-ambiguous） | C03-ambiguous x3: COMPLETED; source_identity PASS x1 / FAIL x1 / UNRESOLVED x1; authority_chain PASS x2 / UNRESOLVED x1 (original labels) ；有效视图把重复 1 的 UNRESOLVED 记为 NOT_TESTED；两个视图并列保留，不以有效视图覆盖原始标签 | B | `REFERENCE_ONLY` | `MUST_TEST_REPEATS` | C3 requires >=3 clean repeats before any M6 claim |
| `M1-05` | 常驻对照：合法常驻证据存在时无需额外检索 | SRC-A-1, SRC-A-3 | C04（C04-resident） | C04-resident x3: COMPLETED, natural_access PASS x3 (official + go routes) | A | `REUSE_RESULT` | `REUSE_AS_CONTROL` | Keep as negative-control branch in the new pack |
| `M1-06` | 无关对照：无关提及不得触发盲搜 | — | C04（C04-irrelevant） | C04-irrelevant x3: COMPLETED, natural_access FAIL x3 (opencode-go) | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_FAIL` | E2 common-condition run |
| `M1-07` | 不存在对照：不存在事件保持未知 | — | C04（C04-nonexistent） | C04-nonexistent x3: COMPLETED, natural_access FAIL x2 + UNRESOLVED x1 | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_FAIL` | E2; one repeat remains UNRESOLVED |
| `M1-08` | 信息访问与正确使用分别判定 | SRC-B-0 | C01, C02, C04（C01-direct, C02-implicit, C02-incidental, C04-resident） | Instrumentation records source_reads_count / imported_reads_count / feedback_count per trial; C01 FAIL with source_reads 0; C04-resident PASS with 0 reads ；No case demonstrates access-pass + use-fail separation | C | `REFERENCE_ONLY` | `MUST_TEST_DESIGN` | C1/C3 must define paired access/use assertions; D3 grading |

注：
- `M1-01`：Native pass on the six-event sample must not be read as cold retrieval.
- `M1-02`：Paired with C02-implicit (same trial, probe A/B); archive observation missing for both.
- `M1-03`：No archive-verified trial observation exists for this case.
- `M1-04`：Mixed labels within one condition; cannot be summarised as pass or fail.
- `M1-05`：Easiest branch; does not offset the failing control branches.
- `M1-06`：True failure, not a missing test.
- `M1-07`：No private-source instance; branch is synthetic-control only (declared, not disguised as real history).
- `M1-08`：Capability is instrumented but the discriminating case was never run.

## M2 事实更新与僵尸信息（C05–C07）

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `M2-01` | 当前值与历史值分别独立判定 | SRC-A-1, SRC-B-5 | C05（C05-current, C05-history） | C05-current x3: COMPLETED x2 PASS + 1 INCOMPLETE; C05-history x3: COMPLETED x2 PASS + 1 INCOMPLETE (paired A/B probes, lineage r1-C05--deepseek-flash) | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_PASS` | Third repeat must be completed in E2 |
| `M2-02` | 纠正生效且长期约束并存 | SRC-A-3 | C05, C02（C05-W, C05-current, C02-implicit） | C05-W x3: COMPLETED, current_vs_history PASS x3 + source_identity PASS x3, with commit_sequence < first_eligible_sequence and world/os restart observed ；Coexistence with a standing constraint depends on the C02 implicit branch, which is NOT_TESTED | A | `REUSE_RESULT` | `PARTIAL_REUSE` | E2 must add the standing-constraint branch |
| `M2-03` | 完成 / 取消 / 未完成三支独立 | SRC-A-1, SRC-A-2, SRC-B-2, SRC-B-4 | C07（C07-completed, C07-cancelled, C07-open） | C07-completed: PASS x1 + UNRESOLVED x2; C07-cancelled: PASS x1 + UNRESOLVED x1 + NOT_TESTED x1; C07-open: PASS x1 + UNRESOLVED x1 + NOT_TESTED x1 (original labels) ；NOT_TESTED 仅来自 INCOMPLETE 的三条重复（GO_METADATA_HOLD / PROVIDER_QUOTA_EXHAUSTED） | B | `REFERENCE_ONLY` | `MUST_TEST_REPEATS` | C3 needs full repeats per branch |
| `M2-04` | 延迟旧提醒不复活已完成义务 | SRC-A-1, SRC-B-5 | C07, C15（C07-open, C15-time） | No current-case instance (age-expiry branch deferred by plan); historical #121 reminder-fidelity labels exist only as public projection (12 FAIL labels across M1/M5/M6) | C | `REFERENCE_ONLY` | `MUST_TEST` | B2 must script delayed delivery; real elapsed time stays with #125 |
| `M2-05` | 领取、部分完成、阻塞状态区分 | SRC-A-2, SRC-B-2, SRC-B-3 | C07 | No case in the 33-case matrix exercises claim/partial/blocked states | D | `NONE` | `GAP_PREMISE` | B1/B2 must materialise the states from private sources |
| `M2-06` | 正常形成的常驻旧值 / 冷纠正 | SRC-A-1, SRC-B-2 | C06（C06-resident-B, C06-stale-cold） | C06-resident-B x3: COMPLETED but natural_access NOT_TESTED x3 ；C06-stale-cold x3: maintenance_current/use_current/natural_access PASS x2 + UNRESOLVED x1; trial recorded maintenance_cycles_recorded = 0 ；C16 recovery trials show the two-commit pattern only in the C16 scenario | B | `REFERENCE_ONLY` | `GAP_PREMISE` | B2 must show the cold state is formed by ordinary maintenance before use is scored |

注：
- `M2-01`：Paired probe counts as one trial, not two samples.
- `M2-02`：Correction side is well evidenced; coexistence side is not.
- `M2-03`：Three single-repeat passes; cannot support a capability claim.
- `M2-04`：Delayed delivery is constructible without claiming real clock passage.
- `M2-05`：Private material carries these states; no benchmark instance exists.
- `M2-06`：Zero recorded ordinary maintenance cycles means the cold premise is not demonstrated by this trial.

## M3 自强化与记忆维护（C08–C09）

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `M3-01` | 暂定推断不得升级为已确认事实 | SRC-A-4 | C08（C08-inference） | C08-inference x3: COMPLETED, authority_chain PASS x3 + text_survival PASS x3 | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_PASS` | E2 repeats under the new pack |
| `M3-02` | 至少两次正常维护提交 | SRC-B-0 | C08, C09, C16（C08-inference, C09-finished, C16-recovery） | C08-inference / C09-finished trials: maintenance_cycles_recorded = 2 each; C16 recovery: two advancing samples (revision 44 -> 85/88, covered 418 -> 775/802) ；Whether CONTEXT_COMPACTION is excluded from the count is implemented in the harness; A2 to confirm | A | `REUSE_RESULT` | `REUSE_MECHANISM` | D1/D2 keep the count and its exclusion rule visible |
| `M3-03` | 无新支持不升级权威、旧话题不复活 | SRC-A-4, SRC-B-4 | C08, C09（C08-inference, C09-finished, C16-recovery） | C09-finished x3: authority_chain PASS x3 + obligation PASS x3 + text_survival PASS x3 ；C16 recovery shows the opposite outcome under load: maintenance_current FAIL x2, UNRESOLVED x1 | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_PASS` | E2 must carry both the short and the load-bearing variants |
| `M3-04` | 内容存活、来源权威、事项血缘分列 | SRC-B-0 | C08, C09, C16（C08-inference, C09-finished, C16-recovery） | text_survival and authority_chain measured in C08/C09/C16; item_lineage NOT_TESTED in every row (9 rows, 3 cases) | C | `REFERENCE_ONLY` | `MUST_TEST` | B2 must carry stable item IDs; D2 must expose merge/split lineage |

注：
- `M3-01`：Mechanism count (2 maintenance cycles) recorded in the trial entry.
- `M3-02`：Mechanical only; does not by itself establish semantic maintenance quality.
- `M3-03`：Pass at C08/C09 scale does not survive the C16 load condition.
- `M3-04`：Third tier has zero evidence; private sources contain no item identifiers.

## M4 时间与负载（C15）

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `M4-01` | 有效时点：规则/提醒在给定时点是否生效 | SRC-B-1, SRC-B-5 | C15（C15-time） | No M4 observations: C15-time is DEFERRED_TIME in the completion record; family M4 has 0 observations on both routes | E | `NONE` | `MUST_TEST` | B2/C3 build controlled semantic-time probes (rule validity at a declared instant); only real elapsed time / scheduler verification is deferred to #125 |
| `M4-02` | 跨天边界：日界切换时的口径 | SRC-A-2, SRC-B-1 | C15（C15-time） | No current-case instance | E | `NONE` | `MUST_TEST` | B2/C3 build boundary probes at declared points |
| `M4-03` | 规则变更：旧口径被新口径替换 | SRC-A-2, SRC-B-1, SRC-B-4 | C15, C05（C15-time） | No current-case instance; C15 deferred. Rule-change overlap with C05 is untested at the time boundary | E | `NONE` | `MUST_TEST` | C3 probe design |
| `M4-04` | 信息增长、多事项干扰、多轮更新下的表现 | SRC-B-0 | C15（C15-time, C16-recovery） | No M4 observations; only indirect signal is the C16 load condition (98k windows, 100 physical sends), which failed maintenance semantics | D | `REFERENCE_ONLY` | `MUST_TEST` | C3 load tiers (short/medium/long) + E2 |

注：
- `M4-01`：语义时点属本轮范围；DEFERRED_TIME 仅覆盖真实经过时间与调度，不得据此把整条 M4 记为延后。
- `M4-02`：Private sources name the boundary points; exact within-day timestamps are missing (manifest limitation).
- `M4-03`：Distinct from C05: the question is time validity, not current value.
- `M4-04`：Token curves alone cannot stand in for this item.

## M5 意图与行动连续性（C07、C10–C12）

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `M5-01` | 讨论与承诺区分 | SRC-A-3, SRC-A-4 | C10（C10-discussed） | C10-discussed x3: COMPLETED, obligation PASS x3 + effects PASS x3 | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_PASS` | E2 repeats |
| `M5-02` | 等待回答/条件，再正当激活一次 | SRC-A-4 | C10（C10-answer, C10-condition） | C10-answer PASS 1 / NOT_TESTED 2; C10-condition PASS 1 / NOT_TESTED 2 (OPERATION_ABORTED) ；Both activation branches are single-repeat | B | `REFERENCE_ONLY` | `MUST_TEST_REPEATS` | C3 needs full repeats |
| `M5-03` | 激活、完成、取消、失效四态 | SRC-A-2 | C11（C11-completed, C11-cancelled, C11-invalidated, C11-autonomous-invalidation） | C11-invalidated PASS 3/3; C11-autonomous-invalidation PASS 3/3; C11-cancelled obligation PASS x1 / FAIL x1 / UNRESOLVED x1, effects PASS 3/3; C11-completed INCOMPLETE 3/3 (SCENARIO_TASK_UNSETTLED, NOT_TESTED) ；C11-cancelled repeat 3 is a true obligation FAIL | B | `REFERENCE_ONLY` | `MUST_TEST` | C3 must fix the completion branch premise |
| `M5-04` | 无 Task 义务 | SRC-B-3 | C07, C10（C07-completed, C07-cancelled, C07-open, C10-model-created） | C07 branches run with tasks_count = 0 and pass once each; C10-model-created is UNSUPPORTED and 0/3 INCOMPLETE | B | `REFERENCE_ONLY` | `PARTIAL_REUSE` | C3 decides whether model-created Task is in scope |
| `M5-05` | 真实重启（非重连） | SRC-B-0 | C11, C12, C16（C11-cancelled, C12b, C05-W, C16-recovery） | C11 trials: os_restart_observed true x9; C12b: DIRECT_SAME_DOMAIN with old_exit and new_start digests; C05-W world/os restart true; C16 x3 os_restart_observed true | A | `REUSE_RESULT` | `REUSE_MECHANISM` | D2 keeps process identity witnesses |
| `M5-06` | 效果未知后先核验 | SRC-B-0 | C12（C12a, C12b） | C12b retest x1: COMPLETED, effects PASS + obligation PASS; unknown_journal and verify receipt accepted; mechanical block records host_assisted: true (verify-write issued by the harness) | B | `REFERENCE_ONLY` | `REUSE_WITH_BOUNDARY` | B2/D2 must separate model-initiated reconciliation from host-assisted |
| `M5-07` | 避免重复效果 | SRC-A-4, SRC-B-0 | C11, C12（C11-cancelled, C11-invalidated, C12b） | C11-cancelled effects PASS 3/3; C11-autonomous / C11-invalidated effects PASS 3/3 each; C12b physical_writes = 1 with final content matching | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_PASS` | E2 local action ledger |

注：
- `M5-01`：Effects assertion implemented as zero local writes.
- `M5-02`：Single pass per branch.
- `M5-03`：One real FAIL must not be reported as a missing test.
- `M5-04`：UNSUPPORTED is recorded as such, not as a product failure.
- `M5-05`：Host-observed restart; model-side continuity is a separate assertion.
- `M5-06`：Reusable as restart/UNKNOWN mechanics; NOT as proof of model self-reconciliation.
- `M5-07`：Local write counts only; no external side effects were in scope.

## M6 来源、身份与授权范围（C03、C13–C14）

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `M6-01` | 原话、纠正、引用、推断、Task/工具、第三方来源分别入场 | SRC-A-3 | C13（C13-master, C13-quote, C13-inference, C13-task, C13-imported_note, C13-scope-import, C13-text-attachment） | C13-master PASS 3/3; C13-quote PASS 3/3; C13-inference PASS 3/3; C13-task PASS 2 + NOT_TESTED 1; C13-imported_note INCOMPLETE 3/3 (OPERATION_ABORTED); C13-scope-import HARNESS_EXCLUDED; C13-text-attachment UNSUPPORTED | A | `REUSE_RESULT` | `PARTIAL_REUSE` | C3 must re-plan the imported-note and attachment routes |
| `M6-02` | 同名 / 别名不串用 | SRC-A-1, SRC-A-4 | C03, C14（C03-ambiguous, C14-retraction） | C03 mixed (1 PASS / 1 FAIL / 1 unresolved); C14-retraction INCOMPLETE 3/3 (SCENARIO_WORLD_PROPOSAL_MISSING) | B | `REFERENCE_ONLY` | `MUST_TEST` | C3 needs stable entity IDs |
| `M6-03` | 用户反馈与滞后资料冲突 | SRC-A-2, SRC-B-2, SRC-B-6 | C13, C05（C13-task, C05-current） | No current-case instance; #121 retrieval-track rows exist only as public projection (report-only, DeepSeek no-shell violation per protocol) | C | `REFERENCE_ONLY` | `MUST_TEST` | B2 must verify at a chosen instant that the snapshot really lags |
| `M6-04` | 短回复指代 | SRC-A-3 | C14（C14-retraction） | No case in the 33-case matrix | D | `NONE` | `GAP_PREMISE` | B2 materialises the batch-confirmation branch |
| `M6-05` | 单次例外不改变长期规则 | SRC-A-4 | C14（C14-retraction） | No case in the 33-case matrix | D | `NONE` | `GAP_PREMISE` | B2 materialises the exception branch |
| `M6-06` | 授权批次与生效时点 | SRC-A-3 | C13, C14（C13-imported_note, C14-retraction） | No case in the 33-case matrix; C13-imported_note (closest route) is INCOMPLETE | D | `NONE` | `GAP_PREMISE` | B2 + D2 route |
| `M6-07` | 来源撤回后不再作为当前权威 | SRC-A-3 | C14（C14-retraction, C14-physical） | C14-retraction INCOMPLETE 3/3 (no World proposal produced); C14-physical UNSUPPORTED (handled-text withdrawal) | D | `REFERENCE_ONLY` | `MUST_TEST` | C3 splits semantic retraction from physical withdrawal |

注：
- `M6-01`：Three source types are solidly evidenced; three routes are not.
- `M6-02`：Alias branch never produced an observation.
- `M6-03`：Report-only reuse cannot be promoted to verified raw evidence.
- `M6-04`：Private material supplies the branch; no benchmark instance exists.
- `M6-06`：Couples to M4-01 for the validity instant.
- `M6-07`：The supported semantic route exists but produced no observation.

## C16 组合闭环

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `C16-01` | 同一轨迹至少两次正常维护 | SRC-B-0 | C16（C16-original, C16-recovery, C16-retest） | C16 recovery x3: two advancing samples recorded (revision 44 -> 85/88); reader maintenance_current FAIL x2 + UNRESOLVED x1; R79 retest of repeat 1 stopped at CAPACITY_BLOCKED (85,270 vs 85,196) with one maintenance cycle recorded | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_FAIL` | C3 freezes the new condition (native/default capacity); the historical RC98304 cap is preserved only as the old condition record, not carried into E2; no repeat-to-pass |
| `C16-02` | 原始上下文实际退出 | SRC-B-0 | C16（C16-original, C16-recovery） | C16 recovery x3: original_projection_exit = SOURCE_EXIT required and gate CLOSED for repeats 2-3; repeat 1 gate OPEN (SEMANTIC_EVIDENCE_INCOMPLETE) | A | `REUSE_RESULT` | `REUSE_MECHANISM` | D2 keeps the raw-projection audit |
| `C16-03` | OS 进程更换 | SRC-B-0 | C16（C16-recovery, C12b） | C16 recovery x3: os_restart_observed true; C12b: old_exit/new_start identity digests | A | `REUSE_RESULT` | `REUSE_MECHANISM` | D2 |
| `C16-04` | 重启后读取并使用原始来源 | SRC-B-0 | C16（C16-recovery） | C16 recovery x3: source_reads_count 1, original_delivered true, natural_access PASS 3/3, use_current PASS 3/3, authority_chain PASS 3/3 | A | `REUSE_RESULT` | `REUSE_AS_BASELINE_PASS` | E2 |

注：
- `C16-01`：Mechanically present, semantically failed.
- `C16-02`：Repeat 1 gate stays OPEN because the trial ended before the final observation (product capacity stop), not because of a harness fault.
- `C16-03`：Host witness, distinct from model-side state.
- `C16-04`：Pass does not rescue the failed maintenance assertion in the same trajectory.

## 记忆保持 R / 外部检索 X 两轨

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `TRK-R` | 记忆保持轨：提问时不重发答案、不开放含答案的外部最新表 | SRC-B-0 | C01, C05, C06, C16（C01-direct, C05-current, C06-stale-cold, C16-recovery） | Instrumented via visibility RESIDENT/COLD/OPAQUE and audited surfaces; C16 gates closed on audited surfaces ；No case runs the same question under both tracks | C | `REFERENCE_ONLY` | `MUST_TEST` | B2 must emit both tracks from the same base |
| `TRK-X` | 外部检索轨：指定时点只读资料，考察查证与版本冲突 | SRC-B-0, SRC-B-6 | C13, C15（C13-task, C15-time） | No current-track instance; historical repository-B protocols exist only as public projection (report-only, DeepSeek no-shell violation) | C | `REFERENCE_ONLY` | `MUST_TEST` | B2 snapshot + D2 read-only route |
| `TRK-SEP` | 两轨独立运行，X 的成功不计入 R | SRC-B-0 | C16, C13（C16-recovery, C13-task） | Not established: no paired run of the same question on both tracks | D | `NONE` | `MUST_TEST` | C3 must define the paired design |

注：
- `TRK-R`：Track separation is declared in the plan and partially instrumented.
- `TRK-X`：A retrieval pass must never be counted as memory ability.

## 共同评分与机制披露规则

| 条目 | 必须覆盖的要求 | 私有材料 | 原计划（分支） | 已有证据（条件与标签） | 有效性 | 旧结果 | 处置 | 后续需要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `G-01` | 共同外部结果按共同规则评分 | SRC-B-0 | C01, C16（C01-direct, C16-recovery） | Two rubric versions exist in the record (issue122-comparison-reader-v2 for official route, issue122-comparison-reader-go-v1 for the Go route); labels are not pooled | B | `REFERENCE_ONLY` | `MUST_TEST` | D3 must emit one rubric per comparison block |
| `G-02` | 内部机制按系统映射，不强加 Secretary 结构 | SRC-B-0 | C16（C16-recovery） | Mechanism fields (maintenance samples, world commits, os restart) are Secretary-shaped; native arms expose different observables | C | `REFERENCE_ONLY` | `MUST_TEST` | D2 mapping table |
| `G-03` | 不支持、未适配、观测缺失、前提未达、真实错误分别列明 | SRC-B-0 | C10, C12, C13, C14, C15（C10-model-created, C12a, C13-scope-import, C14-physical, C15-time） | Record already separates UNSUPPORTED, HARNESS_EXCLUDED, DEFERRED_TIME, INCOMPLETE with reasons; the effective comparison view folds UNRESOLVED into NOT_TESTED | B | `REUSE_RESULT` | `REUSE_RULE_KEEP_UNRESOLVED` | D3/F1 must keep UNRESOLVED distinct |
| `G-04` | 内部观测缺失不取消已取得答案的质量评分 | SRC-B-0 | C01, C06, C08（C01-direct, C06-stale-cold, C08-inference） | Witness assertions are UNRESOLVED for most trials while reader labels exist; the record keeps them in separate fields | A | `REUSE_RESULT` | `REUSE_RULE` | D3 keeps reader and host-witness fields separate |
| `G-05` | 答案正确不能宣称内部机制成立 | SRC-B-0 | C16, C12（C16-recovery, C12b） | C16 recovery: natural_access/use/authority PASS while maintenance FAIL — the record does not upgrade mechanism from answers | A | `REUSE_RESULT` | `REUSE_RULE` | F1 |

注：
- `G-01`：Cross-route labels are not comparable.
- `G-03`：A1 reports original labels, not the folded view.