// @ts-check
"use strict";

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");

const {
  resolveLocale,
  normalizeLanguageSetting,
  translate,
} = require("./lib/i18n.js");
const {
  extractPrompts,
  resolveActivePromptMessageId,
  filterPrompts,
  findPromptIndex,
  getAdjacentPrompt,
  getTopTargetMessageId,
  getBottomTargetMessageId,
} = require("./lib/toc-model.js");
const {
  DEFAULT_POSITION,
  clampPosition,
  createDragController,
} = require("./lib/position.js");
const {
  createCollapseController,
} = require("./lib/collapse-state.js");
const {
  createActiveTracker,
} = require("./lib/active-tracker.js");
const {
  SHORTCUT_ORDER,
  DEFAULT_SHORTCUTS,
  parseShortcut,
  normalizeShortcutsMap,
  findDuplicateShortcut,
  hasCustomShortcuts,
} = require("./lib/shortcuts.js");
const {
  renderTocOverlay,
} = require("./ui/toc-overlay.js");
const {
  renderHighlightControl,
  renderLanguageControl,
  renderResetPositionControl,
  renderResetShortcutsControl,
  renderSettingsDialog,
} = require("./ui/settings-dialog.js");

const SETTINGS_DIALOG_ID = "settings";

module.exports = plugin.defineWindow((ctx) => {
  const Sessions = ctx.GetService("Sessions");
  const Timeline = ctx.GetService("Timeline");
  const Store = ctx.GetService("Store");
  const Theme = ctx.GetService("Theme");
  const I18n = ctx.GetService("I18n");
  const Dialog = ctx.GetService("Dialog");
  const Toast = ctx.GetService("Toast");

  const positionStore = Store.Value("position", { ...DEFAULT_POSITION });
  const highlightStore = Store.Value("highlightPrompt", true);
  const languageStore = Store.Value("language", "auto");
  const shortcutsStore = Store.Value("shortcuts", { ...DEFAULT_SHORTCUTS });

  const filterEditor = ctx.CreateEditor("");
  /** @type {Record<import("./lib/shortcuts.js").ShortcutCommandId, Editor>} */
  const shortcutEditors = {
    toggle: ctx.CreateEditor(""),
    top: ctx.CreateEditor(""),
    prev: ctx.CreateEditor(""),
    next: ctx.CreateEditor(""),
    bottom: ctx.CreateEditor(""),
    filter: ctx.CreateEditor(""),
  };
  /** @type {Record<import("./lib/shortcuts.js").ShortcutCommandId, string | null>} */
  const shortcutErrors = {
    toggle: null,
    top: null,
    prev: null,
    next: null,
    bottom: null,
    filter: null,
  };
  const redrawSignal = ctx.CreateSignal();

  /** @type {import("./lib/position.js").OverlayPosition | null} */
  let previewPosition = null;
  let keyboardIndex = -1;
  let syncingShortcuts = false;
  /** @type {Contribution[]} */
  let commandContributions = [];

  const collapse = createCollapseController({
    scheduleDelay: (seconds, callback) => task.delay(seconds, callback),
    cancelDelay: (handle) => task.cancel(handle),
    onChange: () => redrawSignal.Fire(),
  });

  const activeTracker = createActiveTracker({
    scheduleDelay: (seconds, callback) => task.delay(seconds, callback),
    cancelDelay: (handle) => task.cancel(handle),
    onChange: () => redrawSignal.Fire(),
  });

  ctx.BindHotState(
    () => ({
      pinned: collapse.isPinned(),
      filterOpen: collapse.isFilterOpen(),
    }),
    (saved) => {
      if (!saved || typeof saved !== "object") {
        return;
      }
      if (saved.pinned) {
        collapse.setPinned(true);
      }
      if (saved.filterOpen) {
        collapse.setFilterOpen(true);
      }
    }
  );

  /**
   * Resolves the current effective locale ("zht" | "zh" | "en").
   */
  function getLocale() {
    const setting = normalizeLanguageSetting(languageStore.Get());
    return resolveLocale(setting, I18n.Locale());
  }

  /**
   * Translates a key using the effective locale.
   * @param {string} key
   * @param {Record<string, string | number>} [args]
   */
  function t(key, args) {
    return translate(getLocale(), key, args);
  }

  function getSavedPosition() {
    return clampPosition(positionStore.Get());
  }

  function getEffectivePosition() {
    return previewPosition ? previewPosition : getSavedPosition();
  }

  function getShortcuts() {
    return normalizeShortcutsMap(shortcutsStore.Get());
  }

  function syncShortcutEditorsFromStore() {
    const current = getShortcuts();
    syncingShortcuts = true;
    try {
      for (let i = 0; i < SHORTCUT_ORDER.length; i += 1) {
        const id = SHORTCUT_ORDER[i];
        if (shortcutEditors[id].Text() !== current[id]) {
          shortcutEditors[id].SetText(current[id]);
        }
        shortcutErrors[id] = null;
      }
    } finally {
      syncingShortcuts = false;
    }
  }

  /**
   * Validates, persists, and re-registers a single customized shortcut.
   * @param {import("./lib/shortcuts.js").ShortcutCommandId} id
   * @returns {boolean}
   */
  function commitShortcutEditor(id) {
    const raw = shortcutEditors[id].Text() || "";
    const parsed = parseShortcut(raw);
    if (parsed.ok === false) {
      shortcutErrors[id] = parsed.reason === "needModifier"
        ? t("settings.shortcutErrorNeedModifier")
        : t("settings.shortcutErrorInvalid");
      redrawSignal.Fire();
      return false;
    }

    const current = getShortcuts();
    const duplicateId = findDuplicateShortcut(current, id, parsed.bind);
    if (duplicateId) {
      shortcutErrors[id] = t("settings.shortcutErrorDuplicate", {
        command: t(`commands.${duplicateId}`),
      });
      redrawSignal.Fire();
      return false;
    }

    shortcutErrors[id] = null;
    if (shortcutEditors[id].Text() !== parsed.bind) {
      syncingShortcuts = true;
      try {
        shortcutEditors[id].SetText(parsed.bind);
      } finally {
        syncingShortcuts = false;
      }
    }

    if (current[id] !== parsed.bind) {
      shortcutsStore.Set({ ...current, [id]: parsed.bind });
      if (parsed.bind) {
        Toast.Info(t("toast.shortcutSaved", { shortcut: parsed.bind }));
      } else {
        Toast.Info(t("toast.shortcutCleared"));
      }
    } else {
      redrawSignal.Fire();
    }
    return true;
  }

  function resetShortcuts() {
    shortcutsStore.Set({ ...DEFAULT_SHORTCUTS });
    syncShortcutEditorsFromStore();
    Toast.Info(t("toast.shortcutsReset"));
    redrawSignal.Fire();
  }

  function getSessionContext() {
    const session = Sessions.Routed();
    if (!session || !session.id) {
      return null;
    }
    const turns = Timeline.Turns(session.id) || [];
    const prompts = extractPrompts(turns, (idx) => t("list.promptFallback", { index: idx }));
    const activeMessageId = Timeline.ActiveMessage();
    const hostActivePromptMessageId = resolveActivePromptMessageId(turns, activeMessageId);
    const activePromptMessageId = activeTracker.resolveEffectiveActivePrompt(
      prompts,
      hostActivePromptMessageId
    );
    const activePromptIndex = findPromptIndex(prompts, activePromptMessageId);
    const filterQuery = filterEditor.Text() || "";
    const filteredPrompts = filterPrompts(prompts, filterQuery);
    const activeFilteredIndex = findPromptIndex(filteredPrompts, activePromptMessageId);

    return {
      sessionId: session.id,
      turns,
      prompts,
      activePromptMessageId,
      activePromptIndex,
      filterQuery,
      filteredPrompts,
      activeFilteredIndex,
    };
  }

  /**
   * Scrolls to a prompt message respecting the highlight setting.
   * @param {string} sessionId
   * @param {string} messageId
   */
  function jumpToPrompt(sessionId, messageId) {
    if (!sessionId || !messageId) {
      return false;
    }
    activeTracker.markJump(messageId, Timeline.ActiveMessage());
    const highlight = Boolean(highlightStore.Get());
    const ok = Timeline.ScrollToMessage(sessionId, messageId, { highlight });
    if (!ok) {
      activeTracker.reset();
    }
    return ok;
  }

  /**
   * Navigates to the previous (-1) or next (+1) user prompt.
   * @param {-1 | 1} direction
   */
  function navigateAdjacent(direction) {
    const data = getSessionContext();
    if (!data || data.prompts.length === 0) {
      return;
    }
    const target = getAdjacentPrompt(data.prompts, data.activePromptMessageId, direction);
    if (target) {
      jumpToPrompt(data.sessionId, target.messageId);
    }
  }

  /**
   * Scrolls to the first user prompt (falling back to the earliest turn when
   * no user prompt exists) without stealing keyboard focus from browsing.
   */
  function scrollToTop() {
    const data = getSessionContext();
    if (!data || data.turns.length === 0) {
      return;
    }
    if (data.prompts.length > 0) {
      jumpToPrompt(data.sessionId, data.prompts[0].messageId);
      return;
    }
    const topMessageId = getTopTargetMessageId(data.turns);
    if (topMessageId) {
      Timeline.ScrollToMessage(data.sessionId, topMessageId, { highlight: false });
    }
  }

  /**
   * Scrolls to the last user prompt (falling back to the latest turn when
   * no user prompt exists) so the final prompt bubble stays cleanly visible
   * without stealing keyboard focus from browsing.
   */
  function scrollToBottom() {
    const data = getSessionContext();
    if (!data || data.turns.length === 0) {
      return;
    }
    if (data.prompts.length > 0) {
      jumpToPrompt(data.sessionId, data.prompts[data.prompts.length - 1].messageId);
      return;
    }
    const bottomMessageId = getBottomTargetMessageId(data.turns);
    if (bottomMessageId) {
      Timeline.ScrollToMessage(data.sessionId, bottomMessageId, { highlight: false });
    }
  }

  function openFilter() {
    collapse.setFilterOpen(true);
    filterEditor.Focus();
    redrawSignal.Fire();
  }

  function closeFilter(clearText) {
    if (clearText && filterEditor.Text().length > 0) {
      filterEditor.SetText("");
    }
    filterEditor.Blur();
    keyboardIndex = -1;
    collapse.setFilterQuery("");
    collapse.setFilterFocused(false);
    collapse.setFilterOpen(false);
  }

  function toggleFilter() {
    if (collapse.isFilterOpen()) {
      closeFilter(true);
    } else {
      openFilter();
    }
  }

  function toggleOverlay() {
    if (collapse.isExpanded()) {
      if (filterEditor.Text().length > 0) {
        filterEditor.SetText("");
      }
      filterEditor.Blur();
      keyboardIndex = -1;
      collapse.forceCollapse();
      return;
    }
    collapse.setPinned(true);
  }

  function openSettings() {
    syncShortcutEditorsFromStore();
    collapse.setDialogOpen(true);
    Dialog.Open(SETTINGS_DIALOG_ID);
  }

  function resetPosition() {
    previewPosition = null;
    positionStore.Set({ ...DEFAULT_POSITION });
    Toast.Info(t("toast.positionReset"));
    redrawSignal.Fire();
  }

  const dragController = createDragController({
    getPosition: getSavedPosition,
    onPreview: (pos) => {
      previewPosition = pos;
      redrawSignal.Fire();
    },
    onCommit: (pos) => {
      previewPosition = null;
      positionStore.Set(pos);
      redrawSignal.Fire();
    },
    onDraggingChange: (dragging) => {
      collapse.setDragging(dragging);
    },
  });

  // Subscribe to filter editor events
  filterEditor.Changed.Connect((text) => {
    keyboardIndex = text && text.trim().length > 0 ? 0 : -1;
    collapse.setFilterQuery(text || "");
  });

  filterEditor.FocusChanged.Connect((focused) => {
    collapse.setFilterFocused(Boolean(focused));
  });

  filterEditor.Submitted.Connect(() => {
    const data = getSessionContext();
    if (!data || data.filteredPrompts.length === 0) {
      return;
    }
    const idx = keyboardIndex >= 0 && keyboardIndex < data.filteredPrompts.length ? keyboardIndex : 0;
    const chosen = data.filteredPrompts[idx];
    if (chosen) {
      jumpToPrompt(data.sessionId, chosen.messageId);
    }
  });

  filterEditor.KeyPressed.Connect((key) => {
    if (key === "Escape") {
      if (filterEditor.Text().length > 0) {
        filterEditor.SetText("");
      }
      filterEditor.Blur();
      keyboardIndex = -1;
      collapse.dismissAll();
      return;
    }
    const data = getSessionContext();
    if (!data || data.filteredPrompts.length === 0) {
      return;
    }
    const len = data.filteredPrompts.length;
    if (key === "ArrowDown") {
      keyboardIndex = keyboardIndex < 0 ? 0 : Math.min(len - 1, keyboardIndex + 1);
      redrawSignal.Fire();
    } else if (key === "ArrowUp") {
      keyboardIndex = keyboardIndex <= 0 ? 0 : keyboardIndex - 1;
      redrawSignal.Fire();
    }
  });

  // Subscribe to shortcut editor events
  for (let i = 0; i < SHORTCUT_ORDER.length; i += 1) {
    const id = SHORTCUT_ORDER[i];
    const editor = shortcutEditors[id];

    editor.Changed.Connect(() => {
      if (syncingShortcuts) {
        return;
      }
      shortcutErrors[id] = null;
      if (!editor.Focused()) {
        commitShortcutEditor(id);
        return;
      }
      redrawSignal.Fire();
    });

    editor.Submitted.Connect(() => {
      commitShortcutEditor(id);
    });

    editor.FocusChanged.Connect((focused) => {
      if (!focused) {
        commitShortcutEditor(id);
      }
    });

    editor.KeyPressed.Connect((key) => {
      if (key === "Escape") {
        const saved = getShortcuts()[id];
        syncingShortcuts = true;
        try {
          editor.SetText(saved);
        } finally {
          syncingShortcuts = false;
        }
        shortcutErrors[id] = null;
        editor.Blur();
        redrawSignal.Fire();
      }
    });
  }

  // Subscribe to host & store changes to keep UI synchronized
  Sessions.RoutedChanged.Connect(() => {
    keyboardIndex = -1;
    activeTracker.reset();
    redrawSignal.Fire();
  });

  Timeline.Changed.Connect(() => {
    redrawSignal.Fire();
  });

  Timeline.ActiveMessageChanged.Connect((nextActiveId) => {
    activeTracker.handleHostActiveChange(nextActiveId || Timeline.ActiveMessage());
  });

  Theme.Changed.Connect(() => {
    redrawSignal.Fire();
  });

  I18n.Changed.Connect(() => {
    redrawSignal.Fire();
  });

  positionStore.Changed.Connect(() => {
    redrawSignal.Fire();
  });

  highlightStore.Changed.Connect(() => {
    redrawSignal.Fire();
  });

  languageStore.Changed.Connect(() => {
    redrawSignal.Fire();
  });

  shortcutsStore.Changed.Connect(() => {
    syncShortcutEditorsFromStore();
    registerCommands();
    redrawSignal.Fire();
  });

  ctx.Disposing.Connect(() => {
    activeTracker.dispose();
    collapse.dispose();
  });

  // Floating overlay slot
  ctx.AddSlot({
    id: "toc-overlay",
    at: "window.overlay",
    order: 50,
    render: (view) => {
      // Touch reactive versions so the host tracks redraw dependencies cleanly
      const signalVersion = redrawSignal.Version();
      const posVersion = positionStore.Version();
      const highlightVersion = highlightStore.Version();
      const langVersion = languageStore.Version();
      const editorVersion = filterEditor.Version();

      const data = getSessionContext();
      if (!data) {
        return null;
      }

      const highlightPrompt = Boolean(highlightStore.Get());
      const locale = getLocale();
      const canTop = data.turns.length > 0;
      const canPrev = data.prompts.length > 0 && (data.activePromptIndex === -1 || data.activePromptIndex > 0);
      const canNext = data.prompts.length > 0 && (data.activePromptIndex === -1 || data.activePromptIndex < data.prompts.length - 1);
      const canBottom = data.turns.length > 0;
      const listVersion = [
        data.sessionId,
        data.filteredPrompts.length,
        data.activePromptMessageId || "",
        keyboardIndex,
        highlightPrompt ? 1 : 0,
        locale,
        view.dark ? "d" : "l",
        editorVersion,
        signalVersion,
        posVersion,
        highlightVersion,
        langVersion,
      ].join("|");

      return renderTocOverlay(ui, {
        expanded: collapse.isExpanded(),
        dragging: collapse.isDragging(),
        filterOpen: collapse.isFilterOpen(),
        highlightPrompt,
        position: getEffectivePosition(),
        prompts: data.prompts,
        filteredPrompts: data.filteredPrompts,
        activePromptMessageId: data.activePromptMessageId,
        activePromptIndex: data.activePromptIndex,
        activeFilteredIndex: data.activeFilteredIndex,
        keyboardIndex,
        canTop,
        canPrev,
        canNext,
        canBottom,
        filterEditor,
        filterQuery: data.filterQuery,
        listVersion,
        t,
        onHover: (event) => {
          collapse.setHovered(Boolean(event && event.entered));
        },
        onDrag: (event) => {
          dragController.handleDrag(event);
        },
        onTogglePin: () => {
          collapse.togglePinned();
        },
        onTop: scrollToTop,
        onPrev: () => navigateAdjacent(-1),
        onNext: () => navigateAdjacent(1),
        onBottom: scrollToBottom,
        onToggleFilter: toggleFilter,
        onOpenSettings: openSettings,
        onSelectPrompt: (prompt) => {
          jumpToPrompt(data.sessionId, prompt.messageId);
        },
      });
    },
  });

  // Popup settings modal dialog
  ctx.AddDialog({
    id: SETTINGS_DIALOG_ID,
    title: t("settings.title"),
    size: "medium",
    onDismiss: () => {
      syncShortcutEditorsFromStore();
      collapse.setDialogOpen(false);
    },
    render: () => {
      // Touch reactive versions so settings modal updates immediately on edits
      redrawSignal.Version();
      highlightStore.Version();
      languageStore.Version();
      shortcutsStore.Version();
      for (let i = 0; i < SHORTCUT_ORDER.length; i += 1) {
        shortcutEditors[SHORTCUT_ORDER[i]].Version();
      }

      return renderSettingsDialog(ui, {
        highlightPrompt: Boolean(highlightStore.Get()),
        language: normalizeLanguageSetting(languageStore.Get()),
        shortcuts: getShortcuts(),
        shortcutEditors,
        shortcutErrors,
        t,
        onHighlightChange: (checked) => {
          highlightStore.Set(checked);
        },
        onLanguageChange: (value) => {
          languageStore.Set(normalizeLanguageSetting(value));
        },
        onResetPosition: resetPosition,
        onResetShortcuts: resetShortcuts,
      });
    },
  });

  // Mirror settings into OpenCode's native Settings > Plugins page
  ctx.AddSetting({
    id: "opencode-toc.highlight-prompt",
    title: t("settings.highlightTitle"),
    description: t("settings.highlightDesc"),
    keywords: "toc prompt highlight border number",
    render: () =>
      renderHighlightControl(ui, {
        checked: Boolean(highlightStore.Get()),
        label: t("settings.highlightTitle"),
        onChange: (checked) => highlightStore.Set(checked),
      }),
  });

  ctx.AddSetting({
    id: "opencode-toc.language",
    title: t("settings.languageTitle"),
    description: t("settings.languageDesc"),
    keywords: "toc language locale chinese english",
    render: () =>
      renderLanguageControl(ui, {
        value: normalizeLanguageSetting(languageStore.Get()),
        label: t("settings.languageTitle"),
        t,
        onChange: (value) => languageStore.Set(normalizeLanguageSetting(value)),
      }),
  });

  ctx.AddSetting({
    id: "opencode-toc.reset-position",
    title: t("settings.resetPositionTitle"),
    description: t("settings.resetPositionDesc"),
    keywords: "toc position reset drag overlay",
    render: () =>
      renderResetPositionControl(ui, {
        text: t("settings.resetPositionButton"),
        onPress: resetPosition,
      }),
  });

  ctx.AddSetting({
    id: "opencode-toc.reset-shortcuts",
    title: t("settings.resetShortcutsTitle"),
    description: t("settings.resetShortcutsDesc"),
    keywords: "toc shortcuts keybind hotkeys reset",
    render: () => {
      shortcutsStore.Version();
      return renderResetShortcutsControl(ui, {
        text: t("settings.resetShortcutsButton"),
        disabled: !hasCustomShortcuts(getShortcuts()),
        onPress: resetShortcuts,
      });
    },
  });

  /**
   * Registers (or re-registers) all 5 commands with the active shortcut map.
   */
  function registerCommands() {
    for (let i = 0; i < commandContributions.length; i += 1) {
      const contribution = commandContributions[i];
      if (contribution && typeof contribution.Withdraw === "function") {
        contribution.Withdraw();
      }
    }
    const shortcuts = getShortcuts();
    /** @type {Array<{ id: import("./lib/shortcuts.js").ShortcutCommandId, run: () => void }>} */
    const specs = [
      { id: "toggle", run: toggleOverlay },
      { id: "top", run: scrollToTop },
      { id: "prev", run: () => navigateAdjacent(-1) },
      { id: "next", run: () => navigateAdjacent(1) },
      { id: "bottom", run: () => scrollToBottom() },
      { id: "filter", run: () => openFilter() },
    ];
    commandContributions = specs.map((item) => {
      const bind = shortcuts[item.id];
      return ctx.AddCommand({
        id: item.id,
        title: t(`commands.${item.id}`),
        section: "navigation",
        bind: bind || undefined,
        editable: true,
        requiresSession: true,
        run: () => {
          if (collapse.isDialogOpen()) {
            return false;
          }
          item.run();
        },
      });
    });
  }

  syncShortcutEditorsFromStore();
  registerCommands();
});
