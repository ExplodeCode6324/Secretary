# #127 E2 · 私有证据归档回执 / Private evidence archive receipt

[中文计划](../../fix_20261213_issue127_task_research.md) · [English plan](../../fix_20261213_issue127_task_research.en.md) · [D 演练 / Rehearsals](d-harness.md) · [E1 实测 / Live validation](validation.md) · [恢复入口 / Restore](../../../../test_case/online/issue127/restore.ts)

2026-12-13 · ExplodeCode6324/Secretary · `codex/issue127-task-research` → `main` · 封包起点 / Packaging revision `efe3ee2` · **VERIFIED_PRIVATE_ARCHIVE**

## 范围与验读 / Scope and readback

- 收录 d1–d7、e1/e2 演练和两轮实测的冻结、原始请求和响应、首错、Store、逻辑备份与停机回执，以及 d5 既有恢复演练、AC5 两轮测试日志与物理集群、E 的复核和核清记录。d5 重复副本的 530 个成员一致，按一次运行计。保留全部原件。独立凭据、E 的解释器缓存和另有逻辑备份的临时物理库未入包。
- Included d1–d7, both e rehearsals and both live runs with freezes, raw requests and responses, first failures, Stores, dumps and shutdown receipts. Also included the prior d5 recovery, both AC5 test logs and physical clusters, E audits and reconciliations. All 530 members of the duplicate d5 tree matched. Counted it once. Retained all originals. Excluded separate credentials, E interpreter caches and temporary physical clusters covered by logical dumps.
- 核对归属、启动和停机身份、套接字及 `pg_ctl status` 退出码 3，去重后 25 库均已停机。对照检出内归档设置、既有私有记录和实时 SMB 挂载，确认目标为另一设备的私有目录。先本地打包并验读，再复制到新目录。两地均检查 gzip、全体成员与散列。从 NAS 解到新私有目录逐项核验，复查源清单未变。
- Checked ownership, matching start and stop identities, sockets and status code 3 for 25 distinct stopped clusters. Matched the configured destination and prior private record to a live SMB mount on a separate device. Verified the local package before copying to a fresh private directory. Checked gzip, all members and hashes at both locations. Extracted the NAS copy into a new private directory, checked every entry again and confirmed the source inventory remained stable.

| 对象 / Object | 数量或字节 / Count or bytes | SHA-256 |
| --- | ---: | --- |
| tar.gz | 38,152,036 | `f9906de3798f97dc2c3f1a89ca28007e7f401804ec1abf3342494e01d2ed691a` |
| manifest.json | 8,619 文件 / files + 385 目录 / directories | `48f4fda9f56aea678e4c1e7e446b42537ef48545dadea5d3b04390c8fd5b529d` |

**归档首错 / First archive failure.** 最终比对目录时多出 7 个 `._` 文件。保留失败记录，核对每个 AppleDouble 文件的格式、条目边界及与 7 个预期文件的一一对应关系。重新逐字节比较全部预期文件，NAS 上 `shasum -a 256 -c SHA256SUMS` 通过 6/6。附双语 RESTORE.md、归属、读回和恢复回执。定位记录私存。

The final directory comparison found seven extra `._` files. Retained the failure, checked the AppleDouble headers and entry bounds and matched one companion to each expected file. Compared all seven expected files byte for byte. All six checksums passed on the NAS. The package includes bilingual restore instructions, ownership, readback and recovery receipts. The locator stays private.

## 副本恢复 / Recovery from copies

Node 22.22.0 · PostgreSQL 18.6 · Pi `16787ad5b2dc748047f314ca1bfe7708f30f54f3`

```sh
env -i PATH="$PATH" LC_ALL=C TZ=UTC node --import tsx test_case/online/issue127/restore.ts "$LABEL" "$FOLDER"
```

在两个独立非部署检出，从验读副本逐轮新建恢复目录。11/11 份逻辑备份各恢复四表，44/44 组行数及摘要一致。重开 1,429 条 Log 事件，核对 CAS、事件载荷及冻结绑定。下表的回读数仅计恢复入口核对的已保存切片。

Used fresh recovery directories per run in two isolated development clones. Restored four tables per dump for 11/11 dumps. All 44 row counts and digests matched. Reopened 1,429 Log events and checked CAS, event payloads and freeze bindings. Reads below count only saved slices checked by the restore entry point.

| 运行 / Runs | 恢复版本 / Revision | 事件 / Events | 回读 / Reads | 原判定 / Original outcome |
| --- | --- | ---: | ---: | --- |
| d1–d3 | `c3dc385` | 105 + 133 + 133 | 0 | FAILED × 3 |
| d4–d6, fixture-e1 | `c3dc385` | 4 × 133 | 4 | FIXTURE_ONLY × 4 |
| d7, fixture-e2 | `cac8a3e` | 2 × 133 | 2 | FIXTURE_ONLY × 2 |
| live-e1 | `c3dc385` | 104 | 0 | FAILED |
| live-e2 | `cac8a3e` | 156 | 2 | 机械检查通过，E1 复核通过 / Mechanical pass, accepted by E1 |

- d 系列并行演练未冻结源码，仅证明上述版本兼容恢复。成功轮复验交付、两答、来源、回读和 SSE。失败轮的恢复入口只验基础记录、Log、CAS 与库，未补写答案。实测按各自准确提交和 Core 树恢复，完整版本见 E1。另在副本上仅调整离线复核脚本的路径，保留 e1 错误中原路径断言，按原始流重建的两份核清 JSON 逐字节一致。两份 HTML 各重建十个 pre 块，均与保存的 17,140 字节正文一致。e1 摘要耗尽、锚点未命中及追问 `NOT_TESTED` 保持原判。
- The parallel d rehearsals did not freeze source revisions. Their results establish compatibility with the listed revisions. Successful runs rechecked delivery, both answers, sources, reads and SSE. For failures the restore command checked only basic records, Log, CAS and database. No answers were filled in. Both live runs used the exact commits and Core trees documented in E1. A separate offline audit on copies changed only paths and checked the original e1 error path. Reconstructed reconciliation JSON matched byte for byte for both runs. Extracting ten pre blocks per HTML reproduced both 17,140-byte texts. The e1 summary limit, anchor mismatch and untested follow-up stand.
- 两份 AC5 物理副本分别以 `pg_checksums --check` 扫描 1,248 个文件，3,882 和 3,872 块，坏校验和均为 0。各用新私有 Unix 套接字启动，禁 TCP，核对系统标识、路径、用户和数据库清单。全部 13 个恢复实例均已关停，退出码 3。归档期间模型与网页派发均为 0。
- Physical AC5 copies each passed page checks across 1,248 files, with 3,882 and 3,872 blocks respectively and zero bad checksums. Started each on a fresh private Unix socket with TCP disabled. Verified system identifiers, paths, users and database inventories. All 13 recovery clusters stopped with status code 3. No model or web calls were dispatched during archival.
