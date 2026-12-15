# Issue #8 · P13 增量 R3 · 仅在请求超窗时裁剪，安全裁剪不足后强裁

[English](fix_20261216_issue8_overflow.en.md) · [本轮记录](evidence/issue125-integration/p13-core.md)

Core 8c6f0d0607704eefe59df06bd14dcba52e8351e7，codex/benchmark8-p13-hard-cap → main。Master 四条规则和最新强裁要求取代 CONTINUE、R2 与原 35% 拒发。保持 300000、原触发和节奏、普通 30% 整理、估计器、提供商、任务权限与准入。只改变活动视图，不迁移旧域。

**P 主机与 S 读端。** 保留普通整理、独立裁剪帧、索引追平、失败、待处置提案和原召回权限。普通处理后按 Main 真实策略、工具、冻结头、保护后缀和有效基线计量。不超过 30% 正常继续。高于 30% 至 35% 记录超 30% 量。高于 35% 记录两项超量。历史预览包括带活动轮的显式维护均不额外裁剪。能发就继续。仅在完整下一请求经普通处理后仍超可用预算且高于 35% 时，在本次发送前立即调用 A，包含首次超窗。复算能发即发，仍高于 35% 亦同。仍超真实预算保留原拒发。完整发送检查、已存槽、重试机会和完整性阻断不变。删除硬拒令牌及专有恢复、设置、撤回、重估门禁。保留跨崩溃意图，两种结果均终结，重复准备和重启对未变请求不重复处理，变化请求仍须核算。新提示要求按需查有权限的 Log，承认可能无法取得原件，不新增读取权。

**写读接口。** 沿用 context.hard_limit v1、所有者、检查点绑定、预算标志、原因与证明字段。before 是普通整理后完整预算，after 是对应最终预算。新增必填 basis = HISTORY 或 MAIN_REQUEST、over_30_tokens 和 over_35_tokens = max(0, before.estimated_tokens - floor(before.usable_input_tokens * percent / 100))、trimmed_tokens = before.estimated_tokens - after.estimated_tokens、数组 forced_groups。核验非负安全整数、每意图唯一结果，额外裁剪须真实超窗并绑定活动检查点。删除 sent 与 settings_capacity_blocked。零裁前后相同、差额零、无作业或删除。变更新映射须正差额。计入真实指针开销，不混入普通节省，不推断派发，不记录正文。

**A 独立选择与证明。** A 负责 context-hard-cap.ts、context-projection.ts、crop-publication.ts 及必要新辅助文件。P 向 buildHardCap 传 basis。A 返回现有候选和 forced_groups。不符合真实超窗条件时跳过两轮。先按原可召回策略尝试至 35%，维持此类退出原证明和水位。仍高于 35% 时从最旧历史原文继续，强裁不依赖索引、单项召回、覆盖或完成证明。历史工具请求与完整结果为不可拆的一组。保留系统、宿主控制结构、记忆头、完整当轮、权限和原始记录。不删除原件、不推进覆盖或处置提案、不为已删组生成指针、不引入任意工具回放。失败留在日志。首次达到 35% 或达到结构允许的最佳底线时停，按实际预算复算。完整性损坏仍阻断，单纯缺乏召回资格不阻止强裁。

每个 forced_groups 元素为 {start,count,sha256,input_ids,unattributed}，零基坐标基于规范化历史前缀，只扣除本次安全输入和回复，尚未替换本次工具指针。以 Store hash 计算该有序切片 JSON.stringify 摘要。验证顺序、完整组、出现次数、协议、结构及输入身份，标签、附件和已认证 Settings 包装均绑定。不能归属的历史用户项标记 unattributed=true，不据文本猜测。先重放强裁，再验证剩余工具替换，过滤已删组的待签发指针。仅安全退出和新指针需要索引追平。发布前和重放共用按帧证明。A 提供字段公共校验。P 负责 context-assembly.ts、main-loop.ts、memory-maintenance.ts、host.ts、hard-limit.ts、settings.ts、attachment-withdrawal.ts、instructions.ts、test_case/online/issue125/hard-exits.ts 和必要读端联动。

**E/B、T 及 D。** S 和 B 分别保留 hard_inputs 与 forced_groups，在去重前检查到相邻实发请求为止，两类移除的输入均否决自然退出，存在不可归属用户移除时自该点起该会话不授予受影响的退出证明。缺证、冲突、不完整均不能通过。保留来源和证据绑定、真实超限、首错、UNKNOWN、隔离与准入。B 撤下拟议硬拒例外与绑定。T 改写旧硬拒及空闲强裁用例，覆盖四种情形、等值与加一、当次超窗、无索引、零裁、仅安全、混合、仅强裁、历史工具整组、无孤儿指针、当轮完整、实发请求、真实超限、崩溃重启、重复准备、权限和伪证。D 同步双语文档。独立计划通过后仅做隔离合成局部验证、改动文件类型和格式。禁止完整测试、cold、预检、实发、旧域、设施、CI、推送与暂停实验。既有判定不变。

**追加约束。** 从已验证且仅应用一次的上级映射和普通回执出发，发布仍绑定原始完整检查点前缀，当前后缀逐字节不变。后续裁剪、设置及重启不得复活已隐藏项。强裁来源按位置与当前前像绑定，不要求 Log 可取回。保持组顺序，检查裁前后完整工具语法和首条消息合法性。不得留下首条孤儿工具结果或失去问题的助手回复，必要时继续移除关联完整组至下一合法用户边界或原有记忆头，不补造占位。已准备或已保存的槽不临时改裁。保留原请求、身份、未决派发保护、重试限制与完整原生校验。

R3 计划独立静态复核 agy PASS_PENDING_CI。采纳意图恢复顺序、按内容和选项去重、安全阶段最佳结果及首条消息合法性检查。复核描述中的仓库边界在此更正。B 及其 formal/secretary/native-store.ts 属于独立 secretary-benchmark 仓库，S 测量读端属于 Core。实施、定向测试与实际提交复核另记。
