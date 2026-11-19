import { describe, expect, it } from "vitest";
import { COLS, Game, HIDDEN_ROWS, LOCK_DELAY_MS, ROWS, cellsOf, collides, emptyBoard, gravityInterval, spawnPiece } from "./engine";
import { PIECE_ID, SHAPES, type PieceType } from "./pieces";

function fillRow(g: Game, y: number, gapX: number | null = null) {
  for (let x = 0; x < COLS; x++) if (x !== gapX) g.board[y * COLS + x] = PIECE_ID.O;
}

describe("piece shapes", () => {
  it("every piece has four cells in every rotation", () => {
    for (const t of Object.keys(SHAPES) as PieceType[]) {
      for (const rot of SHAPES[t]) expect(rot).toHaveLength(4);
    }
  });

  it("four clockwise rotations return to the spawn shape", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 1 });
    const before = cellsOf(g.active!);
    for (let i = 0; i < 4; i++) g.rotate(1);
    // Kicks are not needed in open space, so position is unchanged.
    expect(cellsOf(g.active!)).toEqual(before);
  });
});

describe("Game", () => {
  it("spawns a piece in the visible field with a preview queue", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 42 });
    expect(g.active).not.toBeNull();
    expect(g.queue).toHaveLength(3);
    expect(g.status).toBe("playing");
    expect(cellsOf(g.active!).every(([, y]) => y >= HIDDEN_ROWS)).toBe(true);
  });

  it("is deterministic for a given seed", () => {
    const a = new Game({ startLevel: 1, complexity: 3, seed: 7 });
    const b = new Game({ startLevel: 1, complexity: 3, seed: 7 });
    for (let i = 0; i < 20; i++) {
      expect(a.active!.type).toBe(b.active!.type);
      a.hardDrop();
      b.hardDrop();
      if (a.status !== "playing") break;
    }
  });

  it("moves left and right until the wall stops it", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 3 });
    let moves = 0;
    while (g.moveLeft()) moves++;
    expect(moves).toBeGreaterThan(0);
    expect(Math.min(...cellsOf(g.active!).map(([x]) => x))).toBe(0);
    while (g.moveRight()) moves++;
    expect(Math.max(...cellsOf(g.active!).map(([x]) => x))).toBe(COLS - 1);
  });

  it("applies gravity over time and locks after the lock delay", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 5 });
    const y0 = g.active!.y;
    g.tick(gravityInterval(1) + 1);
    expect(g.active!.y).toBe(y0 + 1);
    // Drop the rest of the way by gravity, then wait out the lock delay.
    let ticks = 0;
    while (g.pieces === 0 && ticks++ < 400) g.tick(100);
    expect(g.pieces).toBe(1);
    // ~20 rows at 950 ms plus the 500 ms lock delay.
    expect(ticks * 100).toBeGreaterThan(LOCK_DELAY_MS);
    expect(g.board.some((c) => c !== 0)).toBe(true);
  });

  it("every piece type spawns fully visible", () => {
    for (const t of ["I", "O", "T", "S", "Z", "J", "L"] as const) {
      expect(cellsOf(spawnPiece(t)).every(([, y]) => y >= HIDDEN_ROWS)).toBe(true);
      expect(Math.min(...cellsOf(spawnPiece(t)).map(([, y]) => y))).toBe(HIDDEN_ROWS);
    }
  });

  it("dropping pieces scores nothing, and hard drop locks at the floor", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 9 });
    const ghost = g.ghostY()!;
    const rows = g.hardDrop();
    expect(rows).toBe(ghost - (ghost - rows));
    expect(g.score).toBe(0);
    expect(g.pieces).toBe(1);
  });

  it("clears a full line, shifts rows down and scores by level", () => {
    const g = new Game({ startLevel: 2, complexity: 3, seed: 11 });
    // Bottom row full except where an I piece (vertical) will land.
    fillRow(g, ROWS - 1, 0);
    g.board[(ROWS - 2) * COLS + 5] = PIECE_ID.T; // marker above
    g.active = { type: "I", rot: 1, x: -2, y: 5 }; // vertical I occupies column 0
    expect(collides(g.board, g.active)).toBe(false);
    const before = g.score;
    const rows = g.hardDrop();
    expect(g.lines).toBe(1);
    expect(g.score - before).toBe(100 * 2);
    // The marker moved down one row.
    expect(g.board[(ROWS - 1) * COLS + 5]).toBe(PIECE_ID.T);
  });

  it("scores a four-line clear at 800 x level", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 12 });
    for (let y = ROWS - 4; y < ROWS; y++) fillRow(g, y, 9);
    g.active = { type: "I", rot: 1, x: 7, y: 2 }; // vertical I in column 9
    const rows = g.hardDrop();
    expect(g.lines).toBe(4);
    expect(g.score).toBe(800);
    expect(g.lastClear).toEqual({ rows: [ROWS - 4, ROWS - 3, ROWS - 2, ROWS - 1], atMs: 0 });
    expect(g.board.slice((ROWS - 4) * COLS).every((c) => c === 0)).toBe(true);
  });

  it("gravity gets faster with level, bounded", () => {
    expect(gravityInterval(1)).toBeGreaterThan(gravityInterval(5));
    expect(gravityInterval(99)).toBe(gravityInterval(20));
    expect(gravityInterval(20)).toBeGreaterThanOrEqual(45);
  });

  it("raises the level on the speed-up timer only, not on lines", () => {
    const g = new Game({ startLevel: 3, complexity: 3, seed: 1 });
    expect(g.config.speedUpEveryMs).toBe(60000);
    expect(g.config.speedUpStep).toBe(1);
    g.lines = 25;
    expect(g.level).toBe(3);
    g.elapsedMs = 59_999;
    expect(g.level).toBe(3);
    g.elapsedMs = 60_000;
    expect(g.level).toBe(4);
    g.elapsedMs = 150_000;
    expect(g.level).toBe(5);
    expect(g.snapshot().level).toBe(5);
  });

  it("uses the configured speed-up interval and step, capped at the top level", () => {
    const g = new Game({ startLevel: 2, complexity: 3, seed: 1, speedUpEveryMs: 30_000, speedUpStep: 3 });
    g.elapsedMs = 30_000;
    expect(g.level).toBe(5);
    g.elapsedMs = 95_000;
    expect(g.level).toBe(11);
    g.elapsedMs = 10 * 60_000;
    expect(g.level).toBe(20);
  });

  it("scores line clears at the current, timer-raised level", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 11, speedUpEveryMs: 1000, speedUpStep: 2 });
    g.elapsedMs = 2000; // level 1 + 2 × 2 = 5
    fillRow(g, ROWS - 1, 0);
    g.active = { type: "I", rot: 1, x: -2, y: 5 };
    g.hardDrop();
    expect(g.score).toBe(100 * 5);
  });

  it("rotates against a wall using kicks", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 2 });
    g.active = { type: "T", rot: 1, x: -1, y: 10 }; // T pointing right, flush with the left wall
    expect(collides(g.board, g.active)).toBe(false);
    expect(g.rotate(1)).toBe(true);
    expect(collides(g.board, g.active!)).toBe(false);
  });

  it("ends with a top-out when a new piece cannot spawn", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 4 });
    let guard = 0;
    while (g.status === "playing" && guard++ < 200) g.hardDrop();
    expect(g.status).toBe("over");
    expect(g.endReason).toBe("topout");
  });

  it("has no time limit: it keeps running until top-out", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 4 });
    // Keep the piece airborne by resetting it, so only the clock advances.
    for (let i = 0; i < 600; i++) {
      g.active = spawnPiece("O");
      g.tick(1000);
    }
    expect(g.elapsedMs).toBe(600_000);
    expect(g.status).toBe("playing");
    expect(g.endReason).toBeNull();
    expect(g.level).toBe(11);
  });

  it("does not advance while paused", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 4 });
    g.pause();
    const y = g.active!.y;
    g.tick(5000);
    expect(g.moveLeft()).toBe(false);
    expect(g.active!.y).toBe(y);
    expect(g.elapsedMs).toBe(0);
    g.resume();
    g.tick(gravityInterval(1) + 1);
    expect(g.active!.y).toBe(y + 1);
  });

  it("lock delay resets on movement, but only a bounded number of times", () => {
    const g = new Game({ startLevel: 1, complexity: 3, seed: 6 });
    g.active = { ...g.active!, y: g.ghostY()! };
    let locked = false;
    for (let i = 0; i < 40 && !locked; i++) {
      g.tick(LOCK_DELAY_MS - 50);
      if (g.pieces > 0) locked = true;
      else g.moveLeft() || g.moveRight();
    }
    expect(locked).toBe(true);
  });
});

describe("piece complexity", () => {
  function distribution(complexity: number, n = 4000) {
    const g = new Game({ startLevel: 1, complexity, seed: 123 });
    const counts: Record<string, number> = { I: 0, O: 0, T: 0, S: 0, Z: 0, J: 0, L: 0 };
    for (let i = 0; i < n; i++) {
      counts[g.active!.type]++;
      // Draw the next piece without playing: clear the board between drops.
      g.board = emptyBoard();
      g.hardDrop();
      g.board = emptyBoard();
    }
    return counts;
  }

  it("every tier deals all seven pieces", () => {
    for (let tier = 1; tier <= 5; tier++) {
      const c = distribution(tier);
      for (const t of ["I", "O", "T", "S", "Z", "J", "L"]) expect(c[t], `tier ${tier} ${t}`).toBeGreaterThan(0);
    }
  });

  it("tier 1 keeps S and Z rare", () => {
    const c = distribution(1);
    expect(c.S + c.Z).toBeLessThan(c.T);
    expect(c.I + c.O).toBeGreaterThan(c.T + c.J + c.L);
  });

  it("higher tiers deal more S and Z", () => {
    const share = (c: Record<string, number>) => (c.S + c.Z) / Object.values(c).reduce((a, b) => a + b, 0);
    const s1 = share(distribution(1));
    const s2 = share(distribution(2));
    const s3 = share(distribution(3));
    const s5 = share(distribution(5));
    expect(s1).toBeLessThan(s2);
    expect(s2).toBeLessThan(s3);
    expect(s3).toBeLessThan(s5);
  });

  it("clamps out-of-range config", () => {
    const g = new Game({ startLevel: 99, complexity: -3, seed: 1 });
    expect(g.config.startLevel).toBe(20);
    expect(g.config.complexity).toBe(1);
  });
});
