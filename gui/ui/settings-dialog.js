// @ts-check
"use strict";

const styles = require("../lib/styles.js");
const {
  SHORTCUT_ORDER,
  DEFAULT_SHORTCUTS,
  hasCustomShortcuts,
} = require("../lib/shortcuts.js");

/**
 * @typedef {import("../lib/shortcuts.js").ShortcutCommandId} ShortcutCommandId
 * @typedef {import("../lib/shortcuts.js").ShortcutMap} ShortcutMap
 */

/**
 * Builds the select options for the plugin language selector.
 * @param {(key: string, args?: Record<string, string | number>) => string} t
 * @returns {UiSelectOption[]}
 */
function buildLanguageOptions(t) {
  return [
    { value: "auto", label: t("settings.languageAuto") },
    { value: "zht", label: t("settings.languageZht") },
    { value: "zh", label: t("settings.languageZh") },
    { value: "en", label: t("settings.languageEn") },
  ];
}

/**
 * Renders the highlight prompt toggle control.
 * @param {UiLibrary} ui
 * @param {{ checked: boolean, label: string, onChange: (checked: boolean) => void }} opts
 * @returns {UiNode}
 */
function renderHighlightControl(ui, opts) {
  return ui.switch({
    key: "opencode-toc-switch-highlight",
    checked: opts.checked,
    label: opts.label,
    onChange: (event) => {
      opts.onChange(Boolean(event && event.checked));
    },
  });
}

/**
 * Renders the language select dropdown control.
 * @param {UiLibrary} ui
 * @param {{ value: string, label: string, t: (key: string) => string, onChange: (value: string) => void }} opts
 * @returns {UiNode}
 */
function renderLanguageControl(ui, opts) {
  return ui.select({
    key: "opencode-toc-select-language",
    value: opts.value,
    label: opts.label,
    options: buildLanguageOptions(opts.t),
    onChange: (event) => {
      if (event && typeof event.value === "string") {
        opts.onChange(event.value);
      }
    },
  });
}

/**
 * Renders the reset position button control.
 * @param {UiLibrary} ui
 * @param {{ text: string, onPress: () => void }} opts
 * @returns {UiNode}
 */
function renderResetPositionControl(ui, opts) {
  return ui.button({
    key: "opencode-toc-btn-reset-position",
    text: opts.text,
    variant: "outline",
    size: "small",
    onPress: opts.onPress,
  });
}

/**
 * Renders the reset shortcuts button control.
 * @param {UiLibrary} ui
 * @param {{ text: string, disabled?: boolean, onPress: () => void }} opts
 * @returns {UiNode}
 */
function renderResetShortcutsControl(ui, opts) {
  return ui.button({
    key: "opencode-toc-btn-reset-shortcuts",
    text: opts.text,
    variant: "outline",
    size: "small",
    disabled: Boolean(opts.disabled),
    onPress: opts.onPress,
  });
}

/**
 * Renders the shortcut editor + live keybind chip control for a single command.
 * @param {UiLibrary} ui
 * @param {{
 *   id: ShortcutCommandId,
 *   label: string,
 *   bind: string,
 *   editor: Editor,
 *   invalid: boolean,
 *   t: (key: string, args?: Record<string, string | number>) => string,
 * }} opts
 * @returns {UiNode}
 */
function renderShortcutControl(ui, opts) {
  const { id, label, bind, editor, invalid, t } = opts;
  const currentText = editor.Text() || "";

  const previewNode = bind
    ? ui.keybind({
        key: `opencode-toc-shortcut-chip-${id}`,
        keys: bind,
      })
    : ui.text(t("settings.shortcutUnbound"), styles.SHORTCUT_UNBOUND, {
        key: `opencode-toc-shortcut-unbound-${id}`,
      });

  const fieldNode = ui.field({
    key: `opencode-toc-shortcut-field-${id}`,
    w: styles.SHORTCUT_FIELD.w,
    editor,
    variant: "default",
    size: "small",
    mono: true,
    dir: "ltr",
    invalid,
    clearable: currentText.length > 0,
    placeholder: DEFAULT_SHORTCUTS[id],
    label,
    keys: ["Escape"],
  });

  return ui.row(styles.SHORTCUT_CONTROL, { key: `opencode-toc-shortcut-control-${id}` }, [
    previewNode,
    fieldNode,
  ]);
}

/**
 * Renders the popup Settings modal dialog body.
 * @param {UiLibrary} ui
 * @param {Object} props
 * @param {boolean} props.highlightPrompt
 * @param {string} props.language
 * @param {ShortcutMap} props.shortcuts
 * @param {Record<ShortcutCommandId, Editor>} props.shortcutEditors
 * @param {Record<ShortcutCommandId, string | null>} props.shortcutErrors
 * @param {(key: string, args?: Record<string, string | number>) => string} props.t
 * @param {(checked: boolean) => void} props.onHighlightChange
 * @param {(value: string) => void} props.onLanguageChange
 * @param {() => void} props.onResetPosition
 * @param {() => void} props.onResetShortcuts
 * @returns {UiNode}
 */
function renderSettingsDialog(ui, props) {
  const {
    highlightPrompt,
    language,
    shortcuts,
    shortcutEditors,
    shortcutErrors,
    t,
    onHighlightChange,
    onLanguageChange,
    onResetPosition,
    onResetShortcuts,
  } = props;

  /** @type {UiNode[]} */
  const shortcutRows = SHORTCUT_ORDER.map((id) => {
    const title = t(`commands.${id}`);
    const errorText = shortcutErrors ? shortcutErrors[id] : null;
    const defaultHint = t("settings.shortcutDefault", { shortcut: DEFAULT_SHORTCUTS[id] });
    return ui.settingsRow(
      {
        id: `opencode-toc.shortcut.${id}`,
        title,
        description: errorText || defaultHint,
      },
      renderShortcutControl(ui, {
        id,
        label: title,
        bind: shortcuts[id] || "",
        editor: shortcutEditors[id],
        invalid: Boolean(errorText),
        t,
      })
    );
  });

  shortcutRows.push(
    ui.settingsRow(
      {
        id: "opencode-toc.reset-shortcuts",
        title: t("settings.resetShortcutsTitle"),
        description: t("settings.resetShortcutsDesc"),
      },
      renderResetShortcutsControl(ui, {
        text: t("settings.resetShortcutsButton"),
        disabled: !hasCustomShortcuts(shortcuts),
        onPress: onResetShortcuts,
      })
    )
  );

  /** @type {UiNode[]} */
  const contentChildren = [
    ui.settingsList(
      { title: t("settings.sectionGeneral") },
      [
        ui.settingsRow(
          {
            id: "opencode-toc.highlight-prompt",
            title: t("settings.highlightTitle"),
            description: t("settings.highlightDesc"),
          },
          renderHighlightControl(ui, {
            checked: highlightPrompt,
            label: t("settings.highlightTitle"),
            onChange: onHighlightChange,
          })
        ),
        ui.settingsRow(
          {
            id: "opencode-toc.language",
            title: t("settings.languageTitle"),
            description: t("settings.languageDesc"),
          },
          renderLanguageControl(ui, {
            value: language,
            label: t("settings.languageTitle"),
            t,
            onChange: onLanguageChange,
          })
        ),
        ui.settingsRow(
          {
            id: "opencode-toc.reset-position",
            title: t("settings.resetPositionTitle"),
            description: t("settings.resetPositionDesc"),
          },
          renderResetPositionControl(ui, {
            text: t("settings.resetPositionButton"),
            onPress: onResetPosition,
          })
        ),
      ]
    ),
    ui.settingsList(
      { title: t("settings.sectionShortcuts") },
      shortcutRows
    ),
    ui.text(t("settings.shortcutsHint"), styles.SHORTCUT_HINT, {
      key: "opencode-toc-shortcuts-hint",
    }),
  ];

  const firstError = SHORTCUT_ORDER.map((id) => (shortcutErrors ? shortcutErrors[id] : null)).find(Boolean);
  if (firstError) {
    contentChildren.push(
      ui.text(firstError, styles.SHORTCUT_ERROR, {
        key: "opencode-toc-shortcuts-error",
      })
    );
  }

  return ui.col(styles.DIALOG_BODY, { key: "opencode-toc-settings-dialog" }, [
    ui.dialogHeader({
      title: t("settings.title"),
      description: t("settings.description"),
    }),
    ui.col(styles.DIALOG_CONTENT, {}, contentChildren),
  ]);
}

module.exports = {
  buildLanguageOptions,
  renderHighlightControl,
  renderLanguageControl,
  renderResetPositionControl,
  renderResetShortcutsControl,
  renderShortcutControl,
  renderSettingsDialog,
};
