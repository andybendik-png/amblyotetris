export type PieceType = "I" | "O" | "T" | "S" | "Z" | "J" | "L";

export const PIECE_TYPES: readonly PieceType[] = ["I", "O", "T", "S", "Z", "J", "L"];

/** Numeric cell id stored on the board (0 = empty). */
export const PIECE_ID: Record<PieceType, number> = { I: 1, O: 2, T: 3, S: 4, Z: 5, J: 6, L: 7 };
export const ID_PIECE: Record<number, PieceType> = { 1: "I", 2: "O", 3: "T", 4: "S", 5: "Z", 6: "J", 7: "L" };

type Matrix = number[][];

const SPAWN_SHAPES: Record<PieceType, Matrix> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

function rotateCW(m: Matrix): Matrix {
  const n = m.length;
  return m.map((_, r) => m.map((__, c) => m[n - 1 - c][r]));
}

export type Cell = readonly [x: number, y: number];

function toCells(m: Matrix): Cell[] {
  const cells: Cell[] = [];
  m.forEach((row, y) => row.forEach((v, x) => v && cells.push([x, y])));
  return cells;
}

/** SHAPES[type][rotation] -> cell offsets inside the piece's bounding box. */
export const SHAPES: Record<PieceType, Cell[][]> = Object.fromEntries(
  PIECE_TYPES.map((t) => {
    const rots: Matrix[] = [SPAWN_SHAPES[t]];
    for (let i = 1; i < 4; i++) rots.push(rotateCW(rots[i - 1]));
    return [t, rots.map(toCells)];
  }),
) as Record<PieceType, Cell[][]>;

export const BOX_SIZE: Record<PieceType, number> = Object.fromEntries(
  PIECE_TYPES.map((t) => [t, SPAWN_SHAPES[t].length]),
) as Record<PieceType, number>;

// SRS wall kicks. Offsets are (x, y) with y pointing UP, as in the published tables;
// the engine flips y because its rows grow downwards.
const KICKS_JLSTZ: Record<string, Cell[]> = {
  "01": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "10": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "12": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "21": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "23": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "32": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "30": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "03": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};

const KICKS_I: Record<string, Cell[]> = {
  "01": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "10": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "12": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  "21": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "23": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "32": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "30": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "03": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

export function kicksFor(type: PieceType, from: number, to: number): Cell[] {
  if (type === "O") return [[0, 0]];
  const table = type === "I" ? KICKS_I : KICKS_JLSTZ;
  return table[`${from}${to}`];
}

/**
 * Piece mix by complexity tier (1..5). Every tier deals all seven pieces. Low tiers favour
 * the forgiving I and O pieces and keep the awkward S/Z rare; high tiers lean on S, Z and T.
 */
export const COMPLEXITY_WEIGHTS: Record<number, Record<PieceType, number>> = {
  1: { I: 2, O: 2, T: 1, S: 0.25, Z: 0.25, J: 1, L: 1 },
  2: { I: 1.5, O: 1.5, T: 1, S: 0.5, Z: 0.5, J: 1, L: 1 },
  3: { I: 1, O: 1, T: 1, S: 1, Z: 1, J: 1, L: 1 },
  4: { I: 0.75, O: 0.75, T: 1, S: 1.5, Z: 1.5, J: 1, L: 1 },
  5: { I: 0.5, O: 0.75, T: 1.25, S: 2, Z: 2, J: 1, L: 1 },
};

export const COMPLEXITY_LABELS: Record<number, string> = {
  1: "Gentle",
  2: "Relaxed",
  3: "Standard",
  4: "Twisty",
  5: "Expert",
};
