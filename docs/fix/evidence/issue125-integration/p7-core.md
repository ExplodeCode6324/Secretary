# #125 × benchmark #8 · P7 C7 同段反馈 / Same-segment feedback

2026-12-15 HKT · `codex/benchmark8-p7-feedback` → `main` · [方案与 R11](../../fix_20261214_issue125_integration.md) · [Plan and R11](../../fix_20261214_issue125_integration.en.md) · [W05–06](w05-w06.md) · [P5](p5-core.md)

## 实施 / Implementation

[普通摘要](../../../../src/pi_secretary/src/summary.ts)沿用原系统提示、原始分段和授权判断。仅新 v3 计划在完整响应被拒后，用同段冻结输入只读检查。[提示合同](../../../../src/pi_secretary/src/summary-output.ts)将九个缺项和新项引证各占一位，三位十六进制码后附 SHA-256，绑定合同、作业、来源、段号、分段内容、先前事项、原错误及镜像标记。零位集保留原反馈。授权函数只收窄读取的事项类型至语义时间，执行逻辑未变。维护在恢复时传入作业标识，错误不跨段，成功清除。严格驱动分支换至本轮，拒绝 P3–5。同步[现行文档](../../../memory-and-prompts.md)。

The original system instructions, packing and authorization checks remain in place. Only new v3 plans inspect an already rejected complete response. Nine missing-field bits and a new-item citation bit fit in three hexadecimal digits. A digest binds them to the contract, owner, frozen input, segment, prior items, original error and mirror marker. Zero preserves the existing guidance. Only the TypeScript input type for authority checking changed. It reads the semantic time. Recovery checks the owner before requesting or publishing. Successful segments clear the hint. The [driver](../../../../test_case/online/issue125/plan.ts) accepts this branch and rejects P3–5. See the [current English documentation](../../../en/memory-and-prompts.md).

## 聚焦验证 / Focused verification

- 无凭据、独立 PG18、Unix socket，`node --import tsx --test --test-concurrency=1`。原五份 `issue125/summary-*.test.ts` 和 `issue145/closeout-feedback.test.ts` 22/22。新增 [feedback](../../../../test_case/offline/issue125/summary-feedback.test.ts) 7/7。增强重试槽与持久化字节断言后，feedback 和 [lifecycle](../../../../test_case/offline/issue125/summary-lifecycle.test.ts) 13/13。三组有重叠。 / Isolated scripted tests passed in overlapping groups of 22, seven and 13.
- 1,024 个位集枚举，叠加全部旧类别最长 508 UTF-16 单元，符合转义预留。原 v1/v2 提示和响应恢复、重启后损坏拦截可核。有据改述补真实引文通过。另两组仅移除无据新增或连同伪引证移除，事实、约束和冲突均保留。 / All 1,024 masks fit the existing reserve. The longest combined hint used 508 UTF-16 units. Tests recover stored legacy responses, block corruption and preserve the fact, rule and conflict across each of the three scripted repairs.
- 第 4 段双错，重启前后离线构造相同请求键和字节，核实唯一到期请求及持久化内容。纠正后提交、提取合并、四条来源证明、实际裁剪 127260→79910、重算可容纳，两条输入各处理一次。再失败耗尽和待裁决均无证明且保留原文。仅测试 Store 注入时钟。 / Segment four retained the first three segments. Offline reconstruction matched the due retry and its saved bytes. Correction led to commit, merged extraction, four proved sources, a real crop and one successor for both inputs. Exhaustion and pending review kept the original protected. Time injection is confined to fixtures.
- 首次重试字节断言误取第 5 段，改按段号查找。新夹具先误把固定长度当超限、以接收事件代替当前可见来源、漏传来源引用。分别按计划上限、输入消息事件和原引用修正。 / First attempts compared the wrong segment, assumed a fixed size was over limit, cited the acceptance event and omitted required references. The corrected fixtures use the actual segment, budget, visible message and retained references.

## 准确提交门槛 / Clean-head gates

按 [P5 清单](p5-core.md) 143 份原件差集只增加 `test_case/offline/issue125/summary-feedback.test.ts`。137 份受影响集、4 份 projection、3 份在线目录无实发用例串行，144 份清单按相对路径排序，每行一个，末尾 LF，SHA-256 `6a57e1ab2c6edf106ba0b53a5c593b44db751f1241d4ac8f38e04a07920437dc`。同头跑 `npm run check`、`npm run docs:check`、上述测试、双禁禁网 W03 与 W06 原件对照。全部满足才按 [P4 入口](p4-core.md) 核七档、matrix、全新标签 `simulate … cold 128000`、故障、重启、停域和双禁报告。执行后私有索引绑定准确头、逐项结果、首错和复测，封存后不改头。

The P5 manifest gains only the feedback test. Run type and documentation checks and the three serial test groups on a clean commit. Verify the 27 W03 segments and four W06 summaries independently against their own original inputs offline. Require all gates before a fresh matrix and fixture seal. The private handoff binds that exact commit to the expanded list, actual outcomes, shutdown and replay receipts. No edits after sealing.

**NOT_TESTED** · 真实模型改善、共同窗、九项实测、正式执行和评分。实施复核、CI、终审与合并另计。 / Live model improvement, shared window, nine live items, formal workload and scoring remain untested. Implementation review, CI, final approval and merge are separate.
