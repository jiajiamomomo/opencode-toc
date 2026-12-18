// @ts-check
"use strict";

const styles = require("../lib/styles.js");

/**
 * @typedef {import("../lib/toc-model.js").PromptItem} PromptItem
 * @typedef {import("../lib/position.js").OverlayPosition} OverlayPosition
 */

const ICON_CAPSULE = "☰";
const ICON_DRAG = "⋮⋮";
const ICON_TOP = "⤒";
const ICON_PREV = "↑";
const ICON_NEXT = "↓";
const ICON_BOTTOM = "⤓";
const ICON_FILTER = "⌕";
const ICON_SETTINGS = "⚙";

/**
 * Renders the floating TOC overlay (either collapsed capsule or expanded panel).
 * @param {UiLibrary} ui
 * @param {Object} props
 * @param {boolean} props.expanded
 * @param {boolean} props.dragging
 * @param {boolean} props.filterOpen
 * @param {boolean} props.highlightPrompt
 * @param {OverlayPosition} props.position
 * @param {PromptItem[]} props.prompts
 * @param {PromptItem[]} props.filteredPrompts
 * @param {string | null} props.activePromptMessageId
 * @param {number} props.activePromptIndex 0-based index in `prompts`, or -1
 * @param {number} props.activeFilteredIndex 0-based index in `filteredPrompts`, or -1
 * @param {number} props.keyboardIndex 0-based index in `filteredPrompts` while filtering, or -1
 * @param {boolean} props.canTop
 * @param {boolean} props.canPrev
 * @param {boolean} props.canNext
 * @param {boolean} props.canBottom
 * @param {Editor} props.filterEditor
 * @param {string} props.filterQuery
 * @param {string} props.listVersion
 * @param {(key: string, args?: Record<string, string | number>) => string} props.t
 * @param {(event: UiEvent) => void} props.onHover
 * @param {(event: UiEvent) => void} props.onDrag
 * @param {() => void} props.onTogglePin
 * @param {() => void} props.onTop
 * @param {() => void} props.onPrev
 * @param {() => void} props.onNext
 * @param {() => void} props.onBottom
 * @param {() => void} props.onToggleFilter
 * @param {() => void} props.onOpenSettings
 * @param {(prompt: PromptItem) => void} props.onSelectPrompt
 * @returns {UiNode}
 */
function renderTocOverlay(ui, props) {
  const {
    expanded,
    dragging,
    filterOpen,
    highlightPrompt,
    position,
    prompts,
    filteredPrompts,
    activePromptMessageId,
    activePromptIndex,
    activeFilteredIndex,
    keyboardIndex,
    canTop,
    canPrev,
    canNext,
    canBottom,
    filterEditor,
    filterQuery,
    listVersion,
    t,
    onHover,
    onDrag,
    onTogglePin,
    onTop,
    onPrev,
    onNext,
    onBottom,
    onToggleFilter,
    onOpenSettings,
    onSelectPrompt,
  } = props;

  const totalCount = prompts.length;
  const currentNumber = activePromptIndex >= 0 ? activePromptIndex + 1 : totalCount > 0 ? totalCount : 0;
  const progressText = totalCount > 0 ? `${currentNumber}/${totalCount}` : "0";

  if (!expanded) {
    const capsuleLabel = totalCount > 0
      ? t("capsule.label", { current: currentNumber, total: totalCount })
      : t("capsule.labelEmpty");

    return ui.row(
      styles.CAPSULE,
      {
        key: "opencode-toc-capsule",
        pin: { right: position.right, top: position.top },
        role: "button",
        label: capsuleLabel,
        help: t("capsule.help"),
        helpSide: "left",
        onHover,
        onPress: onTogglePin,
      },
      [
        ui.text(ICON_CAPSULE, styles.CAPSULE_ICON),
        ui.text(progressText, styles.CAPSULE_COUNT),
      ]
    );
  }

  const headerRow = ui.row(styles.HEADER, { key: "opencode-toc-header" }, [
    ui.row(
      styles.DRAG_HANDLE,
      {
        key: "opencode-toc-drag-handle",
        cursor: dragging ? "grabbing" : "grab",
        help: t("toolbar.dragHelp"),
        helpSide: "top",
        label: t("toolbar.dragHelp"),
        onDrag,
      },
      [
        ui.text(ICON_DRAG, styles.DRAG_GRIP_TEXT),
        ui.text(progressText, styles.HEADER_COUNT),
      ]
    ),
    ui.row(styles.TOOLBAR_GROUP, { key: "opencode-toc-toolbar" }, [
      ui.button({
        ...styles.TOOLBAR_BUTTON,
        key: "opencode-toc-btn-top",
        text: ICON_TOP,
        label: t("toolbar.top"),
        help: t("toolbar.top"),
        helpSide: "top",
        disabled: !canTop,
        onPress: onTop,
      }),
      ui.button({
        ...styles.TOOLBAR_BUTTON,
        key: "opencode-toc-btn-prev",
        text: ICON_PREV,
        label: t("toolbar.prev"),
        help: t("toolbar.prev"),
        helpSide: "top",
        disabled: !canPrev,
        onPress: onPrev,
      }),
      ui.button({
        ...styles.TOOLBAR_BUTTON,
        key: "opencode-toc-btn-next",
        text: ICON_NEXT,
        label: t("toolbar.next"),
        help: t("toolbar.next"),
        helpSide: "top",
        disabled: !canNext,
        onPress: onNext,
      }),
      ui.button({
        ...styles.TOOLBAR_BUTTON,
        key: "opencode-toc-btn-bottom",
        text: ICON_BOTTOM,
        label: t("toolbar.bottom"),
        help: t("toolbar.bottom"),
        helpSide: "top",
        disabled: !canBottom,
        onPress: onBottom,
      }),
      ui.button({
        ...styles.TOOLBAR_BUTTON,
        key: "opencode-toc-btn-filter",
        text: ICON_FILTER,
        label: t("toolbar.filter"),
        help: t("toolbar.filter"),
        helpSide: "top",
        pressed: filterOpen,
        onPress: onToggleFilter,
      }),
      ui.button({
        ...styles.TOOLBAR_BUTTON,
        key: "opencode-toc-btn-settings",
        text: ICON_SETTINGS,
        label: t("toolbar.settings"),
        help: t("toolbar.settings"),
        helpSide: "top",
        onPress: onOpenSettings,
      }),
    ]),
  ]);

  const filterBar = filterOpen
    ? ui.box(styles.FILTER_BAR, { key: "opencode-toc-filter-bar" }, [
        ui.field({
          key: "opencode-toc-filter-field",
          w: "full",
          editor: filterEditor,
          variant: "default",
          size: "small",
          placeholder: t("filter.placeholder"),
          label: t("filter.label"),
          clearable: filterQuery.length > 0,
          keys: ["ArrowUp", "ArrowDown", "Escape"],
        }),
      ])
    : null;

  /** @type {UiNode} */
  let listSection;
  if (filteredPrompts.length === 0) {
    const emptyMessage = prompts.length === 0 ? t("list.empty") : t("list.noMatches");
    listSection = ui.box(styles.LIST_EMPTY, { key: "opencode-toc-empty" }, [
      ui.text(emptyMessage, styles.LIST_EMPTY_TEXT),
    ]);
  } else {
    const estimatedRowHeight = 30;
    const listHeight = Math.min(280, Math.max(36, filteredPrompts.length * 32 + 4));
    const scrollTarget = keyboardIndex >= 0
      ? keyboardIndex
      : activeFilteredIndex >= 0
        ? activeFilteredIndex
        : undefined;

    listSection = ui.box(styles.LIST_CONTAINER, { key: "opencode-toc-list-wrap" }, [
      ui.virtualList({
        key: "opencode-toc-list",
        w: "full",
        h: listHeight,
        count: filteredPrompts.length,
        estimatedRowHeight,
        gap: 2,
        version: listVersion,
        scrollToIndex: scrollTarget,
        rowKey: (idx) => filteredPrompts[idx].messageId,
        renderRow: (idx) => {
          const item = filteredPrompts[idx];
          const isActive = item.messageId === activePromptMessageId;
          const isKeyboardFocused = idx === keyboardIndex;

          /** @type {UiBoxProps} */
          let rowOverrides = {
            key: `toc-row-${item.messageId}`,
            role: "listitem",
            label: `#${item.index} ${item.preview}`,
            help: item.preview,
            helpSide: "left",
            onPress: () => onSelectPrompt(item),
          };

          if (isActive && highlightPrompt) {
            rowOverrides = { ...styles.ROW_ACTIVE_EMPHASIS, ...rowOverrides };
          } else if (isActive) {
            rowOverrides = { ...styles.ROW_ACTIVE, ...rowOverrides };
          } else if (isKeyboardFocused) {
            rowOverrides = { ...styles.ROW_KEYBOARD_FOCUS, ...rowOverrides };
          }

          const indexNode = highlightPrompt
            ? ui.box(styles.ROW_INDEX_BADGE_EMPHASIS, {}, [
                ui.text(`#${item.index}`, styles.ROW_INDEX_EMPHASIS),
              ])
            : ui.text(`#${item.index}`, styles.ROW_INDEX_NORMAL);

          return ui.row(styles.ROW_BASE, rowOverrides, [
            indexNode,
            ui.text(item.preview, isActive ? styles.ROW_TEXT_ACTIVE : styles.ROW_TEXT_NORMAL),
          ]);
        },
      }),
    ]);
  }

  return ui.col(
    styles.PANEL,
    {
      key: "opencode-toc-panel",
      pin: { right: position.right, top: position.top },
      role: "region",
      label: t("settings.title"),
      onHover,
    },
    [
      headerRow,
      ui.divider({}),
      filterBar,
      filterBar ? ui.divider({}) : null,
      listSection,
    ]
  );
}

module.exports = {
  ICON_CAPSULE,
  ICON_DRAG,
  ICON_TOP,
  ICON_PREV,
  ICON_NEXT,
  ICON_BOTTOM,
  ICON_FILTER,
  ICON_SETTINGS,
  renderTocOverlay,
};
