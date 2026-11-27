# #122 原生对照执行记录

[中文计划](../../fix_20261127_issue122_native_comparison.md) · [English plan](../../fix_20261127_issue122_native_comparison.en.md)

2026-11-27 启动。Core 050c3ce1、benchmark f5ac0d0，两个实验分支均以各自 main 为目标。采用 Master 追加指定的 pi-hermes-memory；保留 ProkBot 原生记忆及执行器，在 benchmark 交付可复用本地运行时。

首次观察 Codex 周额度已用 70%，窗口 10080 分钟；agy 1.5.18 模型列表确认 gemini-4-neon-high，Gemini 组显示周剩余 99.98%、五小时剩余 99.90%。均为账户级读数。首件、实验与终验尚未执行。

计划 R1 已送网页 Claude Opus 5.5 Extra。Master 已明确授权计划通过后直接实施，首件合格、冻结条件核实后实测；首件质量异常立即停。Core 专用检出首次文档检查发现 4 条已有索引链接指向未初始化的 pi 子模块。按原 SHA 初始化后通过（7322 条本地链接，127 份本地化来源均为最新）。两次原始输出已私存。

旧 #122 会话的 R1 为 CHANGES_REQUIRED。六项意见已写入两种语言的计划：思考档位、配对客户端正常投递、同一 Bot 下的新对话、dreaming 与安全挂载、pi 工具和会话可见面、并行包额度合并记账。依 Master 新规则，R2 将完整修订版作为附件交全新 Opus 5.5 Extra 会话独立复核。项目工作流规则单独提交 ae7323bd。

benchmark 改动前基线：从 f5ac0d0 独立检出按 README 初始化受测子模块并 npm ci，npm run verify 通过，333/333，跳过 0；测试时长 940.737 秒。此前已合并 PR #3 与本轮范围不同，其开发聊天的账户额度变化只作历史参照。

独立新会话 R2 要求修订 pi 退出/排空语义、原生重试与回退，以及 ProkBot 对话边界。R3 已补充各目标的检测与测试，送审后 Master 选定同一 Bot 原生压缩、Host 重启、重连，同域保留 Bot 记忆，单列旧上下文残留。B 启动前将此决定交给同一计划复核会话。
