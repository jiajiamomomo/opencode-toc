// @ts-check
"use strict";

/**
 * @typedef {Object} OverlayPosition
 * @property {number} right Offset from the window's right edge in logical points.
 * @property {number} top Offset from the window's top edge in logical points.
 */

/** @type {Readonly<OverlayPosition>} */
const DEFAULT_POSITION = Object.freeze({
  right: 16,
  top: 84,
});

const POSITION_BOUNDS = Object.freeze({
  minRight: 8,
  maxRight: 1600,
  minTop: 44,
  maxTop: 1200,
});

/**
 * Clamps a numeric coordinate into [min, max], returning fallback for invalid values.
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function clampNumber(value, min, max, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.max(min, Math.min(max, value)));
}

/**
 * Normalizes and clamps an overlay position object.
 * @param {Partial<OverlayPosition> | null | undefined} pos
 * @returns {OverlayPosition}
 */
function clampPosition(pos) {
  return {
    right: clampNumber(
      pos && pos.right,
      POSITION_BOUNDS.minRight,
      POSITION_BOUNDS.maxRight,
      DEFAULT_POSITION.right
    ),
    top: clampNumber(
      pos && pos.top,
      POSITION_BOUNDS.minTop,
      POSITION_BOUNDS.maxTop,
      DEFAULT_POSITION.top
    ),
  };
}

/**
 * Applies a pointer drag delta to a starting right/top anchor.
 * Moving left (dx < 0) increases pin.right; moving down (dy > 0) increases pin.top.
 * @param {OverlayPosition} basePos
 * @param {number} dx
 * @param {number} dy
 * @returns {OverlayPosition}
 */
function applyDragDelta(basePos, dx, dy) {
  const safeDx = typeof dx === "number" && Number.isFinite(dx) ? dx : 0;
  const safeDy = typeof dy === "number" && Number.isFinite(dy) ? dy : 0;
  return clampPosition({
    right: basePos.right - safeDx,
    top: basePos.top + safeDy,
  });
}

/**
 * Creates a stateful drag controller for window.overlay pinning.
 * Uses cumulative drag deltas from phase="down" (single place to adapt if a
 * host build emits incremental per-frame deltas).
 * @param {Object} options
 * @param {() => OverlayPosition} options.getPosition
 * @param {(pos: OverlayPosition) => void} options.onPreview
 * @param {(pos: OverlayPosition) => void} options.onCommit
 * @param {(dragging: boolean) => void} [options.onDraggingChange]
 * @param {"cumulative" | "incremental"} [options.deltaMode]
 */
function createDragController(options) {
  const deltaMode = options.deltaMode || "cumulative";
  /** @type {OverlayPosition | null} */
  let startPos = null;
  /** @type {OverlayPosition | null} */
  let livePos = null;
  let dragging = false;

  /**
   * Handles a ui.box/ui.row `onDrag` event.
   * @param {UiEvent} event
   */
  function handleDrag(event) {
    if (!event) {
      return;
    }
    const phase = event.phase;
    if (phase === "down") {
      startPos = clampPosition(options.getPosition());
      livePos = startPos;
      dragging = true;
      if (options.onDraggingChange) {
        options.onDraggingChange(true);
      }
      return;
    }

    if (phase === "move") {
      if (!dragging || !startPos) {
        startPos = clampPosition(options.getPosition());
        livePos = startPos;
        dragging = true;
        if (options.onDraggingChange) {
          options.onDraggingChange(true);
        }
      }
      const anchor = deltaMode === "incremental" && livePos ? livePos : startPos;
      livePos = applyDragDelta(anchor, event.dx || 0, event.dy || 0);
      options.onPreview(livePos);
      return;
    }

    if (phase === "up") {
      if (!dragging) {
        return;
      }
      dragging = false;
      const finalPos = event.cancelled
        ? clampPosition(startPos || options.getPosition())
        : clampPosition(livePos || startPos || options.getPosition());
      startPos = null;
      livePos = null;
      if (options.onDraggingChange) {
        options.onDraggingChange(false);
      }
      if (event.cancelled) {
        options.onPreview(finalPos);
      } else {
        options.onCommit(finalPos);
      }
    }
  }

  return {
    handleDrag,
    isDragging() {
      return dragging;
    },
    getLivePosition() {
      return livePos;
    },
  };
}

module.exports = {
  DEFAULT_POSITION,
  POSITION_BOUNDS,
  clampPosition,
  applyDragDelta,
  createDragController,
};
