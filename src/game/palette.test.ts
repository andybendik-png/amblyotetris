import { describe, expect, it } from "vitest";
import { DEFAULT_PALETTE, PALETTE_KEY, hexToRgb, loadPalette, paletteKey, rgbToHex, sanitizePalette, savePalette } from "./palette";
import type { KeyValueStore } from "./storage";

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe("palette", () => {
  it("defaults match the original red/cyan inks on #e8e8e8", () => {
    expect(hexToRgb(DEFAULT_PALETTE.red)).toEqual([232, 74, 74]);
    expect(hexToRgb(DEFAULT_PALETTE.cyan)).toEqual([74, 232, 232]);
    expect(DEFAULT_PALETTE.background).toBe("#e8e8e8");
    expect(DEFAULT_PALETTE.board).toBe("#e8e8e8");
    expect(rgbToHex([232, 74, 74])).toBe("#e84a4a");
  });

  it("sanitizes bad or missing values to defaults", () => {
    expect(sanitizePalette(null)).toEqual(DEFAULT_PALETTE);
    expect(sanitizePalette({ red: "red", cyan: "#00FFFF", board: 3, piece: "#123456", stack: "nope" })).toEqual({
      ...DEFAULT_PALETTE,
      cyan: "#00ffff",
      piece: "#123456",
      stack: null,
    });
  });

  it("saves and loads per user, falling back to the guest colours", () => {
    const store = memoryStore();
    expect(loadPalette(null, store)).toEqual(DEFAULT_PALETTE);
    const guest = { ...DEFAULT_PALETTE, board: "#202020" };
    expect(savePalette(guest, null, store)).toBe(true);
    expect(JSON.parse(store.data[PALETTE_KEY]).board).toBe("#202020");
    expect(loadPalette("u1", store)).toEqual(guest);
    savePalette({ ...guest, piece: "#ff0000" }, "u1", store);
    expect(Object.keys(store.data)).toEqual([PALETTE_KEY, paletteKey("u1")]);
    expect(loadPalette("u1", store).piece).toBe("#ff0000");
    expect(loadPalette(null, store).piece).toBeNull();
  });

  it("survives corrupt storage and a missing store", () => {
    expect(loadPalette(null, memoryStore({ [PALETTE_KEY]: "{oops" }))).toEqual(DEFAULT_PALETTE);
    expect(loadPalette(null, null)).toEqual(DEFAULT_PALETTE);
    expect(savePalette(DEFAULT_PALETTE, null, null)).toBe(false);
  });
});
