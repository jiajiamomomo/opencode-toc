// @ts-check
"use strict";

const COLLAPSE_DELAY_SECONDS = 0.2;

/**
 * Creates a deterministic state machine for hover auto-collapse with
 * protective locks (pinned, dragging, active filter, open settings dialog).
 * @template THandle
 * @param {Object} options
 * @param {(seconds: number, callback: () => void) => THandle} options.scheduleDelay
 * @param {(handle: THandle) => void} options.cancelDelay
 * @param {() => void} options.onChange
 * @param {number} [options.delaySeconds]
 * @param {{ pinned?: boolean, filterOpen?: boolean }} [options.initial]
 */
function createCollapseController(options) {
  const delaySeconds = typeof options.delaySeconds === "number"
    ? options.delaySeconds
    : COLLAPSE_DELAY_SECONDS;

  let hovered = false;
  let expanded = Boolean(options.initial && (options.initial.pinned || options.initial.filterOpen));
  let pinned = Boolean(options.initial && options.initial.pinned);
  let dragging = false;
  let filterOpen = Boolean(options.initial && options.initial.filterOpen);
  let filterFocused = false;
  let filterQuery = "";
  let dialogOpen = false;
  /** @type {THandle | null} */
  let pendingTimer = null;

  function clearTimer() {
    if (pendingTimer !== null) {
      options.cancelDelay(pendingTimer);
      pendingTimer = null;
    }
  }

  function hasHoldLock() {
    return (
      pinned ||
      dragging ||
      filterOpen ||
      filterFocused ||
      filterQuery.trim().length > 0 ||
      dialogOpen
    );
  }

  function scheduleCollapseIfAllowed() {
    if (hovered || hasHoldLock()) {
      clearTimer();
      return;
    }
    if (!expanded) {
      clearTimer();
      return;
    }
    clearTimer();
    pendingTimer = options.scheduleDelay(delaySeconds, () => {
      pendingTimer = null;
      if (!hovered && !hasHoldLock() && expanded) {
        expanded = false;
        options.onChange();
      }
    });
  }

  /**
   * @param {boolean} entered
   */
  function setHovered(entered) {
    const nextHovered = Boolean(entered);
    if (nextHovered) {
      clearTimer();
      const changed = !hovered || !expanded;
      hovered = true;
      expanded = true;
      if (changed) {
        options.onChange();
      }
      return;
    }
    hovered = false;
    scheduleCollapseIfAllowed();
  }

  /**
   * Toggles sticky pinned expansion (used by keyboard shortcut or capsule click).
   * @returns {boolean} new expanded state
   */
  function togglePinned() {
    clearTimer();
    if (pinned || expanded) {
      if (pinned) {
        pinned = false;
        if (!hovered && !hasHoldLock()) {
          expanded = false;
        }
      } else {
        // Currently hover-expanded: promote to pinned so it stays open.
        pinned = true;
        expanded = true;
      }
    } else {
      pinned = true;
      expanded = true;
    }
    options.onChange();
    return expanded;
  }

  /**
   * Forces panel expanded and pinned (e.g. when opening filter via shortcut).
   * @param {boolean} value
   */
  function setPinned(value) {
    const next = Boolean(value);
    if (next) {
      clearTimer();
      const changed = !pinned || !expanded;
      pinned = true;
      expanded = true;
      if (changed) {
        options.onChange();
      }
      return;
    }
    if (!pinned) {
      return;
    }
    pinned = false;
    scheduleCollapseIfAllowed();
    options.onChange();
  }

  /**
   * @param {boolean} value
   */
  function setDragging(value) {
    const next = Boolean(value);
    if (dragging === next) {
      return;
    }
    dragging = next;
    if (dragging) {
      clearTimer();
    } else {
      scheduleCollapseIfAllowed();
    }
    options.onChange();
  }

  /**
   * @param {boolean} value
   */
  function setFilterOpen(value) {
    const next = Boolean(value);
    if (filterOpen === next) {
      if (next && !expanded) {
        clearTimer();
        expanded = true;
        options.onChange();
      }
      return;
    }
    filterOpen = next;
    if (filterOpen) {
      clearTimer();
      expanded = true;
    } else {
      scheduleCollapseIfAllowed();
    }
    options.onChange();
  }

  /**
   * @param {boolean} value
   */
  function setFilterFocused(value) {
    const next = Boolean(value);
    if (filterFocused === next) {
      return;
    }
    filterFocused = next;
    if (filterFocused) {
      clearTimer();
      expanded = true;
    } else {
      scheduleCollapseIfAllowed();
    }
    options.onChange();
  }

  /**
   * @param {string} query
   */
  function setFilterQuery(query) {
    const next = typeof query === "string" ? query : "";
    if (filterQuery === next) {
      return;
    }
    filterQuery = next;
    if (filterQuery.trim().length > 0) {
      clearTimer();
      expanded = true;
    } else {
      scheduleCollapseIfAllowed();
    }
    options.onChange();
  }

  /**
   * @param {boolean} value
   */
  function setDialogOpen(value) {
    const next = Boolean(value);
    if (dialogOpen === next) {
      return;
    }
    dialogOpen = next;
    if (dialogOpen) {
      clearTimer();
    } else {
      scheduleCollapseIfAllowed();
    }
    options.onChange();
  }

  /**
   * Dismisses filter + pin lock (Escape key behavior).
   */
  function dismissAll() {
    clearTimer();
    const hadAny = pinned || filterOpen || filterFocused || filterQuery.length > 0 || expanded;
    pinned = false;
    filterOpen = false;
    filterFocused = false;
    filterQuery = "";
    if (!hovered && !dragging && !dialogOpen) {
      expanded = false;
    }
    if (hadAny) {
      options.onChange();
    }
  }

  /**
   * Immediately collapses the overlay (used by explicit keyboard toggle
   * dismissal, overriding hover, pin, and filter hold locks).
   */
  function forceCollapse() {
    clearTimer();
    const hadAny =
      expanded ||
      pinned ||
      hovered ||
      filterOpen ||
      filterFocused ||
      filterQuery.length > 0;
    pinned = false;
    hovered = false;
    filterOpen = false;
    filterFocused = false;
    filterQuery = "";
    expanded = false;
    if (hadAny) {
      options.onChange();
    }
  }

  function dispose() {
    clearTimer();
  }

  return {
    setHovered,
    togglePinned,
    setPinned,
    setDragging,
    setFilterOpen,
    setFilterFocused,
    setFilterQuery,
    setDialogOpen,
    dismissAll,
    forceCollapse,
    dispose,
    isExpanded() {
      return expanded;
    },
    isPinned() {
      return pinned;
    },
    isFilterOpen() {
      return filterOpen;
    },
    isDragging() {
      return dragging;
    },
    isDialogOpen() {
      return dialogOpen;
    },
    hasHoldLock,
    getSnapshot() {
      return {
        hovered,
        expanded,
        pinned,
        dragging,
        filterOpen,
        filterFocused,
        filterQuery,
        dialogOpen,
      };
    },
  };
}

module.exports = {
  COLLAPSE_DELAY_SECONDS,
  createCollapseController,
};
