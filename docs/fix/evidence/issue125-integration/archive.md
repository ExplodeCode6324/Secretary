# #125 G · 基包归档和隔离复算 / Base archive and isolated replay

[索引 / Index](../../README.md) · [送审 / Review package](local-pr.md) · [实测 / Live cases](f.md) · [中文计划](../../fix_20261213_issue125_integration.md) · [English plan](../../fix_20261213_issue125_integration.en.md)

2026-12-14 HKT。私有 NAS 基包，版本边界为 Core `93f40c75`、benchmark `af8a328` 及三个本轮支线。后续文档和补测单列。两库增量 Git 备份以公开 `ecea5c2`、`8e2acce` 为前提，隔离恢复核验五个引用和 Git 对象。归档按清单读取，排除凭据、活动数据、物理数据库、原生镜像、外部受限源码和部署资产。保留首次失败、旧版、未完成和未决记录。

The private base ends at Core `93f40c75`, benchmark `af8a328` and three issue branches. Later documentation and retests are separate. Both incremental Git bundles restored from the public bases `ecea5c2` and `8e2acce`, with five refs and Git object checks. The allowlist excludes credentials, active data, physical databases, native images, restricted external source and deployment assets. Original failures, older versions, incomplete and unresolved records remain distinct.

| 项目 / Item | 回执 / Receipt |
| --- | --- |
| 本地 tar.gz → 私有 NAS → 隔离恢复 / Local tar.gz to private NAS and isolated restore | 128,788 files, 2,827,658,330 bytes, gzip 756,562,588 bytes |
| Archive SHA-256 | `8f82f0cf0640cc6edb17dd312dc5e3561b28386255339944a5fae221c376283a` |
| Manifest SHA-256 | `2f24564a38e8635ccf2803a23aac40f3f93743b66c8a0e39f02c0f63aec5b712` |
| Offline restore helper SHA-256 | `293bee58c3517f3bb49099568d4e84c0d3405479277ed854d2a587ebfc938ed2` |

核对 SMB 挂载、同设备和私有访问，回读整包和清单，逐项核对常规文件、路径、字节和 SHA-256。停机检查覆盖 Core 原 PG 92 个、恢复 PG 91 个及 benchmark 原 PG 15 个。c14 先于 journal 失败，无逻辑备份。106 个逻辑备份全部离线展开，复核各自已有的独立 PG 恢复证明。G 不启动数据库、虚拟机或服务。最终库存和关机取自 X3/V 回执。

Verified SMB mount, device and private access, full archive and manifest readback, regular files, paths, sizes and SHA-256. Shutdown checks covered 92 original and 91 restored Core clusters plus 15 benchmark originals. c14 failed before its journal and has no dump. All 106 logical backups decoded offline, with the earlier isolated PG restore proofs rechecked. G started no database, VM or service. Guest shutdown and empty inventories use X3/V receipts.

在新的非部署目录用 Python 3.14.2 恢复，核对锁文件、递归固定点和 Node 22.22.0。按原锚点执行 Core 只读报告、F 封存检查，benchmark 双禁派发执行 measure-v3 report 或 prefix，并逐项比对退出码与原始输出。绝不续派。私有包附重建步骤。

Restore to a fresh non-deployment directory with Python 3.14.2, verify lockfiles, recursive pins and Node 22.22.0. Use the original external anchors with the read-only Core report and F sealed checker. Run measure-v3 report or prefix with both target and judge disabled and compare exact outputs and exit codes. Never resume. The private package contains the reconstruction instructions.

- Core 92/92。C 35、D 18、修复后模拟 7、F 32。共 56 FIXTURE_ONLY、15 REVIEW_REQUIRED、21 INCOMPLETE。F 保留 f01b 的 1 个 UNKNOWN，8 个独立探针另核摘要。预演先纠正临时缓存路径和漏装的 Core Pi 固定点，随后 c03 首次发现早期报告字段差异。C 有 19 份共 352 条请求指标，经证实每条仅多三个 null 字段 allowance、billedTokens 和 goSession，排除此三项后逐字段一致，其余 73 份原始报告字段均一致。旧报告未改写。
- Core 92/92 covered 35 C, 18 D, seven revised simulations and 32 F reports. Totals were 56 FIXTURE_ONLY, 15 REVIEW_REQUIRED and 21 INCOMPLETE. F retains one f01b UNKNOWN. Eight probe digests were checked separately. A wrong disposable cache path and missing Core Pi pin were corrected in rehearsal. c03 first exposed the early schema difference. In 19 C reports with 352 metric rows, the only additions were three verified null fields per row, allowance, billedTokens and goSession. All original fields matched, as did the other 73 reports. No old report was rewritten.
- K 25/25 封存报告字节及退出码一致，E 8/3、X3 6/4、修复后 4/0，共 18 COMPLETE、7 INCOMPLETE。X1 两份封存与 X2 三项对照重算一致，E 旧 dev 的修订切片断言单列。X3 两个 U 前缀证明独立一致，E pi64 仅校验原始状态、输入和首错摘要，三者均仍中断。
- K matched 25/25 sealed reports by bytes and exit code, with 18 COMPLETE and seven INCOMPLETE across E 8/3, X3 6/4 and repin 4/0. Both X1 seals and three X2 controls matched. The revised E dev slice recheck is separate. Both X3 U prefixes verified independently. E pi64 matched state, input and failure digests only. All three remain interrupted.

## G 增量 / Independent NAS supplement

2026-12-14 HKT。与原基包独立。增量清单含 3,297 个文件、38,135,983 字节，压缩包 9,844,130 字节。核对 SMB 挂载、整包与清单，按路径、字节和 SHA-256 逐件回读，隔离恢复和禁派发重算后再核全部成员。Core 991bfc77、benchmark 0680062c 的文档增量从基包 Git 对象恢复并通过 fsck。两份文档快照均非新增实测版本。

The separate supplement contains 3,297 files (38,135,983 bytes, 9,844,130 compressed). Verified SMB mount, archive, manifest and every member by path, size and SHA-256, then rechecked after isolated replay with target and judge disabled. Documentation snapshots at Core 991bfc77 and benchmark 0680062c restored from the base Git objects and passed fsck. Neither is an additional measured version.

- Archive SHA-256 `3ecd75fa951b4bacb456edf6249479a749107c8634bc6950b0e811d0c054bf1b`
- Manifest SHA-256 `fdc31fdcaf3d1237d0ec844728354ab5c1c1eef8e5bf1810da7b77a7a889b6a2`
- F13next allowlist SHA-256 `f65b41d28fcad1112949d30565561dfd015672607eecfdeb5df27b1914d71312` (3,283 entries)
- Successor seal `ab8b9ce0afe478e654ed4bdff7e3540c68a4f056409932e3ea216411b5a8d001`

[f13 后继 / Successor](f13-recovery.md)  · 按 S4 和原始关闭锚点核对三个模拟封存和一个真实后继，逐字节核对原 299 帧及 20 对已确认调用。八个原／恢复 PG 已停，四份逻辑备份可读，四表摘要一致。保留 trial-2 中断和基包 f13 未完成。真实后继另有 8 个响应，复算本身未增加任何请求。

Four successor seals verified on S4, three simulated and one live. All retain the exact original 299-frame prefix and 20 confirmed request-response pairs. Eight PG clusters stopped, four dumps decoded and four-table proofs matched. The interrupted trial-2 and incomplete original f13 remain unchanged. The live successor adds eight responses. Replay sent nothing.

**c14**。原题于 journal 建立前失败，原封存未带逻辑备份。单独对已停库做隔离克隆，克隆和全新库仅启用私有 socket。确认无用户对象和大对象，补存空库逻辑备份。克隆、空库和导入后 SQL 输出摘要一致，两个验证库均已停，原库数据树摘要不变。未增加应用恢复证据。

c14 failed before journal creation with no contemporaneous dump. An isolated clone and a fresh database used private sockets only. No user objects or large objects existed. The supplemental logical backup matched the clone and fresh empty database after restore by normalized SQL digest. Both verification clusters stopped. Original data hashes were unchanged. This adds no application recovery evidence.
