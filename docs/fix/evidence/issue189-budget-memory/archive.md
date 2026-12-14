# #189 D2 · 私有归档与恢复 / Private archive and restore

[中文计划](../../fix_20261214_issue189_budget_memory.md) · [English plan](../../fix_20261214_issue189_budget_memory.en.md) · [驱动记录 / Driver evidence](driver.md)

2026-12-14 HKT。候选 K1 为 `601838551a4d51150efca1970fb73515666bdbeb`。在本地生成 tar.gz，经 SSH 写入已核实的私有 NAS，再从 NAS 读回整包和旁证。服务端校验 ext4 挂载、目录属主 `0700`、文件 `0600`、ACL、SHA-256 和 gzip 完整性。在全新非部署目录解包，逐项比对路径、类型、权限、字节数和 SHA-256。

The local tar.gz and its sidecars transferred to the verified private NAS over SSH and were read back in full. Server checks covered the ext4 mount, owner-only `0700` directories and `0600` files, ACLs, SHA-256 and gzip integrity. Extraction into a fresh non-deployment directory verified every path, type, mode, size and SHA-256.

| 回执 / Receipt                           | 结果 / Result                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 压缩包 / Archive                         | 43,992,331 bytes · `e161c167688f1255bcc15bd15b901f9f489a6ef724b8b1171382d017317cf37b`                                          |
| 清单 / Manifest                          | 21,815 files · 6,850 directories · 223,743,717 file bytes · `0946fa074fe7f0163242277c3488fbb3286ea35c4303a43b87ead9efb29bb96e` |
| 归档验读回执 / Verified readback receipt | `cbf2bf09703fa8625781639091576335502b12c548676fbdbe1c3c062e779a72`                                                             |
| K0 原联验包 / K0 companion archive       | 17 checksum entries · `85ca6e5b63a4d7283b96836493c338b1cb2bf19a68e4b345d8485075306cab8a`                                       |
| K1 原联验包 / K1 companion archive       | 23 checksum entries · `851640812b0ab51e72d4cfc85404b0f71211690f610d3c4a335af94a1778d06e`                                       |
| X 固定点增量 / X pin supplement          | 1,525 checksum entries · `eefee3aa3a1f78272043b061883eb4365f62f8890a70229d12fb7e77a606ccba`                                    |

归档收录 A/B、集成与修复、两版候选全验、driver 及 C/C0 私有证据。保留首错、TAP、journal、CAS、授权观察、隐藏的防重台账和 post 回执。本轮 benchmark 有 156 个验证归属的设施记录。秘密筛查覆盖解包成员及离线解出的 SQL，排除凭据、`pg.testpass`、物理 PG、依赖缓存、敏捷和其它轮次。46 份 fixture 运行记录仅在归档副本将 `/database/password` 换为占位符。来源原件保留。

The archive includes A/B, integration and repair evidence, both candidate verification runs, the driver and private C/C0 material. It retains first failures, TAP, journal, CAS, authorized observations, hidden dispatch ledgers and post receipts. Ownership was verified for 156 benchmark facilities. Screening covered nested members and decoded SQL. The allowlist excludes credentials, `pg.testpass`, physical PG, dependency caches, the agile deployment and other rounds. Only archived copies of 46 fixture records have `/database/password` replaced by a placeholder. Source files remain in place.

复核停机 108 个 PG，其中 Core 54、driver 原库 19 和恢复库 13、K0/K1 联验 10、X 增量 12。一次 driver 前置启动因 locale 失败，首轮测试日志留存。该库没有正常停机回执，D2 单独核实了所有者、进程、PID、socket 和控制文件。解包后核对 13 条 driver 关闭清单、2,584 项原始 Core SHA-256 清单条目、三个联验内清单和 27 个逻辑备份。逻辑备份均完整离线解码，原有逐表恢复回执随包保留。

Shutdown checks covered 108 PG clusters: 54 Core, 19 driver originals, 13 driver restores, ten K0/K1 companion fixtures and twelve X fixtures. One driver preflight failed to start under the original locale. Its first test log is retained and the normal stop receipt is absent. D2 checked ownership, process, PID, socket and control data separately. After extraction, all 13 driver closures, 2,584 original Core checksum entries, three nested manifests and 27 logical dumps verified. The dumps decoded offline and the previous per-table restore receipts remain in the archive.

在 NAS 回读副本用 K1 只读工具复算，K0/K1 模拟及 C cold/Task 四份报告逐字节吻合，独立 probe 审核也吻合。D2 未启动数据库或发出模型请求。最初对原始清单的路径假设有误，已按内包根目录和 Git 源码边界纠正。NAS 预检还发现继承的 setgid 位，传输前清除。首轮日志和恢复步骤保留在私有回执中。

Read-only K1 replay from the NAS copy reproduced four byte-identical reports for K0/K1 simulations and C cold/Task, and the separate probe audit matched. D2 started no database and made no model requests. Initial validation handled nested paths and Git source manifests incorrectly, then corrected their roots. NAS preflight found an inherited setgid bit and cleared it before transfer. The first logs and restore instructions are retained privately.

## K2 增量 / K2 supplement

2026-12-14 HKT。K2 `ec24400a5b174a86322038fa36574f47fb9fa2eb` 独立成包。范围包括 K2 全验和 cold 模拟、78 个新 benchmark 设施及一个仅有控制锁的租约用例、carry 的两个文件、F1/F2 定向证据和 X 的 PinK2 包。与基包清单核对零重复成员。23 份 fixture 运行记录仅在归档副本替换 `/database/password`。逻辑备份和内包成员通过秘密筛查。[F1](f1.md) · [F2](f2.md)

K2 has a separate archive for full verification, the cold simulation, 78 new benchmark facilities and one lock-only lease control, both carry files, F1/F2 targeted evidence and the X PinK2 package. Comparison with the base manifest found zero duplicate members. The archived copies of 23 fixture run records replace the `/database/password` field. Secret screening covered decoded SQL and nested members. [F1](f1.md) · [F2](f2.md)

| 回执 / Receipt                           | 结果 / Result                                                                                                                |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 增量压缩包 / Supplement archive          | 16,248,210 bytes · `880202f5a8db690a0c4e37c2254a1a40201e5c5684f1bc59fb779177112312ff`                                        |
| 清单 / Manifest                          | 8,813 files · 3,327 directories · 86,307,981 file bytes · `2cfc2ad71df342a30792b16a59eafb73fc8c9afc2ec00ee7baa80ef502b1463b` |
| 归档验读回执 / Verified readback receipt | `8489083be8ed2b1c167edb61040ba965dc6b046b112b46652164dcaadad98bcd`                                                           |
| X PinK2 包 / X PinK2 archive             | 642 checksum entries · `90336a12f982a6cc727319bd9fd8f9e6f5ef948ae60b5fe47ecf964b98f5552e`                                    |

在 NAS 服务端核验 ext4、属主目录 `0700`、文件 `0600`、ACL、整包校验值和 gzip 后，经 SSH 完整读回，在全新目录逐项解包核对。复核 33 个专用 PG 已停，校验 K2 关闭清单、18 项 K2 清单、17 项 F1 清单、F2 公开 TAP 摘要及 8 份逻辑备份。逻辑备份完整离线解码。首轮归档预检将仅有锁的租约用例计为普通设施，并从启动参数推断所有 socket 设置。更正清单分类、核对实际配置后通过，首错记录留在私有位置。

Server checks covered the ext4 mount, owner-only directory and file permissions, ACLs, archive checksums and gzip integrity. Full SSH readback and fresh extraction verified every member, the K2 closure, 18 K2 and 17 F1 checksum entries, the published F2 TAP hash and eight offline-decoded logical dumps. All 33 dedicated PG clusters were confirmed stopped. Initial checks misclassified the lock-only fixture and assumed socket settings came from startup arguments. Both checks were corrected against the actual evidence. The first errors remain in the private record.

从回读副本逐条复算 K2 全验，2,089/2,089。K2 cold 报告和独立审核逐字节一致。将基包回读副本中对应的 K1 证据与本增量在隔离目录合并后，carry 复算与原回执逐字节一致。D2 复验只读，K2 证据为模拟与离线核验。

The readback TAP confirmed all 2,089 cases passed. The K2 cold report and independent audit matched byte for byte. The carry audit also matched byte for byte in a separate directory combining the verified K1 evidence from the base readback with this supplement. D2 replay was read-only. K2 evidence covers simulations and offline checks.
