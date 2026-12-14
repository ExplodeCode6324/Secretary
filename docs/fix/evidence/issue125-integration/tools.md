# #125 F · Main 工具结果续读 / Resuming Main tool results

2026-12-14 HKT · [中文计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md) · [D](d.md) · [C](c.md)

Core `codex/issue125-tool-recovery` → `codex/issue125-integration` → `main`。起点 / Base `878c493586bd7f072d3f220b77e26615e3859091`，与 S `6256e38` 的 `src` 相同。修复与测试 / Code and tests `b476457148543dacc49dae7049473f0ed9348d46`。下列为 Git 树 / Git tree IDs.

| Tree | Base | Candidate |
| --- | --- | --- |
| `src` | `e62ed727e9178cde39d6dadfb421511718fc4e00` | `5cbb513afb10b84e15912ca1f088fc7ba3e312a3` |
| `test_case/online` | `f3e08e28b912df475aa30f85d1fd532f7869b99e` | `f3e08e28b912df475aa30f85d1fd532f7869b99e` |

## 首错与独立复算 / First failure and independent recount

F01b 的 `main.message` #155 只交任务结果指针，#159 的 Log 原请求为 4600–8600，只到 5600。#170 和 #181 要求续读的 1,200 和 700 个字符已在 CAS，含问题所需的整句。#192、#214、#258 又各存下 2,000、1,418、1,000 字符的历史切片，每次只交新的 `tool_result_capacity` 指针。q278–391 的 9 个 Main 请求末项均为容量提示。请求体 75,873–91,582 字节，原始 prompt 22,091–26,120，实际最终预算均为 `usage_derived_estimate`，估算 28,789–34,064，上限 86,808。工具侧却对未经本轮投影的 Agent 消息作整段字节估算，没有取得派发侧已核验的 #123 前缀基线。

F01b returned a pointer for the task query and only a quarter of the first Log read. The host had saved the requested source text, including the relevant sentence. Later reads of those receipts created further receipts without delivering the bytes. The nine Main requests from q278 through q391 ended in capacity notices even though their verified final estimates were well below the input limit. The tool gate counted the entire raw Agent history in bytes without the same projection and verified prompt baseline available to transport.

只读核验 journal 帧链、事件序号、CAS 引用、请求及响应摘要。私有复算脚本初次误把响应的 `requestHash` 当成 `bodyHash`，断言失败后依 [C 的账本实现](../../../../test_case/online/issue125/wire.ts) 分别核对整份请求与正文。以 [D 条件](../../../../test_case/online/issue125/plan.ts)、实际 Context 和最终消息逐次重建跨请求指纹，用原始 prompt 核验 SDK 含缓存用量，q246–391 的 11 个 Main 原始最终估算及来源全部一致。下表仅在**各自原请求**按 tool call ID 代回完整的已存结果，保留当时的前缀、配置与上一条真实观测。各行互相独立，无派发，不能连成假想的成功轨迹。

The private recount verified journal links, event order, CAS references and request/response digests. Its initial assertion confused the full request digest with the body digest. After checking each separately, rebuilding transcript and wire fingerprints and validating cached plus uncached usage against the raw prompt, 11/11 original Main estimates and count sources matched. Each row independently substitutes only that request's saved results by tool call ID. The following numbers are offline estimates, with no new responses or cumulative replay.

| q.sequence | main.message | 整段回退 / Full fallback | 可信前缀与增量 / Transcript | 最终请求 / Wire | 可用 / Usable |
| --- | --- | ---: | ---: | ---: | ---: |
| 264 | 155, 159 | 100,252 | 46,760 | 46,162 | 86,808 |
| 278 | 170 | 89,244 | 31,401 | 30,880 | 86,808 |
| 292 | 181 | 90,705 | 31,693 | 31,173 | 86,808 |
| 306 | 192 | 93,413 | 32,784 | 32,275 | 86,808 |
| 334 | 214 | 98,126 | 34,780 | 34,271 | 86,808 |
| 391 | 258 | 108,975 | 36,085 | 35,539 | 86,808 |

## 修复与边界 / Change and limits

- [transport](../../../../src/pi_secretary/src/transport.ts) 仅在响应持久化后把现有基线交给 [Main](../../../../src/pi_secretary/src/main-loop.ts)。当前 Agent 局部闭包经 [Host](../../../../src/pi_secretary/src/host.ts) 和 [HostContext](../../../../src/pi_secretary/src/host-context.ts) 传递本轮冻结投影和当前观测。新 Agent、重放或未核准用量没有工具基线。沿用 [#123](../../../../src/pi_secretary/src/budget.ts) 前缀、模型、策略、工具及图像校验。估算仍包含完整序列化结果、当轮先前工具、World、工具、安全和输出预留，保留 128 余量。维护时点、强制压力判定、重试、断点和发送前最终校验不变。
- [工具](../../../../src/pi_secretary/src/main-tools.ts) 按顺序匹配第一个未回复的调用。任务查询仍整份交付或保存完整观察。已保存 JSON 切片每次先重验会话、执行、范围、来源可用性与撤回。若只够一部分，按实际交付的 Unicode 码点推进同一回执。连一个码点也放不下时原样返回事件、偏移与长度，明确未完成，不产生嵌套回执。若连提示也超窗，原请求门禁仍可阻断。
- 无持久格式、权限、工具声明、提示、A 投影算法、审批、Task 或维护策略变更。回退使用原版本和相应完整快照，保留失败记录。校准不跨进程恢复，重启须重新满足保守预算。

Transport exposes the existing checked baseline only after saving a response. The Main Agent scopes it to this loop and uses the frozen request projection. Replay, missing observations and a new Agent leave tool calibration unavailable. Existing #123 guards check the exact prefix and configuration, all reserves, the 128-token buffer and final wire. Sequential tools count earlier results. Saved JSON reads revalidate access and advance the original cursor only by Unicode code points delivered. Zero room preserves the exact cursor and creates no nested receipt. Even a capacity notice remains subject to the final gate. Recovery, maintenance, permissions, tool schemas and storage are unchanged. Roll back with the matching snapshot and original version. A restart requires conservative admission until new usage is verified.

## 本机离线验证 / Local offline verification

macOS arm64 · Node 22.22.0 · npm 10.9.4 · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3` · zsh · 无 PG 依赖。测试使用内存 SSE、模拟流或本地回环；未对外派发。 / No PG required. All transports were in-memory fixtures or loopback, with zero external dispatches.

```sh
npm ci --offline --no-audit --no-fund
npm run check
node_modules/.bin/prettier --check src/pi_secretary/src/{host-context,host,main-loop,main-tools,transport}.ts test_case/offline/issue{125/tools,144/sources}.test.ts
env -i PATH="$PATH" nice -n 17 node --import tsx --test --test-concurrency=1 test_case/offline/issue{125/tools,144/sources,19/retry}.test.ts
env -i PATH="$PATH" nice -n 17 node --import tsx --test --test-concurrency=1 --test-name-pattern='nested capacity results|capacity continuation revalidates|Main rejects unsupported read' test_case/offline/issue144/main.test.ts
env -i PATH="$PATH" nice -n 17 node --import tsx --test --test-concurrency=1 test_case/offline/issue{2/budget,21/read,123/*,127/c/verification,129/d/queries,145/wp6-world-range}.test.ts
npm run docs:check
git diff --check 878c493
```

修复前，[新增测试](../../../../test_case/offline/issue125/tools.test.ts) 首批 4/7。可信读 4,000 字符误缩至 2,000；已变造前缀的请求因正文先缩短仍在回退预算内，未触发预期的超窗拒绝；无余量时指针换事件且从 1,001 回到 0。初修 7/7，首批回归 73/73。扩测 8/9，纯文字伪造撤回被 `WITHDRAWAL_NOT_ATOMIC` 正确拒绝，改用 [#144 真附件用例](../../../../test_case/offline/issue144/sources.test.ts)。该组首次 32/33，短记录零交付时指针长度从 2,000 改写为 1,073，改为完整沿用原选择器后复测。

Before the fix, 4/7 passed. A trusted read was halved, so even the altered wire fit under fallback, and a blocked slice lost its event and offset. The first revision passed 7/7 and 73/73. The expanded 8/9 run exposed an invalid text-only withdrawal fixture. Reusing #144's attachment fixture yielded 32/33 because a short receipt changed the requested length despite delivering no bytes. The final implementation preserves the full selector.

| 最终组 / Final set | 通过 / Passed | 跳过 / Skipped | TAP SHA-256 |
| --- | ---: | ---: | --- |
| #125 / #144 sources / #19 | 33/33 | 0 | `d951ad337d5b92dbde00ca229dbce4d556b66c856f046ee8ef43056f9ef6b2c9` |
| #144 Main 指定项 / selected | 3/3 | 0 | `6e82832d409c075aa3fe4b235194a23f72fb005383072a58be4202ca5b62b72f` |
| #2 / #21 / #123 / #127 / #129 / #145 | 73/73 | 0 | `c1e85378580dfde1e75d09aba0fde3936b3282d282a845fc7a9b02ca505cf1f8` |

合计 109/109，静态检查与变更文件格式通过。文档检查通过，797 份 Markdown、6,309 条本地链接，156 份源文档、158 份本地化页面及 1,006 条翻译均为当前版本。含真实 Pi 适配器的离线顺序双工具、任务核验行原样交付、续读与重启、缺失/畸形/过期用量、异源前缀、策略变化、变造 wire 拒发、撤回、退役、跨会话、CAS 缺失、重试及重放。最初失败 TAP 摘要 `c1744ce4f15b8abe4617e0db3e57d42046ad444bc6943f2ea872ccdcdd972e61`。私有复算表摘要 `1e8d2b53bfef773885d9019b3040a12ebe455bbc808a4bd02b34b2150776ea8a`。

109/109 passed with type and formatting checks. Documentation checks passed for 797 Markdown files, 6,309 local links, 156 sources, 158 localized pages and 1,006 translation units. Coverage includes a real Pi adapter with synthetic responses, two sequential tools, intact task evidence, saved slices across restart, missing, malformed and stale observations, changed prefixes and policies, final payload rejection, withdrawal, retirement, foreign sessions, missing CAS, retries and replay. The hashes above also identify the first failing TAP and the private recount table.

## 交接 / Handoff

受影响的是 Main 有结果的 `task_query`、`memory_search`、`memory_list`、`memory_read` 及后续依赖回复。重新冻结集成版本，F 研究、追问及其他命中此路径的轨迹从头重测。K 校准的控制、Scope、输入身份与窗口配置未改。需由 E 对照实际工具清单，更新新 S 与 H 固定关系，受影响的 Secretary 链须重测。旧 S 与新版本分列。此包未读取 E 私有材料，未验证 K 实际命中。新版本的真实生成、PG、长压、Linux、CI、独立复核与部署均为 `NOT_TESTED`。

Refreeze the integrated candidate and rerun F research including the follow-up and all affected trajectories. Only Main's result-bearing task queries and memory search/list/read responses and their downstream turns can change. K control, Scope, input identity and window settings are unchanged. E must check actual tool use, refresh S/H pins and rerun affected Secretary chains. Keep earlier versions separate. E's private artifacts were outside this package. Live generation on the candidate, PG, extended load, Linux, CI, independent review and deployment remain `NOT_TESTED` here.
