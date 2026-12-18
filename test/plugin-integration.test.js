const { describe, expect, test, mock } = require("bun:test");

// Build minimal @opencode/plugin and @opencode/ui host mocks
function makeUiNode(type, a, b, c) {
  let props = {};
  let children = [];
  if (Array.isArray(b)) {
    props = a || {};
    children = b;
  } else if (Array.isArray(c)) {
    props = { ...(a || {}), ...(b || {}) };
    children = c;
  } else if (b && typeof b === "object" && typeof a === "object") {
    props = { ...a, ...b };
  } else if (a && typeof a === "object") {
    props = a;
  }
  return { type, props, children: children.filter(Boolean) };
}

const mockUi = {
  box: (a, b, c) => makeUiNode("box", a, b, c),
  row: (a, b, c) => makeUiNode("row", a, b, c),
  col: (a, b, c) => makeUiNode("col", a, b, c),
  divider: (a) => makeUiNode("divider", a),
  text: (content, style, props) => ({
    type: "text",
    content: String(content),
    props: { ...(style || {}), ...(props || {}) },
    children: [],
  }),
  button: (props) => makeUiNode("button", props),
  keybind: (props) => makeUiNode("keybind", props),
  switch: (props) => makeUiNode("switch", props),
  select: (props) => makeUiNode("select", props),
  field: (props) => makeUiNode("field", props),
  virtualList: (props) => {
    const rendered = [];
    for (let i = 0; i < (props.count || 0); i += 1) {
      rendered.push(props.renderRow(i));
    }
    return { type: "virtualList", props, children: rendered };
  },
  dialogHeader: (props) => makeUiNode("dialogHeader", props),
  settingsList: (props, rows) => makeUiNode("settingsList", props, rows),
  settingsRow: (props, control) => makeUiNode("settingsRow", props, control ? [control] : []),
};

mock.module("@opencode/plugin", () => ({
  contract: "1.21",
  defineWindow: (setup) => ({ __setup: setup }),
}));

mock.module("@opencode/ui", () => mockUi);

function createSignal() {
  const listeners = new Set();
  let version = 0;
  return {
    Connect(cb) {
      listeners.add(cb);
      return {
        get Connected() {
          return listeners.has(cb);
        },
        Disconnect() {
          listeners.delete(cb);
        },
      };
    },
    Once(cb) {
      const wrapped = (...args) => {
        listeners.delete(wrapped);
        cb(...args);
      };
      return this.Connect(wrapped);
    },
    Fire(...args) {
      version += 1;
      for (const cb of Array.from(listeners)) {
        cb(...args);
      }
    },
    Version() {
      return version;
    },
  };
}

function findNodeByKey(node, key) {
  if (!node) return null;
  if (node.props && node.props.key === key) return node;
  for (const child of node.children || []) {
    const found = findNodeByKey(child, key);
    if (found) return found;
  }
  return null;
}

function collectTexts(node, out = []) {
  if (!node) return out;
  if (node.type === "text") out.push(node.content);
  for (const child of node.children || []) {
    collectTexts(child, out);
  }
  return out;
}

function createMockHost(options = {}) {
  const stickyHeaderOffset = Boolean(options.stickyHeaderOffset);
  const slots = new Map();
  const commands = new Map();
  const dialogs = new Map();
  const settings = new Map();
  const stores = new Map();
  const scrollCalls = [];
  const toastCalls = [];
  let openDialogId = null;

  let routedSession = { id: "sess-1" };
  let turns = [
    { id: "t1", messageId: "m-u1", role: "user", text: "Explain architecture", timestamp: 1, steps: 1, completed: true },
    { id: "t2", messageId: "m-a1", role: "assistant", text: "Architecture answer", timestamp: 2, steps: 1, completed: true },
    { id: "t3", messageId: "m-u2", role: "user", text: "Fix drag handler", timestamp: 3, steps: 1, completed: true },
    { id: "t4", messageId: "m-a2", role: "assistant", text: "Drag answer", timestamp: 4, steps: 1, completed: true },
    { id: "t5", messageId: "m-u3", role: "user", text: "Write unit tests", timestamp: 5, steps: 1, completed: true },
    { id: "t6", messageId: "m-a3", role: "assistant", text: "Tests answer", timestamp: 6, steps: 1, completed: true },
  ];
  let activeMessageId = "m-a2";
  let hostLocale = { id: "zht", tag: "zh-Hant", name: "繁體中文", direction: "ltr" };

  const routedChanged = createSignal();
  const timelineChanged = createSignal();
  const activeMessageChanged = createSignal();
  const themeChanged = createSignal();
  const i18nChanged = createSignal();
  const disposing = createSignal();

  const timers = new Map();
  let nextTimerId = 1;
  globalThis.task = {
    delay(seconds, cb) {
      const id = nextTimerId++;
      timers.set(id, { seconds, cb });
      return { id, cancel: () => timers.delete(id) };
    },
    cancel(handle) {
      if (handle && handle.id) timers.delete(handle.id);
    },
  };

  function createMockEditor(initialText = "") {
    const state = {
      text: initialText,
      focused: false,
      version: 0,
      Changed: createSignal(),
      Submitted: createSignal(),
      FocusChanged: createSignal(),
      KeyPressed: createSignal(),
      Text() {
        return state.text;
      },
      SetText(next) {
        state.text = next;
        state.version += 1;
        state.Changed.Fire(next);
      },
      Version() {
        return state.version;
      },
      Focus() {
        state.focused = true;
        state.FocusChanged.Fire(true);
      },
      Blur() {
        state.focused = false;
        state.FocusChanged.Fire(false);
      },
      Focused() {
        return state.focused;
      },
    };
    return state;
  }

  const createdEditors = [];
  let withdrawnCommands = 0;

  const services = {
    Sessions: {
      Routed: () => routedSession,
      RoutedChanged: routedChanged,
    },
    Timeline: {
      Turns: () => turns,
      ActiveMessage: () => activeMessageId,
      ScrollToMessage: (sessionId, messageId, opts) => {
        scrollCalls.push({ sessionId, messageId, opts });
        if (stickyHeaderOffset) {
          // Simulate host ScrollToMessage landing with sticky-header clearance
          // where the top edge remains inside the preceding turn.
          const idx = turns.findIndex((t) => t.messageId === messageId);
          activeMessageId = idx > 0 ? turns[idx - 1].messageId : messageId;
        } else {
          activeMessageId = messageId;
        }
        activeMessageChanged.Fire(activeMessageId);
        return true;
      },
      Changed: timelineChanged,
      ActiveMessageChanged: activeMessageChanged,
    },
    Store: {
      Value(name, defaultValue) {
        if (!stores.has(name)) {
          let value = defaultValue;
          let version = 0;
          const changed = createSignal();
          stores.set(name, {
            Get: () => value,
            Set: (next) => {
              value = next;
              version += 1;
              changed.Fire(next);
            },
            Version: () => version,
            Changed: changed,
          });
        }
        return stores.get(name);
      },
    },
    Theme: {
      IsDark: () => true,
      Changed: themeChanged,
    },
    I18n: {
      Locale: () => hostLocale,
      Changed: i18nChanged,
    },
    Dialog: {
      Open: (id) => {
        openDialogId = id;
      },
      Close: () => {
        const spec = openDialogId ? dialogs.get(openDialogId) : null;
        openDialogId = null;
        if (spec && spec.onDismiss) spec.onDismiss();
      },
      IsOpen: (id) => openDialogId === id,
    },
    Toast: {
      Info: (title) => {
        toastCalls.push(title);
      },
    },
  };

  const ctx = {
    id: "opencode-toc",
    half: "window",
    contract: "1.21",
    options: {},
    GetService: (name) => services[name],
    CreateEditor: (initialText) => {
      const ed = createMockEditor(initialText || "");
      createdEditors.push(ed);
      return ed;
    },
    CreateSignal: () => createSignal(),
    BindHotState: () => {},
    AddSlot: (spec) => {
      slots.set(spec.id, spec);
      return { Withdraw: () => slots.delete(spec.id), Refresh: () => {} };
    },
    AddCommand: (spec) => {
      commands.set(spec.id, spec);
      return {
        Withdraw: () => {
          withdrawnCommands += 1;
          if (commands.get(spec.id) === spec) {
            commands.delete(spec.id);
          }
        },
        Refresh: () => {},
      };
    },
    AddDialog: (spec) => {
      dialogs.set(spec.id, spec);
      return { Withdraw: () => dialogs.delete(spec.id), Refresh: () => {} };
    },
    AddSetting: (spec) => {
      settings.set(spec.id, spec);
      return { Withdraw: () => settings.delete(spec.id), Refresh: () => {} };
    },
    Disposing: disposing,
  };

  const pluginHalf = require("../gui/init.js");
  pluginHalf.__setup(ctx);

  const view = { dark: true, reducedMotion: false };

  return {
    slots,
    commands,
    dialogs,
    settings,
    stores,
    scrollCalls,
    toastCalls,
    editor: createdEditors[0],
    withdrawnCommands: () => withdrawnCommands,
    renderOverlay: () => slots.get("toc-overlay").render(view, {}),
    renderDialog: () => dialogs.get("settings").render(view, {}),
    setActiveMessage: (msgId) => {
      activeMessageId = msgId;
      activeMessageChanged.Fire(msgId);
    },
    setRoutedSession: (s) => {
      routedSession = s;
      routedChanged.Fire(s);
    },
    flushTimers: () => {
      const list = Array.from(timers.values());
      timers.clear();
      for (const item of list) item.cb();
    },
    pendingTimers: () => timers.size,
    dispose: () => disposing.Fire("reload"),
    closeDialog: () => services.Dialog.Close(),
  };
}

describe("opencode-toc plugin integration", () => {
  test("registers overlay slot, 6 conflict-free shortcuts, settings dialog, and native settings", () => {
    const host = createMockHost();
    expect(host.slots.get("toc-overlay")?.at).toBe("window.overlay");
    expect(host.commands.get("toggle")?.bind).toBe("alt+shift+t");
    expect(host.commands.get("toggle")?.editable).toBe(true);
    expect(host.commands.get("top")?.bind).toBe("alt+shift+home");
    expect(host.commands.get("top")?.editable).toBe(true);
    expect(host.commands.get("prev")?.bind).toBe("alt+shift+pageup");
    expect(host.commands.get("prev")?.editable).toBe(true);
    expect(host.commands.get("next")?.bind).toBe("alt+shift+pagedown");
    expect(host.commands.get("next")?.editable).toBe(true);
    expect(host.commands.get("bottom")?.bind).toBe("alt+shift+end");
    expect(host.commands.get("bottom")?.editable).toBe(true);
    expect(host.commands.get("filter")?.bind).toBe("alt+shift+/");
    expect(host.commands.get("filter")?.editable).toBe(true);
    expect(host.dialogs.has("settings")).toBe(true);
    expect(host.settings.size).toBe(4);
  });

  test("hides overlay when no session is routed and renders capsule with Scroll-Spy progress when routed", () => {
    const host = createMockHost();
    const capsule = host.renderOverlay();
    expect(capsule.props.key).toBe("opencode-toc-capsule");
    expect(collectTexts(capsule)).toEqual(["☰", "2/3"]);

    host.setRoutedSession(null);
    expect(host.renderOverlay()).toBeNull();
  });

  test("expands on hover, renders exactly 6 Unicode toolbar buttons, and auto-collapses after delay", () => {
    const host = createMockHost();
    const capsule = host.renderOverlay();
    capsule.props.onHover({ kind: "hover", entered: true });

    const panel = host.renderOverlay();
    expect(panel.props.key).toBe("opencode-toc-panel");
    const toolbar = findNodeByKey(panel, "opencode-toc-toolbar");
    expect(toolbar.children.map((b) => b.props.text)).toEqual(["⤒", "↑", "↓", "⤓", "⌕", "⚙"]);

    // Leaving panel triggers grace timer then collapses back to capsule
    panel.props.onHover({ kind: "hover", entered: false });
    expect(host.pendingTimers()).toBe(1);
    host.flushTimers();
    expect(host.renderOverlay().props.key).toBe("opencode-toc-capsule");
  });

  test("navigates prev/next/bottom properly and respects highlightPrompt toggle", () => {
    const host = createMockHost();

    host.commands.get("prev").run();
    expect(host.scrollCalls[0]).toEqual({
      sessionId: "sess-1",
      messageId: "m-u1",
      opts: { highlight: true },
    });

    host.commands.get("next").run();
    expect(host.scrollCalls[1]).toEqual({
      sessionId: "sess-1",
      messageId: "m-u2",
      opts: { highlight: true },
    });

    // Bottom scrolls to the last user prompt so the prompt bubble stays visible
    host.commands.get("bottom").run();
    expect(host.scrollCalls[2]).toEqual({
      sessionId: "sess-1",
      messageId: "m-u3",
      opts: { highlight: true },
    });

    // Top scrolls to the first user prompt
    host.commands.get("top").run();
    expect(host.scrollCalls[3]).toEqual({
      sessionId: "sess-1",
      messageId: "m-u1",
      opts: { highlight: true },
    });

    // Disable highlightPrompt via settings dialog
    const dialogTree = host.renderDialog();
    const sw = findNodeByKey(dialogTree, "opencode-toc-switch-highlight");
    sw.props.onChange({ kind: "change", checked: false });
    expect(host.stores.get("highlightPrompt").Get()).toBe(false);

    host.commands.get("next").run();
    expect(host.scrollCalls[4].opts).toEqual({ highlight: false });
  });

  test("filters prompts via shortcut, navigates with keyboard, and dismisses with Escape", () => {
    const host = createMockHost();
    host.commands.get("filter").run();
    expect(host.editor.Focused()).toBe(true);

    host.editor.SetText("drag");
    const panel = host.renderOverlay();
    const list = findNodeByKey(panel, "opencode-toc-list");
    expect(list.props.count).toBe(1);
    expect(collectTexts(list)).toContain("Fix drag handler");

    host.editor.Submitted.Fire("drag");
    expect(host.scrollCalls[host.scrollCalls.length - 1].messageId).toBe("m-u2");

    host.editor.KeyPressed.Fire("Escape");
    expect(host.editor.Text()).toBe("");
    expect(host.renderOverlay().props.key).toBe("opencode-toc-capsule");
  });

  test("persists dragged position, switches language, resets position, and cleans up on dispose", () => {
    const host = createMockHost();
    host.commands.get("toggle").run();
    const panel = host.renderOverlay();
    const dragHandle = findNodeByKey(panel, "opencode-toc-drag-handle");

    dragHandle.props.onDrag({ kind: "drag", phase: "down", dx: 0, dy: 0 });
    dragHandle.props.onDrag({ kind: "drag", phase: "move", dx: -30, dy: 40 });
    dragHandle.props.onDrag({ kind: "drag", phase: "up", dx: -30, dy: 40 });
    expect(host.stores.get("position").Get()).toEqual({ right: 46, top: 124 });

    // Switch language to English and reset position via settings dialog
    const dialogTree = host.renderDialog();
    const langSelect = findNodeByKey(dialogTree, "opencode-toc-select-language");
    langSelect.props.onChange({ kind: "change", value: "en" });
    expect(host.stores.get("language").Get()).toBe("en");

    const resetBtn = findNodeByKey(host.renderDialog(), "opencode-toc-btn-reset-position");
    resetBtn.props.onPress({ kind: "press" });
    expect(host.stores.get("position").Get()).toEqual({ right: 16, top: 84 });
    expect(host.toastCalls[host.toastCalls.length - 1]).toBe("TOC position reset to default.");

    host.dispose();
    expect(host.pendingTimers()).toBe(0);
  });

  test("keeps accurate prompt index after jumping when host sticky-header clearance anchors on previous turn", () => {
    const host = createMockHost({ stickyHeaderOffset: true });
    // Start at prompt #1
    host.setActiveMessage("m-a1");
    expect(collectTexts(host.renderOverlay())).toEqual(["☰", "1/3"]);

    // Jump to #2 via next shortcut — host lands with top-edge on m-a1 (preceding turn)
    host.commands.get("next").run();
    expect(host.scrollCalls[0].messageId).toBe("m-u2");
    expect(collectTexts(host.renderOverlay())).toEqual(["☰", "2/3"]);

    // Consecutive next shortcut advances cleanly to #3 instead of stalling on #2
    host.commands.get("next").run();
    expect(host.scrollCalls[1].messageId).toBe("m-u3");
    expect(collectTexts(host.renderOverlay())).toEqual(["☰", "3/3"]);

    // After settle timer finishes, genuine manual scroll hands control back to Scroll-Spy
    host.flushTimers();
    expect(collectTexts(host.renderOverlay())).toEqual(["☰", "3/3"]);
    host.setActiveMessage("m-u1");
    expect(collectTexts(host.renderOverlay())).toEqual(["☰", "1/3"]);
  });

  test("allows customizing, validating, unbinding, and resetting shortcuts in settings dialog", () => {
    const host = createMockHost();
    let dialogTree = host.renderDialog();

    // Update toggle shortcut to a valid custom combo
    const toggleField = findNodeByKey(dialogTree, "opencode-toc-shortcut-field-toggle");
    toggleField.props.editor.Focus();
    toggleField.props.editor.SetText("Ctrl + Shift + K");
    toggleField.props.editor.Submitted.Fire("Ctrl + Shift + K");

    expect(host.stores.get("shortcuts").Get().toggle).toBe("ctrl+shift+k");
    expect(host.commands.get("toggle")?.bind).toBe("ctrl+shift+k");
    expect(host.withdrawnCommands()).toBeGreaterThanOrEqual(6);

    dialogTree = host.renderDialog();
    const toggleChip = findNodeByKey(dialogTree, "opencode-toc-shortcut-chip-toggle");
    expect(toggleChip.props.keys).toBe("ctrl+shift+k");

    // Reject duplicate shortcut assigned to another TOC command
    const prevField = findNodeByKey(dialogTree, "opencode-toc-shortcut-field-prev");
    prevField.props.editor.Focus();
    prevField.props.editor.SetText("ctrl+shift+k");
    prevField.props.editor.Submitted.Fire("ctrl+shift+k");

    expect(host.stores.get("shortcuts").Get().prev).toBe("alt+shift+pageup");
    dialogTree = host.renderDialog();
    expect(findNodeByKey(dialogTree, "opencode-toc-shortcuts-error")).not.toBeNull();

    // Escape reverts invalid draft and clears error
    prevField.props.editor.KeyPressed.Fire("Escape");
    expect(prevField.props.editor.Text()).toBe("alt+shift+pageup");
    dialogTree = host.renderDialog();
    expect(findNodeByKey(dialogTree, "opencode-toc-shortcuts-error")).toBeNull();

    // Clearing filter shortcut unbinds the command cleanly
    const filterField = findNodeByKey(dialogTree, "opencode-toc-shortcut-field-filter");
    filterField.props.editor.Focus();
    filterField.props.editor.SetText("");
    filterField.props.editor.Submitted.Fire("");

    expect(host.stores.get("shortcuts").Get().filter).toBe("");
    expect(host.commands.get("filter")?.bind).toBeUndefined();
    dialogTree = host.renderDialog();
    expect(findNodeByKey(dialogTree, "opencode-toc-shortcut-unbound-filter")).not.toBeNull();

    // Reset restores all 5 shortcuts to defaults
    const resetShortcutsBtn = findNodeByKey(dialogTree, "opencode-toc-btn-reset-shortcuts");
    expect(resetShortcutsBtn.props.disabled).toBe(false);
    resetShortcutsBtn.props.onPress({ kind: "press" });

    expect(host.commands.get("toggle")?.bind).toBe("alt+shift+t");
    expect(host.commands.get("filter")?.bind).toBe("alt+shift+/");
    dialogTree = host.renderDialog();
    expect(findNodeByKey(dialogTree, "opencode-toc-btn-reset-shortcuts").props.disabled).toBe(true);
  });

  test("toggle shortcut expands and collapses reliably without requiring mouse focus, and declines while settings dialog is open", () => {
    const host = createMockHost();
    expect(host.renderOverlay().props.key).toBe("opencode-toc-capsule");

    // 1st Alt+Shift+T expands
    host.commands.get("toggle").run();
    const panel = host.renderOverlay();
    expect(panel.props.key).toBe("opencode-toc-panel");

    // Even if panel received hover-enter or filter was opened, 2nd Alt+Shift+T collapses immediately
    panel.props.onHover({ kind: "hover", entered: true });
    host.commands.get("filter").run();
    host.editor.SetText("hello");
    expect(host.editor.Focused()).toBe(true);

    host.commands.get("toggle").run();
    expect(host.renderOverlay().props.key).toBe("opencode-toc-capsule");
    expect(host.editor.Focused()).toBe(false);
    expect(host.editor.Text()).toBe("");

    // 3rd Alt+Shift+T expands again
    host.commands.get("toggle").run();
    expect(host.renderOverlay().props.key).toBe("opencode-toc-panel");

    // Opening settings dialog causes shortcuts to decline (return false)
    const settingsBtn = findNodeByKey(host.renderOverlay(), "opencode-toc-btn-settings");
    settingsBtn.props.onPress({ kind: "press" });
    expect(host.commands.get("toggle").run()).toBe(false);
    expect(host.renderOverlay().props.key).toBe("opencode-toc-panel");

    // Closing settings dialog restores shortcut toggling
    host.closeDialog();
    host.commands.get("toggle").run();
    expect(host.renderOverlay().props.key).toBe("opencode-toc-capsule");
  });
});
