const { describe, expect, test } = require("bun:test");
const { createActiveTracker } = require("../gui/lib/active-tracker.js");

const PROMPTS = [
  { index: 1, id: "t1", messageId: "m-u1", preview: "First", rawText: "First", timestamp: 1 },
  { index: 2, id: "t3", messageId: "m-u2", preview: "Second", rawText: "Second", timestamp: 3 },
  { index: 3, id: "t5", messageId: "m-u3", preview: "Third", rawText: "Third", timestamp: 5 },
];

function createTestHarness() {
  const timers = new Map();
  let nextId = 1;
  let changes = 0;

  const tracker = createActiveTracker({
    scheduleDelay(seconds, cb) {
      const id = nextId++;
      timers.set(id, { seconds, cb });
      return id;
    },
    cancelDelay(id) {
      timers.delete(id);
    },
    onChange() {
      changes += 1;
    },
  });

  function flushTimers() {
    const entries = Array.from(timers.values());
    timers.clear();
    for (const entry of entries) {
      entry.cb();
    }
  }

  return {
    tracker,
    flushTimers,
    pendingTimers: () => timers.size,
    changeCount: () => changes,
  };
}

describe("active-tracker", () => {
  test("follows host active prompt by default when no jump is pinned", () => {
    const { tracker } = createTestHarness();
    expect(tracker.resolveEffectiveActivePrompt(PROMPTS, "m-u2")).toBe("m-u2");
    expect(tracker.resolveEffectiveActivePrompt(PROMPTS, null)).toBeNull();
  });

  test("keeps jumped prompt active across sticky-header clearance anchor flickers while settling", () => {
    const { tracker, flushTimers, pendingTimers } = createTestHarness();

    tracker.markJump("m-u3", "m-a1");
    expect(tracker.isSettling()).toBe(true);
    expect(pendingTimers()).toBe(1);
    expect(tracker.resolveEffectiveActivePrompt(PROMPTS, "m-u2")).toBe("m-u3");

    // Host reports preceding turn during programmatic scroll animation
    tracker.handleHostActiveChange("m-a2");
    expect(tracker.resolveEffectiveActivePrompt(PROMPTS, "m-u2")).toBe("m-u3");

    // Once settle timer finishes, duplicate notifications for the same settled anchor keep the pin
    flushTimers();
    expect(tracker.isSettling()).toBe(false);
    tracker.handleHostActiveChange("m-a2");
    expect(tracker.resolveEffectiveActivePrompt(PROMPTS, "m-u2")).toBe("m-u3");

    // Subsequent manual scroll to a distinct messageId restores Scroll-Spy
    tracker.handleHostActiveChange("m-u1");
    expect(tracker.getPinnedMessageId()).toBeNull();
    expect(tracker.resolveEffectiveActivePrompt(PROMPTS, "m-u1")).toBe("m-u1");
  });

  test("falls back to host active prompt if pinned messageId is no longer in prompts", () => {
    const { tracker } = createTestHarness();
    tracker.markJump("m-removed");
    expect(tracker.resolveEffectiveActivePrompt(PROMPTS, "m-u2")).toBe("m-u2");
  });

  test("reset and dispose clear pending timers and pinned state", () => {
    const { tracker, pendingTimers } = createTestHarness();
    tracker.markJump("m-u3");
    expect(pendingTimers()).toBe(1);

    tracker.reset();
    expect(pendingTimers()).toBe(0);
    expect(tracker.getPinnedMessageId()).toBeNull();
    expect(tracker.isSettling()).toBe(false);

    tracker.markJump("m-u2");
    tracker.dispose();
    expect(pendingTimers()).toBe(0);
    expect(tracker.getPinnedMessageId()).toBeNull();
  });
});
