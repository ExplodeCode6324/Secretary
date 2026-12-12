# #145 WP6 · 私有证据备份回执 / Private evidence backup receipt

2026-12-12 · Candidate `62d1c41e463be8cd6b64065992bec2c55b47c270` · Target `main` · [WP6 results](wp6.md) · [WP0 history](wp0-history.md) · [Isolation and recovery](../../fix_20261212_issue145_consciousness_alignment.md#6-隔离恢复与证据)

## 范围与归属 / Scope and ownership

本次封存续测前的 P1–P11 与 WP0 自有证据，包括冻结构建、请求及响应、首错、日志、journal/CAS、SQL dumps、恢复演练和停止回执。归档前逐一比对 192 个原有 PostgreSQL 实例的本地归属记录，确认所有实例停止，且原有工作进程均已退出。续测使用的新记录见下文的独立增量。原有证据与已保存的备份保留。

This snapshot predates the subsequent live continuation and covers P1–P11 and evidence produced by WP0. It includes frozen builds, requests and replies, original failures, logs, journals and CAS objects, portable SQL dumps, rehearsal records and shutdown receipts. Owner records and local process status confirmed that all 192 original PostgreSQL instances and the original WP6 workers were stopped. Source evidence and existing backups were retained.

WP0 本轮产出的 43 个文件已保全。327 个只读历史成员缓存以及对应的两份归档和两份清单，通过私有恢复索引引用既有 NAS 原件。逐一核对原件、清单、缓存文件的大小和 SHA-256。私有索引保留缓存别名到原始成员的映射。归档范围排除凭据目录和依赖目录，并检查了 2,001 份原始 reservation 的凭据字段。

The archive includes 43 WP0-produced files. The private recovery index maps 327 read-only cache members and their two packages and two manifests to existing NAS backups. Sizes and SHA-256 matched for originals, manifests and cached members. Credential and dependency directories were outside the two source roots. A structured scan of 2,001 request reservations found no credential fields.

首轮打包因冻结源树的 npm 设置文件触发检查，确认仅有两项非凭据设置后重新打包。首次 NAS 写入在空占位阶段因 SMB 将普通文件显示为仅属主可访问的 `0700` 而中止，复核既有归档和重试目录权限后在新目录完成复制。

The first packaging attempt flagged a frozen npm settings file. Its two non-secret settings were verified before repackaging. The first NAS attempt stopped with an empty placeholder because SMB presents owner-only regular files as `0700`. Existing backup permissions were checked before retrying in a fresh private directory.

## 备份与恢复校验 / Backup and recovery verification

| Check / 核对项 | Result / 结果 |
| --- | --- |
| Private NAS and source ownership / 私有挂载及源归属 | Verified configured mount, independent device and owner-only destination |
| Local archive and NAS readback / 本地压缩包及 NAS 复读 | 390,558,247 bytes, SHA-256 `2765d8ba92813de7d06994805a6925b300db44189039e3ead998671649b5980e` |
| Complete manifests / 完整清单 | 126,057 files and 5,980 directories; full local and NAS member inventory, SHA-256 and metadata checked |
| Portable SQL / 可移植 SQL | All 91 dumps decoded offline |
| Isolated SQL imports / 隔离 SQL 恢复 | P3 T4 baseline, P8 T4 candidate and P10 T5 candidate independently imported from the NAS copy. Row counts and digests matched for all four tables in each import. The new checker cluster was stopped. |
| Selected arm readback / 选定轨迹复读 | Six archived arms checked with the offline inspector for request evidence, replay and source references. |

私有恢复索引和验收回执与归档一起保存在本地和私有 NAS，记录包校验、原始归属、历史来源、恢复位置及操作方法。P5 的原始恢复首错继续保留，该 dump 已确认可解码。三个前缀的离线恢复检查保留原有中断状态。首次表摘要检查遗漏 SQL 驱动的逐行对象封装。使用原校验口径在新实例重做后三个恢复均通过，两次校验实例均确认停止。后续真实续测见下文的独立增量。

The local and private NAS copies have a recovery index and verification receipt with the archive digest, ownership evidence, historical source mappings and restore instructions. The P5 dump decoded, and its original restore failure remains recorded. The three independently imported prefixes retain their original interruption states. The first verification omitted the SQL driver’s row-object wrapper from the digest calculation. Repeating the imports with the original verifier’s row representation matched the archived table digests. Both verifier instances were confirmed stopped. The continuation increment is recorded below.

## 续测独立增量 / Continuation increment

本地与同一私有 NAS 各保留一份续测独立包。范围为 P12–P15、P3 T5 对照镜像、配套日志、三条续测租约与完整的续测恢复目录。增量私有索引记录原包摘要和依赖关系。公开[续测清单](wp6-continuation.json)的 SHA-256 为 `1e6c90052bda8093c28050ca55849b2ebe7739c4b049936777d4b2d6856074aa`。归档前已核对 39 个新增实例和镜像关联的两个历史 PostgreSQL 实例的私有归属及停止状态，确认续测 worker 已退出。

The independent continuation package is stored locally and on the same private NAS. It contains P12–P15, the mirrored P3 T5 control, run logs, the three continuation leases and the complete continuation recovery directory. The private index links the digest of the original archive. Owner records and process status confirmed shutdown of the 39 new PostgreSQL instances, the two historical instances referenced by the mirror, and the continuation workers.

| Check / 核对项 | Result / 结果 |
| --- | --- |
| Local and NAS full readback / 本地与 NAS 全量复读 | 108,786,414 bytes, SHA-256 `59377d5f8c0b0161e752527bebfb84a0a33b209915a55034a1ddfde9c41f1706` |
| Complete manifests / 完整清单 | 31,566 files and 2,030 directories. File content hashes and member metadata matched the saved manifest. |
| Terminal receipts / 终态回执 | P12 T4 baseline `2ed261f2` and candidate `2252ed15`, P13 T5 `e29a80df`, P15 owner recovery `b022f5f5`. Full digests matched the public inventory. |
| Offline readback / 离线复读 | 20 SQL dumps decoded. The pinned inspector checked six arms, with five outputs matching their original reports byte for byte. The archived mirror files matched the original P3 T5 control byte for byte. |
| Isolated SQL imports / 隔离 SQL 恢复 | Imported all four terminal snapshots from the NAS copy. Row counts and digests matched for all four tables in each snapshot under the original database timezone. The checker cluster was stopped. |

P12 两组容量失败、P14 恢复演练首错，以及 P13 续测与 P15 人工授权恢复的各自证据均保留。私有恢复索引、归属和本地与 NAS 校验回执与增量包保存。两份包可在新的离线目录中按索引合并重建私有阅读现场。

The increment preserves both P12 capacity failures, the initial P14 rehearsal failure, and the separate P13 continuation and P15 owner recovery records. The increment carries its private recovery index and ownership and verification receipts. The index describes how to reconstruct the evidence in a fresh offline location from both packages.
