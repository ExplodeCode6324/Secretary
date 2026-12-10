import { style, theme } from "./theme.ts";
import {
  parseGuide,
  guideArgument,
  type GuideCommand,
} from "./guide-command.ts";
import { parseTaskSelector, type SelectorKind } from "../task-locator.ts";
import {
  Editor,
  CURSOR_MARKER,
  getKeybindings,
  matchesKey,
  type TUI,
  type AutocompleteProvider,
  type AutocompleteItem,
} from "@earendil-works/pi-tui";
import { EditorBridge } from "./editor-bridge.ts";
import {
  expandSnapshot,
  originAt,
  plainSnapshot,
  equalSnapshotContent,
  type DraftSnapshot,
} from "./draft.ts";

export type Page = "Main" | "Task";
export const commandRegistry = [
  { name: "m", pages: ["Main", "Task"] },
  { name: "t", pages: ["Main", "Task"] },
  { name: "back", pages: ["Main", "Task"] },
  { name: "help", pages: ["Main", "Task"] },
  { name: "resume", pages: ["Main"] },
  { name: "open", pages: ["Main"] },
  { name: "paste", pages: ["Main"] },
  { name: "send", pages: ["Main"] },
  { name: "rawmessage", pages: ["Main"] },
  { name: "cotvisible", pages: ["Main"] },
  { name: "cotv", pages: ["Main"] },
  { name: "world", pages: ["Main"] },
  { name: "undo-world", pages: ["Main"] },
  { name: "search_task", pages: ["Task"] },
  { name: "taskdetail", pages: ["Task"] },
  { name: "guide", pages: ["Task"] },
  { name: "follow", pages: ["Task"] },
  { name: "show", pages: ["Task"] },
  { name: "cancel", pages: ["Task"] },
] as const;
export const commands = commandRegistry.map((c) => c.name);
export type Action =
  | ({ kind: "guide" } & GuideCommand)
  | { kind: "navigate"; page: Page }
  | { kind: "help" | "back" | "noop" | "draft" | "cot" | "resume" | "world" }
  | { kind: "undo_world"; batchId: string; reason?: string }
  | {
      kind: "search_task" | "taskdetail" | "show";
      id: string;
      selectorKind?: SelectorKind;
    }
  | { kind: "cancel"; target: "request" | "execution"; id: string }
  | { kind: "follow"; id?: string }
  | { kind: "open"; path: string }
  | { kind: "paste" }
  | { kind: "send"; text: string }
  | { kind: "error"; message: string };
export function parseInput(
  raw: string,
  page: Page,
  taskDetail = false,
  images = false,
): Action {
  if (!raw.startsWith("/"))
    return page === "Task" ? { kind: "draft" } : payload(raw, images);
  const match = /^\/([A-Za-z_-]+)([\s\S]*)$/.exec(raw);
  if (!match)
    return {
      kind: "error",
      message: "未知命令；字面正文请用 /rawmessage <正文>",
    };
  const [, name, rest] = match,
    command = name.toLowerCase();
  if (!commands.some((name) => name.toLowerCase() === command))
    return { kind: "error", message: "未知或尚未实现的命令；/help 查看范围" };
  if (command === "guide") {
    const guide = page === "Task" ? parseGuide(raw) : undefined;
    return guide
      ? { kind: "guide", ...guide }
      : {
          kind: "error",
          message:
            '仅 Task：/guide "精确 标题" 1 正文。使用 ASCII 双引号、半角空格和无前导零的正整数轮次；轮次后必须先输入半角空格，不能直接换行开始正文。正文可多行，1–16384 UTF-8 字节；原稿保留',
        };
  }
  if (command === "follow") {
    if (page !== "Task" || !taskDetail)
      return { kind: "error", message: "/follow 仅在 Task 普通详情可用" };
    if (/^[ \t]*$/.test(rest)) return { kind: "follow" };
    const target =
      /^ (off|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})[ \t]*$/.exec(
        rest,
      );
    return target
      ? { kind: "follow", id: target[1] }
      : { kind: "error", message: "/follow [完整 Execution ID|off]" };
  }
  if (command === "cancel") {
    const target =
      /^ --(request|execution) ([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})[ \t]*$/.exec(
        rest,
      );
    return page === "Task" && target && target[0] === rest
      ? {
          kind: "cancel",
          target: target[1] as "request" | "execution",
          id: target[2],
        }
      : {
          kind: "error",
          message:
            "/cancel 仅在 Task 普通输入可用：--request <完整ID> 或 --execution <完整ID>，二选一",
        };
  }
  if (
    command === "search_task" ||
    command === "taskdetail" ||
    command === "show"
  ) {
    if (page !== "Task" || (command === "search_task" && taskDetail))
      return {
        kind: "error",
        message:
          command === "search_task"
            ? "/search_task 仅在 Task 列表根视图可用"
            : `/${command} 仅在 Task 可用`,
      };
    if (command !== "show") {
      const selector = parseTaskSelector(rest);
      return selector
        ? { kind: command, ...selector }
        : {
            kind: "error",
            message:
              '需要精确标题、"带空格标题" 或 --id <ID>；引号内只支持 \" 和 \\，不接受额外参数或换行',
          };
    }
    const token = /^ ([0-9A-Za-z-]+)[ \t]*$/.exec(rest);
    return token && token[0] === rest
      ? { kind: command, id: token[1] }
      : {
          kind: "error",
          message: "需要一个 ID；命令后一个 ASCII 空格，不接受额外参数或换行",
        };
  }
  if (command === "open" || command === "paste") {
    if (page !== "Main")
      return { kind: "error", message: "此命令仅在 Main 普通输入可用" };
    if (command === "paste")
      return /^[ \t]*$/.test(rest)
        ? { kind: "paste" }
        : { kind: "error", message: "/paste 不接受参数或换行" };
    return rest.startsWith(" ") &&
      rest.length > 1 &&
      !/[\x00-\x1f\x7f-\x9f]/u.test(rest)
      ? { kind: "open", path: rest.slice(1) }
      : { kind: "error", message: "/open <完整路径或登记的相对路径>" };
  }
  if (command === "world") {
    if (page !== "Main")
      return { kind: "error", message: "/world 仅在 Main 普通输入可用" };
    return /^[ \t]*$/.test(rest)
      ? { kind: "world" }
      : { kind: "error", message: "/world 不接受参数或换行" };
  }
  if (command === "undo-world") {
    if (page !== "Main")
      return { kind: "error", message: "/undo-world 仅在 Main 普通输入可用" };
    const target =
      /^ ([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?: ([^\r\n]+))?[ \t]*$/.exec(
        rest,
      );
    if (!target || target[0] !== rest)
      return {
        kind: "error",
        message: "/undo-world <完整 batch_id> [原因]",
      };
    const reason = target[2]?.trim();
    return {
      kind: "undo_world",
      batchId: target[1],
      ...(reason ? { reason } : {}),
    };
  }
  if (command === "send" || command === "rawmessage") {
    if (page !== "Main")
      return { kind: "error", message: "此命令仅在 Main 可用；Task 草稿保留" };
    if (command === "send" && images && (rest === "" || rest === " "))
      return { kind: "send", text: "" };
    return rest.startsWith(" ")
      ? payload(rest.slice(1), images)
      : { kind: "error", message: "需要正文：/" + command + " <正文>" };
  }
  if (/[^ \t]/.test(rest))
    return { kind: "error", message: "此命令不接受参数或额外行" };
  if (command === "cotvisible" || command === "cotv")
    return page === "Main"
      ? { kind: "cot" }
      : { kind: "error", message: "CoT 显示命令仅在 Main 可用；Task 草稿保留" };
  if (command === "resume")
    return page === "Main"
      ? { kind: "resume" }
      : {
          kind: "error",
          message: "/resume 仅在普通 Main 输入可用；Task 草稿保留",
        };
  if (command === "m" || command === "t")
    return { kind: "navigate", page: command === "m" ? "Main" : "Task" };
  return { kind: command === "help" ? "help" : "back" };
}
function payload(text: string, images = false): Action {
  return text.trim() || (images && text === "")
    ? { kind: "send", text }
    : { kind: "error", message: "正文不能为空" };
}
export function parseDraft(
  snapshot: DraftSnapshot,
  page: Page,
  taskDetail = false,
  images = false,
): Action {
  try {
    if (snapshot.text.startsWith("/")) {
      const source = originAt(snapshot, 0);
      if (source === "unknown")
        return {
          kind: "error",
          message:
            "原草稿命令来源未知；请重新键入开头 /，或加 /rawmessage 明确作为正文",
        };
      if (source === "paste")
        return page === "Task"
          ? { kind: "draft" }
          : payload(expandSnapshot(snapshot));
      return parseInput(expandSnapshot(snapshot), page, taskDetail, images);
    }
    const action = parseInput(snapshot.text, page, taskDetail, images);
    if (action.kind !== "send") return action;
    return payload(
      expandSnapshot(snapshot, snapshot.text.length - action.text.length),
      images,
    );
  } catch (e) {
    return {
      kind: "error",
      message: "粘贴块无法展开，草稿已保留：" + String(e),
    };
  }
}
function isCompleteLocalCommand(raw: string) {
  if (parseGuide(raw)) return true;
  return (
    !/[\r\n]/.test(raw) &&
    (!!(
      /^\/(?:search_task|taskdetail)([\s\S]*)$/i.exec(raw)?.[1] &&
      parseTaskSelector(
        /^\/(?:search_task|taskdetail)([\s\S]*)$/i.exec(raw)![1],
      )
    ) ||
      /^\/(?:m|t|back|help|cotvisible|cotv|resume|paste|follow|world)[ \t]*$/i.test(
        raw,
      ) ||
      /^\/(?:search_task|taskdetail|show|follow|undo-world) [0-9A-Za-z-]+[ \t]*$/i.test(
        raw,
      ))
  );
}
function taskArgumentContext(text: string, page: Page, detail: boolean) {
  const match = /^\/(search_task|taskdetail|follow) ([^\r\n]*)$/i.exec(text);
  return match &&
    page === "Task" &&
    !(match[1].toLowerCase() === "search_task" && detail) &&
    !(match[1].toLowerCase() === "follow" && !detail)
    ? match
    : null;
}
export function commandCompletion(
  page: () => Page,
  typedSlash = () => true,
  applied?: (before: number, after: number, start?: number) => void,
  suggestIDs: (
    prefix: string,
    command?: string,
  ) => Promise<(string | AutocompleteItem)[]> = async () => [],
  current: (text: string) => boolean = () => true,
  taskDetail: () => boolean = () => false,
): AutocompleteProvider {
  let generation = 0;
  let argumentContext: string | undefined;
  let guideRange: ReturnType<typeof guideArgument>;
  return {
    triggerCharacters: ["/"],
    async getSuggestions(lines, line, col) {
      const gen = ++generation,
        text = lines.join("\n"),
        head = lines[0].slice(0, col);
      argumentContext = undefined;
      guideRange = undefined;
      if (!typedSlash() || line !== 0) return null;
      const range = page() === "Task" ? guideArgument(text, col) : undefined;
      if (range) {
        const detail = taskDetail();
        const items = await suggestIDs(range.prefix, range.command);
        if (
          gen !== generation ||
          !current(text) ||
          !typedSlash() ||
          page() !== "Task" ||
          taskDetail() !== detail
        )
          return null;
        argumentContext = text;
        guideRange = range;
        return items.length
          ? {
              prefix: text.slice(range.start, col),
              items: items.map((item) =>
                typeof item === "string" ? { value: item, label: item } : item,
              ),
            }
          : null;
      }
      if (lines.length !== 1) return null;
      const requestedPage = page(),
        requestedDetail = taskDetail();
      const argument = taskArgumentContext(
        head,
        requestedPage,
        requestedDetail,
      );
      if (argument) {
        if (!/^\/(search_task|taskdetail|follow) [^\r\n]*$/i.test(text))
          return null;
        const ids = await suggestIDs(argument[2], argument[1].toLowerCase());
        if (
          gen !== generation ||
          !current(text) ||
          !typedSlash() ||
          page() !== requestedPage ||
          taskDetail() !== requestedDetail
        )
          return null;
        argumentContext = text;
        return ids.length
          ? {
              prefix: argument[2],
              items: ids.map((id) =>
                typeof id === "string" ? { value: id, label: id } : id,
              ),
            }
          : null;
      }
      if (
        isCompleteLocalCommand(text) ||
        !/^\/[a-z_-]*$/i.test(head) ||
        /\s/.test(text)
      )
        return null;
      const names = commandRegistry.filter(
        (c) =>
          (c.pages as readonly string[]).includes(page()) &&
          !(c.name === "search_task" && taskDetail()) &&
          !(c.name === "follow" && !taskDetail()) &&
          ("/" + c.name).toLowerCase().startsWith(head.toLowerCase()),
      );
      return names.length
        ? {
            prefix: head,
            items: names.map((c) => ({
              value: "/" + c.name,
              label: "/" + c.name,
            })),
          }
        : null;
    },
    applyCompletion(lines, line, col, item: AutocompleteItem) {
      if (!typedSlash()) return { lines, cursorLine: line, cursorCol: col };
      if (
        guideRange &&
        argumentContext === lines.join("\n") &&
        current(argumentContext) &&
        page() === "Task"
      ) {
        const { start, end } = guideRange;
        applied?.(end - start, item.value.length, start);
        const text =
          argumentContext.slice(0, start) +
          item.value +
          argumentContext.slice(end);
        return {
          lines: text.split("\n"),
          cursorLine: 0,
          cursorCol: start + item.value.length,
        };
      }
      if (!item.value.startsWith("/")) {
        const match =
          /^(\/(?:search_task|taskdetail|follow) )([^\r\n]*?)([ \t]*)$/i.exec(
            lines[0],
          );
        if (
          !match ||
          lines.join("\n") !== argumentContext ||
          !current(argumentContext) ||
          !parseTaskSelector(" " + item.value)
        )
          return { lines, cursorLine: line, cursorCol: col };
        applied?.(match[2].length, item.value.length, match[1].length);
        return {
          lines: [match[1] + item.value + match[3]],
          cursorLine: 0,
          cursorCol: match[1].length + item.value.length,
        };
      }
      const value = item.value + " ";
      applied?.(lines[0].length, value.length, 0);
      return {
        lines: [value, ...lines.slice(1)],
        cursorLine: 0,
        cursorCol: value.length,
      };
    },
    shouldTriggerFileCompletion: () => false,
  };
}
export const color = style;
export const editorTheme = {
  borderColor: theme.rule,
  selectList: {
    selectedPrefix: theme.selected,
    selectedText: theme.selected,
    description: theme.hint,
    scrollInfo: theme.hint,
    noMatch: theme.hint,
  },
};
export class DraftEditor extends Editor {
  readonly bridge: EditorBridge;
  enabled = true;
  private hiddenRows = 0;
  private appliedArgument = false;
  private requestArguments?: () => boolean;
  protected override renderTopBorder(width: number, hidden: number) {
    this.hiddenRows = hidden;
    return super.renderTopBorder(width, hidden);
  }
  onFirstVisualRow(width: number) {
    const rows = this.render(width);
    return this.hiddenRows === 0 && !!rows[1]?.includes(CURSOR_MARKER);
  }
  onExplicitSubmit?: (raw: string, snapshot?: DraftSnapshot) => void;
  onEdited?: (raw: string, snapshot: DraftSnapshot, changed: boolean) => void;
  onOperation?: () => void;
  constructor(
    tui: TUI,
    page: () => Page,
    suggestIDs?: (
      prefix: string,
      command?: string,
    ) => Promise<(string | AutocompleteItem)[]>,
    taskDetail?: () => boolean,
    completionEnabled = true,
  ) {
    super(tui, editorTheme, { autocompleteMaxVisible: 6 });
    this.bridge = new EditorBridge(this);
    this.disableSubmit = true;
    if (completionEnabled) {
      this.requestArguments = () => {
        if (
          this.getCursor().line !== 0 ||
          originAt(this.bridge.document, 0) !== "typed" ||
          !(
            taskArgumentContext(
              this.getText(),
              page(),
              taskDetail?.() ?? false,
            ) ||
            (page() === "Task" &&
              guideArgument(this.getText(), this.getCursor().col))
          )
        )
          return false;
        this.bridge.requestAutocomplete();
        return true;
      };
      this.setAutocompleteProvider(
        commandCompletion(
          page,
          () => originAt(this.bridge.document, 0) === "typed",
          (a, b, start) => {
            this.appliedArgument = !!start;
            this.bridge.claimCompletion(a, b, start);
          },
          suggestIDs,
          (text) => this.getText() === text,
          taskDetail,
        ),
      );
    }
  }
  snapshot() {
    return this.bridge.document.snapshot(this.getText(), this.getCursor());
  }
  restore(snapshot: DraftSnapshot, clearHistory = true) {
    this.bridge.restore(snapshot, (text) => super.setText(text), clearHistory);
  }
  override setText(text: string) {
    this.restore(plainSnapshot(text));
  }
  override getExpandedText() {
    return expandSnapshot(this.snapshot());
  }
  /** One undoable edit; keep paste payloads/provenance available to rich undo. */
  clearInput() {
    if (!this.enabled || !this.getText().length) return false;
    this.onOperation?.();
    this.bridge.begin();
    super.setText("");
    this.bridge.document.damaged = false;
    this.bridge.finish();
    this.onEdited?.("", this.snapshot(), true);
    return true;
  }
  override handleMouse(event: Parameters<Editor["handleMouse"]>[0]) {
    if (!this.enabled) return;
    const before = this.snapshot();
    this.bridge.begin();
    const result = super.handleMouse(event);
    this.bridge.finish();
    const snapshot = this.snapshot();
    let raw = snapshot.text;
    try {
      raw = expandSnapshot(snapshot);
    } catch {
      /* Preserve damaged snapshots. */
    }
    this.onEdited?.(raw, snapshot, !equalSnapshotContent(before, snapshot));
    return result;
  }
  override handleInput(data: string) {
    if (!this.enabled) return;
    this.onOperation?.();
    const before = this.getText();
    const beforeSnapshot = this.snapshot();
    this.appliedArgument = false;
    this.bridge.begin(true);
    if (data.startsWith("\x1b[200~")) {
      if (!data.endsWith("\x1b[201~")) return;
      const paste = this.bridge.document.paste(data.slice(6, -6));
      this.bridge.insert(paste.text, paste.ranges);
    } else if (matchesKey(data, "shift+enter")) {
      // Complete commands submit as typed; an incomplete command accepts the menu item.
      let complete = true;
      try {
        complete = isCompleteLocalCommand(this.getExpandedText());
      } catch {
        // Submit the preserved snapshot so parseDraft reports damaged paste.
      }
      if (this.isShowingAutocomplete() && !complete) super.handleInput("\r");
      else {
        if (this.isShowingAutocomplete()) super.handleInput("\x1b");
        const snapshot = this.snapshot();
        let raw = snapshot.text;
        try {
          raw = expandSnapshot(snapshot);
        } catch {
          /* parseDraft reports the local error. */
        }
        this.onExplicitSubmit?.(raw, snapshot);
        return;
      }
    } else if (
      matchesKey(data, "tab") &&
      !this.isShowingAutocomplete() &&
      this.requestArguments?.()
    ) {
      // Explicit Tab reopens only a command argument picker, never file completion.
    } else if (this.isShowingAutocomplete() && matchesKey(data, "enter"))
      super.handleInput(data);
    else if (
      matchesKey(data, "enter") ||
      data === "\n" ||
      getKeybindings().matches(data, "tui.input.newLine")
    )
      this.bridge.insert("\n", []);
    else super.handleInput(data);
    this.bridge.finish(matchesKey(data, "left") || matchesKey(data, "right"));
    const after = this.getText();
    // Query after edits (including a separator or IME commit), not selection keys.
    // Accepting an argument closes the picker until another edit or explicit Tab.
    if (after !== before && !this.appliedArgument) this.requestArguments?.();
    const snapshot = this.snapshot();
    let raw = after;
    try {
      raw = expandSnapshot(snapshot);
    } catch {
      /* Keep the resumable snapshot even if a block is damaged. */
    }
    this.onEdited?.(
      raw,
      snapshot,
      !equalSnapshotContent(beforeSnapshot, snapshot),
    );
  }
}
export function configureKeys() {
  getKeybindings().setUserBindings({
    "tui.altScreen.search": [],
    "tui.altScreen.top": [],
    "tui.altScreen.bottom": [],
    "tui.altScreen.previousPrompt": [],
    "tui.altScreen.nextPrompt": [],
  });
}
