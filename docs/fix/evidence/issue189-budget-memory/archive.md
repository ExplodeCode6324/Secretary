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
