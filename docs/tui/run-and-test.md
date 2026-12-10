# 原生终端运行与验证

原生 macOS 终端客户端（TUI）基于 `@earendil-works/pi-tui@0.87.0`，通过本机 Core API v1 连接独立运行的 Core。退出 TUI 只断开客户端，不会停止后台 Core。组合验收记录见 [macOS 终端验收](acceptance.md)、[分项标准](acceptance-criteria.md) 与 [来源交叉表](source-map.md)。

## 启动与本地状态

先按[运行手册](../operations.md)启动 Core，再在真实终端连接：

```sh
# 连接任意本机 Core（默认数据目录 .demo-data）
SECRETARY_DATA=/absolute/path/to/core-data node --import tsx src/pi_secretary/src/tui-cli.ts

# 仅在已配置的持久敏捷实例目录连接 data/core
npm run tui
```

注意：`npm run tui` 由 `scripts/agile.mjs` 路由并强制锁定 `data/core`（会清除继承的 `SECRETARY_*` 环境变量）；连接自定义或开发数据目录请使用 `src/pi_secretary/src/tui-cli.ts`。

- **推荐窗口**：至少 80×24（验收基线 120×40）。
- **退出与清空**：当前可编辑框有内容时，`Ctrl+C` 清空输入框（可 `Ctrl+-` 撤销）；空框或无编辑框时退出客户端。Main 草稿、Task 草稿与事项临时回答相互独立。
- **状态目录与格式**：本地状态默认保存在 `~/Library/Application Support/Secretary/tui/v1/<domain>/<mode>/`（敏捷实例为 `data/tui`），当前状态格式为 **v4**（目录名沿用 `v1`），升级前保留自动备份。纯文本状态需要导出为旧格式时，退出 TUI 后执行：

```sh
npx tsx src/pi_secretary/scripts/tui-export-v1.ts /absolute/path/to/state-directory /absolute/path/to/new-export.json
```

含图片材料、引导 outbox 或冲突恢复记录的状态会拒绝旧格式导出，以避免丢失请求身份。

## Main 视图、历史阅读与剪贴板

- **基本编辑与提交**：`Enter` 换行，`Shift+Enter` 提交（补全激活时先接受补全）。输入首行按 `↑` 进入历史阅读，`↑`/`↓` 跨页补读，`Esc` 或直接打字返回编辑。
- **分页与自动跟随**：首次加载近期 50 项，按页补读（最多 50 项/页），常驻元数据上限 200 项。提交 Main 消息后自动跳转并跟随回复；主动滚动、`PageUp`/`PageDown`、选中文字、进入事项选择或切换页面均会停止跟随。
- **页面导航、CoT 与 World 批次**：空草稿输入 `/m`、`/t` 切换 Main/Task（命令名不区分大小写，补全默认小写），`/back` 返回上一级。在 Main 中输入 `/cotvisible` 或 `/cotv` 切换思考过程（CoT）显示状态；输入 `/world` 查看近期自动提交 World 批次（含撤销窗口）与活动待审候选，输入 `/undo-world <batch_id> [原因]` 对已提交批次执行版本安全撤销（遇新事实冲突时展示结构化 `CONFLICT` 而不覆盖新事实）。
- **长粘贴与超大正文**：单行、无 TAB 且 ≤60 字素的粘贴直接显示，更长、多行或含 TAB 的粘贴折叠为 `<pasted N lines ...txt>` 并在发送时按序展开（粘贴中的 `/` 命令不会执行）。正文与 CoT 共用 4 MiB 驻留预算，超 1 MiB 的大消息按 Markdown 块分页；单块超预算时显示“格式上下文边界”并继续可读。
- **鼠标复制**：本机 macOS 终端支持鼠标拖选，松开后复制屏幕显示文本到剪贴板（SSH 与其他平台暂不支持）。
- **图片粘贴与发送**：在普通 Main 输入中按 `Ctrl+V` 读取系统剪贴板真实图片像素（`/paste` 为整行回退命令，拒绝 Finder 文件图标引用）。`Tab` 选中图片草稿行，`Delete`/`Backspace` 移除未发草稿，`Shift+Enter` 或 `/send` 支持纯图或图文发送。

## 事项处理与失败处置

Main 编辑器上方按发起时间倒序展示未过期的待批准授权、待回答问题、失败提醒与 `RESULT_UNKNOWN` 事项，支持跨页分页：

- 编辑器首行按 `↑` 进入事项选择，`↑`/`↓` 跨页循环，`Enter` 打开完整详情，`Esc` 逐级返回。Task 普通输入也可执行 `/show <完整事项ID>` 直达事项详情。
- **授权处理**：详情默认处于中立焦点，需按 `Tab` 显式选定批准（黄色高亮）或拒绝（红色高亮），再按 `Shift+Enter` 确认。
- **问题回答**：回答模式下 `Enter` 换行、`Shift+Enter` 原样提交，停用全部命令补全；`Tab`/`Shift+Tab` 在编辑器、详情与预设选项间切换。
- **失败处置**：详情默认中立，`Tab` 选择按原要求 `REDO` 或 `DISMISS`（移除提醒），`Shift+Enter` 通过结构化 `failure_action` 提交。初始化失败仅可移除提醒，不可重做；`RESULT_UNKNOWN` 为只读展示。
- 授权与问题详情会将双向控制、零宽字符及 `U+2028`/`U+2029` 转义显示为 `\u{XXXX}`，不修改原始载荷字节。

## Task 浏览、流式阅读、取消与执行中指导

- **任务列表与定位**：`/t` 按 Scope 分组展示活跃任务（卡片显示不可变标题、`execution_round`、`mode: default|strict` 标记、`waiting_kind` 等待分类与外部会话 `external_session` 恢复提示；已归档 Scope 仅显示数量，列表排除其任务）。支持 `/search_task "精确标题"`、`/taskdetail "精确标题"`（或 `--id <前缀>`）及点击 `[详情]` 热点打开详情；详情连续展示最近 3 轮执行对话及原生恢复入口。
- **Task 流式跟随**：在 Task 详情中输入 `/follow`（或 `/follow <完整 Execution ID>`）跟随指定 AGENT Execution 的实时输出，`/follow off` 停止。通过 `position=latest` 直接拉取末页与正文尾部，流式预览在响应落盘后按同一消息身份无缝切换为持久正文。
- **精确取消**：Task 普通输入支持 `/cancel --request <完整 task_request_id>` 或 `/cancel --execution <完整 execution_id>`（二选一），仅取消所选请求或执行，不停止周期计划的未来触发。
- **执行中指导**：在 Task 根视图或详情中手敲 `/guide "精确标题" <轮次> <正文>` 并按 `Shift+Enter` 提交（单条上限 16,384 UTF-8 字节）。按 `F6`（macOS 可能需要 `Fn+F6`）打开引导回执视图，处理待确认或冲突提交（支持同 ID 重试、复制、恢复到草稿或导出释放）。执行标题下展示 `SENT`/`RECEIVED`/`GUIDED` 时间与处置状态。
- **产物交付与本地打开**：Main 回复尾部以青色展示本轮交付产物（含当前路径、任务/执行身份与模型说明）。在普通 Main 中执行 `/open <绝对路径或相对路径>`（重名时加 `--execution <UUID>`）可在本机 macOS 打开白名单内的普通非可执行文档。

### Scope 归档边界

归档 Scope（`POST /api/v1/scopes/{id}/archive`）后，新建或接续该 Scope 下的任务返回 `SCOPE_ARCHIVED`；已开始的执行沿原绑定目录继续收尾，尚未开始的执行进入 `WAIT_PRECONDITION`（`SCOPE_ARCHIVED`）。归档不级联关闭周期 `TaskPlan`，不删除任务、目录、产物或历史；TUI 列表、查找与详情排除已归档 Scope 下的任务，仅在页首展示归档 Scope 数量，待处理审批与问题仍按真实状态在 Main 事项中处理。当前无公开取消归档接口。

## 开发验证

常规离线检查从仓库根目录运行：

```sh
npm run verify
npx tsx --test --test-concurrency=1 \
  test_case/offline/issue82/*.test.ts \
  test_case/offline/issue91/*.test.ts \
  test_case/offline/issue83/*.test.ts \
  test_case/offline/issue92/*.test.ts \
  test_case/offline/issue93/*.test.ts \
  test_case/offline/issue94/*.test.ts \
  test_case/offline/issue103/*.test.ts \
  test_case/offline/issue104/*.test.ts \
  test_case/offline/issue105/*.test.ts \
  test_case/offline/issue106/*.test.ts \
  test_case/offline/tui-visual/*.test.ts
```

历史真实模型终端脚本（如 `test_case/online/test-issue83-live.ts`、`test-issue91-live.ts`、`test-issue92-live.ts`、`issue106-acceptance.ts`）均需使用独立隔离目录与本地私有凭据手动运行，不包含在 `npm test` 中。
