const { describe, expect, test } = require("bun:test");
const {
  formatPreview,
  extractPrompts,
  resolveActivePromptMessageId,
  filterPrompts,
  findPromptIndex,
  getAdjacentPrompt,
  getTopTargetMessageId,
  getBottomTargetMessageId,
} = require("../gui/lib/toc-model.js");

const SAMPLE_TURNS = [
  { id: "t1", messageId: "m-u1", role: "user", text: "First question\nwith newline", timestamp: 1000, steps: 1, completed: true },
  { id: "t2", messageId: "m-a1", role: "assistant", text: "Answer 1", timestamp: 1001, steps: 2, completed: true },
  { id: "t3", messageId: "m-u2", role: "user", text: "   Second   prompt about TypeScript   ", timestamp: 2000, steps: 1, completed: true },
  { id: "t4", messageId: "m-a2", role: "assistant", text: "Answer 2", timestamp: 2001, steps: 3, completed: true },
  { id: "t5", messageId: "m-u3", role: "user", text: "", timestamp: 3000, steps: 1, completed: true },
  { id: "t6", messageId: "m-a3", role: "assistant", text: "Answer 3", timestamp: 3001, steps: 1, completed: false },
];

describe("toc-model", () => {
  test("formatPreview collapses whitespace and uses fallback when blank", () => {
    expect(formatPreview("  hello\n\tworld  ", 1)).toBe("hello world");
    expect(formatPreview("   ", 3)).toBe("Prompt #3");
    expect(formatPreview("", 2, (i) => `Round ${i}`)).toBe("Round 2");
  });

  test("extractPrompts collects only user turns with 1-based round indices", () => {
    const prompts = extractPrompts(SAMPLE_TURNS, (i) => `Fallback #${i}`);
    expect(prompts.length).toBe(3);
    expect(prompts[0]).toMatchObject({ index: 1, messageId: "m-u1", preview: "First question with newline" });
    expect(prompts[1]).toMatchObject({ index: 2, messageId: "m-u2", preview: "Second prompt about TypeScript" });
    expect(prompts[2]).toMatchObject({ index: 3, messageId: "m-u3", preview: "Fallback #3" });
  });

  test("resolveActivePromptMessageId maps assistant messages back to their owning user prompt", () => {
    expect(resolveActivePromptMessageId(SAMPLE_TURNS, "m-u1")).toBe("m-u1");
    expect(resolveActivePromptMessageId(SAMPLE_TURNS, "m-a1")).toBe("m-u1");
    expect(resolveActivePromptMessageId(SAMPLE_TURNS, "m-a2")).toBe("m-u2");
    expect(resolveActivePromptMessageId(SAMPLE_TURNS, "m-a3")).toBe("m-u3");
    expect(resolveActivePromptMessageId(SAMPLE_TURNS, "unknown")).toBeNull();
    expect(resolveActivePromptMessageId(SAMPLE_TURNS, null)).toBeNull();
  });

  test("filterPrompts supports multi-token case-insensitive matching and round number queries", () => {
    const prompts = extractPrompts(SAMPLE_TURNS);
    expect(filterPrompts(prompts, "")).toHaveLength(3);
    expect(filterPrompts(prompts, "typescript second").map((p) => p.messageId)).toEqual(["m-u2"]);
    expect(filterPrompts(prompts, "#3").map((p) => p.messageId)).toEqual(["m-u3"]);
    expect(filterPrompts(prompts, "nonexistent")).toHaveLength(0);
  });

  test("getAdjacentPrompt clamps to bounds and handles unknown active message", () => {
    const prompts = extractPrompts(SAMPLE_TURNS);
    expect(findPromptIndex(prompts, "m-u2")).toBe(1);
    expect(getAdjacentPrompt(prompts, "m-u2", -1)?.messageId).toBe("m-u1");
    expect(getAdjacentPrompt(prompts, "m-u1", -1)?.messageId).toBe("m-u1");
    expect(getAdjacentPrompt(prompts, "m-u2", 1)?.messageId).toBe("m-u3");
    expect(getAdjacentPrompt(prompts, "m-u3", 1)?.messageId).toBe("m-u3");
    expect(getAdjacentPrompt(prompts, null, -1)?.messageId).toBe("m-u3");
    expect(getAdjacentPrompt(prompts, null, 1)?.messageId).toBe("m-u1");
    expect(getAdjacentPrompt([], null, 1)).toBeNull();
  });

  test("getTopTargetMessageId returns the very first turn regardless of role", () => {
    expect(getTopTargetMessageId(SAMPLE_TURNS)).toBe("m-u1");
    expect(getTopTargetMessageId([])).toBeNull();
  });

  test("getBottomTargetMessageId returns the very last turn regardless of role", () => {
    expect(getBottomTargetMessageId(SAMPLE_TURNS)).toBe("m-a3");
    expect(getBottomTargetMessageId([])).toBeNull();
  });
});
