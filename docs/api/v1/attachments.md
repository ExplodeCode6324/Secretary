# 本地图片附件

所有附件接口沿用本机 owner 认证与当前数据域。仅接受静态 PNG/JPEG，按原始字节完整解码校验，拒绝动画、MPO（含部分手机生成的 HDR gain-map JPEG）、HEIC、尾随字节与其他格式。原图不做转码、缩放或去 EXIF，原始元数据会随图片发给所选模型 provider。

## 导入与发送

1. 调用 `POST /api/v1/attachments/import`，提交 `request_id`、绝对 `source_path`、`expected_sha256`、十进制字符串 `expected_bytes` 与展示名 `name`。路径末端须为普通文件（不可为符号链接），Core 不删除源文件。
2. 响应 `202` 表示容量预留已落盘。轮询 `GET /api/v1/requests/{id}`，待状态变为 `COMPLETED` 并取得 `attachment_id` 后再清理客户端临时文件。导入队列直接从 `QUEUED` 转入 `COMPLETED` 或 `FAILED`；遇不确定 IO 错误保留 `QUEUED` 并返回 `ATTACHMENT_IMPORT_RETRY_REQUIRED`，恢复后按原 ID 与完整载荷重试。
3. 调用 `POST /api/v1/messages` 使用新 `request_id`、`text` 与有序 `attachment_ids` 发送消息（支持纯图 `text=""`，拒绝纯空白正文与重复附件 ID）。已就绪的 `attachment_id` 可复用重送；源文件后续变动不影响已提交的 CAS 原件。

`GET /api/v1/attachments/{id}`、timeline 与消息内容返回轻量元数据；`GET /api/v1/attachments/{id}/content` 返回经完整性校验的原始二进制（带 `ETag`、`no-store`、`nosniff`，不支持 range）。运行时内容损坏返回 `410 ATTACHMENT_UNAVAILABLE`；启动重放时缺失或截断的 CAS 引用会使 `Store.open` 失败。列表投影检查文件存在性与长度，详情、下载、准入与模型发送均做完整哈希校验。

## 预算与驻留

默认配额如下，可通过 `SECRETARY_ATTACHMENT_<大写字段名>` 向下收紧（不可超过默认值）：

| 字段 | 默认上限 |
| --- | ---: |
| `file_bytes` | `5242880` |
| `side` | `4096` |
| `pixels` | `4194304` |
| `message_count` | `4` |
| `message_bytes` | `10485760` |
| `reserved_bytes` | `1073741824` |
| `import_count` | `10000` |
| `wire_bytes` | `25165824` |

容量满时仅拒绝新导入，不影响重送已有附件，当前无自动清理或过期淘汰。

`SECRETARY_VISION_BUDGET_PROFILES` 为 JSON 数组（默认 `[]`），每项精确匹配 `provider`、`api`、`model` 与规范化 `baseUrl`，并声明 `version=1`、`tokens_per_image`、`max_side`、`max_pixels` 与非空 `source`。未匹配时 `capabilities.attachments.allowed=false` 且发送报 `ATTACHMENT_BUDGET_UNCONFIGURED`；不支持识图的模型报 `ATTACHMENT_MODEL_UNSUPPORTED`。

图片驻留采用 **K=0** 策略：像素仅保留在当前处理循环、工具迭代与冻结请求重放中；输入 `HANDLED` 后的新循环仅保留“本请求无像素”的认证元数据，追问如需看图须显式复用 `attachment_id`。摘要仅读取正文与未识图元数据，承诺提取仅读取原始正文。

## 撤回与恢复

`POST /api/v1/inputs/{id}/withdraw` 携带新 `request_id` 与 `expected_revision` 撤回整条附件输入（含正文）。要求宿主与维护空闲；若输入处于 `CLAIMED`，还要求已被阻塞、独占该循环、无有效助手输出、无 `IN_FLIGHT`/`RESPONSE_SAVED` 调用及无工具效果，否则返回 `409 WITHDRAWAL_UNSAFE`。安全撤回在单笔事务内更新 `Context`/`Input`/`Session`，历史永久标记 `WITHDRAWN` 且不再进入新摘要、承诺、搜索或 World 证据，原始审计记录保留。

当 `FAILED`/`INTERRUPTED` 仅留下逐字节为空的 `error`/`aborted` 诊断且无工具块时，满足其余条件也允许撤回，新 checkpoint 会移除该尾随空诊断。

## TUI 接入与依赖

原生 TUI 已接入剪贴板真实图片读取（`Ctrl+V` / `/paste`）、持久导入状态与有序 `attachment_ids` 发送（见[终端运行与验证](../../tui/run-and-test.md)）。解码依赖固定为 `sharp@0.35.5`（Apache-2.0，含 Linux/macOS 原生可选依赖）。
