# Issue #123 计划：有效容量、稳定请求组织、只读诊断基础与已证实热点修复

> **Master 2026-12-11 接续指示（优先于下方历史分派）**：本轮调度与编码由 Codex 全权负责；保留 Claude Code 独立复核。按 A → B → D → C → E 接续，既有 WP0 PASS 保留。不运行完整 benchmark（当前 benchmark 尚未完善）；采用针对性正确性回归与必要的隔离真实模型容量/缓存验证。

> **估算器实现修订**：字符类别方案在本地 `cl100k_base`/`o200k_base` 校准中低估对抗 ASCII（2134 vs 2802 tokens），首次结果已保留。改用固定 `js-tiktoken@1.0.21` 两词表 token 数最大值 ×1.25 +256 的本地包络；不支持的 provider 与超长无空白串采用 UTF-8 字节上界。该改动不增加远程计数服务；DeepSeek 仍须真实模型校准，不能把词表包络称为 provider 精确计数。

> **Implementation refinement / 实施修订:** Host carrier precedes the current input batch inside the protected tail, preserving the real input as the latest user message. Token counts cache stable message parts (hash/count only); unbroken Unicode letter/number/mark runs of 256 characters use the UTF-8 byte ceiling to bound pathological tokenizer work. This supersedes the earlier ASCII-only fallback description.

- **关联 Issue**：[#123](https://github.com/ExplodeCode6324/Secretary/issues/123)（总跟踪 [#119](https://github.com/ExplodeCode6324/Secretary/issues/119)）
- **英文计划**：[English Plan](fix_20261211_issue123_capacity_request_diagnostics.en.md)
- **本轮证据目录**：[evidence/issue123-capacity-request-diagnostics/](evidence/issue123-capacity-request-diagnostics/)（含 [计划复核记录](evidence/issue123-capacity-request-diagnostics/plan-review.md)、[WP0 回执](evidence/issue123-capacity-request-diagnostics/wp0-issue146-live-backfill.md) 及后续构建/验证/实施复核回执）
- **仓库与分支**：`ExplodeCode6324/Secretary`；独立开发工作树 `run/issue123-core`（基于最新 `origin/main` `12fd2d60f7e4814d84567d9e05c71111627b8711`，PR `#177` / `#146` 合入后），分支 `codex/issue123-capacity-request-diagnostics`，目标分支 `main`。不触碰主开发检出既有未提交修改（337 项）及唯一持久敏捷实例。启动任何工作包前先在该工作树运行 `npm ci`（`node_modules/` 保持 Git 忽略，不入提交）。
- **角色与授权**：`AGENTS.md` 当前登记“调度 agent - 硬性注册为 codex”；本轮依据 Master 于 2026-12-11 的单轮显式指示（角色登记按 Master 另行方式处理，不另留独立授权回执文件）：
  - **调度 agent**：Antigravity（负责方案规划、按复杂度分派编码工作包、逐包验收、执行已批准的隔离 online 验证与整体验收；不修改 `AGENTS.md` 默认职责登记）。
  - **编码 agent（按任务复杂度分派，每包独立新 session）**：
    - **本机 Codex CLI（`gpt-6.2-astra`）**：负责高复杂度、跨模块与核心协议/合同工作包（WP A、WP B、WP C）。
    - **本机 Hermes CLI（`opencode-go` / `deepseek-v4.1-flash`）**：负责边界清晰、局部聚焦的工作包（WP D、WP E）；其中 WP D 涉及 `store.ts` 派生索引与核心语义，须遵守 §3 专项调度守卫（调度独立审计 `store.ts` diff 并复跑提交失败不污染与重启重建等价性测试；若受阻可升级转派 Codex `gpt-6.2-astra`）。
  - **复核 agent**：本机 Claude Code CLI（未参与本轮调度或编码，独立负责计划复核与最终实现复核）。
- **本次接续状态**：实现候选 `bdd9f6f`，冻结 R5 DeepSeek 21 次调用通过，专项 48/48、API 32/32、Swift/类型/文档检查通过。[草稿 PR #178](https://github.com/ExplodeCode6324/Secretary/pull/178)；准确提交独立复核 PASS_PENDING_CI（无阻塞项），CI 状态见 PR；待 Master 终审。[构建记录](evidence/issue123-capacity-request-diagnostics/build-and-validation.md)。
- **历史交接状态（保留首次暂停记录）**：
  - ✅ **计划与复核**：已完成中英文计划并通过本机 Claude Code CLI 独立复核（R1 → R2 → **R3 `PASS`**，`fb0ed723`）；Master 已确认启动并追加 Codex 额度停机守则（`61055da8`）。
  - ✅ **工作树与依赖**：`run/issue123-core` 已初始化 `src/pi_resource`（`16787ad5`）并完成 `npm ci`。
  - ✅ **WP0（`#146` 真实模型 online 补测门禁）**：**已通过（`PASS`）**——DeepSeek `deepseek-flash` R3 全量 3/3 场景、15/15 检查项通过（`1ec1dffd`，详见 [wp0-issue146-live-backfill.md](evidence/issue123-capacity-request-diagnostics/wp0-issue146-live-backfill.md)，保留 R1/R2 首错）。
  - ⏸ **WP A–E（历史待接续状态）**：WP A 派发本机 Codex CLI（`gpt-6.2-astra`，session `01a261d3-b71d-75e0-a97b-eb8dfd596d08`）因本机代理策略未对 `codex` CLI 生效导致 `chatgpt.com:443` TLS/路由发现超时（非额度耗尽），工作树零代码改动；已按 Master 指示暂停，待代理修复后直接从 **WP A** 接续。

---

## 1. 目标、基线缺口、范围与边界

### 1.1 既有实现核查与基线缺口（基线 `origin/main` `12fd2d60`）

经核查最新 `main` 源码，确认以下可复用基础与真实缺口：

1. **前置欠账（Master 2026-12-11 明确硬门槛）**：
   - `#146`（PR `#177`，`12fd2d60`）合入时因非部署开发检出 `.local/test-credentials/` 下测试账户余额耗尽，未产生 `test_case/online/test-issue146-live.ts` 的真实模型通过回执。Master 明确要求在正式实施 `#123` 代码前，使用独立私有测试凭据补做该次真实 online 验证（严禁借用敏捷实例凭据）。
   - 同时核查 `test_case/online/test-issue146-live.ts:21-72,87-89`：当 `SECRETARY_CREDENTIALS_FILE` 缺失或解析失败时，该脚本会静默回退读取环境变量中的 `DEEPSEEK_API_KEY` / `OPENAI_API_KEY` / `SECRETARY_*_API_KEY`，且 `SECRETARY_ONLINE_DATA_DIR` 可被环境变量覆盖。WP0 与新增的 `#123` online 脚本必须采用严格清洗环境 + fail-closed 凭据前置校验（详见 §3 WP0 与 §4.1）。
2. **工作包 A（真实有效容量与 usage 计量）既有基础与缺口**：
   - 既有调用链全量盘点：`budget.ts`（`BUDGET_POLICY = "request-utf8-v1"`）、`model.ts`（`roleModel` / `onPayload`）、`transport.ts`（`durableStream`，`transport.ts:86` 含 `MODEL_CALL_LIMIT = 20` 防失控死循环守卫，**予以保留，不视作准入上限**）、`context.ts`（`contextStatus`）、`context-projection.ts:561,578,622,652`（压缩压力与目标检查）、`context-assembly.ts:125-126,250`、`input-projection.ts:470-517`（近期输入窗口预算与 `policy_id`）、`main-tools.ts:774`（`memoryToolResult` 结果截断预算）、`settings.ts:59-60`（`runtimeHash`）、`summary.ts:144,156,277`（**摘要实际 `durableStream(..., "COMPACTION")` 模型调用所在处**；`memory-summary.ts` 本身不直接发起模型调用）、`memory-maintenance.ts:119-145`、`memory-extraction.ts:53,275`。
   - 实证缺口：
     - `budget.ts:82-86,204-208` 固定按 `Buffer.byteLength(JSON.stringify(value), "utf8") + 256`（1 UTF-8 字节 = 1 token）估算，对中文（3 字节/字）与 JSON/代码高估 3–6 倍，触发过早整理（`occupancy >= 0.6`）与误拦（`CAPACITY_BLOCKED`）。
     - 核查 `@earendil-works/pi-ai` v0.87.0 实际适配器（`openai-completions.js:1173`、`openai-responses-shared.js:445`）：`pi-ai` 将 `usage.input` 计算为 `Math.max(0, promptTokens - cacheRead - cacheWrite)`（**仅未缓存输入**）。真实单次输入上下文占用必须为 `prompt_tokens = usage.input + usage.cacheRead + usage.cacheWrite`，绝不可仅读 `usage.input` 或扣除 `cacheRead`；且当 `cacheRead + cacheWrite > promptTokens`（或与原始 `totalTokens` 矛盾）时，须识别为坏 usage 并回退。
     - `budget.ts:12` 仅区分 `"main" | "task"`，`transport.ts:92` 将非 `TASK` 全部归入 `"main"`，导致 `summary`（`summary.ts:277`）与 `extraction`（`memory-extraction.ts:53`）缺少独立角色预算与目录物理上限对照。
     - `contracts.schema.json:1460` 将 `request_budget.count_method` 锁死为 `const: "utf8_bytes_upper_estimate_v1"`。
3. **工作包 B（最终请求组织与缓存效率）既有基础与缺口**：
   - 既有实现：`main-loop.ts`、`main-system.ts`、`context-projection.ts`、`context-assembly.ts`、`settings-memory.ts`、`context.ts`、`scopes.ts`、`world-recall.ts`、`instructions.ts`、`transport.ts`。
   - 实证缺口：
     - `transport.ts:380-395` 的 `model.payload` 事件仅保存 `payload_ref` 与 `inputTokens`/`outputTokens`，未记录语义块 hash、顺序、模型配置及相邻同角色调用的 `earliest_changed_block`。
     - **确认的前缀抖动源 1（`main-loop.ts:566-579`）**：每轮直接把 `Current Master source event IDs: [...]` 拼进 `systemPrompt`（`messages[0]`）尾部，且冻结于 `MainPromptSnapshot.system_message`。
     - **确认的前缀抖动源 2（`main-system.ts:34-45`）**：将每轮随输入动态变化的 `<world-recall-data>` 与偶发 `FAILURE_SYSTEM` 直接拼入静态 `system`；注：`<derived-world-profile>` 与确定性排序的 `Available scopes` 仅在真实 World 事实或 Scope 变更时改变，作为较稳定资料保留在 `system`（`messages[0]`）内。另确认 `deepseek-flash` 在 `pi-ai` 中 `compat.supportsMidConvoSystemMessages` 为 `false`（`utils/transcript.js:96-104` `collapseSystemMessages` 会将对话中部 `system` 合并回首条 `system`），因此动态轮次块不能简单作为第二个 `system` 消息发送。
     - **确认的前缀抖动源 3（`main-loop.ts:914-918` + `context-projection.ts:125-134,262-278,391-405` + `settings-memory.ts:424-430`）**：`finish()` 每轮调用 `revise(cs, { pending_raw_refs: [c.raw_context] })` 递增 bookkeeping `cs.revision`，而 `canonicalHeader(cs)` 把 `revision: cs.revision` 写入工作记忆正文；同时 `isOwnedHeader`（`context-projection.ts:262-278`）要求可见 JSON 的 `revision === marker.revision`，且 `settings-memory.ts:424-430` 写入的是不带 marker 且含 `revision` 的头部。若仅删除正文中的 `revision` 而不升级版本化 marker，会导致宿主无法识别自身头部而出现双份工作记忆（须用 `version: 2` marker 兼容 `version: 1` 旧头部解决）。注：`context-projection.ts:156-158` 时间戳实际取 `consciousness.memory_updated_at ?? consciousness.updated_at`（且 `openai-completions` / `openai-responses` 线协议不序列化消息 `timestamp`，但稳定时间戳仍利于本地 CAS/checkpoint 去抖）。
4. **工作包 C（语言中立只读诊断基础）既有基础与缺口**：
   - 既有实现：
     - Core API：`application-service.ts`、`api-v1.ts`（单一本机 owner 回环 64 位 Bearer token，无独立“授权观察者”分层）、`sync-service.ts`（`Context` 当前映射为 `none`，`ModelCall` 仅失效 `timeline`/`activities`）、`docs/api/v1/{schema,operations,openapi,examples}.json`、`decode-examples.swift`（Mac 客户端解码示例）、`context.ts:234-318`（内部 `contextStatus`）。
     - **既有离线只读诊断工具**：`scripts/agile-diagnostics/{snapshot-reader,reports}.mjs`（及其测试 `test_case/offline/agile-diagnostics/*.test.ts`、`test_case/offline/agile-diagnostics-ci/store-differential.test.ts`，在 `.github/workflows/verify.yml:97` macOS CI 中运行）已从离线快照读取 `ModelCall.usage`、`Context.request_budget` 白名单（含 `count_method`）、`model.payload` 与 `model.capacity_blocked`。
   - 实证缺口与权威定位：确立 **Core HTTP 只读诊断 API（`/api/v1/diagnostics/*`）为在线单一权威诊断合同**；`scripts/agile-diagnostics/` 保持离线快照归档工具定位，但必须与 `#123` 新增的 `request_budget` 字段、`count_method` 枚举、提示词占用 vs 未缓存输入口径保持同步，禁止形成第二套冲突口径。
5. **工作包 D（历史访问热点）既有基础与缺口**：
   - 扫描 `src/pi_secretary/src/` 共 105 处 `store.all` / `store.logs` 调用，定位到 3 组有实测成本的高频热路径：
     1. `context-projection.ts:98`（`inputIndex`）、`input-projection.ts:78,117`（`inputs`/`identify`）与 `main-tools.ts:104`（每次 Main 工具调用扫描 `store.all<Input>("Input")` 查当前 `loop_id` 的 claimed inputs）：高频重复 `store.all<Input>("Input")` 全表 `structuredClone`（未标记历史消息 `O(M×N)`）。
     2. `main-tools.ts:152`（每次 Main 工具调用）、`executor-tools.ts:382`（每次 Task 工具调用）与 `main-loop.ts:341`（`recoverTools` 恢复路径）：线性扫描 `store.logs` 并逐条 `store.read` CAS 查工具结果；`main-tools.ts:597,650,698` 未复用既有 `store.inputAcceptedEventIDs(inputID)`；`main-loop.ts:856-867` 每轮全量扫描 `store.logs` 并 `store.read` 每个 `model.context` 找最早 `firstCheckpoint`。
     3. `input-projection.ts:163` 与 `memory.ts:60`（重建 `new Map(store.logs.map(...))` 未复用既有 O(1) `store.eventById`）；`memory-summary.ts:72,186` 与 `memory-extraction.ts:183`（全量过滤 `store.logs` 未复用 `store.eventsSince` / `store.events`）；`execution-runner.ts:121,164,214,497,506,621,638`（扫描 `store.all("Operation"|"DecisionRequest")` 未复用既有 `store.indexed`）。

### 1.2 本轮交付目标

拆分为 6 个可分别验收的工作包（WP0 + WP A–E）：

1. **WP0（开工前置门禁，调度直接执行）**：
   - 先在 `run/issue123-core` 执行 `npm ci`。
   - 在**清洗后的环境**（`env -i` 仅注入必要 `PATH`/`HOME`、显式 `SECRETARY_CREDENTIALS_FILE`、新 `mktemp` 临时目录 `SECRETARY_ONLINE_DATA_DIR`、显式 provider/model）下执行前置安全校验（确认凭据文件为普通文件且权限 `0600`、所在目录权限 `0700`、环境中无任何残留 `*_API_KEY`/`SECRETARY_*` 变量、数据目录非敏捷路径），再运行 `test_case/online/test-issue146-live.ts` 验证 `#146` 全部 3 个真实模型场景，并将脱敏前置校验与实测结果写入 `docs/fix/evidence/issue123-capacity-request-diagnostics/wp0-issue146-live-backfill.md`。若返回 `402`/余额不足则立即止损报 Master，绝不借用敏捷凭据。
2. **WP A（真实有效容量、usage 计量与统一预算口径 → 本机 Codex `gpt-6.2-astra`）**：
   - **独立请求前缀指纹原语（解除对 WP B 的反向依赖）**：在 WP A 新增 `src/pi_secretary/src/request-fingerprint.ts`，对送交 provider 的消息数组、有效工具声明与模型/compat 配置计算确定性逐项 hash（基于 `assertFinalPayload` 同口径表示）；WP B 在此基础上扩展语义块分解，不再另起炉灶。
   - **严格仅追加前缀基线复用规则（防减法低估）**：
     - 观测单次输入占用按 `prompt_tokens = usage.input + usage.cacheRead + usage.cacheWrite` 计算（缓存输入永远计入上下文容量，且单次输入占用与累计用量分列）；同步校验原始 `totalTokens` 一致性，若 `cacheRead + cacheWrite > promptTokens`、全零（非空请求）、缺失、非有限/负值、中断或口径不明，一律判定 `USAGE_MALFORMED` / `USAGE_MISSING_OR_ZERO` 并回退。
     - 前次可信观测 `prompt_tokens` **仅在严格哈希前缀匹配（append-only）时**复用为基线：即同模型/provider/api/compat/工具/Settings 且前次最终请求消息 `0..k-1` 为本次请求的严格前缀，仅对新增尾部 `k..n-1` 做保守估算并留余量。**严禁通过“前次总数 − 估算移除部分”做减法推算**（减去高估值会导致危险低估）；凡涉及压缩、删除、重排、修改早期消息、Settings 生效、模型/工具切换或重启恢复，一律失效基线并直接使用校准保守估算（记录明确 `fallback_reason`）。（明确说明：该基线复用主要在同轮次多步工具调用循环内生效；跨轮次因清理上轮动态块或发生压缩时，安全落回校准保守估算。）
   - **校准保守回退估算器（修复中英/代码/工具 3–6 倍高估）**：定义字符类别分档保守上界估算器（ASCII/拉丁、CJK/汉字、Emoji/非 BMP/代理对、JSON 结构与工具调用包裹开销 + 明确安全系数），并在单元测试中以确定性语料（中英混合、代码、长 JSON、生僻汉字、Emoji/byte-fallback 边界）验证其对真实 DeepSeek/OpenAI tokenization 保持保守上界同时消除过早整理与误拦；保留 provider 上下文超限错误分类。
   - **角色与目录/生效上限分列**：将 `BudgetRole` 扩展为 `"main" | "task" | "summary" | "extraction"`（预留 `"alignment"` 供 `#145`），通过 `durableStream` 显式传入角色（`main-loop.ts` → `main`、`execution-runner.ts` → `task`、`summary.ts:277` → `summary`、`memory-extraction.ts:53` → `extraction`），保持 `Context.purpose`（`MAIN | TASK | COMPACTION`）兼容。`RequestBudget` 分别报告 `catalog_context_window`、`catalog_max_output_tokens`、`effective_context_window`、`usable_input_tokens`、`requested_output_tokens`、`effective_output_tokens`、`tool_reserve_tokens`、`safety_margin_tokens`、`world_reserve_tokens`、`role`、`count_source`（`observed_usage | usage_derived_estimate | conservative_fallback`）与 `fallback_reason`。
   - **全量调用方统一与 `agile-diagnostics` 对齐**：同步统一 `context-projection.ts`、`context-assembly.ts`、`input-projection.ts`、`main-tools.ts:774`、`settings.ts`、`summary.ts`、`memory-maintenance.ts`、`memory-extraction.ts`、`transport.ts`、`model.ts`、`context.ts`；在 `contracts.schema.json` 将 `count_method` 改为含旧值 `"utf8_bytes_upper_estimate_v1"` 与 v2 新值的 `enum` 并添加可选字段；同步兼容 `scripts/agile-diagnostics/reports.mjs` 的 `request_budget` 字段读取与术语；保留 `transport.ts:86` `MODEL_CALL_LIMIT` 失控守卫，不新增远程计数服务与累计调用/token/费用/时长准入上限。新增 pre-#123 升级测试（遵循 `issue93/summary-upgrade.test.ts` 模式）。
3. **WP B（最终请求语义取证与稳定请求组织 → 本机 Codex `gpt-6.2-astra`）**：
   - **B1 最终请求证据持久化合同**：复用 WP A 的 `request-fingerprint.ts`，新增 `src/pi_secretary/src/request-evidence.ts`，在 `transport.ts` `onPayload` 中对最终序列化 wire payload（兼容 `openai-completions` 与 `openai-responses`）分解有序语义块（`system_static`、`tool_definitions`、`stable_context`、`working_memory`、`conversation_history`、`dynamic_turn_context`），在现有 `model.payload` 事件 payload 中附加版本化结构（`evidence_version: 1`、`role`、`model_config`、`blocks: [{ index, kind, sha256, bytes, estimated_tokens, message_count }]`、`previous_call_id`、`earliest_changed_block`、`prefix_match_bytes`；因 `store.ts` 不对事件 payload 做 schema `additionalProperties` 校验，不扩大回放不对称面）。查找同角色上一次调用使用 `store.events("model.payload")` 逆序查找，严禁全扫 `store.logs`。关联 `ModelCall` 观测 usage、缓存状态（`observed | unknown | unsupported`，缺 usage 或不支持绝不报 0 命中）与延迟。
   - **B2 静态/动态分层与动态轮次块持久化/恢复合同**：
     - 静态前缀（`messages[0]`）保留固定指令、Standing `UserInstructions`、仅随真实变更更新的 `<derived-world-profile>` 与确定性排序的 `Available scopes`；工具 schema 确定性排序。移除 `main-loop.ts:566-579` 拼入 `system` 的每轮 `Current Master source event IDs` 以及 `main-system.ts:42-45` 的每轮 `<world-recall-data>` 与偶发 `FAILURE_SYSTEM`。
     - **动态轮次块持久化、恢复、保留与防伪合同**：
       1. *持久化与 Schema*：在 `contracts.schema.json` 的 `MainPromptSnapshot` 增加可选字段 `turn_context_message?: ObjectRef` 与 `turn_context_hash?: Digest`（仅当存在动态轮次内容时写入，列入 §4.2 单向回放不对称说明）。
       2. *崩溃恢复字节一致*：在 claim 批次的同一帧中，由 `MainPromptSnapshot` 同时冻结 `system_message` 与 `turn_context_message`（含该轮 `Current Master source event IDs`、已冻结的 `<world-recall-data>`、以及该轮若有的 `FAILURE_SYSTEM`）。若崩溃发生在快照提交后、首个 `Context` 提交前（`savedForLoop === false`），恢复直接读取冻结的 `turn_context_message` 并校验 `hash(contentText) === snapshot.turn_context_hash`（不匹配抛 `PROMPT_SNAPSHOT_CORRUPT`），**绝不以新 `now()` 重算 recall**；若 `savedForLoop === true`，重放同时校验 `messages[0]` 与循环内的 `turn_context_message` 哈希（不匹配抛 `PROMPT_CHECKPOINT_MISMATCH`）。
       3. *旧快照兼容*：pre-#123 的 `MainPromptSnapshot` 无 `turn_context_message`/`turn_context_hash`（其动态字段已冻结在旧 `system_message` 内），恢复/重放识别为 legacy 模式，不重复注入、不触发哈希报错。
       4. *跨轮次保留、受保护尾界与 adapter 布局*：本轮次内，`turn_context_message` 附带宿主对象标记 `secretary_turn_context: { version: 1, session_id, loop_id, content_sha256 }`，置于当前批次输入之后、首条助手回复之前（对 `supportsMidConvoSystemMessages === false` 如 `deepseek-flash` 使用宿主结构化 `<host-turn-context>` user 载体，避免 `resolveTranscript` 回并污染 `messages[0]`；所有权限规则仍在静态 `system` 不降级，且宿主工具鉴权仍以 `store.inputAcceptedEventIDs` 为唯一权威）。`main-loop.ts:659-661` 在追加当前批次与动态载体前显式锁定 `protectedFromIndex`（覆盖整批当前输入**及**该轮固定的 `turn_context_message`，避免追加载体后产生偏移 1 位）。同轮多步工具调用期间该载体保留原位（循环内 100% 前缀稳定）；**进入下一轮时由 `projectContext` 依据已验真的 `secretary_turn_context` 标记剥离已完成旧轮次的动态块**，使跨轮次不堆积过时来源/故障提示，同时此前全部静态前缀、工作记忆与历史对话保持字节一致。
       5. *防伪与全链路原始上下文/记忆管道隔离*：在 `input-origin.ts` 提供统一验真函数 `isVerifiedTurnContextMessage(store, value)`（严格核验 `version === 1`、对应 `MainPromptSnapshot(loop_id)` 存在且 `snapshot.session_id === marker.session_id`、`snapshot.turn_context_hash === marker.content_sha256`、`marker.content_sha256 === hash(contentText)`）。所有消费 `raw_context` 或用户消息的管道必须统一排除已验真的宿主动态轮次块，杜绝将召回 World 事实或故障提示当作 Master 新陈述回灌记忆：
          - `input-origin.ts`：`isHostNoticeMessage` 对已验真 `secretary_turn_context` 返回 `true`；
          - `attachment-form.ts`：`summaryMessage` 对已验真 `secretary_turn_context` 返回 `null`；
          - `settings-memory.ts`：`settingsSource()`（`:108`）与 `extraction_messages`（`:192-196`）均过滤掉已验真 `secretary_turn_context`；
          - `memory-summary.ts`（`:78-79,177,286`）与 `memory-extraction.ts`：不将其纳入摘要来源或承诺提取来源；
          - `input-projection.ts`（`identify()`）与 `context-projection.ts`（`normalizeHeaders`/`isMandatory`/`buildCompaction`/`applyCrop`）及 `memory-maintenance.ts`（`:237-245`）：不将其视为真实 `Input`、不纳入历史锚点，压缩裁剪永不拆分或丢弃当前活动轮次固定在受保护尾部的动态载体，并剥离已完成旧轮次动态块；
          - Master 或第三方输入正文中伪造的 `<host-turn-context>` 纯文本因无通过验真的宿主对象标记，一律视为普通不可信用户输入，绝不被当作宿主动态块或被误剥离。
     - **工作记忆头版本化标记与 bookkeeping 去抖**：
       - 升级 `secretary_memory_header` 至 `version: 2`（`{ version: 2, session_id, consciousness_id, revision, content_sha256 }`），模型可见正文改为确定性序列化的 `{ items, commitments }`（移除纯 bookkeeping `revision`）；`isOwnedHeader` 同时识别 `version: 1`（旧正文含匹配 `revision`）与 `version: 2`（校验 `content_sha256 === hash(text)`，宿主 `revision` 仅留在 marker 与 `Context` 记录中），避免重复出现双份工作记忆头。
       - 对齐 `settings-memory.ts:424-430`、`context-assembly.ts:64-74` 与 `context.ts:58-104` 到同一规范化渲染与识别逻辑；确保 `finish()` 仅更新 `pending_raw_refs` 时不改动 `memory_updated_at` 也不改写可见工作记忆正文；真实内容变化、纠正/新限制与自然原文退出立即生效。
   - **B3 报告与 fail-closed 聚焦实测脚本**：新增 `test_case/online/test-issue123-live.ts`（**禁止回退读取环境 `*_API_KEY`**，强制校验 `SECRETARY_CREDENTIALS_FILE` 存在且 `0600` 在 `0700` 目录、临时数据目录非敏捷路径，设硬性每场景请求上限 `SECRETARY_ONLINE_ATTEMPT_BUDGET` 与总调用停止线 ≤ 25 次），按角色（Main/Task/Summary/Extraction）× 阶段（稳定连续轮次、内容未变维护、真实更新、自然退出、重启）输出结构化指标报告。同步扩展 B2 升级测试覆盖 `BASE_SYSTEM` 变化。
4. **WP C（语言中立只读诊断基础 → 本机 Codex `gpt-6.2-astra`）**：
   - 新增 `src/pi_secretary/src/diagnostics.ts`（增量水位 `WeakMap<Store, ...>` 投影，**严格不修改 `store.ts`**，仅消费既有 `Store` 公共只读接口 `sequence`、`eventSequence`、`digest`、`events`、`eventsSince`、`projectionFrames`、`get`/`find`/`all`/`indexed`；无新服务、无遥测库、无第二套权威状态、无逐次全历史扫描）。
   - 在现有 `ApplicationService` / `api-v1.ts` / `sync-service.ts` / `docs/api/v1/{schema,operations,openapi,examples}.json` / `decode-examples.swift` 上交付版本化只读诊断路由（沿用现有单一本机 owner 回环 Bearer token 鉴权，**不设虚构的“授权观察者”分层，亦不新增暴露原始请求正文的 `calls/:id/evidence` 端点**）：
     - `GET /api/v1/core`：`capabilities.diagnostics` 宣告 `diagnostics_schema_version: "1"` 与 `capability_version: 1`。
     - `GET /api/v1/diagnostics/overview`：版本、一致性水位（`journal_sequence`、`event_sequence`、`journal_digest`、`owner_epoch`）、关联身份、各角色目录 vs 生效预算、可观察维护/退出/等待/Task mode/World 准入状态与显式 `available | unavailable | unsupported | pending | unknown`。
     - `GET /api/v1/diagnostics/calls`（支持 `role`/`purpose`/`execution_id`/`loop_id`/`cursor`/`limit`）与 `GET /api/v1/diagnostics/calls/:id`：调用身份、模型/adapter、预算/计量来源/fallback、最终请求证据引用（**仅 `ObjectRef` 元数据：`path`/`sha256`/`bytes`/`media_type`，绝不内联或提供原始请求正文下载**）、语义块 hash/顺序/最早变化、usage/缓存观察、以及关联 `input_ids`/`resident_input_ids`/`exited_input_ids` 来源退出证据（不单靠 hash 证明退出）。
     - `GET /api/v1/diagnostics/tasks/:id` 与 `GET /api/v1/diagnostics/executions/:id`：投影 `task_mode`、`waiting_kind`、`external_session`、关联调用与预算。
   - 在 `sync-service.ts` 更新失效映射：使 `Context`（原 `none`，`sync-service.ts:38`）、`ModelCall`（`sync-service.ts:39`）、`CompactionJob`、`MemoryExtractionJob` 与 `model.payload` 事件（`sync-service.ts:292` 事件处理循环）触发 `"diagnostics"` 失效通知。
   - 同步运行 `npm run api:generate`，更新 `docs/api/v1/{operations,openapi,examples}.json` 与 `decode-examples.swift`，并确保 Task OS 沙箱无 Core 端口/Store 旁路、重复读取与重启绝不修改 `store.sequence`/`eventSequence`/`digest`。
5. **WP D（已证实历史访问热点修复 → 本机 Hermes `opencode-go` / `deepseek-v4.1-flash`）**：
   - 仅修复 §1.1 第 5 点已证实的 3 组热路径，**优先采用惰性水位增量索引与既有 `indexFields`，避免向启动重放 `install()` 增加额外 CAS 磁盘读**：
     1. 扩展 `store.ts:87` `indexFields.Input`（增加 `session_id`、`loop_id`、`payload.sha256`）供 `context-projection.ts:98`、`input-projection.ts:78,117`、`main-tools.ts:104,597,650,698` O(1)/O(k) 查询（不深拷贝全表），并复用既有 `store.inputAcceptedEventIDs(inputID)`。
     2. 为 `main.tool.result` 与 `executor.tool.result` 建立惰性水位增量派生索引（按 `store.events(...)` 长度增量推进，仅消费已提交事件，启动重放零额外 CAS 读，`stage()`/`commit()` 失败绝不污染）；`main-loop.ts:856-867` 复用既有 `indexFields.Context: ["loop_id"]`（`store.ts:84`）+ `store.events("model.context")` 增量水位定位最早 `model.context` checkpoint。
     3. `input-projection.ts:163` 与 `memory.ts:60` 改用既有 O(1) `store.eventById`；`memory-summary.ts:72,186` 与 `memory-extraction.ts:183` 改用 `store.eventsSince` / `store.events`；`execution-runner.ts:121,164,214,497,506,621,638` 改用既有 `store.indexed`（`Operation.scope.execution_id`、`DecisionRequest.execution_id`）。
   - 交付 `test_case/offline/issue123/hotspots.test.ts`（含提交失败不污染索引、重启重放重建等价性、最早 `model.context`、相同正文不同真实 `Input` 身份、`UNKNOWN`/授权/重试语义防回归）及 `docs/fix/evidence/issue123-capacity-request-diagnostics/hotspots-benchmark.md`（固定活跃工作量同环境前后对照，分开启动重放与稳态运行耗时及 CAS 读次数，并列出未选冷路径/小表候选的保留观察依据）。
6. **WP E（双语现行文档同步、CI 覆盖与后继扩充/迁移合同 → 本机 Hermes `opencode-go` / `deepseek-v4.1-flash`）**：
   - 将 `test_case/offline/issue123/*.test.ts` 加入 `.github/workflows/verify.yml:97` macOS CI 显式列表。
   - 按 `#146` WP0 语言规则（中文源 + `docs/en/**`，首页 4 语，严禁再生 `docs/ja/` 与 `docs/fr/`）新增 `docs/api/v1/diagnostics-contract.md`（写明稳定前缀原则、实测 adapter 布局、版本化诊断 API、`#124`/`#147`/`#144`/`#145` 后继字段扩充规则与 `secretary-benchmark#7` 只读消费者迁移合同），同步 `docs/api/v1/README.md`、`docs/architecture.md`、`docs/data-flow.md`、`docs/data-model.md`、`docs/memory-and-prompts.md`、`docs/operations.md`、`docs/invariants.md` / `docs/state-machines.md`（按实际受影响项）、`docs/fix/README.md`，运行 `npm run docs:generate && npm run docs:check`。

### 1.3 明确排除的范围

- 不选择最终实验窗口（100k/64k/32k 共同可行性、跨系统比较与正式评分归 `secretary-benchmark#8` / `#125`）。
- 不实现 `#124` 事件驱动事项/承诺状态、`#147` 完整维护周期与提交/提取/退出活性修复、`#144` 双源召回与来源展开、`#145` 固定周期双向对齐，仅准确暴露当前事实并预留扩充合同。
- 不修改 `secretary-benchmark` 仓库代码（`benchmark #7` 另行迁移）。
- 不新增远程 token 计数服务、不引入累计调用/token/费用/时长准入上限（保留现有 `transport.ts:86` `MODEL_CALL_LIMIT=20` 防死循环守卫）、不建新遥测数据库/监控平台/第二套状态权威、不新增暴露原始请求正文的 HTTP 端点、不预设跨 adapter 唯一硬编码布局、不以牺牲正确性/召回/及时退出来换取缓存命中率。
- 不做全仓 105 处存储访问全面重构，不做广 provider 扩展、大规模共享负载、历史内存治理或 Rust 迁移（归 `#130` 及后继规划）。
- 不直接推送 `main`，不修改或借用唯一持久敏捷实例，不改动主开发检出未提交文件。

### 1.4 需 Master 确认的事项

1. **计划批准与本轮角色覆盖显式确认**：`AGENTS.md` 当前写明“调度 agent - 硬性注册为 codex”。请 Master 在审阅本计划及 R3 独立复核通过结论（[plan-review.md](evidence/issue123-capacity-request-diagnostics/plan-review.md)）后，**显式确认本轮由 Antigravity 担任调度 agent、本机 Codex（`gpt-6.2-astra`）与本机 Hermes（`opencode-go` / `deepseek-v4.1-flash`）按表分派编码、本机 Claude Code 独立复核**，并批准启动实施。
2. **私有测试凭据余额确认（WP0 前置）**：请确认非部署开发检出 `.local/test-credentials/` 下至少一个测试账户（优先 DeepSeek `deepseek-flash`）已有可用余额；若 WP0 清洗环境前置校验失败或实测仍报 `402`/额度不足，调度将保留首错、暂停 `#123` 编码并汇报，绝不借用敏捷凭据。
3. **在线验证预算与升级影响确认**：确认 `#123` 聚焦 online 验证采用硬性每场景上限与总调用停止线（总计 ≤ 25 次，不跑完整 benchmark 矩阵），并知悉 §4.2 所述 `#123` 合入后首次升级持久数据域会触发 `Settings.runtimeHash` 变更及一次有界记忆重算（须在 Main `IDLE` 且无未完成 `SettingsApplication` 时升级）。

---

## 2. 受影响合同与正常入口

- **Core 数据模型与 Schema**：`src/contracts/contracts.schema.json` → `npm run types:generate` → `src/pi_secretary/src/contracts.ts`（扩展 `Context.request_budget` 的 `count_method` enum 与可选诊断字段、`MainPromptSnapshot` 可选 `turn_context_message` / `turn_context_hash`、`ModelCall` 可选汇总字段）。
- **Core HTTP API v1、客户端与 Sync**：`docs/api/v1/schema.json`、`docs/api/v1/operations.json` → `npm run api:generate` → `src/pi_secretary/src/api/contracts.ts`、`docs/api/v1/openapi.json`；同步 `docs/api/v1/examples.json` 与 `decode-examples.swift`；`application-service.ts`、`api-v1.ts`、`sync-service.ts`。保留全部既有 `/api/v1/*` 兼容路由，新增只读 `/api/v1/diagnostics/{overview,calls,calls/:id,tasks/:id,executions/:id}`（均复用单一本机 owner 回环 Bearer token）。
- **既有离线诊断脚本**：`scripts/agile-diagnostics/reports.mjs`（与在线 Core 诊断口径对齐）。
- **运行时与存储**：`budget.ts`、`request-fingerprint.ts`（新）、`request-evidence.ts`（新）、`diagnostics.ts`（新）、`model.ts`、`transport.ts`、`context.ts`、`main-loop.ts`、`main-system.ts`、`context-projection.ts`、`context-assembly.ts`、`settings-memory.ts`、`settings.ts`、`summary.ts`、`memory-maintenance.ts`、`memory-summary.ts`、`memory-extraction.ts`、`memory.ts`、`input-origin.ts`、`attachment-form.ts`、`input-projection.ts`、`scopes.ts`、`world-recall.ts`、`instructions.ts`、`main-tools.ts`、`executor-tools.ts`、`execution-runner.ts`、`store.ts`。
- **验证与 CI 入口**：`npm ci`、`npm run check`、`npm run docs:check`、`npm test`、`npm run verify`、`npm run test:api`、`.github/workflows/verify.yml`、`npm run benchmark -- self-check`（隔离 `.local/benchmark/`）、清洗环境下 `tsx test_case/online/test-issue146-live.ts`（WP0）与 `tsx test_case/online/test-issue123-live.ts`。

---

## 3. 工作包拆分、执行顺序、并行/互斥关系与分派

| 工作包 | 分派 agent 与调用方式 | 核心交付物（涉及文件） | 验收条件 | 并行/互斥与执行顺序 |
| --- | --- | --- | --- | --- |
| **WP0：环境准备与 #146 真实模型 online 补测（前置门禁）** | **调度 agent（Antigravity）直接执行**（不向编码 agent 暴露 `.local/test-credentials/`） | 工作树 `run/issue123-core` 执行 `npm ci`；清洗环境 + fail-closed 前置校验后运行 `test_case/online/test-issue146-live.ts`；产出脱敏回执 `docs/fix/evidence/issue123-capacity-request-diagnostics/wp0-issue146-live-backfill.md` | 1. 清洗环境（`env -i`）+ 校验凭据文件 `0600` 在 `0700` 目录、无环境 `*_API_KEY`/`SECRETARY_*` 残留、临时数据目录非敏捷路径，脱敏记录校验结果；2. 场景 1（`default` 多步 `pi` Task + OS 沙箱阻断 `journal.jsonl`）、场景 2（`strict` `WAIT_AUTH` 精确审批恢复）、场景 3（Main 明确陈述含否定约束自动提交 World + 推断/第三方非阻塞待审 + 版本安全补偿撤销）全部通过；3. 保留首次失败；余额不足则立即止损报 Master | **必须第 1 位执行**（Master 2026-12-11 硬性前置门槛；未通过前不启动 WP A–E）。 |
| **WP A：真实有效容量、usage 计量、前缀指纹与全调用方统一** | **本机 Codex CLI**（`codex exec -m gpt-6.2-astra`，独立 session） | 新增 `src/pi_secretary/src/request-fingerprint.ts`；更新 `src/contracts/contracts.schema.json`、`contracts.ts`（生成）、`budget.ts`、`model.ts`、`transport.ts`、`context.ts`、`context-projection.ts`、`context-assembly.ts`、`input-projection.ts`、`main-tools.ts`（`memoryToolResult`）、`settings.ts`、`summary.ts`、`memory-maintenance.ts`、`memory-extraction.ts`、`main-loop.ts`（仅预算角色/触发传参）、`scripts/agile-diagnostics/reports.mjs`；新增 `test_case/offline/issue123/capacity.test.ts` 与 pre-#123 升级测试 | 1. 角色显式映射 `MAIN→main`、`TASK→task`、`summary.ts:277→summary`、`memory-extraction.ts:53→extraction`（预留 `alignment`），分列目录物理容量、生效窗口、可用输入、输出与工具/安全/World 预留；2. 单次输入按 `usage.input + usage.cacheRead + usage.cacheWrite` 计入（缓存计入容量），与累计用量分列；`cacheRead + cacheWrite > promptTokens`、缺/零/负/NaN/中断 usage 一律判坏并回退；3. 严格仅追加前缀匹配复用前次观测基线，**严禁做减法估算**，压缩/Settings/模型或工具切换/重排移除/恢复均安全回退校准保守估算器；4. 校准估算器经中英/代码/生僻字/Emoji 语料验证且压力判断/发前校验/`assertFinalPayload` 全调用方一致；5. 保留 `MODEL_CALL_LIMIT=20` 守卫，无远程计数与累计准入上限；6. `npm run check`、`issue2`、`issue28`、`issue93`（含升级测试）、`agile-diagnostics{,-ci}`、`issue123/capacity.test.ts` 全过 | **第 2 位执行**（依赖 WP0）。与 WP B 共享修改 `contracts.schema.json`、`transport.ts`、`context.ts`、`context-projection.ts`、`context-assembly.ts`、`main-loop.ts`、`settings.ts`，故严格串行先于 WP B。 |
| **WP B：最终请求语义取证、稳定请求组织与聚焦实测脚本** | **本机 Codex CLI**（`codex exec -m gpt-6.2-astra`，独立新 session） | 新增 `src/pi_secretary/src/request-evidence.ts`；更新 `src/contracts/contracts.schema.json`、`contracts.ts`（生成）、`transport.ts`、`main-loop.ts`、`main-system.ts`、`context-projection.ts`、`context-assembly.ts`、`settings-memory.ts`、`context.ts`、`input-origin.ts`、`attachment-form.ts`（`summaryMessage`）、`input-projection.ts`、`memory-summary.ts`、`memory-extraction.ts`、`memory-maintenance.ts`、`scopes.ts`、`world-recall.ts`、`instructions.ts`、`scripts/agile-diagnostics/reports.mjs`（兼容新 `model.payload` 字段）；新增 `test_case/offline/issue123/request-stability.test.ts` 与 fail-closed `test_case/online/test-issue123-live.ts` | 1. 基于 WP A 指纹原语对最终 wire payload（`openai-completions`/`openai-responses`）写入版本化 `model.payload` 语义块证据（`evidence_version: 1`、`blocks[]`、`earliest_changed_block`、`previous_call_id`），前次查找用 `store.events("model.payload")` 逆序；缺失/不支持缓存显式报 `unknown`/`unsupported`；2. 静态前缀（指令、工具 schema、稳定 `<derived-world-profile>` 与确定性 scopes）不变时字节稳定；移除 `messages[0]` 中的每轮 `Current Master source event IDs`、`<world-recall-data>` 与 `FAILURE_SYSTEM`；3. 动态轮次块按 B3/NB1 合同冻结于 `MainPromptSnapshot`（`turn_context_message`/`turn_context_hash`），覆盖快照后崩溃恢复、旧快照兼容、显式 `protectedFromIndex`（包含整批输入与活动轮固定载体且 crop 不拆不丢）、跨轮剥离、伪造 `<host-turn-context>` 输入防护、`deepseek-flash` 不回并污染 `messages[0]`，以及全链路记忆/摘要/提取/Settings/crop 消费方零泄漏（专项回归断言含 `<world-recall-data>` 的 `raw_context` 产生 0 条摘要或提取来源）；4. 工作记忆头升级 `secretary_memory_header` `version: 2`（兼容 `version: 1` 及 `settings-memory.ts` 对齐），纯 bookkeeping `cs.revision` 不改写正文与 `memory_updated_at`，不出现双份头部；5. 真实更新/纠正/新限制/必要召回/自然退出立即生效，工具组与来源身份完整；6. 扩展 pre-#123 升级测试；7. `npm run check`、`issue2`、`issue5`、`issue28`、`issue81`、`issue93`、`issue112`、`issue146`、`agile-diagnostics{,-ci}`、`issue123/request-stability.test.ts` 全过 | **第 3 位执行**（依赖 WP A）。与 WP A、WP D 共享修改 `main-loop.ts`、`context-projection.ts`、`input-projection.ts`、`memory-summary.ts`、`memory-extraction.ts`（另与 WP A 共享 `memory-maintenance.ts`），故严格串行于 WP A 后、WP D 前。 |
| **WP D：已证实历史访问热点修复与对照验证** | **本机 Hermes CLI**（`hermes chat --provider opencode-go -m deepseek-v4.1-flash --oneshot`，独立新 session，独立临时工作树） | `src/pi_secretary/src/store.ts`、`context-projection.ts`、`input-projection.ts`、`main-tools.ts`（含 `:104`、`:152`、`:597/:650/:698`）、`executor-tools.ts`、`main-loop.ts`（`:341` `recoverTools`、`:856-867`）、`memory-summary.ts`、`memory-extraction.ts`、`memory.ts`、`execution-runner.ts`；新增 `test_case/offline/issue123/hotspots.test.ts`；对照报告 `docs/fix/evidence/issue123-capacity-request-diagnostics/hotspots-benchmark.md` | 1. 仅修复 §1.1 第 5 点 3 组已证实热点，未选冷路径/小表候选在报告中写明保留观察依据；2. 优先使用 `indexFields.Input` 扩展、既有 `indexFields.Context: ["loop_id"]` 与惰性水位增量索引，不向启动重放增加额外 CAS 磁盘读；3. 严格保持最早 `model.context` checkpoint、不同真实 `Input` 身份不合并、intent/retry/resource/`UNKNOWN` 阻断、来源正文校验、提交失败不污染索引与重启重放重建等价性；4. 固定活跃负载同环境前后对比（分开启动重放与稳态运行耗时及 CAS 读次数），无隐藏遍历或多套全历史缓存；5. `npm run check`、`issue16`–`issue18`、`issue103`–`issue105`、`issue146`、`runtime`、`issue123/hotspots.test.ts` 全过；**调度合并前须独立审计 `store.ts` diff 并复跑失败提交不污染与重启重建等价性测试**（若受阻升级 Codex `gpt-6.2-astra`） | **第 4 位（与 WP C 并行，合并时 WP D 先合入）**。依赖 WP B；与 WP C 文件零重叠（WP C 禁改 `store.ts`），在独立临时工作树与 WP C 并行开展。 |
| **WP C：语言中立只读诊断基础（API/DTO/Sync）** | **本机 Codex CLI**（`codex exec -m gpt-6.2-astra`，独立新 session，独立临时工作树） | 新增 `src/pi_secretary/src/diagnostics.ts`；更新 `docs/api/v1/schema.json`、`docs/api/v1/operations.json`、`docs/api/v1/openapi.json`（生成）、`docs/api/v1/examples.json`、`docs/api/v1/decode-examples.swift`、`src/pi_secretary/src/api/contracts.ts`（生成）、`application-service.ts`、`api-v1.ts`、`sync-service.ts`（含 `Context`/`ModelCall`/`CompactionJob`/`MemoryExtractionJob`/`model.payload` 失效）；新增 `test_case/offline/issue123/diagnostics.test.ts` | 1. **严禁编辑 `store.ts`**，增量水位投影仅复用既有 `Store` 公共只读接口与 journal/CAS，无新服务、无遥测库、无第二套权威状态、无逐次全历史扫描；2. 版本化只读路由（`overview`、`calls`、`calls/:id`、`tasks/:id`、`executions/:id`，**不含原始正文下载路由**）暴露一致性水位、关联身份、各角色预算、请求证据 `ObjectRef` 与块 hash、usage/fallback/cache、已有可观察维护/退出/mode/准入/等待状态、显式 `unavailable`/`unsupported`/`pending`/`unknown` 及真实请求—旧来源退出关联；3. 严格只读不推进工作，重复读取与重启不改变 `store.sequence`/`eventSequence`/`digest`、不伪造完成或遗漏已提交终态；4. 复用单一本机 owner 回环 Bearer token 鉴权，验证 Task OS 沙箱无 Core 端口/Store/正文旁路；5. `npm run check`、`npm run test:api`、`agile-diagnostics{,-ci}`、Swift 解码示例回归、`tui-visual/*`、`issue93/tui.test.ts`、`issue123/diagnostics.test.ts` 全过；**在 WP D 合入后变基/合入并在合并 HEAD 上复跑只读与无全扫测试** | **第 4 位（与 WP D 并行，合入顺序在 WP D 之后）**。依赖 WP A + WP B；与 WP D 文件完全无交集，并行于独立临时工作树，WP D 合入后由调度在合并 HEAD 上复验。 |
| **WP E：双语现行文档、CI 列表与后继扩充/迁移合同** | **本机 Hermes CLI**（`hermes chat --provider opencode-go -m deepseek-v4.1-flash --oneshot`，独立新 session） | 更新 `.github/workflows/verify.yml:97`（加入 `test_case/offline/issue123/*.test.ts`）；新建 `docs/api/v1/diagnostics-contract.md`；更新 `docs/api/v1/README.md`、`docs/architecture.md`、`docs/data-flow.md`、`docs/data-model.md`、`docs/memory-and-prompts.md`、`docs/operations.md`、`docs/invariants.md` / `docs/state-machines.md`（按受影响范围）、`docs/i18n/{manifest,translations}.json`、生成 `docs/en/**`；更新 `docs/fix/README.md` 与本计划状态 | 1. 严守 `#146` WP0 文档语言规则（中文源 + `docs/en/**`，首页 4 语，严禁再生 `docs/ja/` 与 `docs/fr/`）；2. 交付稳定前缀原则与实测 adapter 布局说明、`#124`/`#147`/`#144`/`#145` 字段扩充合同与 `secretary-benchmark#7` 只读消费者迁移合同；3. `.github/workflows/verify.yml` macOS CI 覆盖 `issue123/*.test.ts`；4. `npm run docs:generate`、`npm run docs:check`、`test_case/offline/issue20/docs-check.test.ts` 与 `git diff --check` 全过 | **第 5 位执行（收尾）**，依赖 WP D 与 WP C 合并集成通过。 |

**调度执行与合并顺序约定**：
- 每个编码工作包在独立新 session 中运行；派发后调度仅等待与观察状态，不抢做该包工作、不提前改代码。
- WP C 与 WP D 并行完成后，**严格先合并并验收 WP D**（含调度独立审计 `store.ts` diff 与提交失败不污染/重启等价测试），再合并 WP C 并在合并 HEAD 上复跑 WP C 只读与无全扫测试。
- 全部工作包完成后，调度执行整体验收（全量 `npm run verify`、`agile-diagnostics{,-ci}`、`issue28`、`issue93/summary-upgrade`、`issue146`、`issue8`、Mac 客户端 Swift 解码检查、隔离 `npm run benchmark -- self-check`），**仅在 `npm run verify` 全绿后**，按 WP0 同样清洗环境前置校验执行有界 `#123` 聚焦真实模型对照实验（硬性停止线 ≤ 25 次调用），留存脱敏证据后提交准确候选 HEAD 给**本机 Claude Code CLI** 做实现独立复核。

---

## 4. 测试范围、聚焦 Online 核验与升级/数据恢复方式

### 4.1 测试范围与聚焦 Online 核验

- **程序正确性（必测）**：
  - 新增专项套件：`test_case/offline/issue123/{capacity,request-stability,diagnostics,hotspots}.test.ts`（含 pre-#123 `Settings.runtimeHash` 升级测试、动态块崩溃恢复与伪造防护测试、v1→v2 工作记忆头兼容测试、提交失败不污染与重启重建等价测试、Task OS 沙箱无诊断旁路测试），并纳入 `.github/workflows/verify.yml:97` macOS CI 列表。
  - 受影响回归套件：`issue2`、`issue5`、`issue8`（`npm run test:api`）、`issue16`–`issue18`、`issue20/docs-check`、`issue28`、`issue81`–`issue83`、`issue93`（含 `summary-upgrade.test.ts` 与 `tui.test.ts`）、`issue103`–`issue105`、`issue112`、`issue146`、`runtime`、`tui-visual/*`、`agile-diagnostics/*`、`agile-diagnostics-ci/*`。
  - 集成总门禁：全量 `npm run verify`（`npm run check` + `npm run docs:check` + 全量 `npm test`）、`git diff --check`、PG 路径（本地 PG 可用则实测，并由 CI Linux PG18 完整覆盖）及 macOS Swift 解码示例回归。
- **记忆体系基准与聚焦真实 Online 验证（分开报告程序 fixture 与真实模型）**：
  - **WP0（`#146` 补测）**：清洗环境 + fail-closed 前置校验后在独立临时数据目录运行 `tsx test_case/online/test-issue146-live.ts`。
  - **隔离程序 fixture benchmark 核验**：在非部署工作树 `run/issue123-core` 通过 `npm run benchmark -- self-check` 使用独立 `.local/benchmark/` 核验，结束后确认隔离设施已停止。
  - **`#123` 聚焦真实模型容量与缓存对照**（仅在 `npm run verify` 全绿后执行）：在清洗环境 + fail-closed 前置校验下运行 `tsx test_case/online/test-issue123-live.ts`（无任何环境 `*_API_KEY` 回退、硬性每场景上限与总停止线 ≤ 25 次调用，优先 DeepSeek `deepseek-flash`，OpenAI 凭据可用时按需补测对照），覆盖：(1) 稳定连续轮次；(2) 内容未变维护/bookkeeping 边界；(3) 真实事实/限制更新与自然原文退出边界；(4) 重启恢复后重判与诊断水位一致性。保留首次结果与精确 provider/model/日期/配置，不设跨 provider 固定命中率门槛，不跑完整 benchmark 矩阵。

### 4.2 数据兼容性、升级行为与恢复方式

- **前向兼容与单向回放不对称**：
  - **新代码兼容旧数据**：`Context.request_budget.count_method` 保留 `"utf8_bytes_upper_estimate_v1"` 为合法枚举值；`Context.request_budget`、`ModelCall` 与 `MainPromptSnapshot`（`turn_context_message`/`turn_context_hash`）的新增字段均为可选；`isOwnedHeader` 兼容 v1 与 v2 工作记忆头；`model.payload` 事件扩展不触及记录 schema；WP D 派生索引全部由已提交 journal 惰性/同步重建。`#123` 代码可直接重放 pre-#123 数据域。
  - **旧代码不可回放已写入 `#123` 新字段的帧**：因 `store.ts:55` 对所有记录执行严格 `additionalProperties: false` 校验且旧版 schema 将 `count_method` 锁死为 `const: "utf8_bytes_upper_estimate_v1"`，任何一旦写入 `#123` 新帧的持久数据域均不可直接由旧版代码回放。
- **既有持久数据域（含未来敏捷实例）`Settings.runtimeHash` 升级行为与操作步骤**：
  - `settings.ts:54-87` 将 `budgetConfig("main")`、`budgetConfig("task")` 与 `hash(BASE_SYSTEM)` 计入 `runtimeHash`。WP A 演进 `budgetConfig()`（新策略版本与角色/预留字段）以及 WP B 演进 `BASE_SYSTEM`（说明宿主动态轮次块边界）**均会导致 `runtimeHash` 变化**（WP A、WP B 须在构建记录中登记实际变化并由离线升级测试覆盖）。
  - **强制升级前置条件**（违反时启动安全拒绝，绝不静默破坏数据）：
    1. Main 必须处于 `IDLE`（无 `active_loop_id`，无 `CLAIMED` 输入），否则抛出 `SETTINGS_UPGRADE_REQUIRES_IDLE_MAIN`；
    2. 不得存在未完成的 `SettingsApplication`（非 `APPLIED`/`FAILED`），否则抛出 `SETTINGS_RECOVERY_REQUIRES_ORIGINAL_RUNTIME`。
  - **预期升级副作用与费用**：首次在满足前提的旧持久数据域上启动 `#123` 代码时，`Settings` 会自动入队一次运行期变更激活（`settings.runtime_change_queued`），并在完成前门控 Main（`settings.blocked = true`），期间会发起一次有界全量记忆重算模型调用（消耗正常摘要/提取模型额度）。
  - **标准操作与回退步骤**：
    1. 升级前先确认 Main `IDLE` 且无未完成 `SettingsApplication`，按敏捷规范停止服务并完整备份 `journal.jsonl`、`objects/` 及对应 PostgreSQL 搜索库，校验归档完整性。
    2. 启动 `#123` 代码并等待运行期变更激活完成、核对 `/api/v1/diagnostics/overview` 一致性水位正常。
    3. 如升级后需回退至 `#123` 之前版本，**必须停止服务并恢复升级前完整快照**，禁止直接切换旧分支打开已写入 `#123` 新帧的数据域；若需保留升级后新增数据则采用向前修复（roll-forward）。
- **本轮开发期回退**：
  - 本轮所有构建与测试均在独立工作树 `run/issue123-core`（分支 `codex/issue123-capacity-request-diagnostics`）及一次性临时数据目录中运行，零接触主开发检出未提交改动与持久敏捷实例。开发期回退直接丢弃该分支与工作树即可；临时数据目录验收后清理，脱敏回执留存于 `docs/fix/evidence/issue123-capacity-request-diagnostics/`。

---

## 5. 构建记录、测试证据与复核结论

- **计划复核**：R1 `CHANGES_REQUIRED`（B1–B8 + N1–N13 全部采纳修订）→ R2 `CHANGES_REQUIRED`（B1–B8 全部 PASS，新增 NB1 与 NN1–NN2 全部采纳修订）→ **R3 `PASS`**（本机 Claude Code CLI 独立复核通过，3 项微调 R3-N1–R3-N3 已一并修正，计划提交 `fb0ed723`，详见 [plan-review.md](evidence/issue123-capacity-request-diagnostics/plan-review.md)）。
- **Master 确认与模型守则**：Master 已于 2026-12-11 05:11 CST 确认启动，并明确 Codex 可按工作包难度选用 `gpt-6.2-astra` 或更低档模型；若 Codex 触及额度上限立即停止等待次日周额度重置后再续，严禁用低档模型做高难度工作包。
- **工作包进度台账（截至 2026-12-11 05:27 CST）**：
  - ✅ **WP0（`#146` 真实模型 online 补测）**：**`PASS`**（提交 `1ec1dffd`，`run/issue123-core` 已完成 `src/pi_resource` 初始化与 `npm ci`，DeepSeek `deepseek-flash` R3 3/3 场景、15/15 检查项通过，详见 [wp0-issue146-live-backfill.md](evidence/issue123-capacity-request-diagnostics/wp0-issue146-live-backfill.md)）。
  - ⏸ **WP A（有效容量与前缀指纹，本机 Codex `gpt-6.2-astra`）**：**待接续**（首派因本机代理策略未覆盖 `codex` CLI 访问 `chatgpt.com:443` 报 `workspace routing discovery timed out` / `SSL_ERROR_SYSCALL`，非额度耗尽，未产生代码改动）。
  - ⬜ **WP B（最终请求取证与稳定请求组织，本机 Codex `gpt-6.2-astra`）**：未开始。
  - ⬜ **WP D（已证实热点修复，本机 Hermes `opencode-go` / `deepseek-v4.1-flash`）**：未开始（与 WP C 并行，先合入）。
  - ⬜ **WP C（语言中立只读诊断基础，本机 Codex `gpt-6.2-astra`）**：未开始（与 WP D 并行，后合入并在合并 HEAD 复验）。
  - ⬜ **WP E（双语文档、macOS CI 与后继扩充/迁移合同，本机 Hermes `opencode-go` / `deepseek-v4.1-flash`）**：未开始。
  - ⬜ **整体验收、`#123` 聚焦 online 验证与本机 Claude Code 实现复核**：未开始。
