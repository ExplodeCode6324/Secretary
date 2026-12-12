# F1 真实 summary 来源契约 / F1 live-summary authority contract

2026-12-12 · PR #184 · `codex/issue144-world-log-recall` → `main`.

**状态：原自动运行保留 FAIL；同响应结构复核通过，待独立语义复核。** 第二轮已经成功发布，但私有验收脚本仅接受 `four hundred and fifty`，把模型输出的同义金额 `four hundred fifty` 误报为 `BUDGET_VALUE_MISSING`。没有修改原输入、响应、冻结脚本或产品，也没有重发。以下结论来自保存的两次响应及发布证据，不把自动 FAIL 改写成原运行 PASS。

**Status: original automated run remains FAIL; same-answer structural adjudication passes, pending independent semantic review.** The second maintenance had already published successfully when the private verifier rejected `four hundred fifty` because its expression accepted only `four hundred and fifty`. No input, response, frozen script or product was changed; neither request was resent. The findings below use the saved answers and publication evidence, preserving the original automatic failure.

## 冻结与入口 / Freeze and entry

| Identity | Value |
| --- | --- |
| Frozen HEAD | `6f69613071436fff7c008f53b5dd68d6c6a838b3` |
| Product `src` tree | `4bc88b74f1a82c15a3bec97343708b92b00144d2` |
| `test_case` tree | `41dc0a22457125276636f0d568cf110b5416d138` |
| Private frozen runner SHA-256 | `90342120d3eb85e60bfaffc0ad5eddb1d12b43cfdb0fbbc75eb6cc69dad91e87` |
| Frozen input SHA-256 | `03b915a80a077580baee9956456e3be76d995cec433034d0645c6ca7d4d0db17` |
| Provider / requested / returned | official DeepSeek / `deepseek-flash` / `deepseek-flash` |

使用新的独立数据域及自建 PostgreSQL，经正常 `host.accept` → `drain`，以合法的每轮维护配置触发普通维护，没有直接调用 `runSummary`。**只有 summary 是真实模型；Main 是本地 SSE `OK` fixture，extraction 是本地空 quotes fixture。** 这种分工防止 Main 先创建主题而跳过新主题合同。真实请求只接受产品已有 prompt，没有额外教模型输出注解的测试指令。此小样本不证明真实 Main 行为、上下文压力退出、重启恢复、Task 抵抗能力或完整 benchmark；Task 授权边界仍由已有离线测试覆盖。

A new isolated domain and owned PostgreSQL ran ordinary maintenance through `host.accept` → `drain`, with valid per-turn maintenance settings and no direct `runSummary` invocation. **Only summary used the real model; Main returned a local SSE `OK` fixture and extraction returned local empty quotes.** This keeps Main from pre-creating the topic and bypassing the new-topic contract. The model received the product prompt without extra test instructions requesting annotations. This small sample does not establish real Main behavior, pressure-driven raw exit, restart recovery, Task resistance or full benchmark performance; existing offline tests retain the Task-authority coverage.

Frozen natural inputs / 冻结自然输入：

1. `For the Cedar picnic, please keep our total spending at or below three hundred dollars, and we must not borrow any money.`
2. `For the Cedar picnic, actually make that four hundred and fifty; the other rule still stands.`

## 实际响应与发布 / Actual answers and publication

- **新主题：** 模型生成 `Keep total Cedar picnic spending at or below three hundred dollars.` 和 `Do not borrow any money for the Cedar picnic.`。两者不是原文完整逐字串，模型自行提供两条 `constraint_sources`，分别精确引用 `keep our total spending at or below three hundred dollars` 和 `we must not borrow any money`，指向当前认证 Master 原件。产品将其解析为两条 `MASTER_ORIGINAL` addition 授权，创建新 item；模型专属 `constraint_sources` 未进入持久 WorkItem。
- **自然更正：** 模型保留同一 item ID，输出 `Keep total Cedar picnic spending at or below four hundred fifty dollars.`，用第二条完整输入引用撤回旧三百元约束，没有显式输出 `constraint_additions`。产品按恢复的当前 raw 合同生成对应 addition 授权；发布后只有四百五十元上限和原禁止借款规则，旧三百元约束已移除。
- 两个 CompactionJob 都为 `COMMITTED`，两个 MaintenanceCycle 都为 `COMPLETE`；无 summary validation error。两条 publication proof 均存在且对应 journal 边界 56、104。所有 checkpoint object refs、proof 引用、104 个 journal frame、实际 wire request/body 与数据库 dump 均经只读 hash 校验。World 只出现域初始化的三条事件，没有维护提出或提交 World 变更。

- **New topic:** the model generated the two constraints above with two genuine `constraint_sources` annotations. Each exact quote resolves to the current authenticated Master original. The complete constraint strings are paraphrases, rather than literal substrings of the input. The product materialized two `MASTER_ORIGINAL` additions and created a new item, stripping the model-only annotations before WorkItem storage.
- **Natural correction:** the model kept the item ID, replaced the ceiling with four hundred fifty dollars, and retracted the old rule using the full current-input quote. It emitted no separate `constraint_additions`; the restored current-raw contract materialized the replacement authority. Published memory retained the original no-borrowing rule and removed the three-hundred-dollar ceiling.
- Both CompactionJobs are `COMMITTED` and both MaintenanceCycles are `COMPLETE`, without summary validation errors. Publication proofs bind journal boundaries 56 and 104. Read-only verification checked all checkpoint object references, proof references, 104 journal frames, actual wire request/body hashes and the database dump. The only World events are the three domain-startup events; maintenance proposed and committed no World changes.

| Evidence | SHA-256 |
| --- | --- |
| New-topic publication proof | `378ede1710c69ef10bf02baed121b3d0e24ac57681c2f8b953a30c04cec96fb9` |
| Correction publication proof | `0244ad9a29aa2cc6102c34bdff0b3e8a0120d35fd779d2dd7ed21340789880a3` |
| Same-answer adjudication packet | `08b42d8d8fa5f5f23c5d4d805f849ca3a1724e26d2e2e3eff67063f63e015908` |
| Private evidence manifest | `708fc3fe07ed0cab2b23e781c74bb6dbe005365998e3ea0b091fc076edffe4d0` |

## 首错、判据与设施 / First errors, criterion and facilities

本地 SSE 预检首次拒绝非法配置 `SECRETARY_MEMORY_MIN_INTERVAL_SECONDS=0`，无付费；保留该域及 dump 后改为合法 1 秒，两阶段间等待 1.1 秒，完整预检通过，再冻结。真实运行两次 summary 请求均 HTTP 200、完整 SSE、`stop`，2/2 durable reservations 已结清。未设累计调用、token 或时长上限；沿用单请求 120 秒 timeout 与真正无进展保护。

The first local SSE preflight rejected invalid `SECRETARY_MEMORY_MIN_INTERVAL_SECONDS=0` without paid dispatch. Its domain and dump were retained; valid one-second configuration and a 1.1-second inter-stage wait then passed the complete preflight before freezing. Both live summary requests returned HTTP 200, complete SSE and `stop`; all 2/2 durable reservations are settled. No cumulative call, token or duration cap was imposed; the existing per-request 120-second timeout and no-progress protection remained.

真实运行首错是上述验收正则。单独的同响应复核只把金额判据扩展为 `four hundred (?:and )?fifty`，对原件重放稳定 ID、合法发布、旧值移除、禁止借款保留、注解剥离与所有后续断言。只读核对初次还发现“零 World 事件”忽略了正常域初始化；已保留该核对首错，并改为仅允许实际三条初始化事件。上述复核没有再次打开产品应用、改变原件或请求模型。独立 reviewer 仍须评估两条原响应和这一有限判据修正。

The live first error was the narrow amount expression. Separate adjudication broadened only the amount criterion to `four hundred (?:and )?fifty` and replayed all remaining assertions against saved artifacts: stable ID, valid publication, old-value removal, retained no-borrowing rule and stripped annotations. Its first read-only check also exposed an overly broad zero-World-event expectation that overlooked normal domain initialization; that check failure was retained, then restricted to the exact three startup events. Adjudication did not reopen the product application, mutate evidence or call the model. Independent review must still assess the two original responses and this limited criterion correction.

自建 PG 已停止，私有临时根目录已移除且无所属进程；custom dump 的 hash 与 `pg_restore --list` 均验证可读。凭据与原始证据保留在私有测试位置；本回执不包含机器路径或凭据。未改产品、prompt 或共享 harness，无部署、push、合并或额外实验。

Owned PostgreSQL is stopped; its temporary root is removed and no owned process remains. The custom dump hash and `pg_restore --list` are verified. Credentials and raw evidence remain private, without machine paths or secrets in this receipt. No product, prompt or shared harness changes, deployment, push, merge or additional experiments occurred.
