# #127 A · 冻结接口与读取证据 / Frozen contracts and reader evidence

[中文计划](../../fix_20261213_issue127_task_research.md) · [English plan](../../fix_20261213_issue127_task_research.en.md) · [R2](plan-review.md) · [样例 / Fixtures](../../../../test_case/offline/issue127/a/samples.ts)

2026-12-13，`codex/issue127-task-research` → `main`，计划 / plan `35b3eaa`，R2 `1eb722e`。源码路径相对 / Source paths relative to [src/pi_secretary/src](../../../../src/pi_secretary/src/).

## 提案、工具和授权 / Proposal, tools and authorization

- [持久合同](../../../../src/contracts/contracts.schema.json) 与 [API v1](../../../api/v1/schema.json) 同步生成 `contracts.ts`、`api/contracts.ts`。`acceptance-checks.ts` 让两入口沿 #129 共用形状、提案指纹、继承、替换和 REDO。旧提案无需迁移，旧版封闭枚举读者须升级后再消费含新种类的记录。`RuleCommand` 改用等价的 if/then/else 保持 parameters 与 constraints 二选一，避免生成器丢失动作枚举。`remember_context` 仍限文件和 shell。
- The persisted and API schemas generate both TS contracts. Both entry points share #129 validation, request fingerprints, inheritance, replacement and REDO. No migration for old proposals. Upgrade strict readers before reading the new enum variants. The equivalent conditional in RuleCommand preserves the exclusive choice of parameters or constraints and retains action types in generated TS. Remember-context remains file/shell only.
- `{kind:"rfc_page_contains",query,text}` 仅 AGENT。query 限 80 字符，去掉两端空格后以 ASCII 字母开头，只含英文、数字和空格，合并连续空格，保留大小写。一个有效提案只允许一个规范查询。text 为 1–256 码点非空白原文短语，重复谓词按折叠空白后判定。沿用 32 KiB 检查总预算。Main 负责只选允许公开的标题词，字符过滤不能判断保密性。
- AGENT only. Each proposal admits one public ASCII title phrase (≤80 characters, letters, digits and spaces, leading letter after trimming, case preserved, repeated spaces collapsed). A literal nonblank anchor has 1–256 code points. Duplicate predicates compare after whitespace normalization. Checks share the existing 32 KiB budget. Main must choose explicitly public words. Syntax alone cannot determine confidentiality.

[rfc-request.ts](../../../../src/pi_secretary/src/rfc-request.ts) · `proposalRfcQuery(proposal)` 为 undefined 时不注册联网工具。存在时仍需逐次授权。/ Register these tools only for a defined query on the effective proposal. Each dispatch still requires authorization.

| 工具与输入 / Tool and input | 由宿主重建 / Host constructor | Action | parameters 按此键序 / key order |
| --- | --- | --- | --- |
| `rfc_search({})` · rfcSearchTool | `rfcSearch(query)` | `rfc.search` | `{query}` |
| `rfc_read({hit_id,find?,offset?,length?})` · rfcReadTool | `rfcRead(query,hit_id)` | `rfc.read` | `{hit_id,query}` |

B 用构造器的 `{action,resource,parameters}` 调用 auth.prepare，完整 HTTPS URL 为资源，精确规则用同一对象的 `store.put(parameters).sha256`。B 在 dispatch 前复查 scope、执行与 attempt、模式、权限、取消和指导，读页先在本执行已核对的成功搜索中唯一定位 hit_id。定位和分页只在本地进行。失败重开沿计划，不能把已派发请求当新请求重发。

B passes these three fields to auth.prepare. Use the full HTTPS URL as resource and the exact hash of Store JSON for strict rules. B rechecks ownership, attempt, policy, cancellation and guidance before dispatch. A read requires a unique hit from this execution's verified successful search. Location and pagination stay local. Preserve dispatch history across recovery per plan.

## 传输和存取 / Transport and storage

1. [rfc-transport.ts](../../../../src/pi_secretary/src/rfc-transport.ts) · `await fetchRfc(request, signal, transport?)`。B 在 `app.scheduler.rfcTransport?: RfcTransport` 暴露宿主注入点，构造后可设，调用签名 `(request,signal)`，D 可包装 `ietfTransport` 计数和限制真实派发。只允许固定的 HTTPS GET，单次连接，禁重定向，15 s，128/512 KiB 流式上限。先核对取消和归属，再入库。 / B exposes a host-only, post-construction scheduler.rfcTransport override for offline fixtures and D's counting wrapper around ietfTransport. Only fixed HTTPS GETs, one connection, no redirects, 15 s through the body, 128/512 KiB streaming caps. Recheck cancellation and ownership before persistence.
2. [rfc-receipt.ts](../../../../src/pi_secretary/src/rfc-receipt.ts) · `saveRfcReceipt(store,request,response,link?)` 返回 RfcReceipt。搜索省略 link，读页传 `{operation_id:searchOp.id,hit}`。B 把回执直接交 auth.finish，沿用 `operation.result` 的 Operation 载荷和 receipt 引用。`rfcSuccess` 只认 OK 与 NO_HITS，后者不可读页。已知失败保留 status 和受限原始字节，未知效果、取消、迟到结果由 B 单独处理。 / Omit link for search. For read, supply the search operation and its validated hit. Pass the receipt directly to auth.finish, retaining the Operation as the result event payload. Only OK and NO_HITS are successful and the latter grants no hit. Preserve status and bounded bytes for known errors. B handles UNKNOWN, cancellation and late responses separately.
3. `raw_ref` 为 application/octet-stream；完整页的 `text_ref` 为 text/plain，T 的 SHA-256 即 content_version。B/C 先校验同执行操作、参数、日志和授权，再用 `replayRfcReceipt(request,receipt,bytes,link?)`。bytes 接收 (ObjectRef,media)，调用方执行 CAS 完整性、访问和预算检查。先从搜索返回的 `search.hits` 取唯一命中，再校验页面返回的 `page`。异常视为未核验。/ Raw and T references use the indicated media types. T's SHA-256 is its version. B/C first authenticate operations, parameters, events and grants. Supply a bounded, integrity-checking CAS loader. Replay the search to obtain the unique hit before replaying the page. Fail closed on exceptions.
4. B 使用 `rfcToolResult(receipt,operation_id,event_id,read?)`，event_id 为该操作 result 事件。搜索返回顶层 hits（hit_id/title/pages）、total_count、more。读页传 `{args,page}`，返回 text、total、offset、next_offset、content_version、extractor、hit_id、search_operation_id。find 从 offset 起查首个字面命中，未命中 offset 和 next_offset 为 null，text 为空。默认 offset 0、length 2000，上限 4000 码点。共有 source=EXTERNAL、provider、action、query、url、status、http_status、truncated 和两个 ID。失败只加 observed_bytes，不注入错误正文。/ Search returns top-level hits and count/pagination metadata. Read takes args and replayed page, returns the listed text slice fields. Find starts at offset. A miss yields null offsets and empty text. Defaults are 0 and 2000, maximum 4000 code points. Shared fields identify the external operation and result event. Failure reports observed bytes instead of injecting the error body.
5. C 只接受 `{kind:"operation",operation_id:readOp.id}` 的读取指针。核验使用 [rfc-page.ts](../../../../src/pi_secretary/src/rfc-page.ts) 的 `matchRfcPage(page,check.text)`，成功把四个区间字段展开到以下 CheckEvidence。完整未命中时省去四个字段，返回 FAIL。受损、截断、结构不支持均为 NOT_VERIFIED。D 独立按 T 重建，Main 以 event_id 和 offset 回读。/ C binds a read-operation pointer and spreads the four match fields below into CheckEvidence. A complete miss omits the ranges and yields FAIL. Damage, truncation or unsupported markup yield NOT_VERIFIED. D independently reconstructs slices in T. Main rereads by event ID and offset.

```ts
{kind:"rfc_page", source:"EXTERNAL", url, operation_id, event_id,
 search_operation_id, extractor:"rfc-pre-v1", content_version,
 bytes:String(text_ref.bytes), start, end, offset, end_offset}
```

[start,end) 为 UTF-8 字节，[offset,end_offset) 为 Unicode 码点。合成样例 / UTF-8 byte and Unicode code point spans in synthetic fixtures

| T | Anchor | Bytes | Code points |
| --- | --- | --- | --- |
| original | too many requests | [7,27) | [3,23) |
| splitOriginal | too many requests | [7,79) | [3,75) |
| realBreakHtml 的短包装 / shortened wrapper | `Content-Type: text/html <html>` | [47,231) | [47,231) |

C/D 沿用 #144 的 SourceRead 投影，`source:"log"`、`provenance:"EXTERNAL"`、`event_id`、`body_hash`（T）、`body`、`offset`、`total_length`、`next_offset`。此处 truncated 指展示分页。/ C/D reuse the listed #144 SourceRead fields. Here truncated describes presentation paging of an intact T.

## 执行记录 / Execution

Node 22.22.0，按 [IETF 只读 v1](https://datatracker.ietf.org/api/) 复查，`node --import tsx --input-type=module` 调用 fetchRfc、parseRfcSearch、parseRfcPage、matchRfcPage。匿名 GET 无模型、无凭据。下表为开发探测，E 另行冻结。/ Direct anonymous GETs through the reader, no model or credentials. These development probes are separate from E's live freeze. All responses were 200, with no Content-Encoding header.

| 对象 / Object | Bytes | ms | SHA-256 |
| --- | ---: | ---: | --- |
| [v1 JSON](https://datatracker.ietf.org/api/v1/doc/document/?title__icontains=HTTP%20Status%20Codes&type=rfc&limit=5) · 1 hit, rfc6585 | 969 | 991 | `a4efe8f01e48225f666112587f0854475d09176f062715cd6620504c24107e84` |
| [HTML](https://datatracker.ietf.org/doc/html/rfc6585) · fixture capture 07:25:38 UTC | 62814 | 914 | `b0118de4f5525fe0534cd5ce4c85a0dd4adb4f1007ff566caa9aae8774c9bfb5` |
| realBreak · pp. 2–3 | 337 | — | `c65d9966e977c853238f956f9237d6fa16400d19660170e4ab8e73a1a2cfb034` |
| HTML · final probe 07:26:58 UTC | 62814 | 4461 | `7e6e28037537496663a59be4ce121b521268d11d94188ccf56f98d439ab8b019` |
| T · both pages, 10 pre, 17138 code points | 17140 | — | `e76d251d40364af144356232e2a0665bea475610c1ff57ca55f55c7f37448e00` |

两次 HTML 原始摘要有变化，原因未核验。两份 T 一致；完整原文中的跨页锚点为字节 [4256,4440)、码点 [4254,4438)。样例仅保留该边界及合成包装。按标题、页数、正文容器、分页标记和命中编号检查，结构不支持时保留原始字节并返回 INVALID_PAGE，C 按 NOT_VERIFIED 处理。/ Raw HTML hashes changed for an unverified reason. Both T hashes matched. The full original's cross-page span is bytes [4256,4440), code points [4254,4438). The fixture keeps only the boundary in a synthetic wrapper. Unsupported title, page count, container, page furniture or hit identity yields INVALID_PAGE with retained raw bytes and NOT_VERIFIED in C.

```sh
npm install --save-exact --ignore-scripts --no-fund --no-audit parse5@7.3.0
npm run types:generate
npm run api:generate
npm run check
npx tsx --test --test-concurrency=1 "test_case/offline/issue127/a/**/*.test.ts" "test_case/offline/issue129/a/**/*.test.ts" test_case/offline/issue8/api.test.ts test_case/offline/issue17/authorization.test.ts
```

- 依赖锁定 parse5 7.3.0 和 entities 6.0.1，两个生成命令通过。首轮 `check` 失败，rfc-receipt.ts:157 TS2322 状态类型扩大，改为字面量后复测已消除。复测仍剩 task-evidence.ts:198/250/255/256 的 TS2339，新谓词缺少 C 包分支，待集成复测。
- Pinned the parser and transitive dependency in package-lock.json. Both generators passed. Initial type check failed with TS2322 in rfc-receipt.ts:157 and four TS2339 errors in task-evidence.ts. Preserving the literal status fixed TS2322. Retests still report those four pending C's predicate branch and integration.
- 先行双入口 4/4、读取 7/7；追加真实分页样例后与 #129 A 合跑 24/24。最终定向 49/49，0 跳过（#127 A 12、#129 A 12、API 与授权 25）。包括真实 Store 与 CoreClient、模拟流、取消、15 秒超时信号替身、长度和格式边界。NOT_TESTED 包括 B 授权派发和恢复、C 结果和 Main 回读、D/E 真实模型、全量、部署及整体记忆性能。
- Initial proposal 4/4 and reader 7/7. With the actual page boundary and #129 A, 24/24. Final targeted run 49/49 with no skips (#127 A 12, #129 A 12, API and authorization 25). Used real Store and CoreClient plus transport fixtures, including cancellation, a mocked 15-second deadline signal, format and byte limits. B dispatch and recovery, C verification and Main reread, live-model acceptance, full suite, deployment and overall memory performance remain NOT_TESTED here.
