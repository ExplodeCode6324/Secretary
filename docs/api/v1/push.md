# 服务端推送

Core 独立于主模型将新通知发送至已启用的 `NTFY`、`BARK` 或 `MACOS_NOTIFICATION` 目标。`DISPATCHED`/`dispatched_at` 记录渠道接口接受请求，客户端展示与已读由通知接口单独上报。实现见 [push-service](../../../src/pi_secretary/src/push-service.ts) 与 [push-transport](../../../src/pi_secretary/src/push-transport.ts)。

## 创建目标

使用本机 owner 认证与 `/api/v1` 前缀，先调用 `POST push-targets` 创建禁用目标：

```json
{
  "request_id": "11111111-1111-4111-8111-111111111111",
  "name": "Phone",
  "kind": "NTFY",
  "endpoint": "https://ntfy.sh",
  "enabled": false,
  "quiet_hours": {"timezone": "Asia/Hong_Kong", "start": "22:00", "end": "08:00"}
}
```

最多配置 20 个目标；更新时向 `POST push-targets/{id}` 提交完整配置、新 `request_id` 与当前 `expected_revision`。`endpoint` 为精确 HTTP(S) origin（无尾斜杠、路径、query、fragment 或 userinfo），`MACOS_NOTIFICATION` 为 `null`；`quiet_hours` 为 `null` 或 IANA 时区及不同的 `HH:mm` 起止时间。

## 配置凭据并启用

在 Core 数据目录下创建权限 `0700` 的 `push-secrets/`，写入属主为 Core 用户、权限 `0600` 的 `<target UUID>.json`（普通文件，上限 8 KiB）：

```json
{"topic":"replace-with-private-topic","token":"replace-with-access-token"}
```

以上为 `NTFY` 格式（匿名发布可省略 `token`）；`BARK` 使用 `{"device_key":"replace-with-device-key"}`。也可在启动前通过环境变量 `SECRETARY_PUSH_<大写且连字符改下划线的UUID>` 传入相同 JSON（环境变量优先于文件）。

写好凭据后再启用目标。启用、重新启用或变更 `kind`/`endpoint` 会建立新 `generation`，仅发送此后创建的通知；禁用会取消待发送项；仅改名称或免打扰时间保留既有积压。每次发送实时读取凭据文件，轮换时采用同目录 `0600` 临时文件原子改名；凭据缺失或权限错误记为 `SECRET_UNAVAILABLE`。

## 发送、重试与查询

每次发送超时 10 秒、响应上限 8 KiB、禁止重定向。`NTFY` 发送 `topic`/`message`/`title` 及可选 Bearer token，`BARK` 发送 `device_key`/`body`/`title`，macOS 调用本机 `osascript` 通知接口。

初次发送失败后最多重试 3 次，退避依次为 30 秒、2 分钟、10 分钟（进程中断同样计入 4 次预算，末次中断记为 `FAILED`/`INTERRUPTED`）。每目标每滚动分钟最多 3 次尝试；免打扰窗口暂停发送，恢复后积压按最多 100 条合批发送。预览截断至 200 Unicode 字符（JSON 通知提取 `text` 字段）。

`GET push-targets`、`GET push-targets/{id}` 与 `GET push-dispatches`（支持按 `target_id`/`state` 筛选，状态为 `PENDING`/`SENDING`/`DISPATCHED`/`FAILED`/`CANCELLED`）均进入增量同步与 SSE。

## 当前限制

- 4 次尝试耗尽后的终态失败记录保留查询，暂无公开重发端点。
- macOS 横幅实际呈现依赖系统通知权限；手机端真实送达验收归冻结中的设备线 [#11](https://github.com/ExplodeCode6324/Secretary/issues/11)。
- 免打扰调度与重试依赖 Core 运行，`App.settle()` 不等待未来重试时间。
