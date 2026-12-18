// @ts-check
"use strict";

/**
 * @typedef {"toggle" | "top" | "prev" | "next" | "bottom" | "filter"} ShortcutCommandId
 * @typedef {Record<ShortcutCommandId, string>} ShortcutMap
 * @typedef {{ ok: true, bind: string } | { ok: false, reason: "invalid" | "needModifier" }} ShortcutParseResult
 */

/** @type {readonly ShortcutCommandId[]} */
const SHORTCUT_ORDER = Object.freeze(["toggle", "top", "prev", "next", "bottom", "filter"]);

/** @type {Readonly<ShortcutMap>} */
const DEFAULT_SHORTCUTS = Object.freeze({
  toggle: "alt+shift+t",
  top: "alt+shift+home",
  prev: "alt+shift+pageup",
  next: "alt+shift+pagedown",
  bottom: "alt+shift+end",
  filter: "alt+shift+/",
});

const MODIFIER_ORDER = Object.freeze(["mod", "ctrl", "alt", "shift", "meta"]);

/** @type {Record<string, string>} */
const MODIFIER_ALIASES = Object.freeze({
  mod: "mod",
  primary: "mod",
  cmdorctrl: "mod",
  commandorcontrol: "mod",
  ctrl: "ctrl",
  control: "ctrl",
  alt: "alt",
  opt: "alt",
  option: "alt",
  shift: "shift",
  meta: "meta",
  cmd: "meta",
  command: "meta",
  super: "meta",
  win: "meta",
});

/** @type {Record<string, string>} */
const SPECIAL_KEY_ALIASES = Object.freeze({
  up: "arrowup",
  arrowup: "arrowup",
  down: "arrowdown",
  arrowdown: "arrowdown",
  left: "arrowleft",
  arrowleft: "arrowleft",
  right: "arrowright",
  arrowright: "arrowright",
  home: "home",
  end: "end",
  pageup: "pageup",
  pgup: "pageup",
  pagedown: "pagedown",
  pgdn: "pagedown",
  enter: "enter",
  return: "enter",
  tab: "tab",
  space: "space",
  spacebar: "space",
  backspace: "backspace",
  delete: "delete",
  del: "delete",
  insert: "insert",
  ins: "insert",
  plus: "plus",
  minus: "-",
  comma: ",",
  period: ".",
  slash: "/",
  backslash: "\\",
  semicolon: ";",
  quote: "'",
  backquote: "`",
  bracketleft: "[",
  bracketright: "]",
  equal: "=",
  equals: "=",
});

const FUNCTION_KEY_PATTERN = /^f([1-9]|1[0-2])$/;
const SINGLE_PRINTABLE_PATTERN = /^[a-z0-9[\]/\\,.;'\-=`]$/;

/**
 * Splits a raw shortcut string into tokens while preserving a literal trailing
 * `+` key (e.g. `ctrl+shift++` -> `["ctrl", "shift", "+"]`).
 * @param {string} raw
 * @returns {string[] | null}
 */
function tokenizeShortcut(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return [];
  }
  // Handle literal trailing "+" (e.g. "alt+shift++")
  let normalized = trimmed;
  let trailingPlus = false;
  if (normalized.endsWith("++")) {
    trailingPlus = true;
    normalized = normalized.slice(0, -2);
  }
  const parts = normalized.split("+").map((p) => p.trim());
  if (trailingPlus) {
    parts.push("plus");
  }
  if (parts.some((part) => part.length === 0)) {
    return null;
  }
  return parts;
}

/**
 * Parses and normalizes a user-entered shortcut binding into OpenCode's
 * canonical format (e.g. `Alt + Shift + T` -> `alt+shift+t`).
 * An empty string is valid and represents an unbound command.
 * @param {string | null | undefined} input
 * @returns {ShortcutParseResult}
 */
function parseShortcut(input) {
  if (input === null || input === undefined) {
    return { ok: true, bind: "" };
  }
  if (typeof input !== "string") {
    return { ok: false, reason: "invalid" };
  }
  const tokens = tokenizeShortcut(input);
  if (tokens === null) {
    return { ok: false, reason: "invalid" };
  }
  if (tokens.length === 0) {
    return { ok: true, bind: "" };
  }

  /** @type {Set<string>} */
  const modifiers = new Set();
  /** @type {string | null} */
  let mainKey = null;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i].toLowerCase();
    if (Object.prototype.hasOwnProperty.call(MODIFIER_ALIASES, token)) {
      modifiers.add(MODIFIER_ALIASES[token]);
      continue;
    }

    if (mainKey !== null) {
      return { ok: false, reason: "invalid" };
    }

    if (Object.prototype.hasOwnProperty.call(SPECIAL_KEY_ALIASES, token)) {
      mainKey = SPECIAL_KEY_ALIASES[token];
    } else if (FUNCTION_KEY_PATTERN.test(token)) {
      mainKey = token;
    } else if (SINGLE_PRINTABLE_PATTERN.test(token)) {
      mainKey = token;
    } else {
      return { ok: false, reason: "invalid" };
    }
  }

  if (mainKey === null) {
    return { ok: false, reason: "invalid" };
  }

  const isFunctionKey = FUNCTION_KEY_PATTERN.test(mainKey);
  const isPrintableKey = SINGLE_PRINTABLE_PATTERN.test(mainKey) || mainKey === "plus";
  const hasPrimaryModifier =
    modifiers.has("mod") ||
    modifiers.has("ctrl") ||
    modifiers.has("alt") ||
    modifiers.has("meta");

  if (!isFunctionKey) {
    if (isPrintableKey && !hasPrimaryModifier) {
      return { ok: false, reason: "needModifier" };
    }
    if (!isPrintableKey && modifiers.size === 0) {
      return { ok: false, reason: "needModifier" };
    }
  }

  const orderedMods = MODIFIER_ORDER.filter((mod) => modifiers.has(mod));
  return {
    ok: true,
    bind: orderedMods.length > 0 ? `${orderedMods.join("+")}+${mainKey}` : mainKey,
  };
}

/**
 * Sanitizes a stored shortcut map, filling missing or invalid entries from defaults
 * while preserving explicit empty strings (`""`) as unbound commands.
 * @param {any} raw
 * @returns {ShortcutMap}
 */
function normalizeShortcutsMap(raw) {
  /** @type {ShortcutMap} */
  const result = { ...DEFAULT_SHORTCUTS };
  if (!raw || typeof raw !== "object") {
    return result;
  }
  for (let i = 0; i < SHORTCUT_ORDER.length; i += 1) {
    const id = SHORTCUT_ORDER[i];
    if (typeof raw[id] !== "string") {
      continue;
    }
    const parsed = parseShortcut(raw[id]);
    if (parsed.ok) {
      result[id] = parsed.bind;
    }
  }
  return result;
}

/**
 * Returns the conflicting command ID if `candidateBind` is already assigned to
 * another TOC command, or `null` when unique (or empty/unbound).
 * @param {ShortcutMap} shortcuts
 * @param {ShortcutCommandId} commandId
 * @param {string} candidateBind
 * @returns {ShortcutCommandId | null}
 */
function findDuplicateShortcut(shortcuts, commandId, candidateBind) {
  if (!candidateBind) {
    return null;
  }
  for (let i = 0; i < SHORTCUT_ORDER.length; i += 1) {
    const otherId = SHORTCUT_ORDER[i];
    if (otherId !== commandId && shortcuts[otherId] === candidateBind) {
      return otherId;
    }
  }
  return null;
}

/**
 * Checks whether any shortcut differs from its factory default.
 * @param {ShortcutMap} shortcuts
 * @returns {boolean}
 */
function hasCustomShortcuts(shortcuts) {
  for (let i = 0; i < SHORTCUT_ORDER.length; i += 1) {
    const id = SHORTCUT_ORDER[i];
    if (shortcuts[id] !== DEFAULT_SHORTCUTS[id]) {
      return true;
    }
  }
  return false;
}

module.exports = {
  SHORTCUT_ORDER,
  DEFAULT_SHORTCUTS,
  parseShortcut,
  normalizeShortcutsMap,
  findDuplicateShortcut,
  hasCustomShortcuts,
};
