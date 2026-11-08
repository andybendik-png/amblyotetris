import { describe, expect, it } from "vitest";
import { eyeColor, FIELD_COLOR, pieceColor, pieceTint, stackColor } from "./render";

const rgb = (c: string) => c.match(/\d+/g)!.map(Number);

describe("red/cyan colours on the grey field", () => {
  const redWeak = { weakEye: "left", redEye: "left", fellowContrast: 0.5 } as const;
  const cyanWeak = { weakEye: "right", redEye: "left", fellowContrast: 0.5 } as const;

  it("uses one grey for both eyes as the field", () => {
    expect(FIELD_COLOR).toBe("rgb(232, 232, 232)");
    expect(eyeColor(redWeak, 232 / 255, 232 / 255)).toBe(FIELD_COLOR);
  });

  it("shows the falling piece only to the weaker eye", () => {
    // Weaker eye behind the red lens: the red channel drops, green/blue stay field grey.
    expect(rgb(pieceColor(redWeak))).toEqual([74, 232, 232]);
    // Weaker eye behind the cyan lens: the opposite.
    expect(rgb(pieceColor(cyanWeak))).toEqual([232, 74, 74]);
  });

  it("shows the stack only to the stronger eye, scaled by eye balance", () => {
    const [r, g, b] = rgb(stackColor(redWeak));
    expect(r).toBe(232);
    expect(g).toBe(b);
    expect(g).toBe(Math.round(255 * (232 / 255 + (0.29 - 232 / 255) * 0.5)));
    expect(rgb(stackColor(redWeak, 1))).toEqual([232, 74, 74]);
    expect(rgb(stackColor(redWeak, 0))).toEqual([232, 232, 232]);
  });

  it("names the tint seen without glasses", () => {
    expect(pieceTint(redWeak)).toEqual({ piece: "cyan", stack: "red" });
    expect(pieceTint(cyanWeak)).toEqual({ piece: "red", stack: "cyan" });
  });
});
