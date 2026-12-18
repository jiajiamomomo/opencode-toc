const { describe, expect, test } = require("bun:test");
const {
  DEFAULT_POSITION,
  POSITION_BOUNDS,
  clampPosition,
  applyDragDelta,
  createDragController,
} = require("../gui/lib/position.js");

describe("position", () => {
  test("clampPosition enforces safe bounds and falls back on invalid inputs", () => {
    expect(clampPosition(null)).toEqual(DEFAULT_POSITION);
    expect(clampPosition({ right: -50, top: 0 })).toEqual({
      right: POSITION_BOUNDS.minRight,
      top: POSITION_BOUNDS.minTop,
    });
    expect(clampPosition({ right: 5000, top: 5000 })).toEqual({
      right: POSITION_BOUNDS.maxRight,
      top: POSITION_BOUNDS.maxTop,
    });
  });

  test("applyDragDelta shifts pin.right inversely to dx and pin.top directly with dy", () => {
    const start = { right: 100, top: 120 };
    expect(applyDragDelta(start, -40, 30)).toEqual({ right: 140, top: 150 });
    expect(applyDragDelta(start, 20, -15)).toEqual({ right: 80, top: 105 });
  });

  test("createDragController handles down, move, commit, and cancel cleanly", () => {
    let saved = { right: 100, top: 100 };
    const previews = [];
    const commits = [];
    const draggingStates = [];

    const controller = createDragController({
      getPosition: () => saved,
      onPreview: (pos) => previews.push(pos),
      onCommit: (pos) => {
        saved = pos;
        commits.push(pos);
      },
      onDraggingChange: (flag) => draggingStates.push(flag),
    });

    controller.handleDrag({ kind: "drag", phase: "down", dx: 0, dy: 0 });
    expect(controller.isDragging()).toBe(true);

    controller.handleDrag({ kind: "drag", phase: "move", dx: -50, dy: 25 });
    expect(previews[previews.length - 1]).toEqual({ right: 150, top: 125 });

    controller.handleDrag({ kind: "drag", phase: "up", dx: -50, dy: 25 });
    expect(controller.isDragging()).toBe(false);
    expect(commits).toEqual([{ right: 150, top: 125 }]);
    expect(draggingStates).toEqual([true, false]);

    // Cancelled drag restores start position without committing
    controller.handleDrag({ kind: "drag", phase: "down", dx: 0, dy: 0 });
    controller.handleDrag({ kind: "drag", phase: "move", dx: -20, dy: 20 });
    controller.handleDrag({ kind: "drag", phase: "up", cancelled: true });
    expect(commits).toHaveLength(1);
    expect(previews[previews.length - 1]).toEqual({ right: 150, top: 125 });
  });
});
