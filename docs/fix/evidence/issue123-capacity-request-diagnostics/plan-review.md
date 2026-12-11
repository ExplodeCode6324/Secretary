# Issue #123 计划复核记录

## R1 复核（2026-12-11）

- **复核者**：本机 Claude Code CLI（独立复核，未参与本轮调度、方案编写或编码；未修改任何仓库文件）
- **复核范围**：`run/issue123-core`（分支 `codex/issue123-capacity-request-diagnostics`，基线 `origin/main` `12fd2d60f7e4814d84567d9e05c71111627b8711`）；审查 `docs/fix/fix_20261211_issue123_capacity_request_diagnostics.{md,en.md}` 与 `master-authorization.md`，并逐行核对 `AGENTS.md`、`workflows/{development,review}.md`、`budget.ts`、`transport.ts`、`main-loop.ts`、`main-system.ts`、`context-projection.ts`、`settings.ts`、`settings-memory.ts`、`summary.ts`、`memory-summary.ts`、`memory-extraction.ts`、`main-tools.ts`、`input-projection.ts`、`executor-tools.ts`、`execution-runner.ts`、`memory.ts`、`world-recall.ts`、`scopes.ts`、`store.ts`、`api-v1.ts`、`application-service.ts`、`sync-service.ts`、`task-sandbox.ts`、`contracts.schema.json`、`generate-api.mjs`、`pi-ai` v0.87.0、`test-issue146-live.ts`、`scripts/agile-diagnostics/{reports,snapshot-reader}.mjs` 与 `.github/workflows/verify.yml`。
- **结论**：`CHANGES_REQUIRED`（8 项阻塞项 B1–B8 + 13 项非阻塞建议 N1–N13）。

### R1 阻塞项与 R2 修订处置

| 编号 | 复核发现 | R2 修订处置 |
| --- | --- | --- |
| B1 | WP A 遗漏多处预算调用方（`context-projection.ts`、`context-assembly.ts`、`input-projection.ts`、`main-tools.ts:774`、`settings.ts`、`summary.ts`），且摘要实际模型调用在 `summary.ts:277` 而非 `memory-summary.ts` | 采纳：在 §1.1、§1.2 与 §3 WP A 补全全部调用方文件清单，更正摘要模型调用归属 `summary.ts:277`，显式写明 `MAIN→main` / `TASK→task` / `summary.ts:277→summary` / `memory-extraction.ts:53→extraction` 角色映射并同步更新互斥说明。 |
| B2 | §4.2 漏写 `settings.ts:54-134` `runtimeHash` 升级副作用（改动 `budgetConfig()` 或 `BASE_SYSTEM` 会在旧持久域启动时校验 Main `IDLE`/无未完成应用，并自动排队一次全量记忆重算） | 采纳：在 §4.2 详述 `runtimeHash` 变更原因（WP A/B）、两大升级前提（`SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN`、`SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME`）、预期重算调用成本及操作员升级/回退步骤；在 WP A/B 增加 pre-#123 升级测试（遵循 `issue93/summary-upgrade.test.ts` 模式）。 |
| B3 | WP B 未定义移出 `system` 后动态轮次块的持久化、崩溃恢复、旧快照兼容、跨轮次保留及防伪合同 | 采纳：在 §1.2 WP B 与 §3 完整定义合同：在 `MainPromptSnapshot` 新增可选 `turn_context_message` / `turn_context_hash`（纳入 WP B 文件清单与 §4.2 单向回放说明），claim 同帧冻结并在 `savedForLoop=false/true` 双路径做哈希校验；兼容 pre-#123 无该字段旧快照；同轮内凭宿主对象标记 `secretary_turn_context` 固定位置，跨轮由 `projectContext` 仅剥离经校验的宿主标记块；伪造 `<host-turn-context>` 文本无对象标记一律按不可信用户输入处理并配专项测试。 |
| B4 | 移除工作记忆正文 `revision` 会破坏 `isOwnedHeader`（`context-projection.ts:262-278`），且 `settings-memory.ts:424-430` 无 marker；时间戳实取 `memory_updated_at ?? updated_at` | 采纳：升级 `secretary_memory_header` 至 `version: 2`（校验 `content_sha256 === hash(text)`，宿主 `revision` 留在 marker），保留对 `version: 1` 旧头部与 `applyCrop` 映射的兼容；对齐 `settings-memory.ts`/`context-assembly.ts`/`context.ts`；修正时间戳表述并补 v1→v2 兼容测试。 |
| B5 | WP A 依赖 WP B 才交付的块 hash；且对非严格前缀请求按前次总数减去估算移除部分会产生危险低估 | 采纳：将请求前缀指纹原语（`request-fingerprint.ts`）前置到 WP A，WP B 在其上扩展语义块证据；明确规定仅在**严格哈希前缀（append-only）**时复用前次观测 `prompt_tokens`，严禁减法估算，任何删改重排/压缩/Settings/切换/恢复均回退校准保守估算器，并如实注明其主要在同轮工具循环内生效。 |
| B6 | 忽略既有离线只读诊断工具 `scripts/agile-diagnostics/{snapshot-reader,reports}.mjs` 及其 macOS CI 回归套件 | 采纳：在 §1.1 登记该工具，确立 Core HTTP `/api/v1/diagnostics/*` 为在线权威合同、`scripts/agile-diagnostics/` 保持离线快照定位并同步 `request_budget`/`model.payload`/术语口径，将 `test_case/offline/agile-diagnostics{,-ci}` 纳入 WP A/B/C 回归清单。 |
| B7 | `test-issue146-live.ts:21-72` 存在环境 `*_API_KEY` 静默回退，工作树缺少 `node_modules/` 与 `.local/`，凭据与数据目录隔离非 fail-closed | 采纳：规定实施前在 `run/issue123-core` 运行 `npm ci`；WP0 与 `test-issue123-live.ts` 均在清洗环境（`env -i`）+ fail-closed 前置校验（`0600` 文件、`0700` 目录、无环境 key/agile 变量、独立 `mktemp` 数据目录）下运行并留存脱敏校验回执；新增 `test-issue123-live.ts` 彻底去除环境 key 回退；共享文档不写机器私有绝对路径。 |
| B8 | `GET /api/v1/diagnostics/calls/:id/evidence` 暴露完整原始请求正文（含系统提示词、World、消息与图片）既非议题要求又无完整脱敏/上限合同，且 Core 仅单一本机 owner token 无“授权观察者”分层 | 采纳：删除 `GET /api/v1/diagnostics/calls/:id/evidence` 路由，仅通过 `calls` / `calls/:id` 暴露 `ObjectRef` 元数据、语义块 hash 与来源退出关联；统一修正全文鉴权表述为“既有单一本机 owner 回环 Bearer token”。 |

### R1 非阻塞建议与采纳情况（N1–N13）

1. **N1（WP C ∥ WP D 安全条件与 sync 失效）**：采纳；明确 WP C 禁改 `store.ts`、合并顺序为先 WP D 后 WP C 并在合并 HEAD 复跑 WP C 只读与无全扫测试；`sync-service.ts` 覆盖 `Context`、`ModelCall` 与 `model.payload` 事件失效。
2. **N2（WP D 惰性索引与 `main-tools.ts:104`）**：采纳；优先扩展 `indexFields.Input`、复用 `indexFields.Context: ["loop_id"]` 与惰性水位增量索引以避免增加启动重放 CAS 读，补充 `main-tools.ts:104`，更正 `main-loop.ts:341` 为 `recoverTools` 恢复路径。
3. **N3（回退估算器定义与验证语料）**：采纳；WP A 明确按字符类别（ASCII/CJK/Emoji/JSON）定义保守上界估算器并配确定性验证语料，保留 provider 超限错误分类。
4. **N4（保留 `transport.ts:86` `MODEL_CALL_LIMIT`）**：采纳；明确其为防死循环守卫而非准入上限，予以保留。
5. **N5（macOS CI 列表）**：采纳；WP E 将 `test_case/offline/issue123/*.test.ts` 纳入 `.github/workflows/verify.yml:97`。
6. **N6（生成产物、Swift 示例与 `docs/data-model.md`）**：采纳；WP C 纳入 `docs/api/v1/{operations,openapi,examples}.json`、`decode-examples.swift` 及 Mac 解码回归；WP E 纳入 `docs/data-model.md`（及受影响的 `docs/state-machines.md`）。
7. **N7（角色覆盖显式确认）**：采纳；在 §1.4 第 1 项请 Master 显式确认对 `AGENTS.md` 硬性注册 Codex 调度的本轮覆盖。
8. **N8（修正 TUI 测试套件名）**：采纳；改为 `tui-visual/*` 与 `issue93/tui.test.ts`。
9. **N9（WP D 派发 Hermes 守卫）**：采纳；要求调度合并前独立审计 `store.ts` diff 并复跑提交失败不污染与重启重建等价测试，受阻可升级 Codex `gpt-6.2-astra`。
10. **N10（Usage 畸形交叉校验）**：采纳；WP A 将 `cacheRead + cacheWrite > promptTokens` 及 `totalTokens` 矛盾判为畸形并回退。
11. **N11（B1 证据持久化合同）**：采纳；明确 `model.payload` 事件扩展字段（`evidence_version: 1`、`blocks[]`、`earliest_changed_block`、`previous_call_id`）及使用 `store.events("model.payload")` 逆序查找。
12. **N12（聚焦 online 硬性停止线）**：采纳；`test-issue123-live.ts` 设每场景 `SECRETARY_ONLINE_ATTEMPT_BUDGET` 与总调用 ≤ 25 停止规则。
13. **N13（`<derived-world-profile>` 位置说明）**：采纳；明确其与确定性 `Available scopes` 作为稳定资料保留在 `system` 内。

---

## R2 复核（2026-12-11）

- **复核者**：本机 Claude Code CLI（独立复核，未修改任何仓库文件）
- **查阅范围**：完整审阅修订后的中英文计划、`plan-review.md`、`master-authorization.md`，并对照 `12fd2d60` 源码逐行核查 `main-loop.ts`、`context-projection.ts`、`context.ts`、`settings-memory.ts`、`memory-summary.ts`、`memory-maintenance.ts`、`input-origin.ts`、`attachment-form.ts`、`sync-service.ts`、`store.ts`、`settings.ts`、`instructions.ts`、`contracts.schema.json`、`scripts/agile-diagnostics/{reports,snapshot-reader}.mjs`。
- **结论**：`CHANGES_REQUIRED`（R1 全部 8 项阻塞项 B1–B8 均验证 **`PASS`**，N1–N13 处置基本一致；新发现 1 项阻塞项 NB1 + 2 项非阻塞建议 NN1–NN2）。

### R2 新增发现与 R3 修订处置

| 编号 | 复核发现 | R3 修订处置 |
| --- | --- | --- |
| NB1（阻塞） | 移出 `system` 的 `<host-turn-context>` 若使用 user 角色写入 `raw_context`，`settings-memory.ts`（`settingsSource` / `extraction_messages`）、`input-origin.ts`（`isHostNoticeMessage`）、`attachment-form.ts`（`summaryMessage`）、`memory-summary.ts`、`memory-extraction.ts` 与 `crop`/`applyCrop` 会直接读取 `raw_context` 而不经 `projectContext`，导致召回的 World 事实与故障提示泄漏进记忆作为 Master 发言 | 采纳：在 §1.2 WP B B2 第 5 点与 §3 WP B 验收表明确统一验真函数 `isVerifiedTurnContextMessage(store, value)`（校验 `MainPromptSnapshot(loop_id)`、`session_id` 与 `content_sha256`），并强制全链路原始上下文/记忆消费方（`input-origin.ts`、`attachment-form.ts` `summaryMessage`、`settings-memory.ts` `settingsSource`/`extraction_messages`、`memory-summary.ts`、`memory-extraction.ts`、`input-projection.ts`、`context-projection.ts`、`memory-maintenance.ts`）排除已验真载体，且 crop 永不拆分/丢弃活动轮次固定载体；补全 WP B 文件清单与 WP B/D 互斥说明；新增回归测试断言含 `<world-recall-data>` 的 `raw_context` 产出 0 条摘要或提取来源。 |
| NN1（非阻塞） | `main-loop.ts:659-661` `protectedFromIndex = messages.length - batch.length` 在追加动态载体后会偏移 1 位 | 采纳：在 §1.2 WP B B2 第 4 点与 §3 明确要求在追加批次与动态载体前锁定 `protectedFromIndex`，使其同时覆盖整批当前输入与活动轮次固定载体，并加入测试。 |
| NN2（非阻塞） | WP C 表格行的失效列表漏写 `CompactionJob`/`MemoryExtractionJob`，且英文版缺少 `count_source` 枚举值、`USAGE_MALFORMED`/`USAGE_MISSING_OR_ZERO` 及 `session_id`+`content_sha256` 验真细节 | 采纳：已补齐中英文 WP C 表格失效列表，并将英文版对应细节与中文版完全对齐。 |

---

## R3 复核（2026-12-11）

- **复核者**：本机 Claude Code CLI（独立复核，未修改任何仓库文件）
- **查阅范围**：对照 `12fd2d60` 源码核查修订后的 `docs/fix/fix_20261211_issue123_capacity_request_diagnostics.{md,en.md}` 与 `plan-review.md`，重点验证 NB1（`isVerifiedTurnContextMessage`、`MainPromptSnapshot` 查询与 `session_id` 字段、`settings-memory.ts` / `memory-summary.ts` / `input-origin.ts` / `attachment-form.ts` / `memory-maintenance.ts` / `context-projection.ts` 全消费方覆盖及零泄漏测试）、NN1（`protectedFromIndex` 边界）与 NN2（WP C 失效列表与中英文对齐），并抽查 WP A/D 行无误改。
- **结论**：**`PASS`**（计划阶段；NB1、NN1、NN2 全部验证 `PASS`，无新阻塞项；3 项非阻塞微调已按执行条件直接修正，无需再审）。

### R3 非阻塞微调与处置

| 编号 | 复核发现 | 处置 |
| --- | --- | --- |
| R3-N1 | 中文版 WP B 文件列表重复出现 `input-origin.ts` 与 `attachment-form.ts` | 已去重修正 |
| R3-N2 | 中文版 WP B 互斥说明误将 `input-origin.ts`/`attachment-form.ts` 列为与 WP A/D 共享，且中英文均未写明 `memory-maintenance.ts` 与 WP A 共享 | 已在中英文 WP B 行修正对齐 |
| R3-N3 | §1.4 第 1 项与 §5 仍指向 R2，须更新为 R3 `PASS` | 已在中英文计划同步更新 |

### R3 复核执行条件（纳入实施与最终实现复核）

1. 实施前在 `run/issue123-core` 运行 `npm ci`（`node_modules/` 不入提交），Master 显式确认 §1.4 三项（角色覆盖、测试凭据余额、聚焦 online ≤ 25 次上限及 `runtimeHash` 升级影响）后先执行 WP0（清洗环境 + fail-closed 前置校验）；WP0 未通过前不启动 WP A–E。
2. WP B 实施复核重点核查：NB1 零泄漏测试（含真实发出 `main.message` 事件的载体路径）、NN1 载体边界测试（含 crop 与 replay 路径）、以及伪造 `<host-turn-context>` 输入测试。
3. WP C 严禁编辑 `store.ts`；并行完成后先合入 WP D（调度独立审计 `store.ts` diff 并复跑提交失败不污染与重启重建等价测试），再变基/合入 WP C 并在合并 HEAD 上复跑 WP C 只读与无全扫测试。
4. 仅在全量 `npm run verify` 与 `agile-diagnostics{,-ci}`、`issue28`、`issue93/summary-upgrade`、`issue146`、`issue8`、Mac Swift 解码回归全绿后，再以清洗环境前置校验执行 `#123` 聚焦 online 验证。
