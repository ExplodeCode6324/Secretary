# #129 私有证据归档回执 / Private evidence archive receipt

[Candidate acceptance](acceptance.md) | [Local review package](local-pr.md)

2026-12-13 · ExplodeCode6324/Secretary · `codex/issue129-task-evidence` → `main` · 基线 / Baseline `b4fd38db282083342447684fb3cd4a6f6569607d` · 封包时产品版本 / Product at packaging `7ccbcc7ce1521180a4573497560042ea939d572f`

## 归档范围 / Scope

- 历史证据包含可归属的 A 测试及生成日志、C 首次编译错误、C 和 D 隔离演练、e1–e3 冻结和实测原始记录、D 回归日志、E 回归与首错。保留工作树内 E 回归的三个物理数据库目录和各轮可用逻辑备份。A 的依赖和一次性编辑脚本、解释器缓存、独立凭据及工作树外的临时数据库目录留在归档范围外。核对了 22 个历史 PostgreSQL 的归属和停机。
- Historical evidence includes attributable A test and generation logs, the first C type-check error, isolated C and D rehearsals, e1–e3 freezes and raw run evidence, D regression logs, and the E regression and first failures. The package holds three physical E regression database directories within the checkout, plus available logical dumps. A's dependencies and one-off editing scripts, interpreter caches, independently managed credentials, and temporary PostgreSQL directories outside the checkout were excluded. Ownership and shutdown were verified for 22 historical PostgreSQL instances.
- 最终回归独立封包。包括冻结清单、原始 TAP、各组结果、静态检查、首次预检失败、生成物验证、停机回执和物理数据库。源证据清单的 1,459 项散列一致。
- The final regression is a separate package with freeze metadata, raw TAP, grouped results, static checks, the first preflight failure, generated-output verification, the shutdown receipt, and the physical database. All 1,459 entries in the source inventory matched.

## 完整性与恢复 / Integrity and recovery

两包均为 `VERIFIED_PRIVATE_ARCHIVE`。本地验证后复制至独立设备上的已挂载私有 NAS。历史本地 benchmark 归档配置文件缺失。已对照当前检出的归档设置、现有本机私有归档目的地记录及实时挂载，确认同一根目录和仅属主可访问权限。全量验读了两包的 gzip、成员清单和散列，再用 NAS 副本在新私有目录解包并逐项复核。原件保留。

Both packages are `VERIFIED_PRIVATE_ARCHIVE`. They were verified locally and copied to the mounted private NAS on a separate device. The former local benchmark archive configuration file was absent. The current checkout's archive setting, an existing local private destination record, and the live mount confirmed the same root and owner-only access. Both gzip streams, member inventories, and hashes were read back in full. Every file was checked again after extracting the NAS copies into fresh private directories. The source evidence was retained.

| 包 / Package | 文件和目录 / Files and directories | 压缩字节 / Compressed bytes | SHA-256 |
| --- | ---: | ---: | --- |
| 历史证据 / Historical evidence | 7,324 / 168 | 31,363,801 | `046758e76b592c0566f5cecf52cbe1cc2f62ea447a0248348222c68b1e105080` |
| 最终回归 / Final regression | 1,460 / 42 | 12,166,012 | `31080206e55c0385856ea5326b2fa5681a43d752d92272857d80fc236d5fb7d9` |

- 历史包的 10 份逻辑备份均从 NAS 副本恢复，逐表匹配原始行数与摘要。第一次恢复校验沿用本机默认时区，表摘要不匹配。保留首错，并在新的 UTC 校验实例通过。历史包中的三个物理目录已逐文件验读，物理重启为 `NOT_TESTED`。
- All 10 historical logical dumps were restored from the NAS copy. Row counts and digests matched for every recorded table. The first checker used the host time zone and produced a digest mismatch. Its failure was retained, and a fresh UTC checker matched the source. All members of the three historical physical directories were checked. Physical startup of those directories remains `NOT_TESTED`.
- 最终包的物理数据库从 NAS 副本解包后通过 PostgreSQL 页校验。扫描 1,248 个文件、3,882 个块，坏校验和为 0。副本在新的私有 Unix 套接字启动，身份和数据库清单与原记录匹配，随后关闭并确认 `pg_ctl status` 返回 3。三次校验启动的实例均已关停。
- The final regression's physical database passed PostgreSQL page checks after extraction from the NAS copy. The check scanned 1,248 files and 3,882 blocks with 0 bad checksums. The copy started on a fresh private Unix socket, matched the recorded identity and database inventory, and shut down with `pg_ctl status` returning 3. All three verifier instances were stopped.

每份归档随附 `manifest.json`、`SHA256SUMS`、`verification.json` 和双语 `RESTORE.md`。机器专属归档位置存于私有定位记录。归档恢复只重建既有证据，归档期间没有发出模型请求。

Each package carries `manifest.json`, `SHA256SUMS`, `verification.json`, and bilingual `RESTORE.md`. Machine-specific locations are kept in the private locator records. Recovery reconstructs existing evidence. No model requests were sent during archival.
