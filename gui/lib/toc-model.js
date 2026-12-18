// @ts-check
"use strict";

/**
 * @typedef {Object} PromptItem
 * @property {number} index 1-based user prompt round number.
 * @property {string} id Stable turn identifier.
 * @property {string} messageId Message identifier used by Timeline.ScrollToMessage.
 * @property {string} preview Single-line trimmed summary for TOC display.
 * @property {string} rawText Original turn text.
 * @property {number} timestamp Epoch timestamp in ms.
 */

/**
 * Collapses whitespace and newlines into a clean single-line summary.
 * @param {string | null | undefined} text
 * @param {number} index 1-based round number
 * @param {(index: number) => string} [fallbackFormatter]
 * @returns {string}
 */
function formatPreview(text, index, fallbackFormatter) {
  const normalized = typeof text === "string"
    ? text.replace(/\s+/g, " ").trim()
    : "";
  if (normalized.length > 0) {
    return normalized;
  }
  if (typeof fallbackFormatter === "function") {
    return fallbackFormatter(index);
  }
  return `Prompt #${index}`;
}

/**
 * Extracts ordered user prompts from Timeline.Turns() summaries.
 * @param {TurnSummary[] | null | undefined} turns
 * @param {(index: number) => string} [fallbackFormatter]
 * @returns {PromptItem[]}
 */
function extractPrompts(turns, fallbackFormatter) {
  if (!Array.isArray(turns) || turns.length === 0) {
    return [];
  }
  /** @type {PromptItem[]} */
  const prompts = [];
  for (let i = 0; i < turns.length; i += 1) {
    const turn = turns[i];
    if (!turn || turn.role !== "user" || !turn.messageId) {
      continue;
    }
    const round = prompts.length + 1;
    const rawText = typeof turn.text === "string" ? turn.text : "";
    prompts.push({
      index: round,
      id: turn.id || turn.messageId,
      messageId: turn.messageId,
      preview: formatPreview(rawText, round, fallbackFormatter),
      rawText,
      timestamp: typeof turn.timestamp === "number" ? turn.timestamp : 0,
    });
  }
  return prompts;
}

/**
 * Maps Timeline.ActiveMessage() (which may be an assistant reply) back to the
 * owning user prompt's messageId for Scroll-Spy synchronization.
 * @param {TurnSummary[] | null | undefined} turns
 * @param {string | null | undefined} activeMessageId
 * @returns {string | null}
 */
function resolveActivePromptMessageId(turns, activeMessageId) {
  if (!Array.isArray(turns) || turns.length === 0 || !activeMessageId) {
    return null;
  }
  let matchIndex = -1;
  for (let i = 0; i < turns.length; i += 1) {
    const turn = turns[i];
    if (turn && (turn.messageId === activeMessageId || turn.id === activeMessageId)) {
      matchIndex = i;
      break;
    }
  }
  if (matchIndex === -1) {
    return null;
  }
  for (let i = matchIndex; i >= 0; i -= 1) {
    const turn = turns[i];
    if (turn && turn.role === "user" && turn.messageId) {
      return turn.messageId;
    }
  }
  return null;
}

/**
 * Filters prompts by whitespace-separated case-insensitive keywords (AND match).
 * Supports matching prompt text as well as round labels like "#3" or "3".
 * @param {PromptItem[]} prompts
 * @param {string | null | undefined} query
 * @returns {PromptItem[]}
 */
function filterPrompts(prompts, query) {
  if (!Array.isArray(prompts) || prompts.length === 0) {
    return [];
  }
  const trimmed = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (!trimmed) {
    return prompts;
  }
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return prompts;
  }
  return prompts.filter((item) => {
    const haystack = `#${item.index} ${item.index} ${item.preview} ${item.rawText}`.toLowerCase();
    for (let i = 0; i < tokens.length; i += 1) {
      if (!haystack.includes(tokens[i])) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Finds the 0-based index of the active prompt inside a prompt array.
 * @param {PromptItem[]} prompts
 * @param {string | null | undefined} activePromptMessageId
 * @returns {number} -1 if not found
 */
function findPromptIndex(prompts, activePromptMessageId) {
  if (!Array.isArray(prompts) || !activePromptMessageId) {
    return -1;
  }
  for (let i = 0; i < prompts.length; i += 1) {
    if (prompts[i].messageId === activePromptMessageId) {
      return i;
    }
  }
  return -1;
}

/**
 * Computes the next or previous prompt to navigate to.
 * @param {PromptItem[]} prompts
 * @param {string | null | undefined} activePromptMessageId
 * @param {-1 | 1} direction -1 for previous prompt, +1 for next prompt
 * @returns {PromptItem | null}
 */
function getAdjacentPrompt(prompts, activePromptMessageId, direction) {
  if (!Array.isArray(prompts) || prompts.length === 0) {
    return null;
  }
  const currentIndex = findPromptIndex(prompts, activePromptMessageId);
  if (currentIndex === -1) {
    return direction < 0 ? prompts[prompts.length - 1] : prompts[0];
  }
  const nextIndex = Math.max(0, Math.min(prompts.length - 1, currentIndex + direction));
  return prompts[nextIndex];
}

/**
 * Returns the top-most turn's messageId (user or assistant) for scrolling
 * to the start of the conversation without stealing composer focus.
 * @param {TurnSummary[] | null | undefined} turns
 * @returns {string | null}
 */
function getTopTargetMessageId(turns) {
  if (!Array.isArray(turns) || turns.length === 0) {
    return null;
  }
  for (let i = 0; i < turns.length; i += 1) {
    const turn = turns[i];
    if (turn && turn.messageId) {
      return turn.messageId;
    }
  }
  return null;
}

/**
 * Returns the bottom-most turn's messageId (user or assistant) for scrolling
 * to the end of the conversation without stealing composer focus.
 * @param {TurnSummary[] | null | undefined} turns
 * @returns {string | null}
 */
function getBottomTargetMessageId(turns) {
  if (!Array.isArray(turns) || turns.length === 0) {
    return null;
  }
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (turn && turn.messageId) {
      return turn.messageId;
    }
  }
  return null;
}

module.exports = {
  formatPreview,
  extractPrompts,
  resolveActivePromptMessageId,
  filterPrompts,
  findPromptIndex,
  getAdjacentPrompt,
  getTopTargetMessageId,
  getBottomTargetMessageId,
};
