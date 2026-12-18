const { describe, expect, test } = require("bun:test");
const { createCollapseController } = require("../gui/lib/collapse-state.js");

function createFakeScheduler() {
  let nextId = 1;
  /** @type {Map<number, { seconds: number, fn: () => void }>} */
  const timers = new Map();
  return {
    scheduleDelay(seconds, fn) {
      const id = nextId++;
      timers.set(id, { seconds, fn });
      return id;
    },
    cancelDelay(id) {
      timers.delete(id);
    },
    flushAll() {
      const entries = Array.from(timers.entries());
      timers.clear();
      for (const [, entry] of entries) {
        entry.fn();
      }
    },
    pendingCount() {
      return timers.size;
    },
  };
}

describe("collapse-state", () => {
  test("expands on hover enter and collapses after grace delay on hover leave", () => {
    const scheduler = createFakeScheduler();
    let changes = 0;
    const ctrl = createCollapseController({
      scheduleDelay: scheduler.scheduleDelay,
      cancelDelay: scheduler.cancelDelay,
      onChange: () => {
        changes += 1;
      },
    });

    expect(ctrl.isExpanded()).toBe(false);
    ctrl.setHovered(true);
    expect(ctrl.isExpanded()).toBe(true);

    ctrl.setHovered(false);
    expect(ctrl.isExpanded()).toBe(true);
    expect(scheduler.pendingCount()).toBe(1);

    // Re-entering before delay cancels collapse
    ctrl.setHovered(true);
    expect(scheduler.pendingCount()).toBe(0);
    expect(ctrl.isExpanded()).toBe(true);

    // Leaving and flushing delay collapses
    ctrl.setHovered(false);
    scheduler.flushAll();
    expect(ctrl.isExpanded()).toBe(false);
    expect(changes).toBeGreaterThanOrEqual(2);
  });

  test("pauses auto-collapse while dragging, filtering, pinned, or dialog open", () => {
    const scheduler = createFakeScheduler();
    const ctrl = createCollapseController({
      scheduleDelay: scheduler.scheduleDelay,
      cancelDelay: scheduler.cancelDelay,
      onChange: () => {},
    });

    ctrl.setHovered(true);
    ctrl.setDragging(true);
    ctrl.setHovered(false);
    expect(scheduler.pendingCount()).toBe(0);
    expect(ctrl.isExpanded()).toBe(true);

    ctrl.setDragging(false);
    expect(scheduler.pendingCount()).toBe(1);
    scheduler.flushAll();
    expect(ctrl.isExpanded()).toBe(false);

    // Filter open keeps panel expanded until dismissed
    ctrl.setFilterOpen(true);
    expect(ctrl.isExpanded()).toBe(true);
    ctrl.setFilterQuery("test");
    ctrl.setHovered(false);
    expect(scheduler.pendingCount()).toBe(0);

    ctrl.dismissAll();
    expect(ctrl.isFilterOpen()).toBe(false);
    expect(ctrl.isPinned()).toBe(false);
    expect(ctrl.isExpanded()).toBe(false);
  });

  test("togglePinned opens from collapsed and collapses when unpinned outside hover", () => {
    const scheduler = createFakeScheduler();
    const ctrl = createCollapseController({
      scheduleDelay: scheduler.scheduleDelay,
      cancelDelay: scheduler.cancelDelay,
      onChange: () => {},
    });

    expect(ctrl.togglePinned()).toBe(true);
    expect(ctrl.isPinned()).toBe(true);
    expect(ctrl.isExpanded()).toBe(true);

    expect(ctrl.togglePinned()).toBe(false);
    expect(ctrl.isPinned()).toBe(false);
    expect(ctrl.isExpanded()).toBe(false);
  });

  test("forceCollapse collapses immediately even while hovered, pinned, and filtering", () => {
    const scheduler = createFakeScheduler();
    const ctrl = createCollapseController({
      scheduleDelay: scheduler.scheduleDelay,
      cancelDelay: scheduler.cancelDelay,
      onChange: () => {},
    });

    ctrl.setHovered(true);
    ctrl.setPinned(true);
    ctrl.setFilterOpen(true);
    ctrl.setFilterFocused(true);
    ctrl.setFilterQuery("abc");
    expect(ctrl.isExpanded()).toBe(true);

    ctrl.forceCollapse();
    expect(ctrl.isExpanded()).toBe(false);
    expect(ctrl.isPinned()).toBe(false);
    expect(ctrl.isFilterOpen()).toBe(false);
    expect(ctrl.getSnapshot().hovered).toBe(false);
    expect(ctrl.getSnapshot().filterQuery).toBe("");
  });
});
