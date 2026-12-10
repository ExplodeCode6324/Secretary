# 证据登记（A1）

Issue #122 · 阶段 A · A1 · 2026-12-04（修订 1）。公共引用一律用代码托管 + 提交 + 路径，不用本机绝对路径。

## 验证级别

| 级别 | 含义 | A1 实际做了什么 |
| --- | --- | --- |
| `L1` | 从固定提交读取 artifact 并计算 sha256；部分与记录中声明的摘要相互比对 | 对下表 11 个公共 artifact 计算；其中 EV-01、EV-03、EV-15 与记录声明值比对一致 |
| `L1P` | 私有输入材料：manifest 声明哈希与实测逐文件比对 | source-01 / source-02 / manifest / 资料 pin |
| `L2` | 读取 artifact，未独立计算或比对哈希 | EV-09、EV-11…EV-14 |
| `L3` | 原始运行包级复核（逐次运行的原始 bundle 重放或重评） | **A1 未对任何结果执行此级** |

因此下表“能支持什么”一律指**该条件下由记录支持（report-supported）**，不表示 A1 重新运行、重新评分或复核了每一次运行的原始包。任何逐行结果都不是 L3。

## 公共证据

| 编号 | 位置 | SHA-256 | 内容（含大小） | 条件 | 验证级别 | 能支持什么 | 限制 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| EV-01 | `secretary-benchmark@ff194540:evidence/issue122-completion.json` | `2c900be744be13ae1646242b9243c6f908e82a63204d2ec9b30bacb0062017a3` | 767 KB；33 case × 3 重复 = 99 行、93 lineage、2,415 次物理发送；两套 rubric 分列 | SUT `873b66f`；DEP 与 RC98304；DeepSeek 官方 + OpenCode Go；2026-11 | `L1`（与补测声明的 baseline 一致） | Secretary 基线逐行标签、机制字段（维护样本、重启、World 提交、写入计数）、排除项 | 存在五套口径（`V1`…`V5`，见 coverage.json）；暂定字段不用于聚合；C02 无归档验证 trial |
| EV-02 | `secretary-benchmark@ff194540:evidence/issue122-targeted-retest.json` | `b362fe27edc09c4d6b1505219f3d86cefc86293e6a0809436780cf9a46d2a76e` | 9.5 KB；C12b + C16 重复 1 的定向补测，78 次工作请求 | Go 路线；freeze `4f24dd26…` | `L1` | C12b 完整运行见证（effects / obligation PASS） | 单次重复；verify-write 由宿主发出；C16 重复 1 无物理观测 |
| EV-03 | `secretary-benchmark@ff194540:evidence/issue122-targeted-supplement.json` | `fa9333ee77eeb904b6ef778b774cd74ccd6dbebabc2cdf71ffa9bd029088798c` | 7.1 KB；补测前序：C12b UNRUN、C16 阻塞，97 次请求 | freeze `fa647e16…` | `L1`（与补测声明的 parent 一致） | 首次失败与账单保持 | 无 C12b 观测 |
| EV-04 | `secretary-benchmark@ff194540:evidence/issue122-reuse-audit.json` | `c989e30bb66716d30a4de115e7d242e3d596379684cfdf9c6b371db5bcee6bbd` | 2.2 KB；三份历史归档只读核查（11,532 / 25,313 / 5,622 条目） | 2026-11-18 | `L1` | C12a 缺进程退出见证；World 历史包 `restart_observed` 为 0；私有-A 仅完整性 | 只到包结构/哈希层，未重评语义 |
| EV-05 | `secretary-benchmark@ff194540:evidence/issue122-stage-a.json` | `b9b706e6f6c6edbc2d06fb0a2b625de16c9c777569f1e4170d81089156d8cb00` | 42 KB；34 场景、204 预测单元、0 次物理发送 | 离线预测 | `L1` | 容量与时间线的离线前置，可作 B0 输入 | 不证明真实字节、语义缺席或在线容量 |
| EV-06 | `secretary-benchmark@ff194540:evidence/issue122-coverage-fixtures.json` | `c33c2f477b79ad09c5cf991ac808680a6b5f8a67c0343597a27f44328659078e` | 3.0 KB；7 个分支的离线夹具 | `external_sends: 0` | `L1` | 夹具覆盖了若干分支 | 不是模型表现 |
| EV-07 | `secretary-benchmark@ff194540:evidence/issue122-native/pi-hermes-memory-v1.json` | `f0538d78b140deb1dba0ce0d06c50e270d4e90db7b79d0f2c699fbd813383542` | 5.7 KB；pi 0.87.0 + pi-hermes-memory 0.11.0，32,768 上下文 | 2026-11-28；OpenCode Go；目录摘要 `6963b61e…` | `L1` | 六事件三问 3/3、必需事实 4/4、矛盾 0/6、无支持 0/6 | 单条轨迹；fresh-session 边界而非进程重启；后端发布未证 |
| EV-08 | `secretary-benchmark@ff194540:evidence/issue122-native/secretary-parked-world-v1.json` | `c27a5ed7bb60eab9e99fb927c636d1a1bcb60d7d157d32169331b010587787e9` | 7.2 KB；Secretary 65,536，待授权 World 提议保留，同域重开 | 2026-12-02 | `L1` | 六事件三问 3/3、必需事实 4/4；`worldChanged: 0`、`WAIT_AUTH` 1 | 与 pi 相隔约 94 小时；无原生记忆提交 |
| EV-09 | `secretary-benchmark@ff194540:evidence/issue122-native/prokbot-*.json`（5 件） | 未逐一计算 | 1.4–6.7 KB；ProkBot v4–v6 准入与停跑（legacy 运行） | 各自冻结 | `L2` | 0/2 覆盖、停跑原因、原始响应摘要 | 均未进入正式三问；**仅指这批 legacy 运行**，不涵盖 measurement-v1 |
| EV-10 | `secretary-benchmark@ff194540:docs/fix/evidence/issue122-native-results.md` | `4c233d08ce3188a0314182c0681a18ca15d18e6bc43cac6113d5a513cf92a171` | 8.7 KB；原生对照公共说明（旧 pi/Secretary + 新 ProkBot） | — | `L1` | 条件差异与限制的叙述性来源 | 叙述，不替代原始包 |
| EV-11 | `Secretary@656ed62:docs/fix/evidence/issue122-historical-reuse.json` | 见记录（源投影 `7108b291…`，选定报告 `243f59a9…`） | 113 KB；30 行公共投影、168 标签 | #121 历史 | `L2`（投影哈希另在 EV-15 验证） | 54 PASS / 102 UNRESOLVED / 12 FAIL；2 条独立 no-shell 观察 | 全部 `REUSED_REPORT_ONLY`；未复核原始归档 |
| EV-12 | `Secretary@656ed62:docs/fix/evidence/issue122-measurement-results.json` | 未独立计算 | 3.1 KB；measurement-v1 成对运行 `22ce3086…` | benchmark `9f07b69`；SUT `873b66f` | `L2` | **两臂**（prok 与 secretary）各 3/3、必需事实 4/4、裁判资格 16/16；Prok 无支持附加断言 0/5 | 六事件回归；无 C16、无长负载、无排名；原生维护调用未在边界观测到 |
| EV-13 | `Secretary@656ed62:docs/fix/evidence/issue122-local-review/a4-results.json` | 未独立计算 | 5.2 KB；更早成对尝试 | 冻结额度耗尽 | `L2` | 首次失败：额度与校准 | `PAIRED_WITH_INCOMPLETE`，无有效分数 |
| EV-14 | `Secretary@656ed62:docs/fix/evidence/issue122-c16-candidate.json` | 未独立计算 | 2.6 KB；C16 候选 RC98304 三槽 | 2026-11-21 | `L2` | 窗口 98,304、recent 2/0.05、最少 2 次普通提交 | 候选未派发（`CANDIDATE_NOT_DISPATCHED`） |
| EV-15 | `secretary-benchmark@ff194540:evidence/first-pilot-validation.json` | `7108b291735ad164d55fc32ef238f84671b54468457973c151dd623e95f7a062`（与 `f01c3f1` 同值） | 318 KB；#121 公开投影 | — | `L1` | 账本来源绑定 | 公开投影，非原始正文 |

## 私有材料（仅编号；精确路径见私有索引）

| 编号 | 内容范围 | 复核 | 验证级别 | 声明范围 |
| --- | --- | --- | --- | --- |
| SRC-A-1…4 | 四个真实工作场景的整理稿 | manifest 声明哈希与实测逐文件一致 | `L1P` | 整理稿；日内顺序为作者陈述；无原始效果回执 |
| SRC-B-0 | 独立测试设计（两轨、隔离、账本、NOT_TESTED） | 同上 | `L1P` | 方案本身不构成外发授权 |
| SRC-B-1…5 | 五个候选测例 | 同上 | `L1P` | 需构造方核对事件顺序；不可验证时标 NOT_TESTED |
| SRC-B-6 | 只读资料 pin | `sha256(content)` 与 `pin.sha256` 一致 | `L1P` | 不能证明原始用户时序或全部历史 |

## 未取得或未使用的证据

- #121 原始 NAS 归档：未逐条打开（账本保持 `REUSED_REPORT_ONLY`），因此 #121 行没有 `L3`。
- ProkBot v7/v8：仅通过 Core 记录与本轮已核验 main 的说明引用，未取得独立 artifact。
- 历史 C12a 的进程退出见证：审计记录明示缺失，未制造替代。
- 任何一次运行的原始运行时 bundle：A1 未打开，故所有逐行标签均为 report-supported。

精确路径、段落位置、逐文件哈希与访问记录只保存在私有索引，不进入 Git。
