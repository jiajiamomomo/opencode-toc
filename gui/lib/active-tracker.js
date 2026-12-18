// @ts-check
"use strict";

const { findPromptIndex } = require("./toc-model.js");

const DEFAULT_SETTLE_SECONDS = 1.2;

/**
 * @typedef {Object} ActiveTrackerOptions
 * @property {number} [settleSeconds] Grace window after programmatic jump (default 1.2s).
 * @property {(seconds: number, callback: () => void) => any} scheduleDelay
 * @property {(handle: any) => void} cancelDelay
 * @property {() => void} onChange
 */

/**
 * Tracks programmatic TOC jumps (`ScrollToMessage`) so sticky-header clearance
 * — where OpenCode's top-edge `Timeline.ActiveMessage()` may stay anchored on
 * the previous turn's trailing margin — does not leave the TOC badge off by one
 * or stall consecutive `prev` / `next` navigation.
 *
 * Once the settle window elapses, the next distinct host `ActiveMessageChanged`
 * value (from genuine user scrolling) clears the pinned jump target and hands
 * control seamlessly back to Scroll-Spy.
 *
 * @param {ActiveTrackerOptions} options
 */
function createActiveTracker(options) {
  const settleSeconds =
    typeof options.settleSeconds === "number" && options.settleSeconds >= 0
      ? options.settleSeconds
      : DEFAULT_SETTLE_SECONDS;

  /** @type {string | null} */
  let pinnedMessageId = null;
  /** @type {string | null} */
  let lastRawHostActiveId = null;
  let settling = false;
  /** @type {any} */
  let timerHandle = null;

  function clearTimer() {
    if (timerHandle !== null) {
      options.cancelDelay(timerHandle);
      timerHandle = null;
    }
  }

  /**
   * Pins the active prompt to the target of a programmatic jump.
   * @param {string | null | undefined} promptMessageId
   * @param {string | null | undefined} [currentRawHostActiveId]
   */
  function markJump(promptMessageId, currentRawHostActiveId) {
    clearTimer();
    lastRawHostActiveId = currentRawHostActiveId || null;
    if (!promptMessageId) {
      pinnedMessageId = null;
      settling = false;
      options.onChange();
      return;
    }
    pinnedMessageId = promptMessageId;
    if (settleSeconds > 0) {
      settling = true;
      timerHandle = options.scheduleDelay(settleSeconds, () => {
        timerHandle = null;
        settling = false;
      });
    } else {
      settling = false;
    }
    options.onChange();
  }

  /**
   * Notifies the tracker that `Timeline.ActiveMessageChanged` fired.
   * While settling after a programmatic jump, host anchor flickers are recorded
   * without dropping the pin. After settling, only a change to a different raw
   * host messageId returns control to Scroll-Spy (ignoring duplicate redraw
   * notifications for the same settled anchor).
   * @param {string | null | undefined} [rawHostActiveId]
   */
  function handleHostActiveChange(rawHostActiveId) {
    const normalized = rawHostActiveId || null;
    if (pinnedMessageId !== null) {
      if (settling) {
        lastRawHostActiveId = normalized;
      } else if (normalized !== lastRawHostActiveId) {
        pinnedMessageId = null;
        lastRawHostActiveId = normalized;
      }
    } else {
      lastRawHostActiveId = normalized;
    }
    options.onChange();
  }

  /**
   * Resolves the effective active prompt messageId for rendering and navigation.
   * @param {import("./toc-model.js").PromptItem[]} prompts
   * @param {string | null} hostActivePromptMessageId
   * @returns {string | null}
   */
  function resolveEffectiveActivePrompt(prompts, hostActivePromptMessageId) {
    if (pinnedMessageId !== null && findPromptIndex(prompts, pinnedMessageId) !== -1) {
      return pinnedMessageId;
    }
    return hostActivePromptMessageId;
  }

  /**
   * Clears any pinned jump target (e.g. on session change or failed scroll).
   */
  function reset() {
    clearTimer();
    const hadPin = pinnedMessageId !== null;
    pinnedMessageId = null;
    lastRawHostActiveId = null;
    settling = false;
    if (hadPin) {
      options.onChange();
    }
  }

  function dispose() {
    clearTimer();
    pinnedMessageId = null;
    lastRawHostActiveId = null;
    settling = false;
  }

  return {
    markJump,
    handleHostActiveChange,
    resolveEffectiveActivePrompt,
    reset,
    dispose,
    getPinnedMessageId: () => pinnedMessageId,
    isSettling: () => settling,
  };
}

module.exports = {
  DEFAULT_SETTLE_SECONDS,
  createActiveTracker,
};
