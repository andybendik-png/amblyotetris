import { BOX_SIZE, COMPLEXITY_WEIGHTS, PIECE_ID, PIECE_TYPES, SHAPES, kicksFor, type PieceType } from "./pieces";
import { createRng } from "./rng";

export const COLS = 10;
export const VISIBLE_ROWS = 20;
export const HIDDEN_ROWS = 2;
export const ROWS = VISIBLE_ROWS + HIDDEN_ROWS;
export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;
export const MAX_LEVEL = 20;
export const PREVIEW_COUNT = 3;
export const DEFAULT_SPEED_UP_EVERY_MS = 60 * 1000;
export const DEFAULT_SPEED_UP_STEP = 1;

const LINE_POINTS = [0, 100, 300, 500, 800];

/** Milliseconds per row of gravity at a given level (bounded below at 45 ms). */
export function gravityInterval(level: number): number {
  const l = Math.min(MAX_LEVEL, Math.max(1, Math.round(level)));
  return Math.max(45, Math.round(950 * Math.pow(0.85, l - 1)));
}

export interface ActivePiece {
  type: PieceType;
  rot: number;
  x: number;
  y: number;
}

export type Board = Uint8Array;

export function emptyBoard(): Board {
  return new Uint8Array(COLS * ROWS);
}

export function cellsOf(p: ActivePiece): [number, number][] {
  return SHAPES[p.type][p.rot].map(([cx, cy]) => [p.x + cx, p.y + cy]);
}

export function collides(board: Board, p: ActivePiece): boolean {
  for (const [x, y] of cellsOf(p)) {
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y >= 0 && board[y * COLS + x] !== 0) return true;
  }
  return false;
}

/** New piece placed so its top row is the first visible row: the whole shape appears at once. */
export function spawnPiece(type: PieceType): ActivePiece {
  const size = BOX_SIZE[type];
  const top = Math.min(...SHAPES[type][0].map(([, cy]) => cy));
  return { type, rot: 0, x: Math.floor((COLS - size) / 2), y: HIDDEN_ROWS - top };
}

export interface GameConfig {
  /** Starting gravity level (1 = slowest). */
  startLevel: number;
  /** Piece-mix tier 1..5. */
  complexity: number;
  /** Gravity level rises by `speedUpStep` every this many ms of play. The game ends only on top-out. */
  speedUpEveryMs?: number;
  /** Levels added at each speed-up. */
  speedUpStep?: number;
  seed?: number;
}

export type GameStatus = "playing" | "paused" | "over";
export type EndReason = "topout";

export interface GameSnapshot {
  board: number[];
  active: ActivePiece | null;
  status: GameStatus;
  endReason: EndReason | null;
  score: number;
  lines: number;
  pieces: number;
  level: number;
  startLevel: number;
  complexity: number;
  elapsedMs: number;
}

export class Game {
  readonly config: Required<GameConfig>;
  board: Board = emptyBoard();
  active: ActivePiece | null = null;
  queue: PieceType[] = [];
  status: GameStatus = "playing";
  endReason: EndReason | null = null;
  score = 0;
  lines = 0;
  pieces = 0;
  elapsedMs = 0;
  /** Board rows (pre-collapse indices) removed by the most recent line clear, and when. */
  lastClear: { rows: number[]; atMs: number } | null = null;
  /** Bumped on any state change so renderers can skip redundant frames. */
  version = 0;

  private rng: () => number;
  private lastType: PieceType | null = null;
  private gravityAcc = 0;
  private lockAcc = 0;
  private lockResets = 0;
  private lowestY = 0;

  constructor(config: GameConfig) {
    this.config = {
      startLevel: Math.min(MAX_LEVEL, Math.max(1, Math.round(config.startLevel))),
      complexity: Math.min(5, Math.max(1, Math.round(config.complexity))),
      speedUpEveryMs: Math.max(1000, Math.round(config.speedUpEveryMs ?? DEFAULT_SPEED_UP_EVERY_MS)),
      speedUpStep: Math.max(0, Math.round(config.speedUpStep ?? DEFAULT_SPEED_UP_STEP)),
      seed: config.seed ?? Math.floor(Math.random() * 2 ** 31),
    };
    this.rng = createRng(this.config.seed);
    for (let i = 0; i < PREVIEW_COUNT; i++) this.queue.push(this.nextType());
    this.spawn();
  }

  get level(): number {
    const steps = Math.floor(this.elapsedMs / this.config.speedUpEveryMs);
    return Math.min(MAX_LEVEL, this.config.startLevel + steps * this.config.speedUpStep);
  }

  /** Weighted random piece for the current complexity tier; rerolls once on an immediate repeat. */
  private nextType(): PieceType {
    const weights = COMPLEXITY_WEIGHTS[this.config.complexity];
    const pick = (): PieceType => {
      const total = PIECE_TYPES.reduce((s, t) => s + weights[t], 0);
      let r = this.rng() * total;
      for (const t of PIECE_TYPES) {
        r -= weights[t];
        if (r < 0) return t;
      }
      return PIECE_TYPES[PIECE_TYPES.length - 1];
    };
    let t = pick();
    if (t === this.lastType) t = pick();
    this.lastType = t;
    return t;
  }

  private spawn(): void {
    const type = this.queue.shift()!;
    this.queue.push(this.nextType());
    const piece = spawnPiece(type);
    if (collides(this.board, piece)) {
      this.active = null;
      this.end("topout");
      return;
    }
    this.active = piece;
    this.gravityAcc = 0;
    this.lockAcc = 0;
    this.lockResets = 0;
    this.lowestY = this.active.y;
    this.version++;
  }

  private end(reason: EndReason): void {
    this.status = "over";
    this.endReason = reason;
    this.version++;
  }

  private onGround(): boolean {
    return !!this.active && collides(this.board, { ...this.active, y: this.active.y + 1 });
  }

  private tryMove(dx: number, dy: number): boolean {
    if (this.status !== "playing" || !this.active) return false;
    const next = { ...this.active, x: this.active.x + dx, y: this.active.y + dy };
    if (collides(this.board, next)) return false;
    this.active = next;
    this.afterMove();
    return true;
  }

  private afterMove(): void {
    const p = this.active!;
    if (p.y > this.lowestY) {
      this.lowestY = p.y;
      this.lockResets = 0;
      this.lockAcc = 0;
    } else if (this.lockResets < MAX_LOCK_RESETS) {
      this.lockResets++;
      this.lockAcc = 0;
    }
    this.version++;
  }

  moveLeft(): boolean {
    return this.tryMove(-1, 0);
  }

  moveRight(): boolean {
    return this.tryMove(1, 0);
  }

  /** dir 1 = clockwise, -1 = counter-clockwise. Uses SRS wall kicks. */
  rotate(dir: 1 | -1 = 1): boolean {
    if (this.status !== "playing" || !this.active) return false;
    const from = this.active.rot;
    const to = (from + dir + 4) % 4;
    for (const [kx, ky] of kicksFor(this.active.type, from, to)) {
      const next = { ...this.active, rot: to, x: this.active.x + kx, y: this.active.y - ky };
      if (!collides(this.board, next)) {
        this.active = next;
        this.afterMove();
        return true;
      }
    }
    return false;
  }

  /** Move down one row. Returns false if the piece is resting. Only line clears score. */
  softDrop(): boolean {
    return this.tryMove(0, 1);
  }

  /** Drop to the floor and lock immediately. Returns rows dropped. */
  hardDrop(): number {
    if (this.status !== "playing" || !this.active) return 0;
    const target = this.ghostY()!;
    const rows = target - this.active.y;
    this.active = { ...this.active, y: target };
    this.lock();
    return rows;
  }

  ghostY(): number | null {
    if (!this.active) return null;
    let y = this.active.y;
    while (!collides(this.board, { ...this.active, y: y + 1 })) y++;
    return y;
  }

  pause(): void {
    if (this.status === "playing") {
      this.status = "paused";
      this.version++;
    }
  }

  resume(): void {
    if (this.status === "paused") {
      this.status = "playing";
      this.version++;
    }
  }

  /** Advance game time. Gravity, lock delay and the speed-up timer run here. */
  tick(dtMs: number): void {
    if (this.status !== "playing" || dtMs <= 0) return;
    this.elapsedMs += dtMs;
    if (!this.active) return;
    if (this.onGround()) {
      this.lockAcc += dtMs;
      if (this.lockAcc >= LOCK_DELAY_MS) this.lock();
      return;
    }
    this.gravityAcc += dtMs;
    const interval = gravityInterval(this.level);
    while (this.gravityAcc >= interval && this.active && !this.onGround()) {
      this.gravityAcc -= interval;
      this.active = { ...this.active, y: this.active.y + 1 };
      if (this.active.y > this.lowestY) {
        this.lowestY = this.active.y;
        this.lockResets = 0;
      }
      this.version++;
    }
    if (this.onGround()) this.gravityAcc = 0;
  }

  private lock(): void {
    const p = this.active!;
    let allHidden = true;
    for (const [x, y] of cellsOf(p)) {
      if (y >= 0) this.board[y * COLS + x] = PIECE_ID[p.type];
      if (y >= HIDDEN_ROWS) allHidden = false;
    }
    this.pieces++;
    this.active = null;
    const cleared = this.clearLines();
    if (cleared > 0) {
      // Score at the level the lines were cleared on.
      this.score += LINE_POINTS[cleared] * this.level;
      this.lines += cleared;
    }
    this.version++;
    if (allHidden) {
      this.end("topout");
      return;
    }
    this.spawn();
  }

  private clearLines(): number {
    const rows: number[] = [];
    for (let y = 0; y < ROWS; y++) {
      if (this.board.subarray(y * COLS, y * COLS + COLS).every((c) => c !== 0)) rows.push(y);
    }
    if (rows.length) this.lastClear = { rows, atMs: this.elapsedMs };
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      let full = true;
      for (let x = 0; x < COLS; x++) {
        if (this.board[y * COLS + x] === 0) {
          full = false;
          break;
        }
      }
      if (full) {
        this.board.copyWithin(COLS, 0, y * COLS);
        this.board.fill(0, 0, COLS);
        cleared++;
        y++; // re-check the same row index after the shift
      }
    }
    return cleared;
  }

  snapshot(): GameSnapshot {
    return {
      board: Array.from(this.board),
      active: this.active ? { ...this.active } : null,
      status: this.status,
      endReason: this.endReason,
      score: this.score,
      lines: this.lines,
      pieces: this.pieces,
      level: this.level,
      startLevel: this.config.startLevel,
      complexity: this.config.complexity,
      elapsedMs: this.elapsedMs,
    };
  }
}
