import { GuidanceDelivery } from "./guidance-delivery.ts";
import type { Guidance } from "../api/contracts.ts";
import { randomUUID } from "node:crypto";
import { openCurrentFile } from "./open.ts";
import { readClipboard } from "./clipboard-read.ts";
import { ImageImports, requireImageCapability } from "./image-import.ts";
import type { ImageMaterial } from "./state.ts";
import type { AttachmentCapability } from "../api/contracts.ts";
import { ResumeController } from "./resume.ts";
import { CancelController } from "./cancel.ts";
import { MatterController } from "./matter.ts";
import type { MasterAttentionItem } from "../api/contracts.ts";
import os from "node:os";
import path from "node:path";
import {
  ProcessTerminal,
  TuiAltScreen,
  VStack,
  Text,
  matchesKey,
  getKeybindings,
  isKeyRelease,
  parseKey,
  type Terminal,
} from "@earendil-works/pi-tui";
import { attachCore } from "../core-client.ts";
import { DraftEditor, parseDraft, configureKeys, type Page } from "./input.ts";
import {
  plainSnapshot,
  equalSnapshotContent,
  type DraftSnapshot,
} from "./draft.ts";
import { LocalFiles, draftEmpty } from "./state.ts";
import { Delivery } from "./delivery.ts";
import { RemoteViews } from "./remote.ts";
import {
  DocumentView,
  AnchoredScroll,
  timelineComponent,
  safeText,
  visibleMatterText,
  type ViewEntry,
} from "./view.ts";
import { visibleItem } from "./history.ts";
import { copySelection } from "./clipboard.ts";
import {
  ACTIVITY_FRAME_MS,
  ActivityIndicator,
  mainActivity,
} from "./activity-indicator.ts";
import { Splash } from "./splash.ts";
import type { Core } from "../api/contracts.ts";
import { theme } from "./theme.ts";

export type TerminalAppOptions = {
  /** Show the startup splash until the first real input. Off unless the CLI asks for it. */
  splash?: boolean;
  /** Animate the activity indicator. false = static glyph, no timer. */
  motion?: boolean;
};

type WorldBatchSummaryItem = {
  batch_id: string;
  status: string;
  admission_mode?: string;
  undo_window_until?: string | null;
  undo_available?: boolean;
  undone_by_batch_id?: string | null;
};

type WorldPendingSummaryItem = {
  batch_id: string;
  claim_kinds?: string[];
  changes?: unknown[];
};

type WorldUndoResult = {
  status?: string;
  batch_id?: string;
  undo_batch_id?: string | null;
  retracted_fact_ids?: string[];
  restored_fact_ids?: string[];
  conflicts?: Array<{
    fact_id?: string;
    entity_id?: string;
    reason?: string;
    current_live_facts?: Array<{ id?: string; predicate?: string; value?: unknown }>;
  }>;
  current_live_facts?: Array<{ id?: string; predicate?: string; value?: unknown }>;
};

export function formatWorldOverview(
  batches: WorldBatchSummaryItem[],
  pending: WorldPendingSummaryItem[],
): string {
  const autoCommitted = batches
    .filter(
      (b) =>
        b.status === "COMMITTED" &&
        (b.admission_mode === "AUTO_POLICY" || b.undo_available),
    )
    .slice(0, 5);
  const autoPart = autoCommitted.length
    ? autoCommitted
        .map((b) => {
          const tag = b.undone_by_batch_id
            ? "已撤销"
            : b.undo_window_until
              ? `撤销窗口至 ${b.undo_window_until}`
              : b.undo_available
                ? "可撤销"
                : "已提交";
          return `${b.batch_id} (${tag})`;
        })
        .join("; ")
    : "无";
  const pendingPart = pending.length
    ? pending
        .slice(0, 5)
        .map(
          (p) =>
            `${p.batch_id} (${p.changes?.length ?? 0} 项${p.claim_kinds?.length ? ` · ${p.claim_kinds.join(",")}` : ""})`,
        )
        .join("; ")
    : "无";
  return safeText(
    `World 近期自动提交(${autoCommitted.length}): ${autoPart} | 待审候选(${pending.length}): ${pendingPart} | 撤销: /undo-world <batch_id> [原因]`,
  );
}

export function formatWorldUndoOutcome(
  batchId: string,
  result: WorldUndoResult | undefined,
): string {
  if (!result) return safeText(`World 撤销已受理：${batchId}`);
  if (result.status === "UNDONE") {
    const retracted = result.retracted_fact_ids?.length ?? 0;
    const restored = result.restored_fact_ids?.length ?? 0;
    return safeText(
      `World 批次已撤销：${batchId}（undo_batch_id=${result.undo_batch_id ?? "unknown"}；撤回 ${retracted} / 恢复 ${restored}）`,
    );
  }
  if (result.status === "CONFLICT") {
    const conflicts = (result.conflicts ?? [])
      .slice(0, 3)
      .map((c) => `${c.fact_id ?? c.entity_id ?? "item"}:${c.reason ?? "CONFLICT"}`)
      .join(", ");
    const live = (result.current_live_facts ?? [])
      .slice(0, 3)
      .map(
        (f) =>
          `${f.id ?? ""}(${f.predicate ?? ""}=${JSON.stringify(f.value)})`,
      )
      .join(", ");
    return safeText(
      `World 撤销冲突（未覆盖新事实）：${batchId}${conflicts ? ` · 冲突: ${conflicts}` : ""}${live ? ` · 当前有效: ${live}` : ""} · 请定向修正/撤回`,
    );
  }
  return safeText(
    `World 撤销状态：${batchId} -> ${result.status ?? "ACCEPTED"}`,
  );
}
// Keys, paste, IME text, clicks and wheel count as "Master did something".
// Mouse motion, focus reports and terminal query replies do not.
function isUserInput(data: string) {
  const mouse = /^\x1b\[<(\d+);/.exec(data);
  if (mouse) return (Number(mouse[1]) & 32) === 0;
  if (!data.startsWith("\x1b")) return true;
  return data.startsWith("\x1b[200~") || parseKey(data) !== undefined;
}

export class TerminalApp {
  readonly tui: TuiAltScreen;
  readonly editors: Record<Page, DraftEditor>;
  readonly documents = { Main: new DocumentView(), Task: new DocumentView() };
  readonly scrolls: Record<Page, AnchoredScroll>;
  readonly matters = new MatterController();
  readonly recovery = new ResumeController();
  readonly cancellation = new CancelController();
  readonly matterDocument = new DocumentView();
  readonly matterScroll = new AnchoredScroll(this.matterDocument);
  readonly matterEditor: DraftEditor;
  private matterFocus = "detail";
  private matterOrigin?: {
    page: Page;
    generation: number;
    snapshot: DraftSnapshot;
    viewing: boolean;
    attentionKey?: string;
  };
  private layoutMode = "";
  private matterText = "";
  private attentionSelecting = false;
  readonly recoveryNotice = new Text("", 0, 0);
  readonly footer = new Text("连接 Core… Ctrl+C 退出", 0, 0);
  readonly indicator = new ActivityIndicator();
  readonly splash = new Splash();
  private splashOpen: boolean;
  private indicatorTimer?: ReturnType<typeof setInterval>;
  private core?: Core;
  private connected = false;
  page: Page = "Main";
  viewing = false;
  delivery?: Delivery;
  guidance?: GuidanceDelivery;
  private guidancePanel?: {
    index: number;
    detail?: Guidance | "submission";
    following: boolean;
    anchor: DocumentView["anchor"];
    viewing: boolean;
  };
  private guidanceItems(): Guidance[] {
    return [...(this.remote?.taskBrowser.guidance.values() ?? [])].flat();
  }
  private guidanceActionEnabled(index: number) {
    const state = this.delivery?.state;
    const p = state?.guidancePending ?? state?.guidanceLast;
    if (index === 1)
      return (
        !!this.guidance?.client &&
        !this.guidance.busy &&
        state?.guidancePending?.status === "UNKNOWN" &&
        !state.guidancePending.receipt
      );
    if (index === 2) return !!p;
    if (index === 3) return !!p && !!state && draftEmpty(state.drafts.Task);
    if (index === 4)
      return (
        !this.guidance?.busy && state?.guidancePending?.status === "CONFLICT"
      );
    return true;
  }
  private guidanceRows() {
    const panel = this.guidancePanel!;
    const p =
      this.delivery?.state.guidancePending ?? this.delivery?.state.guidanceLast;
    let text: string;
    if (panel.detail) {
      const selected = panel.detail;
      const g =
        selected === "submission"
          ? p?.guidance
          : (this.guidanceItems().find((g) => g.id === selected.id) ??
            selected);
      text = g
        ? `${g.source} · ${g.id}\nSENT ${g.sent_at}\nRECEIVED ${g.received_at ?? "待确认"}\nGUIDED ${g.guided_at ?? "待确认"}\n${g.disposition} · ${g.reason ?? ""}\n\n${g.text}\n\n${JSON.stringify(g.receipt, null, 2).slice(0, 16384)}`
        : p
          ? `${p.target.title} #${p.target.execution_round}\n${p.status} · ${p.id}\n${p.path}\nsha256 ${p.sha256}\n${p.error ?? ""}\n\n${p.body.text}`
          : "暂无提交";
    } else {
      const labels = [
        p
          ? `原始提交 · ${p.target.title} #${p.target.execution_round} · ${p.status}`
          : "暂无本地提交",
        "重试原请求（同 ID）",
        "复制原始命令",
        "恢复到空 Task 草稿",
        "导出并释放冲突",
        ...this.guidanceItems().map(
          (g) =>
            `${g.source} · ${g.id} · ${g.disposition}${g.guided_at ? " · GUIDED" : g.received_at ? " · RECEIVED" : " · SENT"}`,
        ),
      ];
      text = labels
        .map(
          (label, i) =>
            `${i === panel.index ? "> " : "  "}${label}${this.guidanceActionEnabled(i) ? "" : "（不可用）"}`,
        )
        .slice(Math.max(0, panel.index - 7), Math.max(0, panel.index - 7) + 16)
        .join("\n");
    }
    return [
      {
        id: "guidance-panel",
        version: text,
        component: new Text(safeText(text), 0, 0),
      },
    ];
  }
  private guidanceInput(data: string) {
    const panel = this.guidancePanel!;
    if (matchesKey(data, "escape")) {
      if (panel.detail) {
        panel.detail = undefined;
        this.scrolls.Task.scrollTo(0);
      } else {
        this.guidancePanel = undefined;
        this.remoteDirty = true;
        this.viewing = panel.viewing;
        this.scrolls.Task.following = panel.following;
        if (panel.anchor) this.remote!.taskBrowser.restoreAnchor = panel.anchor;
        this.tui.setFocus(this.viewing ? this.scrolls.Task : this.editors.Task);
      }
    } else if (panel.detail) {
      if (matchesKey(data, "up") || matchesKey(data, "down"))
        this.scrolls.Task.scrollBy(matchesKey(data, "up") ? -1 : 1);
      if (matchesKey(data, "pageUp") || matchesKey(data, "pageDown"))
        this.scrolls.Task.scrollBy(
          (matchesKey(data, "pageUp") ? -1 : 1) *
            Math.max(1, this.scrolls.Task.viewportHeight - 1),
        );
    } else if (matchesKey(data, "up") || matchesKey(data, "down")) {
      const count = 5 + this.guidanceItems().length;
      panel.index =
        (panel.index + (matchesKey(data, "up") ? -1 : 1) + count) % count;
    } else if (matchesKey(data, "enter")) {
      if (panel.index === 0) panel.detail = "submission";
      else if (panel.index >= 5)
        panel.detail = this.guidanceItems()[panel.index - 5];
    } else if (matchesKey(data, "shift+enter")) {
      if (!this.guidanceActionEnabled(panel.index)) return { consume: true };
      const p =
        this.delivery?.state.guidancePending ??
        this.delivery?.state.guidanceLast;
      const job =
        panel.index === 1
          ? this.guidance?.retry()
          : panel.index === 2 && p
            ? copySelection(p.raw).then((r) => {
                this.localNotice(r === true ? "已复制原始命令" : String(r));
              })
            : panel.index === 3
              ? this.guidance?.restore()
              : panel.index === 4
                ? this.guidance?.exportConflict()
                : undefined;
      void job?.catch((e) => this.localNotice(String(e)));
    }
    this.draw();
    return { consume: true };
  }
  remote?: RemoteViews;
  private files?: LocalFiles;
  private imageImports?: ImageImports;
  private clipboardBusy = false;
  private materialFocus = -1;
  readonly materialRows = new Text("", 0, 0);
  private localNoticeTimer?: ReturnType<typeof setTimeout>;
  private localNoticeToken = 0;
  private stopping = false;
  private stopped = false;
  private attaching = false;
  private retry?: ReturnType<typeof setTimeout>;
  private statusTimer?: ReturnType<typeof setInterval>;
  private pageLoading = false;
  private uiHint = "";
  private renderedDraft = { Main: -1, Task: -1 };
  private initialTimeline = true;
  private messageCache = new Map<string, ViewEntry>();
  private messageArtifactRefs = new Map<string, unknown>();
  private messageRefs = new Map<string, unknown>();
  private messageNotices = new Map<string, string | undefined>();
  private messageModes = new Map<string, boolean>();
  private contentVersion = 0;
  private remoteDirty = true;
  private navigationEpoch = 0;
  private followCandidate?: number;
  constructor(
    readonly coreDirectory: string,
    terminal: Terminal = new ProcessTerminal(),
    readonly stateRoot = path.join(
      os.homedir(),
      "Library",
      "Application Support",
      "Secretary",
      "tui",
      "v1",
    ),
    clipboard: (text: string) => Promise<boolean | string> = copySelection,
    private readonly clipboardRead: typeof readClipboard = readClipboard,
    options: TerminalAppOptions = {},
  ) {
    this.splashOpen = options.splash ?? false;
    this.indicator.motion = options.motion ?? false;
    configureKeys();
    const keybindings = getKeybindings();
    // Pi's viewport listener runs first; route page keys through our mode
    // handling so PageUp can enter history without leaving matter selection.
    keybindings.setUserBindings({
      ...keybindings.getUserBindings(),
      "tui.altScreen.pageUp": [],
      "tui.altScreen.pageDown": [],
    });
    this.tui = new TuiAltScreen(terminal, undefined, undefined, {
      copySelection: (text) => {
        // Pi has captured the copied text. Release even when the pointer ended
        // outside the document; its lingering highlight must not freeze output.
        if (this.localNoticeTimer) {
          clearTimeout(this.localNoticeTimer);
          this.localNoticeTimer = undefined;
          this.localNoticeToken++;
          this.uiHint = "";
        }
        this.scrolls[this.page].endSelection();
        this.tui.requestRender();
        return clipboard(text);
      },
    });
    this.editors = {
      Main: new DraftEditor(this.tui, () => "Main"),
      Task: new DraftEditor(
        this.tui,
        () => "Task",
        (prefix, command) =>
          this.remote?.taskBrowser.suggest(prefix, command) ??
          Promise.resolve([]),
        () => !!this.remote?.taskBrowser.selected,
      ),
    };
    this.matterEditor = new DraftEditor(
      this.tui,
      () => this.page,
      undefined,
      undefined,
      false,
    );
    this.matterEditor.onEdited = () => this.draw();
    this.matterEditor.onExplicitSubmit = (raw) => void this.matters.submit(raw);
    this.recovery.onChange = () => this.draw();
    this.cancellation.onChange = () => this.draw();
    this.matters.onChange = () => {
      const current = this.matters.current;
      if (current && this.matterText !== current.text) {
        this.matterFocus = current.kind === "decision" ? "editor" : "detail";
        this.matterDocument.entries = [
          {
            id: current.id,
            version: current.version,
            component: new Text(safeText(current.text), 0, 0),
          },
        ];
        this.matterText = current.text;
        this.focusMatter();
      }
      this.draw();
    };
    this.matters.onExit = (origin, result, message) => {
      const saved = this.matterOrigin;
      this.page = origin;
      if (
        saved &&
        this.delivery?.state.drafts[origin].generation === saved.generation
      ) {
        this.editors[origin].restore(saved.snapshot, false);
        this.viewing = saved.viewing;
      }
      const returnToSelection =
        result === "escape" &&
        origin === "Main" &&
        saved?.attentionKey !== undefined &&
        this.remote?.attention.row?.key === saved.attentionKey;
      if (!returnToSelection) this.remote?.attention.exit();
      else this.viewing = false;
      if (result !== "escape") {
        this.viewing = false;
        if (origin === "Task") {
          this.remote?.taskBrowser.back();
          void this.remote?.taskBrowser.refresh();
        }
      }
      this.uiHint = message;
      this.matterOrigin = undefined;
      this.matterText = "";
      this.matterEditor.setText("");
      this.remote?.attention.schedule();
      this.draw();
    };
    this.scrolls = {
      Main: new AnchoredScroll(this.documents.Main),
      Task: new AnchoredScroll(this.documents.Task),
    };
    this.scrolls.Main.onReading = () => this.stopFollowing();
    this.documents.Main.onPointerRead = () => this.stopFollowing();
    this.documents.Main.selectionActive = () =>
      this.page === "Main" && this.tui.hasActiveSelection();
    this.documents.Main.onViewport = (rows) => {
      this.remote?.history.setAnchor(
        this.scrolls.Main.following
          ? [...(this.remote?.history.items.keys() ?? [])].at(-1)
          : rows.find((row) => this.remote?.history.items.has(row.item_id))
              ?.item_id,
      );
      this.remote?.focus([...new Set(rows.map((row) => row.item_id))]);
    };
    this.scrolls.Task.onReading = () => {
      if (!this.guidancePanel) this.stopFollowing();
    };
    this.documents.Task.onPointerRead = () => {
      if (!this.guidancePanel) this.stopFollowing();
    };
    this.documents.Task.navigationEnabled = () =>
      this.page === "Task" &&
      !this.remote?.taskBrowser.selected &&
      !this.remote?.taskBrowser.navigating &&
      !this.matters.current &&
      !this.matters.loading &&
      !this.editors.Task.isShowingAutocomplete() &&
      !this.pageLoading &&
      !this.stopping;
    this.documents.Task.navigationGeneration = () =>
      this.remote?.taskBrowser.navigationGeneration ?? 0;
    this.documents.Task.onTaskOpen = (id) => {
      void this.openTask(id);
    };

    this.scrolls.Task.followRow = () => {
      const id = this.remote?.taskBrowser.followTarget;
      return id ? this.documents.Task.lastRowFor(id) : undefined;
    };
    this.scrolls.Task.onFollowed = () => this.remote?.taskBrowser.followed();
    this.documents.Task.selectionActive = () =>
      this.page === "Task" && this.tui.hasActiveSelection();
    this.documents.Task.onViewport = (rows) => {
      if (this.page === "Task") this.remote?.taskBrowser.viewport(rows);
    };
    for (const page of ["Main", "Task"] as const) {
      const editor = this.editors[page];
      editor.enabled = false;
      editor.onEdited = (raw, snapshot, changed) => {
        if (changed) this.clearHint();
        this.delivery?.edit(page, raw, snapshot);
        if (page === "Task") this.guidance?.previewDraft(raw);
        if (this.delivery)
          this.renderedDraft[page] =
            this.delivery.state.drafts[page].generation;
        this.draw();
      };
      editor.onOperation = () => {
        if (this.page === "Task") this.remote?.taskBrowser.clearError();
        this.draw();
      };
      editor.onExplicitSubmit = (raw, snapshot) => {
        this.clearHint();
        this.submit(raw, snapshot ?? editor.snapshot());
      };
    }
    this.tui.addInputListener((data) => {
      if (!data.startsWith("\x1b[<"))
        this.documents.Task.cancelNavigationGesture();
      if (isKeyRelease(data)) return { consume: true };
      // The splash yields to the first real input and never swallows it.
      if (this.splashOpen && isUserInput(data)) {
        this.splashOpen = false;
        this.draw();
      }
      if (this.localNoticeTimer) {
        clearTimeout(this.localNoticeTimer);
        this.localNoticeTimer = undefined;
        this.localNoticeToken++;
        this.uiHint = "";
      }
      this.scrolls[this.page].endSelection();
      if (matchesKey(data, "ctrl+c")) {
        const active = !!this.matters.current || this.matters.loading;
        const editor = active
          ? this.matters.current?.kind === "decision"
            ? this.matterEditor
            : undefined
          : this.editors[this.page];
        if (editor?.clearInput()) {
          const hint = "已清空输入 · Ctrl+- 撤销 · 空输入时 Ctrl+C 退出";
          if (active) {
            this.matterFocus = "editor";
            this.matters.hint =
              hint +
              (this.matters.pending ? "；已提交操作仍待核对，清空不撤销" : "");
            this.focusMatter();
          } else {
            this.remote?.attention.exit();
            this.viewing = false;
            this.uiHint =
              hint +
              (this.delivery?.state.pending
                ? "；已提交消息仍待核对，清空不撤销"
                : "");
            this.tui.setFocus(editor);
          }
          this.draw();
        } else void this.close();
        return { consume: true };
      }
      if (this.matters.current || this.matters.loading)
        return this.matterInput(data);
      if (this.page === "Task" && this.guidancePanel)
        return this.guidanceInput(data);
      if (this.page === "Task" && matchesKey(data, "f6")) {
        this.guidancePanel = {
          index: 0,
          following: this.scrolls.Task.following,
          anchor: this.documents.Task.anchor,
          viewing: this.viewing,
        };
        this.scrolls.Task.following = false;
        this.tui.setFocus(null);
        this.draw();
        return { consume: true };
      }
      if (this.page === "Task" && this.viewing && matchesKey(data, "enter")) {
        const id = this.documents.Task.anchor?.item_id;
        const g = this.guidanceItems().find((g) => id === "guidance:" + g.id);
        if (g) {
          this.guidancePanel = {
            index: 0,
            detail: g,
            following: this.scrolls.Task.following,
            anchor: this.documents.Task.anchor,
            viewing: true,
          };
          this.scrolls.Task.following = false;
          this.tui.setFocus(null);
          this.draw();
          return { consume: true };
        }
      }
      if (this.page === "Main" && this.remote?.attention.selected) {
        if (matchesKey(data, "escape")) {
          this.remote.attention.exit();
          this.tui.setFocus(this.editors.Main);
          this.draw();
        } else if (matchesKey(data, "enter")) {
          const row = this.remote.attention.row;
          if (row) void this.openMatter(row.id, row);
        } else if (matchesKey(data, "up") || matchesKey(data, "down")) {
          void this.remote.attention
            .move(matchesKey(data, "up") ? -1 : 1)
            .then(() => this.draw());
        }
        return { consume: true };
      }
      if (matchesKey(data, "ctrl+v")) {
        if (
          this.page === "Main" &&
          !this.viewing &&
          !this.pageLoading &&
          this.editors.Main.enabled
        )
          void this.pasteClipboard(true);
        else this.localNotice("图片粘贴仅在 Main 普通编辑区可用");
        return { consume: true };
      }
      const materials = this.delivery?.state.drafts.Main.materials ?? [];
      if (
        this.page === "Main" &&
        !this.viewing &&
        materials.length &&
        !this.editors.Main.isShowingAutocomplete() &&
        !this.editors.Main.getText().startsWith("/")
      ) {
        if (matchesKey(data, "tab")) {
          this.materialFocus = this.materialFocus < 0 ? 0 : -1;
          this.draw();
          return { consume: true };
        }
        if (this.materialFocus >= 0) {
          if (matchesKey(data, "up") || matchesKey(data, "down")) {
            this.materialFocus =
              (this.materialFocus +
                (matchesKey(data, "up") ? -1 : 1) +
                materials.length) %
              materials.length;
            this.draw();
            return { consume: true };
          }
          if (matchesKey(data, "backspace") || matchesKey(data, "delete")) {
            const d = this.delivery!.state.drafts.Main;
            if (d.binding && d.binding === this.delivery!.state.pending?.id)
              this.localNotice("delivery pending：不能移除冻结的发送材料");
            else {
              d.materials = materials.filter(
                (_, i) => i !== this.materialFocus,
              );
              d.generation++;
              this.materialFocus = Math.min(
                this.materialFocus,
                d.materials.length - 1,
              );
              void this.delivery!.flush();
              this.draw();
            }
            return { consume: true };
          }
          this.materialFocus = -1;
          this.draw();
          if (matchesKey(data, "enter") || matchesKey(data, "escape"))
            return { consume: true };
        }
      }
      const editor = this.editors[this.page],
        scroll = this.scrolls[this.page];
      if (!this.stopping && editor.enabled) {
        if (this.page === "Task" && matchesKey(data, "escape")) {
          if (editor.isShowingAutocomplete()) {
            this.tui.setFocus(editor);
            return;
          }
          if (this.pageLoading || this.remote?.taskBrowser.navigating)
            return { consume: true };
          this.backTask();
          return { consume: true };
        }

        if (matchesKey(data, "pageUp") || matchesKey(data, "pageDown")) {
          this.stopFollowing();
          this.viewing = true;
          this.tui.setFocus(scroll);
          scroll.scrollBy(
            (matchesKey(data, "pageUp") ? -1 : 1) *
              Math.max(1, scroll.viewportHeight - 1),
          );
          this.clearHint();
          this.draw();
          return { consume: true };
        }
        if (this.viewing) {
          if (matchesKey(data, "escape")) {
            this.viewing = false;
            this.tui.setFocus(editor);
            this.draw();
            return { consume: true };
          }
          if (matchesKey(data, "up") || matchesKey(data, "down")) {
            const up = matchesKey(data, "up");
            if (this.pageLoading) return { consume: true };
            this.clearHint();
            if (this.page === "Main" && this.remote) {
              const anchor = this.documents.Main.anchor;
              const edge =
                !up && scroll.atEnd
                  ? Array.from({ length: scroll.viewportHeight }, (_, index) =>
                      this.documents.Main.rowAt(scroll.scrollTop + index),
                    ).find((row) => row?.boundary === "after")
                  : undefined;
              if (edge) {
                void this.mainPage(
                  "after",
                  edge.item_id,
                  edge.region === "artifacts"
                    ? "artifacts"
                    : edge.region === "thinking"
                      ? "thinking"
                      : "body",
                );
                return { consume: true };
              }
              if (
                anchor &&
                (this.remote.history.evictedBodies.has(anchor.item_id) ||
                  anchor.boundary === (up ? "before" : "after") ||
                  this.remote.notices
                    .get(anchor.item_id)
                    ?.startsWith("正文读取失败"))
              ) {
                void this.mainPage(
                  up ? "before" : "after",
                  anchor.item_id,
                  anchor.region === "artifacts"
                    ? "artifacts"
                    : anchor.region === "thinking"
                      ? "thinking"
                      : "body",
                );
                return { consume: true };
              }
              if (
                (up && scroll.scrollTop === 0) ||
                (!up && scroll.atEnd && this.remote.history.hasAfter) ||
                this.remote.history.unavailable
              ) {
                void this.mainPage(up ? "before" : "after");
                return { consume: true };
              }
            }
            if (this.page === "Task" && this.remote) {
              const task = this.remote.taskBrowser,
                anchor = this.documents.Task.anchor;
              const rows = Array.from(
                { length: scroll.viewportHeight },
                (_, i) => this.documents.Task.rowAt(scroll.scrollTop + i),
              );
              const edge =
                anchor?.item_id.startsWith("page:") &&
                anchor.item_id.endsWith(up ? ":before" : ":after")
                  ? anchor
                  : !up && scroll.atEnd
                    ? rows.find(
                        (r) =>
                          r?.item_id.startsWith("page:") &&
                          r.item_id.endsWith(":after"),
                      )
                    : undefined;
              const bodyEdge =
                anchor?.boundary === (up ? "before" : "after")
                  ? anchor
                  : !up && scroll.atEnd
                    ? rows.find((r) => r?.boundary === "after")
                    : undefined;
              if (
                edge ||
                bodyEdge ||
                (anchor && task.notices.has(anchor.item_id))
              ) {
                const row = edge ?? bodyEdge ?? anchor!;
                void this.taskPage(
                  up ? "before" : "after",
                  row.item_id,
                  row.region === "thinking" ? "thinking" : "body",
                );
                return { consume: true };
              }
              if (
                (up && scroll.scrollTop === 0 && task.hasBefore) ||
                (!up && scroll.atEnd && task.hasAfter)
              ) {
                void this.taskPage(up ? "before" : "after");
                return { consume: true };
              }
            }
            scroll.scrollBy(up ? -1 : 1);
            if (
              !up &&
              scroll.atEnd &&
              !(this.page === "Main" && this.remote?.history.hasAfter) &&
              !(this.page === "Task" && this.remote?.taskBrowser.hasAfter)
            ) {
              this.viewing = false;
              if (this.page === "Main" && this.remote?.attention.enter())
                this.tui.setFocus(null);
              else this.tui.setFocus(editor);
            }
            this.draw();
            return { consume: true };
          }
          // Resume editing at the preserved cursor; never swallow typing/paste.
          this.viewing = false;
          this.tui.setFocus(editor);
          this.draw();
          if (
            matchesKey(data, "enter") ||
            matchesKey(data, "shift+enter") ||
            data === "\n"
          )
            return { consume: true };
          // Other input is dispatched once to the newly focused editor by TUI.
        } else if (
          matchesKey(data, "up") &&
          !editor.isShowingAutocomplete() &&
          editor.onFirstVisualRow(this.tui.terminal.columns)
        ) {
          if (this.page === "Main" && this.remote?.attention.enter()) {
            this.stopFollowing();
            this.tui.setFocus(null);
            this.draw();
            return { consume: true };
          }
          this.viewing = true;
          this.tui.setFocus(scroll);
          scroll.scrollBy(-1);
          this.clearHint();
          if (
            this.page === "Main" &&
            scroll.scrollTop === 0 &&
            this.remote?.history.hasBefore
          )
            void this.mainPage("before");
          this.draw();
          return { consume: true };
        }
      }
    });
    this.layout();
  }
  start() {
    this.tui.start();
    void this.attach();
    this.statusTimer = setInterval(() => {
      void this.guidance?.reconcile();
      void this.imageImports?.reconcile().catch(() => {});
      void this.cancellation.reconcile();
      void this.recovery.reconcile();
      void this.matters.refresh();
      void this.delivery?.reconcile().catch((e) => {
        this.uiHint = String(e);
        this.draw();
      });
    }, 3000);
  }
  private matterInput(data: string) {
    const current = this.matters.current;
    if (matchesKey(data, "escape")) {
      this.matters.exit();
      return { consume: true };
    }
    if (!current) return { consume: true };
    const focuses =
      current.kind === "authorization"
        ? ["detail", "approve", "reject"]
        : current.kind === "decision"
          ? [
              "editor",
              "detail",
              ...current.options.map((_, i) => "option:" + i),
            ]
          : current.kind === "failure"
            ? [
                "detail",
                ...(current.data.redo_available ? ["redo"] : []),
                ...(current.data.dismiss_available ? ["dismiss"] : []),
              ]
            : ["detail"];
    if (matchesKey(data, "tab") || matchesKey(data, "shift+tab")) {
      const direction = matchesKey(data, "shift+tab") ? -1 : 1;
      this.matterFocus =
        focuses[
          (focuses.indexOf(this.matterFocus) + direction + focuses.length) %
            focuses.length
        ];
      this.focusMatter();
      this.draw();
      return { consume: true };
    }
    if (matchesKey(data, "shift+enter")) {
      if (current.kind === "decision" && this.matterFocus === "editor")
        void this.matters.submit(this.matterEditor.getExpandedText());
      else if (current.kind === "failure")
        void this.matters.submitFailure(
          this.matterFocus === "redo"
            ? "REDO"
            : this.matterFocus === "dismiss"
              ? "DISMISS"
              : undefined,
        );
      else if (current.kind === "authorization")
        void this.matters.submit(
          "",
          this.matterFocus === "approve"
            ? "APPROVE"
            : this.matterFocus === "reject"
              ? "REJECT"
              : undefined,
        );
      return { consume: true };
    }
    if (
      this.matterFocus.startsWith("option:") &&
      (matchesKey(data, "up") || matchesKey(data, "down"))
    ) {
      const index = Number(this.matterFocus.split(":")[1]);
      this.matterFocus =
        "option:" +
        Math.max(
          0,
          Math.min(
            current.options.length - 1,
            index + (matchesKey(data, "up") ? -1 : 1),
          ),
        );
      this.draw();
      return { consume: true };
    }
    if (this.matterFocus.startsWith("option:") && matchesKey(data, "enter")) {
      this.matterEditor.setText(
        current.options[Number(this.matterFocus.split(":")[1])],
      );
      this.matterFocus = "editor";
      this.focusMatter();
      this.draw();
      return { consume: true };
    }
    if (this.matterFocus !== "editor") {
      if (this.matterFocus === "detail") {
        if (matchesKey(data, "up")) this.matterScroll.scrollBy(-1);
        if (matchesKey(data, "down")) this.matterScroll.scrollBy(1);
        if (matchesKey(data, "pageUp"))
          this.matterScroll.scrollBy(
            -Math.max(1, this.matterScroll.viewportHeight - 1),
          );
        if (matchesKey(data, "pageDown"))
          this.matterScroll.scrollBy(
            Math.max(1, this.matterScroll.viewportHeight - 1),
          );
      }
      this.draw();
      return { consume: true };
    }
    // Literal input, including all slash commands, goes only to the temporary editor.
    return undefined;
  }
  private focusMatter() {
    this.tui.setFocus(
      this.matterFocus === "editor" ? this.matterEditor : this.matterScroll,
    );
  }
  private backTask() {
    this.remote?.taskBrowser.back();
    this.viewing = false;
    this.tui.setFocus(this.editors.Task);
    this.draw();
  }
  private async openTask(
    id: string,
    kind?: import("../task-locator.ts").SelectorKind,
  ) {
    const browser = this.remote?.taskBrowser;
    if (!browser) return;
    if (!browser.selected) browser.rootAnchor = this.documents.Task.anchor;
    await browser.open(id, kind);
    this.draw();
  }
  private async openMatter(id: string, row?: MasterAttentionItem) {
    this.stopFollowing();
    this.remote?.taskBrowser.cancelNavigation();
    const draft = this.delivery!.state.drafts[this.page];
    this.matterOrigin = {
      page: this.page,
      generation: draft.generation,
      snapshot: this.editors[this.page].snapshot(),
      viewing: this.viewing,
      attentionKey: row?.key,
    };
    this.matterEditor.setText("");
    this.matterText = "";
    this.viewing = false;
    await this.matters.open(id, this.page, row);
    if (this.matters.current?.id === id && row)
      this.remote?.attention.seen.add(row.key);
    this.draw();
  }
  private layout() {
    const active = !!this.matters.current || this.matters.loading;
    const attention = this.page === "Main" ? this.remote?.attention : undefined;
    const pane =
      attention && (!!attention.head?.counts.total || !!attention.error);
    const splash = this.splashVisible;
    this.layoutMode = `${active}:${this.page}:${!!pane}:${!!this.mainRecoveryNotice}:${!!this.delivery?.state.drafts.Main.materials?.length}:${splash}`;
    this.tui.setLayoutRoot(
      new VStack([
        {
          component: active
            ? this.matterScroll
            : splash
              ? this.splash
              : this.scrolls[this.page],
          basis: 0,
          grow: 1,
          minSize: 1,
        },
        ...(pane
          ? [
              {
                component: attention,
                basis: "auto" as const,
                minSize: 1,
                maxSize: 8,
              },
            ]
          : []),
        // Always present on Main, blank when idle: the transcript never jumps
        // by a row when Secretary starts or stops working.
        ...(this.page === "Main" && !active
          ? [{ component: this.indicator, basis: 1, minSize: 0, maxSize: 1 }]
          : []),
        {
          component: active ? this.matterEditor : this.editors[this.page],
          basis: "auto",
          minSize: 3,
          maxSize: 10,
        },
        ...(this.mainRecoveryNotice
          ? [
              {
                component: this.recoveryNotice,
                basis: "auto" as const,
                minSize: 1,
                maxSize: 5,
              },
            ]
          : []),
        ...(this.page === "Main" &&
        !active &&
        !!this.delivery?.state.drafts.Main.materials?.length
          ? [
              {
                component: this.materialRows,
                basis: "auto" as const,
                minSize: 0,
                maxSize: 6,
              },
            ]
          : []),
        { component: this.footer, basis: 2, minSize: 1, maxSize: 2 },
      ]),
    );
    if (active) this.focusMatter();
    else
      this.tui.setFocus(
        attention?.selected
          ? null
          : this.viewing
            ? this.scrolls[this.page]
            : this.editors[this.page],
      );
  }
  private get splashVisible() {
    return (
      this.splashOpen &&
      this.page === "Main" &&
      !this.matters.current &&
      !this.matters.loading &&
      !this.mainRecoveryNotice &&
      !this.delivery?.state.recovery &&
      !this.delivery?.state.pending &&
      !this.delivery?.failedSave
    );
  }
  /** Runs only while something is animating; each tick repaints, it never recomputes state. */
  private syncIndicator() {
    const pending = this.delivery?.state.pending;
    this.indicator.activity =
      this.page === "Main" &&
      this.remote &&
      this.connected &&
      this.remote.timelineReady &&
      !this.remote.error &&
      !this.matters.current &&
      !this.matters.loading
        ? mainActivity(this.remote.messages.values(), pending)
        : undefined;
    // Secretary starting to work is also a reason to leave the splash.
    if (this.splashOpen && this.indicator.activity?.kind !== undefined)
      if (this.indicator.activity.kind !== "sending") this.splashOpen = false;
    const animate =
      !!this.indicator.activity &&
      this.indicator.motion &&
      !this.stopping &&
      !this.stopped;
    if (animate && !this.indicatorTimer)
      this.indicatorTimer = setInterval(() => {
        if (!this.documents[this.page].selectionDragging)
          this.tui.requestRender();
      }, ACTIVITY_FRAME_MS);
    else if (!animate && this.indicatorTimer) {
      clearInterval(this.indicatorTimer);
      this.indicatorTimer = undefined;
    }
  }
  private syncSplash() {
    if (!this.splashOpen) return;
    const pane = this.remote?.attention;
    // Match the bounded sibling allocations in layout(), including resize and
    // multiline drafts. A fixed six-row subtraction cuts portraits in half.
    this.splash.height = () => {
      const width = this.tui.terminal.columns;
      const bounded = (n: number, min: number, max: number) =>
        Math.min(max, Math.max(min, n));
      const editor = bounded(this.editors.Main.render(width).length, 3, 10);
      const attention =
        pane && (pane.head?.counts.total || pane.error)
          ? bounded(pane.render(width).length, 1, 8)
          : 0;
      const materials = this.delivery?.state.drafts.Main.materials?.length
        ? bounded(this.materialRows.render(width).length, 0, 6)
        : 0;
      return Math.max(
        1,
        this.tui.terminal.rows - editor - attention - materials - 3,
      );
    };
    this.splash.info = {
      connection:
        this.connected && this.remote?.timelineReady && !this.remote.error
          ? "ready"
          : this.attaching
            ? "connecting"
            : "unavailable",
      detail: safeText(this.remote?.error || this.uiHint),
      mode: this.core ? safeText(this.core.mode) : undefined,
      session: this.remote?.session
        ? safeText(this.remote.session.state)
        : undefined,
      attention: pane?.head?.counts.total || undefined,
      reasoningShown: this.remote?.history.thinking,
    };
  }
  private clearHint() {
    this.uiHint = "";
    this.matters.hint = "";
    this.remote?.clearError();
    if (this.delivery && !this.delivery.failedSave) this.delivery.hint = "";
  }
  private submit(raw: string, snapshot: DraftSnapshot) {
    if (this.matters.current || this.matters.loading) {
      void this.matters.submit(raw);
      return;
    }
    if (!this.delivery) return;
    const pending = this.delivery.state.pending,
      draft = this.delivery.state.drafts.Main;
    if (
      this.page === "Main" &&
      pending &&
      draft.binding === pending.id &&
      raw === pending.raw &&
      equalSnapshotContent(
        snapshot,
        pending.snapshot ?? plainSnapshot(pending.raw),
      )
    ) {
      this.submitMessage(pending.raw, pending.body.text, pending.snapshot);
      return;
    }
    const gp = this.delivery.state.guidancePending,
      gd = this.delivery.state.drafts.Task;
    if (
      this.page === "Task" &&
      gp &&
      gd.binding === gp.id &&
      raw === gp.raw &&
      equalSnapshotContent(snapshot, gp.snapshot)
    ) {
      void this.guidance?.retry();
      return;
    }
    const action = parseDraft(
      snapshot,
      this.page,
      !!this.remote?.taskBrowser.selected,
      !!draft.materials?.length,
    );
    if (action.kind === "paste") {
      void this.pasteClipboard(false);
      return;
    }
    if (action.kind === "open") {
      void openCurrentFile(action.path, this.delivery.client)
        .then((filename) => this.localNotice("已交给系统打开：" + filename))
        .catch((e) => this.localNotice(String(e)));
      this.delivery.edit("Main", "");
      this.editors.Main.setText("");
      void this.delivery.flush();
      return;
    }
    if (action.kind === "error") {
      this.uiHint = action.message;
      this.draw();
      return;
    }
    if (action.kind === "draft") {
      this.uiHint = raw.startsWith("/show ")
        ? "粘贴的 /show 已保留为草稿；执行时请手动输入 /，再输入或粘贴 show 和 ID"
        : "Task 草稿已保留；不会发送给 Main 或执行 Agent";
      this.draw();
      return;
    }
    if (action.kind === "resume") {
      void this.recovery.submit();
      return;
    }
    if (action.kind === "guide") {
      void this.guidance?.submit(raw, snapshot, action);
      return;
    }
    if (action.kind === "cancel") {
      void this.cancellation.submit(action.target, action.id);
      return;
    }
    if (action.kind === "send") {
      this.submitMessage(raw, action.text, snapshot);
      return;
    }
    // Local commands consume only their own editor text, never issue business messages.
    const page = this.page;
    this.delivery.edit(page, "");
    this.editors[page].setText("");
    this.renderedDraft[page] = this.delivery.state.drafts[page].generation;
    void this.delivery.flush().catch(() => this.draw());
    if (action.kind === "navigate" && action.page !== this.page) {
      this.stopFollowing();
      this.remote?.taskBrowser.cancelNavigation();
      this.page = action.page;
      this.layout();
    }
    if (action.kind === "back" && this.page === "Task") this.backTask();
    if (action.kind === "follow")
      void this.remote?.taskBrowser.follow(action.id);
    if (action.kind === "search_task")
      void this.remote?.taskBrowser.search(action.id, action.selectorKind);
    if (action.kind === "show") void this.openMatter(action.id);
    if (action.kind === "taskdetail")
      void this.openTask(action.id, action.selectorKind ?? "auto");
    if (action.kind === "cot") {
      void this.remote?.toggleThinking().catch((e) => {
        this.uiHint = "CoT 显示切换失败：" + String(e);
        this.draw();
      });
    }
    if (action.kind === "world") void this.inspectWorldBatches();
    if (action.kind === "undo_world")
      void this.undoWorldBatch(action.batchId, action.reason);
    if (action.kind === "help")
      this.uiHint =
        "/m /t /back /help · Main: /open <路径> /paste（剪贴板） Ctrl+V 图片 · Tab 图片行/Delete 移除 · /resume（继续原批次及排队输入） /world（查看 World 自动提交与待审） /undo-world <batch_id> [原因] /send <正文> /rawmessage <正文> /cotvisible /cotv · Task: /guide <精确标题> <执行轮次> <正文> · F6（Mac 可用 Fn+F6）引导回执/重试 · /follow [Execution ID|off] /search_task <标题|ID> /taskdetail <标题|ID>（带空格标题加双引号；--id 强制 ID） /show <事项完整ID> /cancel --request <完整ID> 或 --execution <完整ID> · Ctrl+C 有内容清空/空输入退出 · Ctrl+- 撤销";
    this.draw();
  }
  private async inspectWorldBatches() {
    const client = this.delivery?.client;
    if (!client) {
      this.uiHint = "当前未连接到 Core，无法查询 World 批次";
      this.draw();
      return;
    }
    try {
      const [batchesPage, pendingPage] = await Promise.all([
        client.query<{ items: WorldBatchSummaryItem[] }>("world/batches?limit=10"),
        client.query<{ items: WorldPendingSummaryItem[] }>("world/pending?limit=10"),
      ]);
      clearTimeout(this.localNoticeTimer);
      this.localNoticeTimer = undefined;
      this.uiHint = formatWorldOverview(
        batchesPage.items ?? [],
        pendingPage.items ?? [],
      );
      this.draw();
    } catch (error) {
      this.uiHint = "查询 World 批次失败：" + String(error);
      this.draw();
    }
  }
  private async undoWorldBatch(batchId: string, reason?: string) {
    const client = this.delivery?.client;
    if (!client) {
      this.uiHint = "当前未连接到 Core，无法撤销 World 批次";
      this.draw();
      return;
    }
    try {
      const requestId = randomUUID();
      await client.command(`world/batches/${batchId}/undo`, {
        request_id: requestId,
        ...(reason ? { reason } : {}),
      });
      const req = await client.query<{ result?: WorldUndoResult }>(
        `requests/${requestId}`,
      );
      clearTimeout(this.localNoticeTimer);
      this.localNoticeTimer = undefined;
      this.uiHint = formatWorldUndoOutcome(batchId, req.result);
      this.draw();
    } catch (error) {
      this.uiHint = "撤销 World 批次失败：" + String(error);
      this.draw();
    }
  }
  private localNotice(message: string) {
    const token = ++this.localNoticeToken;
    clearTimeout(this.localNoticeTimer);
    this.uiHint = message;
    this.draw();
    this.localNoticeTimer = setTimeout(() => {
      if (token === this.localNoticeToken) {
        this.uiHint = "";
        this.localNoticeTimer = undefined;
        this.draw();
      }
    }, 5000);
  }
  private async pasteClipboard(imageOnly: boolean) {
    if (this.clipboardBusy) {
      this.localNotice("剪贴板读取进行中");
      return;
    }
    if (!this.delivery || !this.files || !this.imageImports) {
      this.localNotice("Core 尚未连接；无法读取图片");
      return;
    }
    const delivery = this.delivery,
      imports = this.imageImports,
      editor = this.editors.Main;
    const snapshot = editor.snapshot(),
      raw = editor.getExpandedText(),
      generation = delivery.state.drafts.Main.generation;
    let material: ImageMaterial | undefined,
      cap: AttachmentCapability | undefined;
    this.clipboardBusy = true;
    const submissions = delivery.submissions;
    try {
      const captured = await this.clipboardRead(imageOnly, async () => {
        cap = await requireImageCapability(delivery.client);
        if (
          delivery.submissions !== submissions ||
          this.page !== "Main" ||
          this.matters.current ||
          this.matters.loading
        )
          throw Error("CLIPBOARD_TARGET_CHANGED");
        material ??= await imports.begin();
        return cap;
      });
      if (captured.kind === "image") {
        if (!material || !cap) throw Error("IMAGE_CAPTURE_INVARIANT");
        await imports.captured(material, captured.bytes, cap);
        const d = delivery.state.drafts.Main;
        if (
          !imageOnly &&
          d.raw === raw &&
          equalSnapshotContent(d.snapshot, snapshot)
        ) {
          delivery.edit("Main", "");
          editor.setText("");
        }
        this.localNotice("图片已加入 Main 草稿；READY 后 Shift+Enter 明确发送");
      } else {
        const d = delivery.state.drafts.Main;
        if (d.generation === generation && d.raw === raw) {
          editor.setText("");
          editor.handleInput("\x1b[200~" + captured.text + "\x1b[201~");
        } else {
          const id = randomUUID();
          const file = await this.files.recover({
            id,
            raw: captured.text,
            body: { request_id: id, text: captured.text },
            created_at: new Date().toISOString(),
            attempts: [],
            status: "UNKNOWN",
          });
          this.localNotice("新草稿保留；剪贴板文本已存恢复文件：" + file);
        }
      }
      await delivery.flush();
    } catch (e) {
      if (material) await imports.fail(material, e).catch(() => {});
      this.localNotice(String(e));
    } finally {
      this.clipboardBusy = false;
      this.draw();
    }
  }
  private submitMessage(raw: string, text: string, snapshot?: DraftSnapshot) {
    // A Task switch while the durable save is pending must win over a late POST.
    if (!this.delivery?.busy) this.followCandidate = this.navigationEpoch;
    void this.delivery?.submit(raw, text, snapshot);
  }
  private stopFollowing(task = true) {
    this.navigationEpoch++;
    this.followCandidate = undefined;
    this.scrolls.Main.following = false;
    if (task) {
      this.scrolls.Task.following = false;
      this.remote?.taskBrowser.stopFollowing();
    }
    this.remote?.setFollowing(false);
    this.remote?.history.cancelLatest();
  }
  private startFollowing() {
    if (this.followCandidate !== this.navigationEpoch || this.page !== "Main")
      return;
    this.followCandidate = undefined;
    this.scrolls.Main.following = true;
    this.remote?.setFollowing(true);
    void this.remote?.history.jumpToLatest();
    this.draw();
  }
  private async mainPage(
    direction: "before" | "after",
    id?: string,
    region?: "body" | "thinking" | "artifacts",
  ) {
    if (!this.remote || this.pageLoading) return;
    this.pageLoading = true;
    try {
      if (id && region === "artifacts") {
        await this.remote.loadDelivery(id, direction);
        this.documents.Main.restoreAnchor({
          item_id: id,
          region: "artifacts",
          measured_width: 0,
          block_start_utf16: 0,
          row_in_block: direction === "after" ? 0 : Number.MAX_SAFE_INTEGER,
        });
      } else if (id && region !== "artifacts")
        await this.remote.loadBody(id, region, direction);
      else await this.remote.historyPage(direction);
      this.documents.Main.navigationDelta =
        region === "artifacts" ? 0 : direction === "before" ? -1 : 1;
      this.remoteDirty = true;
    } finally {
      this.pageLoading = false;
      this.draw();
    }
  }
  private async taskPage(
    direction: "before" | "after",
    marker?: string,
    region?: "body" | "thinking",
  ) {
    if (!this.remote || this.pageLoading) return;
    this.pageLoading = true;
    try {
      const browser = this.remote.taskBrowser;
      if (marker && browser.message(marker))
        await browser.loadBody(marker, region, direction);
      else await browser.page(direction, marker);
      this.documents.Task.navigationDelta = direction === "before" ? -1 : 1;
      this.remoteDirty = true;
    } finally {
      this.pageLoading = false;
      this.draw();
    }
  }
  private async attach() {
    if (this.attaching || this.stopped || this.stopping) return;
    this.attaching = true;
    try {
      const client = await attachCore(this.coreDirectory);
      if (!client) throw Error("Core 未运行/暂不可用；请单独启动 Core");
      const core = await client.core();
      if (this.stopped || this.stopping) return;
      this.core = core;
      if (
        !/^[a-zA-Z0-9_-]+$/.test(core.data_domain_id) ||
        !/^[a-zA-Z0-9_-]+$/.test(core.mode)
      )
        throw Error("INVALID_CORE_IDENTITY");
      if (!this.delivery) {
        const dir = path.join(this.stateRoot, core.data_domain_id, core.mode);
        this.files = new LocalFiles(dir);
        const state = await this.files.open(core.data_domain_id, core.mode);
        if (this.stopped || this.stopping) {
          await this.files.close();
          return;
        }
        this.delivery = new Delivery(state, this.files);
        this.guidance = new GuidanceDelivery(state, this.files);
        this.guidance.onChange = () => this.draw();
        this.guidance.knownGuidance = (id) =>
          this.remote?.taskBrowser.guidance.get(id);
        this.imageImports = new ImageImports(this.delivery, this.files);
        this.delivery.onChange = () => this.draw();
        this.delivery.onEvent = (event) => {
          if (event.type === "post-start") this.startFollowing();
          if (event.type === "rejected") this.stopFollowing(false);
          if (event.type === "accepted")
            this.editors.Main.bridge.clearHistory();
        };
      }
      await this.delivery.connect(client);
      await this.guidance!.connect(client);
      if (this.stopped || this.stopping) return;
      const previous = this.remote;
      previous?.stop();
      this.remote = new RemoteViews(client);
      if (previous) this.remote.inherit(previous);
      this.remote.setFollowing(this.scrolls.Main.following);
      this.remote.attention.height = () =>
        Math.min(8, Math.max(3, Math.floor(this.tui.terminal.rows / 4)));
      this.recovery.connect(client, core.data_domain_id + ":" + core.mode);
      this.cancellation.connect(client, core.data_domain_id + ":" + core.mode);
      this.matters.connect(
        {
          query: this.remote.query.bind(this.remote),
          command: client.command.bind(client),
        },
        core.data_domain_id + ":" + core.mode,
      );
      this.remote.attention.onRefresh = () => void this.matters.refresh();
      this.remote.onChange = () => {
        this.remoteDirty = true;
        this.draw();
      };
      this.connected = true;
      this.remote.onDisconnect = (e) => {
        this.connected = false;
        this.uiHint = "连接中断，保留草稿/阅读位置：" + String(e);
        this.remote?.stop();
        this.guidance?.disconnect();
        this.draw();
        this.retry = setTimeout(() => void this.attach(), 1000);
      };
      // Restore disk snapshots synchronously before input can overwrite them.
      // Initial sync/history reads may be slow; they are not a draft-ready gate.
      this.draw();
      this.editors.Main.enabled = this.editors.Task.enabled = true;
      this.uiHint = "";
      // Independent reads: status latency must not hold initial editing or rendering.
      void this.delivery.reconcile(true).catch((e) => {
        this.uiHint = String(e);
        this.draw();
      });
      void this.guidance?.reconcile();
      this.guidance?.previewDraft(this.delivery.state.drafts.Task.raw);
      await this.remote.start();
      void this.files?.collect(this.delivery.state).catch(() => {});
    } catch (e) {
      this.connected = false;
      this.uiHint = String(e);
      this.retry = setTimeout(() => void this.attach(), 2000);
    } finally {
      this.attaching = false;
      this.draw();
    }
  }
  private get mainRecoveryNotice() {
    return this.page === "Main"
      ? this.remote?.sessionError ||
          this.remote?.session?.recovery_message ||
          ""
      : "";
  }
  draw() {
    const materials = this.delivery?.state.drafts.Main.materials ?? [];
    if (this.materialFocus >= materials.length) this.materialFocus = -1;
    this.materialRows.setText(
      materials.length
        ? materials
            .map((m, i) =>
              safeText(
                `${this.materialFocus === i ? ">" : " "} ${m.name} [${m.status}] ${m.id}${m.error ? " · " + m.error : ""}`,
              ),
            )
            .join("\n") +
            "\nTab 图片行 · ↑↓ 选择 · Delete 移除 · Enter/Esc 编辑 · Ctrl+V 添加"
        : "",
    );
    if (this.stopped) return;
    this.recoveryNotice.setText(safeText(this.mainRecoveryNotice));
    if (this.delivery) {
      for (const page of ["Main", "Task"] as const) {
        const d = this.delivery.state.drafts[page];
        if (this.renderedDraft[page] !== d.generation) {
          this.editors[page].restore(
            d.snapshot ?? plainSnapshot(d.raw),
            !(
              page === "Task" ||
              (page === "Main" &&
                !d.raw &&
                this.delivery.state.pending?.status === "UNKNOWN")
            ),
          );
          this.renderedDraft[page] = d.generation;
          if (page === "Task") this.guidance?.previewDraft(d.raw);
        }
      }
    }
    if (this.initialTimeline && this.remote?.timelineReady) {
      this.documents.Main.initialEnd = true;
      this.initialTimeline = false;
    }
    if (this.remoteDirty) {
      this.remoteDirty = false;
      const entries: ViewEntry[] = [
        {
          id: "main-title",
          version: "1",
          component: new Text(
            "Main · ↑/↓ 连续读取历史 · /cotv 切换思考显示\n",
            0,
            0,
          ),
        },
      ];
      if (this.remote) {
        for (const id of this.messageCache.keys())
          if (!this.remote.history.items.has(id)) {
            this.messageCache.delete(id);
            this.messageRefs.delete(id);
            this.messageNotices.delete(id);
            this.messageModes.delete(id);
            this.messageArtifactRefs.delete(id);
          }
        if (this.remote.error && this.remote.history.errorSide === "before")
          entries.push({
            id: "load-error-before",
            version: this.remote.error,
            component: new Text(safeText(this.remote.error), 0, 0),
          });
        for (const m of this.remote.messages.values()) {
          if (!visibleItem(m)) continue;
          let entry = this.messageCache.get(m.id);
          const notice = this.remote.notices.get(m.id);
          if (
            !entry ||
            this.messageRefs.get(m.id) !== m ||
            this.messageModes.get(m.id) !== this.remote.history.thinking ||
            this.messageNotices.get(m.id) !== notice ||
            this.messageArtifactRefs.get(m.id) !==
              this.remote.deliveries.get(m.id)
          ) {
            entry = {
              id: m.id,
              version: String(++this.contentVersion),
              component: timelineComponent(
                m,
                notice,
                this.remote.history.thinking,
                this.remote.bodies.get(m.id),
                this.remote.history.evictedBodies.has(m.id),
                this.remote.deliveries.get(m.id),
              ),
              revision: m.revision,
              instance_id: this.remote.client.endpoint.instance_id,
              timeline_generation: this.remote.history.generation,
            };
            this.messageCache.set(m.id, entry);
            this.messageRefs.set(m.id, m);
            this.messageArtifactRefs.set(
              m.id,
              this.remote.deliveries.get(m.id),
            );
            this.messageNotices.set(m.id, notice);
            this.messageModes.set(m.id, this.remote.history.thinking);
          }
          entries.push(entry);
        }
      }
      if (this.remote?.error && this.remote.history.errorSide === "after")
        entries.push({
          id: "load-error",
          version: this.remote.error,
          component: new Text(safeText(this.remote.error), 0, 0),
        });
      this.documents.Main.entries = entries;
      this.scrolls.Task.following =
        !this.guidancePanel && !!this.remote?.taskBrowser.followTarget;
      this.documents.Task.entries = this.remote?.taskBrowser.entries() ?? [];
      const taskRestore = this.remote?.taskBrowser.restoreAnchor;
      if (taskRestore) {
        this.documents.Task.restoreAnchor(taskRestore);
        this.remote!.taskBrowser.restoreAnchor = undefined;
      }
    }
    if (this.guidancePanel) this.documents.Task.entries = this.guidanceRows();
    this.syncIndicator();
    this.syncSplash();
    const active = !!this.matters.current || this.matters.loading;
    const attention = this.page === "Main" ? this.remote?.attention : undefined;
    const pane =
      !!attention && (!!attention.head?.counts.total || !!attention.error);
    if (
      this.attentionSelecting &&
      !attention?.selected &&
      !active &&
      !this.viewing
    )
      this.tui.setFocus(this.editors[this.page]);
    this.attentionSelecting = !!attention?.selected;
    if (
      this.layoutMode !==
      `${active}:${this.page}:${pane}:${!!this.mainRecoveryNotice}:${!!this.delivery?.state.drafts.Main.materials?.length}:${this.splashVisible}`
    )
      this.layout();
    if (active) {
      const current = this.matters.current;
      this.matterEditor.enabled = current?.kind === "decision";
      const focus =
        this.matterFocus === "redo"
          ? "[按原要求重做：Shift+Enter 提交 Main]"
          : this.matterFocus === "dismiss"
            ? "[移除提醒：Shift+Enter 提交 Main]"
            : this.matterFocus === "approve"
              ? "\x1b[1;30;103m [批准：Shift+Enter 确认] \x1b[0m  拒绝"
              : this.matterFocus === "reject"
                ? "批准  \x1b[1;31m[拒绝：Shift+Enter 确认]\x1b[0m"
                : this.matterFocus.startsWith("option:")
                  ? visibleMatterText(
                      `选项 ${Number(this.matterFocus.split(":")[1]) + 1}：${current?.options[Number(this.matterFocus.split(":")[1])]}`,
                    )
                  : this.matterFocus === "editor"
                    ? "回答输入"
                    : "详情滚动";
      this.footer.setText(
        visibleMatterText(
          current?.kind === "authorization"
            ? "授权操作 · "
            : `事项 ${current?.id ?? "读取中"} · `,
        ) +
          focus +
          visibleMatterText(
            ` · Tab 切换 · Esc 返回\n${this.matters.hint || (current?.kind === "decision" ? "Enter 换行 · Shift+Enter 字面回答；命令不可用" : current?.kind === "authorization" ? "Enter 不执行 · Shift+Enter 确认所选动作" : "只读详情 · ↑/↓/PageUp/PageDown")} `,
          ),
      );
      this.tui.requestRender();
      return;
    }
    if (this.guidancePanel && this.page === "Task") {
      this.footer.setText(
        safeText(
          `引导回执 · ↑↓ 选择/滚动 · Enter 查看 · Shift+Enter 执行动作 · Esc 返回\n${this.uiHint || this.guidance?.hint || ""}`,
        ),
      );
      this.tui.requestRender();
      return;
    }
    const pending = this.delivery?.state.pending;
    const recovery = this.delivery?.state.recovery;
    const preview = Array.from(
      safeText(pending?.raw ?? "").replace(/\s+/g, " "),
    );
    const persistentHint = pending
      ? `送达 ${pending.status} · ${pending.id.slice(0, 8)} · 原文：${preview.slice(0, 48).join("")}${preview.length > 48 ? "…" : ""}`
      : recovery
        ? `恢复原文：${this.files ? path.join(this.files.directory, recovery.file) : recovery.file} · /help`
        : "";
    const hint =
      this.uiHint ||
      (this.page === "Task"
        ? this.guidance?.preview || this.guidance?.hint
        : "") ||
      this.delivery?.hint ||
      this.matters.hint ||
      (this.page === "Task" ? this.cancellation.hint : this.recovery.hint) ||
      (attention?.selected
        ? "↑/↓ 循环选择事项 · Enter 打开 · Esc 返回编辑器"
        : attention?.error) ||
      (this.page === "Task"
        ? this.remote?.taskBrowser.error || this.remote?.taskBrowser.notice
        : this.remote?.error) ||
      persistentHint ||
      "/help · Shift+Enter 提交 · ↑ 事项 · PageUp 历史 · Ctrl+C 清空/空框退出";
    this.footer.setText(
      theme.hint(
        safeText(
          `${this.page} · ${this.viewing ? "查看：↑/↓ 滚动 · 输入/粘贴或 Esc 返回" : this.page === "Main" ? "发送到 Main" : "普通草稿，不发送"} ${this.tui.terminal.rows < 8 ? "（窗口过小，请增高）" : ""}\n${hint}`,
        ),
      ),
    );
    this.tui.requestRender();
  }
  async close() {
    if (this.stopping || this.stopped) return;
    this.stopping = true;
    this.editors.Main.enabled = this.editors.Task.enabled = false;
    try {
      this.guidance?.close();
      await this.delivery?.close();
      this.stopped = true;
      clearTimeout(this.retry);
      clearInterval(this.statusTimer);
      clearInterval(this.indicatorTimer);
      clearTimeout(this.localNoticeTimer);
      this.remote?.stop();
      this.matters.stop();
      this.cancellation.stop();
      this.recovery.stop();
      await this.files?.close();
      this.tui.stop();
    } catch (e) {
      this.editors.Main.enabled = this.editors.Task.enabled = !!this.delivery;
      this.uiHint = "保存失败，暂不退出：" + String(e);
      this.draw();
    } finally {
      this.stopping = false;
    }
  }
}
