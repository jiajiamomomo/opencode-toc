// @ts-check
"use strict";

/**
 * Frozen semantic-token style presets.
 * Per OpenCode GUI contract guidance, freezing shared style objects allows the
 * host to decode them once and automatically follow Light/Dark and custom themes.
 */

const CAPSULE = Object.freeze({
  gap: 6,
  px: 10,
  py: 6,
  align: /** @type {UiAlign} */ ("center"),
  fill: /** @type {Color} */ ("surface-1"),
  hover: /** @type {Color} */ ("surface-hover"),
  press: /** @type {Color} */ ("surface-press"),
  border: /** @type {Color} */ ("border-weak"),
  borderWidth: 1,
  radius: 999,
  shadow: /** @type {Elevation} */ ("floating"),
  cursor: /** @type {const} */ ("pointer"),
  raise: true,
});

const CAPSULE_ICON = Object.freeze({
  size: 12,
  weight: /** @type {FontWeight} */ ("semibold"),
  color: /** @type {Color} */ ("icon-strong"),
  noWrap: true,
});

const CAPSULE_COUNT = Object.freeze({
  size: 11,
  weight: /** @type {FontWeight} */ ("medium"),
  color: /** @type {Color} */ ("text-weak"),
  tabular: true,
  noWrap: true,
});

const PANEL = Object.freeze({
  w: 264,
  maxH: 380,
  fill: /** @type {Color} */ ("surface-1"),
  border: /** @type {Color} */ ("border-weak"),
  borderWidth: 1,
  radius: 10,
  shadow: /** @type {Elevation} */ ("floating"),
  clip: 10,
  raise: true,
});

const HEADER = Object.freeze({
  gap: 2,
  px: 6,
  py: 4,
  align: /** @type {UiAlign} */ ("center"),
  fill: /** @type {Color} */ ("bg-weak"),
});

const DRAG_HANDLE = Object.freeze({
  grow: 1,
  minW: 24,
  h: 24,
  px: 4,
  align: /** @type {UiAlign} */ ("center"),
  gap: 4,
  radius: 6,
});

const DRAG_GRIP_TEXT = Object.freeze({
  size: 12,
  color: /** @type {Color} */ ("icon-weak"),
  noWrap: true,
});

const HEADER_COUNT = Object.freeze({
  size: 11,
  color: /** @type {Color} */ ("text-weaker"),
  tabular: true,
  noWrap: true,
});

const TOOLBAR_GROUP = Object.freeze({
  gap: 2,
  align: /** @type {UiAlign} */ ("center"),
});

const TOOLBAR_BUTTON = Object.freeze({
  variant: /** @type {ButtonVariant} */ ("ghost"),
  size: /** @type {ControlSize} */ ("small"),
  minW: 24,
  px: 5,
});

const FILTER_BAR = Object.freeze({
  px: 6,
  py: 6,
  fill: /** @type {Color} */ ("bg-weak"),
});

const LIST_CONTAINER = Object.freeze({
  px: 4,
  py: 4,
  maxH: 296,
});

const LIST_EMPTY = Object.freeze({
  px: 10,
  py: 12,
  center: true,
});

const LIST_EMPTY_TEXT = Object.freeze({
  size: 12,
  color: /** @type {Color} */ ("text-weaker"),
  noWrap: true,
});

const ROW_BASE = Object.freeze({
  w: /** @type {UiSize} */ ("full"),
  gap: 6,
  px: 8,
  py: 5,
  align: /** @type {UiAlign} */ ("center"),
  hover: /** @type {Color} */ ("surface-hover"),
  press: /** @type {Color} */ ("surface-press"),
  radius: 6,
  cursor: /** @type {const} */ ("pointer"),
});

const ROW_ACTIVE = Object.freeze({
  fill: /** @type {Color} */ ("accent-subtle"),
  selected: true,
});

const ROW_ACTIVE_EMPHASIS = Object.freeze({
  fill: /** @type {Color} */ ("accent-subtle"),
  border: /** @type {Color} */ ("accent"),
  borderWidth: 1,
  selected: true,
});

const ROW_KEYBOARD_FOCUS = Object.freeze({
  fill: /** @type {Color} */ ("surface-selected"),
  border: /** @type {Color} */ ("border-focus"),
  borderWidth: 1,
});

const ROW_INDEX_NORMAL = Object.freeze({
  size: 11,
  weight: /** @type {FontWeight} */ ("medium"),
  color: /** @type {Color} */ ("text-weaker"),
  tabular: true,
  noWrap: true,
});

const ROW_INDEX_EMPHASIS = Object.freeze({
  size: 11,
  weight: /** @type {FontWeight} */ ("semibold"),
  color: /** @type {Color} */ ("accent"),
  tabular: true,
  noWrap: true,
});

const ROW_INDEX_BADGE_EMPHASIS = Object.freeze({
  px: 5,
  py: 1,
  radius: 4,
  fill: /** @type {Color} */ ("accent-subtle"),
  border: /** @type {Color} */ ("accent"),
  borderWidth: 1,
});

const ROW_TEXT_NORMAL = Object.freeze({
  size: 12,
  color: /** @type {Color} */ ("text-base"),
  grow: 1,
  shrink: true,
  minW: 0,
  noWrap: true,
  truncate: true,
});

const ROW_TEXT_ACTIVE = Object.freeze({
  size: 12,
  weight: /** @type {FontWeight} */ ("medium"),
  color: /** @type {Color} */ ("text-strong"),
  grow: 1,
  shrink: true,
  minW: 0,
  noWrap: true,
  truncate: true,
});

const DIALOG_BODY = Object.freeze({
  gap: 12,
  pb: 16,
});

const DIALOG_CONTENT = Object.freeze({
  px: 16,
  gap: 12,
  maxH: 480,
  scrollY: true,
});

const SHORTCUT_CONTROL = Object.freeze({
  gap: 8,
  align: /** @type {UiAlign} */ ("center"),
});

const SHORTCUT_FIELD = Object.freeze({
  w: 148,
});

const SHORTCUT_UNBOUND = Object.freeze({
  size: 11,
  color: /** @type {Color} */ ("text-weaker"),
  noWrap: true,
});

const SHORTCUT_HINT = Object.freeze({
  size: 11,
  color: /** @type {Color} */ ("text-weaker"),
});

const SHORTCUT_ERROR = Object.freeze({
  size: 11,
  color: /** @type {Color} */ ("status-danger"),
});

module.exports = {
  CAPSULE,
  CAPSULE_ICON,
  CAPSULE_COUNT,
  PANEL,
  HEADER,
  DRAG_HANDLE,
  DRAG_GRIP_TEXT,
  HEADER_COUNT,
  TOOLBAR_GROUP,
  TOOLBAR_BUTTON,
  FILTER_BAR,
  LIST_CONTAINER,
  LIST_EMPTY,
  LIST_EMPTY_TEXT,
  ROW_BASE,
  ROW_ACTIVE,
  ROW_ACTIVE_EMPHASIS,
  ROW_KEYBOARD_FOCUS,
  ROW_INDEX_NORMAL,
  ROW_INDEX_EMPHASIS,
  ROW_INDEX_BADGE_EMPHASIS,
  ROW_TEXT_NORMAL,
  ROW_TEXT_ACTIVE,
  DIALOG_BODY,
  DIALOG_CONTENT,
  SHORTCUT_CONTROL,
  SHORTCUT_FIELD,
  SHORTCUT_UNBOUND,
  SHORTCUT_HINT,
  SHORTCUT_ERROR,
};
