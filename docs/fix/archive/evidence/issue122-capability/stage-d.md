# Issue #122 阶段 D 实施候选

[English](stage-d.en.md) · [本地 PR 与验证回执](stage-d-local-pr.md)。2026-12-05，Master 已接受 A/B/C 并授权 D1–D4，采用新工作流。D1–D4 已实现，修订候选待本机 Claude 回审及 Master 终审；未运行 E 供应商实验、未推送合并部署或关闭 issue。

## 覆盖与未完成

保留 M1–M6、C01–C16、R/X 的观察覆盖。D 交付程序，不给产品记忆能力标 PASS。真实 C3 r5 编译仍为 E1 18 run/84 观察、E2 324/1215（含18跨episode观察）。实际质量、长负载、普通维护前提及完整 C16 留待 E/F；真实时钟归 #125。R01弱源、development-exposed及同族裁判局限不变。

Secretary和Prok仍缺所需同进程/同Bot原生转录轮换，按源码证据UNADAPTED；pi已有new_session并已实现。Prok通过Host原生stdio MCP暴露同schema沙箱工具，明确mcp_meta_tool差异，不用Shell/Read代替。不将这些条件差异混成因果排名。

## 准确候选与实现

benchmark **846b042095c652d1b622d6eb1926345a07977bc1**，codex/issue122-stage-d → main；D基线21e900b，保留已接受未合并ABC历史。D1 f4a722b交版本化编排、item隔离、来源/正文资源、多边界、条件own-write超时、失败完整分母和封存。D2 04a13a6→797d4ee接三原生runtime、效果账本、X读取、同域进程和实际容量；pi真实new_session、Prok原生MCP与非流式auto_review均有实测。D3 fcb940a实现36控制/72检查、效果优先、完整处置、重评和分母分列报告。

D4 2d924e2→8c15aab接通正常 `npm run benchmark -- measure-v2 all --config ...` 及prepare/run/grade/report/export/stop。一次配置，无需手搬题/评分包；正式路由匹配C3，scripted-native显式标记且限loopback。native prepare/run复用cleanSource拒绝脏候选，冻结来源/配置/runner/judge与实际容量。保留v1，另按授权最小修复启动stop与500ms轮询间的竞争。

## Master 决定及 Claude R1 修订

R1为CHANGES_REQUIRED，原意见与首错保留。Master批准B1仅纠正C3 pi一个错误假设并实现验证，r5替代旧“无new_session/固定UNADAPTED”条款；原r4私有快照保留，样本/题目/答案及其他合同不变，当前handoff顶部已加生效更正。Master批准B2 Host原生MCP接线，三臂同名同schema，Prok额外披露meta-tool通道，实际调用产生效果账本。B3拒绝脏候选并重跑clean准确版本，原未提交运行只作首轮历史；最终24个runner哈希全匹配准确提交。B4实际触发Prok auto_review，clean见证3次stream:false。

r5 manifest摘要为107f6a0e72ae143cc6d888775767ebd46bc71c28d8252af92368a64511e493a6；final-hashes摘要为538e4501c7a148c4f7a7ca46abbba522aad3c4b571fe13536a0e042674ac9716。

## 验证与保留首错

最终clean候选三臂真实runtime+正常CLI整合 **4/4无skip**，覆盖pi同进程轮换/退出面报告、MCP实际效果、Prok auto_review、同域进程更换及容量。CLI完成3 run/12观察、20次本地目标请求和12次pinned Hermes本地裁判请求，故意错误脚本回答12项均FAIL；禁用目标/裁判重建报告一致。均为程序证据，不是记忆分数，无供应商调用。797d4ee阶段D1–D4聚焦 **44/44无skip**，TypeScript通过。

最终冻结 `npm run verify`：**630项，625通过、0失败、5默认跳过，退出0**，1355秒；包含此前4项源检查失败的legacy用例。另启用最终三臂native+CLI **4/4无skip**（152秒）；真实pinned reader no-pyc在D3 **18/18**中通过。此前615/4/5轮与后续因并发改动再次失效的partial retry均留存；后者保留BEFORE_PROVIDER_SEND/physical_send:false后SIGINT，均不计最终验收。前两轮检出缺子模块登记、共享node_modules软链接被旧sandbox拒绝，均通过同pin登记和本检出依赖副本修复，不放宽sandbox。首错保留；4个遗留PG逐PID/路径核实后仅停止，数据保留。

独立Core文档初测4项因子模块未初始化缺README，同pin初始化后806页/7460链接0错误、本地化通过；最终回执新增文件另核对，不照抄旧213错误。完整私有日志/摘要/回执保留在D4目录；最终native run为f6f253f0-af7a-4cec-a642-528862fc6ee9。

## 交付边界

双方codex/issue122-stage-d目标main，从main快进保留ABC。Core D文档以c0a141a为比较基线，复制的新工作流改动不混入提交。失败新run，不重派未知效果，不修改历史证据或敏捷数据。最终Claude结论及Master终审仍待完成；不授权E、不关闭#122。

冻结C3的exit紧接process_restart，probe前没有live_request，故三臂C16 M1/M2仍均为UNRESOLVED。D2额外post-rotation fixture只证明接线，不能计作C16覆盖。pi host_context/summary的ABSENT来自同一0message观测，不是独立三见证。

最终复核R4为PASS_PENDING_CI，代码认可，最终回执待复核者确认及Master验收。D2后续3061d70/846b042校验实际Host工具schema、精确CallMcpTool来源及参数、过期readiness和matcher退役。同UID私有socket只是纵深防护，不是对同UID恶意进程的OS隔离；同参重试可能绑定较早同参wire ID，尚未证明Host并行乱序时不会因退役拒绝后到调用。

D4 36f6d37确认冻结C2无canary字段，从items哈希派生sentinel仅封入私有plan；实际C3整plan误传被阻断，附加标记经校验后追加，不改题答。此机制不保证侦测去掉标记的局部答案泄露，主要防线仍是target/scoring结构隔离。

授权D3集成修745aae1：reader加Python -B及对子进程PYTHONDONTWRITEBYTECODE=1，解决真实CLI在严格封存时遇到临时pyc重命名的首错；不忽略必要证据缺失。真实reader no-pyc和最终CLI通过。
