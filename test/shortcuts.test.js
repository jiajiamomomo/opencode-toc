const { describe, expect, test } = require("bun:test");
const {
  SHORTCUT_ORDER,
  DEFAULT_SHORTCUTS,
  parseShortcut,
  normalizeShortcutsMap,
  findDuplicateShortcut,
  hasCustomShortcuts,
} = require("../gui/lib/shortcuts.js");

describe("shortcuts", () => {
  test("parses and normalizes valid shortcuts with canonical modifier order", () => {
    expect(parseShortcut("Shift + Alt + T")).toEqual({ ok: true, bind: "alt+shift+t" });
    expect(parseShortcut("CMD + Shift + Up")).toEqual({ ok: true, bind: "shift+meta+arrowup" });
    expect(parseShortcut("Control+Opt+End")).toEqual({ ok: true, bind: "ctrl+alt+end" });
    expect(parseShortcut("Mod + /")).toEqual({ ok: true, bind: "mod+/" });
    expect(parseShortcut("mod+plus")).toEqual({ ok: true, bind: "mod+plus" });
    expect(parseShortcut("alt+shift++")).toEqual({ ok: true, bind: "alt+shift+plus" });
    expect(parseShortcut("F8")).toEqual({ ok: true, bind: "f8" });
    expect(parseShortcut("shift+f8")).toEqual({ ok: true, bind: "shift+f8" });
    expect(parseShortcut("  ")).toEqual({ ok: true, bind: "" });
  });

  test("rejects unmodified printable keys and malformed shortcut strings", () => {
    expect(parseShortcut("t")).toEqual({ ok: false, reason: "needModifier" });
    expect(parseShortcut("shift+t")).toEqual({ ok: false, reason: "needModifier" });
    expect(parseShortcut("end")).toEqual({ ok: false, reason: "needModifier" });
    expect(parseShortcut("alt+")).toEqual({ ok: false, reason: "invalid" });
    expect(parseShortcut("ctrl+alt")).toEqual({ ok: false, reason: "invalid" });
    expect(parseShortcut("alt+a+b")).toEqual({ ok: false, reason: "invalid" });
    expect(parseShortcut("alt+unknownkey")).toEqual({ ok: false, reason: "invalid" });
  });

  test("normalizes stored shortcut maps while preserving explicit unbound commands", () => {
    const normalized = normalizeShortcutsMap({
      toggle: "CTRL + K",
      prev: "",
      next: "not-a-key",
    });

    expect(normalized).toEqual({
      toggle: "ctrl+k",
      top: DEFAULT_SHORTCUTS.top,
      prev: "",
      next: DEFAULT_SHORTCUTS.next,
      bottom: DEFAULT_SHORTCUTS.bottom,
      filter: DEFAULT_SHORTCUTS.filter,
    });
    expect(Object.keys(normalized)).toEqual([...SHORTCUT_ORDER]);
  });

  test("detects duplicate shortcuts across commands and ignores empty bindings", () => {
    expect(findDuplicateShortcut(DEFAULT_SHORTCUTS, "prev", "alt+shift+t")).toBe("toggle");
    expect(findDuplicateShortcut(DEFAULT_SHORTCUTS, "toggle", "alt+shift+t")).toBeNull();
    expect(findDuplicateShortcut(DEFAULT_SHORTCUTS, "prev", "ctrl+k")).toBeNull();
    expect(findDuplicateShortcut({ ...DEFAULT_SHORTCUTS, toggle: "" }, "prev", "")).toBeNull();
  });

  test("tracks whether any shortcut deviates from factory defaults", () => {
    expect(hasCustomShortcuts({ ...DEFAULT_SHORTCUTS })).toBe(false);
    expect(hasCustomShortcuts({ ...DEFAULT_SHORTCUTS, toggle: "ctrl+k" })).toBe(true);
    expect(hasCustomShortcuts({ ...DEFAULT_SHORTCUTS, filter: "" })).toBe(true);
  });
});
