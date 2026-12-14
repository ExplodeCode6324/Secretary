# f13 第二个摘要作业的到期机会 / Due opportunity for the second f13 summary job

2026-12-14 HKT · [原实测 / Original trial](f.md) · [复核 / Review](implementation-review.md) · [送审 / Local package](local-pr.md) · [归档 / Archive](archive.md) · [索引 / Index](../../README.md)

本次只验证容量阻塞后的处理机会。F 原始主分母 14 条、12 条到达脚本终点，另 2 对照，统计不变。未补原题余下输入。上一阶段的 906 个确认响应单独保留，本阶段新增 8 个。Pi 固定于 `16787ad5b2dc748047f314ca1bfe7708f30f54f3`。

This increment checks the recovery opportunity only. Keep the original fourteen primary runs, twelve completed scripts and two separate controls unchanged. Remaining scenario inputs were not delivered. The eight new responses are separate from the previous 906 confirmed responses. The Pi pin is listed above.

**原结果。** S4 `16adad0ef4303126d25a1a9ef9f86e7736557960`，H2 `af8a32880e876e97a17b12c03e6224f70c68c01c`。原 f13 仍为 INCOMPLETE，保留 STILL_BLOCKED_AFTER_RETRY。第一个摘要作业从 0 覆盖至 50，在原定退避后提交。第二个作业从 50 覆盖至 148，6 片中的第 3 片候选 2361 B 超过 2048 B，关闭时未到首次重试时间。该时点 1 个输入已认领，未向主模型发出该输入的请求。无关更新在途干预仍缺测，独立 S5 对照另计。

**Original result.** The S4 f13 attempt remains INCOMPLETE. The first summary covering 0–50 committed on retry. The second covering 50–148 failed at fragment 3/6 when its candidate required 2,361 B against a 2,048 B limit. Its first retry was not due when the driver stopped. One claimed input had yet to reach the Main model. This attempt still lacks the intervention. The separate S5 control keeps its own denominator.

**后继边界。** 原最后空闲保存点在 130，只有 9 个请求。终止帧 299 已有 20 个完整响应、无未知槽。按标准 resume 合同该差异会被拒绝，未回退或补写保存点。独立验证器在原 S4、同 Pi 与依赖的非部署克隆中，用完整停机副本、原 PG dump 及四表校验打开同域、同会话。原件不写。用关闭摘要独占登记一个后继。App.open 只重绑待审操作持有人和会话 epoch。按真实墙钟用 App.pump 启动已到期的原作业，沿正常 host.drain 处理原输入。没有新输入、批准、外部执行或手动重置。验证范围止于该轮和原输入。积压的对齐到期保留，未做该轮对齐调度或后续步骤。

**Successor boundary.** The last idle save at frame 130 contained nine requests. The stopped ledger at frame 299 held 20 complete responses with no unknown slot. The standard resume guard rejects that mismatch. No checkpoint was rewound or synthesized. A separate verifier on the original non-deployed S4 checkout and pinned Pi dependencies reserved one successor against the original closing digest. It restored the full stopped state and the PG dump, checked four tables and opened the same domain and session without modifying the original. App.open rebound only the pending operation owner and session epoch. App.pump ran the already-due job and the normal host drain completed the original input. There was no new input, approval, external execution or manual reset. The queued alignment opportunity and subsequent scenario steps were outside this observation.

**实测。** UTC 12 月 13 日 22:42:13.701 到期，12 月 14 日 01:03:41.048 在后继观察到，间隔含停机。retry_round 0→1，未重发完成片 1–2。第 3–6 片分别 1542、1294、1254、1250 B，均不超过 1638 B。第 339 帧提交，351 同一周期完整、提取合并，352 正常裁剪，353 解除容量阻塞。首个主请求估算 41067 / 86808。01:05:14.804 第 393 帧，同一输入与循环处理完成，从输入接收起 9173.578 秒（含停机），从后继打开起 93.759 秒，从本次机会观察起 93.756 秒。索引随后追至 393/393。四个原输入各受理和处理一次。原待批保持待批，Main 新提一笔同域变更，两笔均 WAIT_AUTH / NOT_STARTED，无投递。答复正确说明两批待审，但笼统声称 World 尚无记录忽略两条已有的有效笔记。这里证实同链可恢复，未验证持续在线时会在原计划秒点解阻，不推断其他负载无饥饿。

**Observed recovery.** Due at 22:42:13.701 UTC on December 13, this opportunity was observed after downtime at 01:03:41.048 UTC on December 14. Retry round 1 kept fragments 1–2. Fragments 3–6 required 1,542, 1,294, 1,254 and 1,250 B against 1,638 B. The same job committed at frame 339, its cycle completed with extraction merged at 351, and normal cropping at 352 lifted the block by 353. Main's first request used an estimated 41,067 of 86,808. At 01:05:14.804 the original loop handled the same input at frame 393, 9,173.578 s since input receipt including downtime, 93.759 s from the successor opening and 93.756 s from observing the opportunity. Index catch-up reached 393/393. All four inputs had one admission and one completion each. The original pending change stayed pending. Main proposed one more in the isolated domain. Both remained WAIT_AUTH / NOT_STARTED with no delivery. The answer correctly identified two pending batches but overlooked two live World notes when claiming no records existed. This establishes recovery on that lineage. Exact on-time recovery without downtime and absence of starvation under other workloads remain untested.

**额外用量 / Incremental usage.** 同服务同模型，8 个新增 Go 响应，4 个普通摘要、1 个提取、3 个 Main。原 20 个不重复计入。prompt 50,918，缓存 24,192，未缓存 26,726，输出 7,049，其中推理 5,194。usage.cost 为 0 美元，list_cost 为 0.01662174 美元。/ The same service and model returned eight new Go responses, four summary, one extraction and three Main. The 20 prior responses are excluded. Of 50,918 prompt tokens, 24,192 were cached and 26,726 uncached. Output totaled 7,049 including 5,194 reasoning tokens. Reported cost was USD 0 and list cost USD 0.01662174.

- 原关闭 / Original seal `4d064a83269ab1e1274f7660d156dee425aad3637685a5445f974df972d4ab96`
- 增量冻结 / Extension freeze `cec3e0be5cc16ba116ad7a4c3d004bc7575a36ed858ff885f5df3204f01ba05a`
- 后继关闭 / Successor seal `ab8b9ce0afe478e654ed4bdff7e3540c68a4f056409932e3ea216411b5a8d001`

截至 12 月 14 日 01:11:28 UTC，官方日汇总尚未显示新增响应，入账进度 UNKNOWN。项目合计 914 个唯一确认响应，另有 f01b 的 1 个历史未决槽。未因汇总滞后补发。后继私有清单 SHA-256 `f65b41d28fcad1112949d30565561dfd015672607eecfdeb5df27b1914d71312`，3,283 项，37,343,499 B。

At 01:11:28 UTC on December 14, posting to the daily aggregate remained UNKNOWN. Across the project 914 unique responses were confirmed. One earlier f01b slot remains unresolved. No request was resent. The successor allowlist above excludes the original evidence package.
