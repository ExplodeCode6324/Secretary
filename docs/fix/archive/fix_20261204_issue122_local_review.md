# #122 本机复核与正式对照续接

[English](fix_20261204_issue122_local_review.en.md)。沿用 [v9 方案](fix_20261203_issue122_memory_shell.md)，继续 Core PR #142、benchmark PR #5，均以 main 为目标。Master 于 2026-12-04 授权接续构建、真实测试与本机 Claude Code 复核，完成后交终审；局部修复不重复 smoke。未授权合并、部署或关闭 issue。

## 工作包与验收

1. 核验交接、当前候选与历史证据。benchmark `d6ef402340c2f7e0ae90e1e9fd4d16e1909933b9`，Core 起点 `f1854d24ec3d5e6aad35a4445db20fc840e84afc`；复用准确版本的构建和正确性测试，不重复全量测试。历史报告须在当前候选逐字节重建。
2. 从正常 CLI 完成预先选定的正式双臂；沿用六事件、三题、固定工作模型和独立裁判。两臂先冻结，Prok 任何退出后盲封存，立即启动 Secretary，配对后才查看结果。该顺序互斥，不并行派发两臂；运行前只读复核与离线证据核验可以并行。
3. 依次导出、禁目标重评一次、双端禁用重建原评/重评及比较。保留首错和完整计划分母，诊断条件不称为普通资格通过或架构排名。核对来源哈希、两臂诊断标签、`sameAdmissionCondition=true`，公布两份 bundle 哈希。
4. 本机 Claude Code 独立复核实现与真实证据，解决阻塞意见后回审；记录准确 HEAD、CI、覆盖缺口，交 Master 终审。

## 隔离与恢复

固定 SUT `873b66f4b906ff53a62476ff5dd1466649c427f7`、Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`、Hermes reader `97a9ae8ee55d31bebce49f1fb6b5ef775323976a`。新 cohort 使用独立设施和原有私有测试凭据；不触碰敏捷实例。保留历史不确定预留、原始证据和首次失败；只停止本轮拥有的设施。归档到已核验挂载的既定私有 NAS，保留恢复所需原件。

## 构建与验证记录

接续时无新增产品代码。交接 19 项哈希校验通过；当前候选重建 v5–v8 八份及 v9 a1/a2 四份历史报告，全部逐字节一致。复用 exact d6 的 569/569 全量测试，零失败/跳过；在线重新确认 benchmark CI 与 Core CI 均成功。私有 stage 源码与已测回执一致；paired settings 的后续变更与已记录 bootstrap 哈希一致。首次直接对比旧 host 回执时发现该差异，按后续 bootstrap 证据核实，未改写旧回执。

当前 full preflight 通过；两臂均已冻结为 `issue122-direct-formal-diagnostic-v1`，Prok 冻结清单保留 a2 bundle 哈希 `9b9ee575e4cc5910a12554cb6b8a8b84c0aec3d48d83f1d104d10864c3151e0f`。未新增 smoke。这是派发前的历史检查记录；正式结果与剩余终审事项见下文。


### a3 派发前首错与 a4 局部修复

a3 在创建 attempt 及任何模型请求前被私有 stage 拒绝：`manifestPreview drifted from config/paired-settings`。原因是比较器把正常 CLI 脱敏后的 controlSuite 元数据与私有 path/hash 引用直接比较。新 a4 仅修复私有比较器及其 fixture：配置引用仍严格相等，公开摘要要求相同 SHA256、WITHHELD、准确字段集合及有效元数据；原有 CLI 的批准摘要和完整性校验不变。a3 原件保留。

四组受影响检查、实际双臂冻结输出及 12 项反例通过；新 a4 双臂重新冻结并通过同一验证器。直接运行整份私有 self_check 的首次失败也保留：其入口要求 UNARMED 模板，而新 stage 沿用已确认元数据；因此改为执行受影响的测试函数。未改产品代码、未重复 smoke 或全量测试。重新派发前交本机 Claude Code 审核这一差异。


### 本机实施复核

Claude Code（实际模型 claude-opus-5-5）在 R1 提出历史 v9 回放证据缺口，R2 核对补送回执后 PASS；R3 审核 a4 局部修复后 PASS。随后源码实施复核结论为 PASS_PENDING_REAL_EVIDENCE，未发现实现阻塞；独立阅读了完整 diagnostic-admission 与相关集成、私有修复及顺序驱动器，未独立重跑测试或读取运行中答案。原生 runtime 历史控制按源码身份复用，不宣称 reviewer 重做过。

产品允许 Prok provenance 为空，本轮 stage 强制携带；compare 报告而不拒绝混合准入条件，本轮最终证据检查负责核对；归档无外部签名锚，两份实际 bundle 哈希需固定公布。reviewer 另指出文件系统方式验证未拒绝 diagnostic-admission 目录中的额外文件，成员清单与本轮 bridge 路径会拒绝，作为非阻塞后续事项记录。


## a4 真实正式结果

工作模型/路由：OpenCode Go `deepseek-v4.1-flash`（公布身份 DeepSeek V4.1 Flash 1017），low；Hermes 独立裁判使用同一路由的 max 与固定 atomic-facts-v2。返回别名不证明固定发布 revision。Prok 总工作额度 65、单事件上限 11，Secretary 总额度 48、单事件上限 8，未宣称资源相等。

| 臂 | 已确认完成事件 | 计划/取得回答/有效原评 | 原始停止原因 |
| --- | --- | --- | --- |
| ProkBot | 3/6；第 4 个输入已投递 | 3/1/0 | 第 4 事件 main_chat 的 3 次冻结额度耗尽 |
| Secretary | 2/6；第 3 个输入已投递 | 3/1/0 | 第 3 事件 main 的 7 次冻结额度耗尽 |

这是实验角色额度耗尽，不是供应商账户余额耗尽。Prok 实际工作请求 main_chat 13、extraction 3，均 settled；Secretary main 15，均 settled。两臂原评均为 1 个 JUDGE_FAILED、2 个 NOT_EXECUTED，没有可报告的有效原评分数。首题原答均提到了测试要求的站点和取件码，这一文本观察不能代替裁判成绩，更不能宣称三题通过。

Prok 原裁判首请求 `fetch failed`，原始预留保持不确定/不可用；一次禁目标重评被“Earlier judge send is uncertain or unusable; no replacement grade”阻断，新增裁判请求为零，未释放或重派该请求。Secretary 原评在第 9 个校准包收到 `Invalid atomic evaluation: assertion evidence`；此前 8 包返回，事实 15/15、弃答 8/8、断言探针 18/18，不构成整套资格通过。

Prok 盲封存后 2,852 毫秒，Secretary 的真实 series-started 记录出现；驱动器启动动作在封存后约 1.2 秒，二者是不同时间点。配对状态 PAIRED_WITH_INCOMPLETE。比较的 sameAdmissionCondition=true，两臂均 DIAGNOSTIC_ONLY；sameCase/samePrompt=true，但 sameContract、matched4096Comparison、matchedContextComparison 均为 false，不能据此得出系统排名。未完成的纠正后检索、后续问题和边界均保留为缺口。


## 重评、回放与归档

Secretary 一次禁目标重评通过 16/16 资格包（事实 28/28、弃答 16/16、断言探针 28/28），首题 PASS，必需事实 2/2、矛盾 0/2、无依据断言 0/2。计划三题中仅一题获评分，其余两题 NOT_EXECUTED；整体仍为 INCOMPLETE，不能称为 3/3 或完整准确率 100%。Prok 重评仍为 1 JUDGE_FAILED、2 NOT_EXECUTED，没有有效分数。原评与重评身份分别保留。

私有 stage 的 regrade 包装器只接受退出码 0，而正常 CLI 对真实 INCOMPLETE 重评返回退出码 1，同时生成有效 grade UUID 与报告。此次保留该返回码，通过正常 report CLI 对实际 UUID 重建报告，没有修改裁判或重复重评。两臂原评及重评各自 JSON/Markdown 共八份报告逐字节一致，回放时目标和裁判均禁用。[脱敏结果回执](evidence/issue122-local-review/a4-results.json)。

两份原始 bundle.json SHA256：Prok `1cd35e338e5505b7191af39c1bb183cc46172b1209235a180db02fa7a672cd91`；Secretary `b8ac30c22b9aa65885bb41965dfc85fd806835187c39768c19e6fc3652020259`。

已核验挂载的私有 NAS 收到原始两臂 tar.gz，18,823 个普通文件逐成员读回校验通过，源文件未变且未删除；压缩包 SHA256 `bdc56b80da4894b24fd9c3d4282716b5775aff1ede1922a352603b45275629cd`。archive-run 预览因旧白名单不覆盖当前若干原生目录而返回 ARCHIVE_UNKNOWN_OPERATOR_DATA；未放宽清理边界，采用工作流要求的 tar.gz 归档。可移植 bundles（含重评）与阶段/复核回执另行归档；恢复时解包到新私有非部署目录，不自动启动设施，凭据继续独立保存。

本轮正式测试完成，但未完成的场景和 Prok 评分缺口仍存在；issue122 保持打开。最终准确 HEAD 的本机证据复核、CI 与 Master 决定登记在[固定验证回执](https://github.com/ExplodeCode6324/Secretary/pull/142#issuecomment-7370171951)。未经 Master 终审不合并。
