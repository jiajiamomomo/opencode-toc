const { describe, expect, test } = require("bun:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

const { CATALOGS } = require("../gui/lib/catalogs.js");
const {
  resolveLocale,
  normalizeLanguageSetting,
  translate,
} = require("../gui/lib/i18n.js");

function loadLocaleJson(name) {
  const filePath = resolve(__dirname, "..", "gui", "locales", `${name}.json`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

describe("i18n", () => {
  test("embedded catalogs match gui/locales/*.json exactly", () => {
    for (const locale of ["en", "zht", "zh"]) {
      const jsonCatalog = loadLocaleJson(locale);
      expect(CATALOGS[locale]).toEqual(jsonCatalog);
    }
  });

  test("all three locale catalogs share the exact same key set", () => {
    const enKeys = Object.keys(CATALOGS.en).sort();
    const zhtKeys = Object.keys(CATALOGS.zht).sort();
    const zhKeys = Object.keys(CATALOGS.zh).sort();
    expect(zhtKeys).toEqual(enKeys);
    expect(zhKeys).toEqual(enKeys);
  });

  test("resolveLocale handles auto detection and manual overrides", () => {
    expect(resolveLocale("zht", { id: "en", tag: "en-US" })).toBe("zht");
    expect(resolveLocale("zh", { id: "en", tag: "en-US" })).toBe("zh");
    expect(resolveLocale("en", { id: "zht", tag: "zh-Hant" })).toBe("en");

    expect(resolveLocale("auto", { id: "zht", tag: "zh-Hant" })).toBe("zht");
    expect(resolveLocale("auto", { id: "zh-TW", tag: "zh-TW" })).toBe("zht");
    expect(resolveLocale("auto", { id: "zh", tag: "zh-Hans" })).toBe("zh");
    expect(resolveLocale("auto", { id: "zh-CN", tag: "zh-CN" })).toBe("zh");
    expect(resolveLocale("auto", { id: "ja", tag: "ja-JP" })).toBe("en");
    expect(resolveLocale("auto", null)).toBe("en");
  });

  test("normalizeLanguageSetting falls back to auto on invalid values", () => {
    expect(normalizeLanguageSetting("fr")).toBe("auto");
    expect(normalizeLanguageSetting(null)).toBe("auto");
    expect(normalizeLanguageSetting("zht")).toBe("zht");
  });

  test("translate interpolates placeholders and falls back cleanly", () => {
    expect(translate("en", "capsule.label", { current: 2, total: 9 })).toBe("Prompt navigator (2/9)");
    expect(translate("zht", "capsule.label", { current: 2, total: 9 })).toBe("提問導覽目錄（2/9）");
    expect(translate("zh", "capsule.label", { current: 2, total: 9 })).toBe("提问导航目录（2/9）");
    expect(translate("en", "missing.key")).toBe("missing.key");
  });
});
