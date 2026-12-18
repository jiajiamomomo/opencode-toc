// @ts-check
"use strict";

const { CATALOGS } = require("./catalogs.js");

/** @typedef {"auto" | "zht" | "zh" | "en"} LanguageSetting */
/** @typedef {"zht" | "zh" | "en"} ResolvedLocale */

const SUPPORTED_SETTINGS = Object.freeze(["auto", "zht", "zh", "en"]);

/**
 * Normalizes a persisted language setting into a valid LanguageSetting.
 * @param {unknown} value
 * @returns {LanguageSetting}
 */
function normalizeLanguageSetting(value) {
  if (value === "zht" || value === "zh" || value === "en" || value === "auto") {
    return value;
  }
  return "auto";
}

/**
 * Resolves the effective locale ("zht" | "zh" | "en") from the plugin's
 * language preference and the OpenCode host's active LocaleInfo.
 * @param {unknown} setting
 * @param {{ id?: string, tag?: string } | null | undefined} hostLocale
 * @returns {ResolvedLocale}
 */
function resolveLocale(setting, hostLocale) {
  const normalized = normalizeLanguageSetting(setting);
  if (normalized !== "auto") {
    return normalized;
  }
  const id = hostLocale && typeof hostLocale.id === "string" ? hostLocale.id.toLowerCase() : "";
  const tag = hostLocale && typeof hostLocale.tag === "string" ? hostLocale.tag.toLowerCase() : "";

  if (id === "zht" || id === "zh-tw" || id === "zh-hk" || id === "zh-hant" || /^zh[-_](hant|tw|hk|mo)\b/.test(tag)) {
    return "zht";
  }
  if (id === "zh" || id === "zhs" || id === "zh-cn" || id === "zh-hans" || /^zh\b/.test(tag)) {
    return "zh";
  }
  return "en";
}

/**
 * Translates a message key using the specified resolved locale with English fallback
 * and `{{placeholder}}` interpolation.
 * @param {ResolvedLocale} locale
 * @param {string} key
 * @param {Record<string, string | number>} [args]
 * @returns {string}
 */
function translate(locale, key, args) {
  const catalog = CATALOGS[locale] || CATALOGS.en;
  const template = Object.prototype.hasOwnProperty.call(catalog, key)
    ? catalog[key]
    : Object.prototype.hasOwnProperty.call(CATALOGS.en, key)
      ? CATALOGS.en[key]
      : key;

  if (!args) {
    return template;
  }
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (Object.prototype.hasOwnProperty.call(args, name) && args[name] !== undefined && args[name] !== null) {
      return String(args[name]);
    }
    return "";
  });
}

module.exports = {
  SUPPORTED_SETTINGS,
  normalizeLanguageSetting,
  resolveLocale,
  translate,
};
