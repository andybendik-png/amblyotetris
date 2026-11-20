/**
 * Unit conversions for the eye tests. Everything on screen is sized from the device
 * calibration (CSS px per mm, devicePixelRatio) and the viewing distance; nothing is
 * sized in CSS pixels directly.
 *
 * Conventions follow FrACT (Bach 1996, 2007): visual angle uses the exact
 * 2·d·tan(θ/2) formula, a Landolt C has an outer diameter of 5 × its gap and a
 * stroke width equal to the gap; the gap equals the minimum angle of resolution (MAR).
 */

export interface ScreenGeometry {
  /** CSS pixels per millimetre on this screen. */
  cssPxPerMm: number;
  /** window.devicePixelRatio at calibration time. */
  dpr: number;
  /** Eye-to-screen distance in millimetres. */
  distanceMm: number;
}

const DEG = Math.PI / 180;

/** Physical (device) pixels per millimetre. */
export const physPxPerMm = (g: Pick<ScreenGeometry, "cssPxPerMm" | "dpr">): number => g.cssPxPerMm * g.dpr;

/** Size on the screen (mm) of a visual angle in arc minutes at `distanceMm`. */
export function arcminToMm(arcmin: number, distanceMm: number): number {
  return 2 * distanceMm * Math.tan(((arcmin / 60) * DEG) / 2);
}

/** Visual angle (arc minutes) of `mm` on the screen at `distanceMm`. */
export function mmToArcmin(mm: number, distanceMm: number): number {
  return (2 * Math.atan(mm / (2 * distanceMm))) / DEG * 60;
}

/** Visual angle in arc minutes → physical pixels. */
export const arcminToPx = (arcmin: number, g: ScreenGeometry): number => arcminToMm(arcmin, g.distanceMm) * physPxPerMm(g);

/** Physical pixels → visual angle in arc minutes. */
export const pxToArcmin = (px: number, g: ScreenGeometry): number => mmToArcmin(px / physPxPerMm(g), g.distanceMm);

/** Arc seconds → physical pixels (used for stereo disparity). */
export const arcsecToPx = (arcsec: number, g: ScreenGeometry): number => arcminToPx(arcsec / 60, g);

/** Physical pixels → arc seconds. */
export const pxToArcsec = (px: number, g: ScreenGeometry): number => pxToArcmin(px, g) * 60;

/* ---------- acuity notation ---------- */

/** MAR (arc minutes) for a logMAR value. */
export const logmarToMar = (logmar: number): number => 10 ** logmar;
export const marToLogmar = (mar: number): number => Math.log10(mar);
/** Decimal acuity = 1 / MAR. */
export const logmarToDecimal = (logmar: number): number => 10 ** -logmar;

/** Snellen fraction for a 6 m (or 20 ft) test distance, denominator rounded to whole numbers. */
export function logmarToSnellen(logmar: number, base: 6 | 20 = 6): string {
  return `${base}/${Math.round(base * 10 ** logmar)}`;
}

/** Landolt C sizes in physical pixels for a logMAR value. */
export function landoltSizePx(logmar: number, g: ScreenGeometry): { gap: number; diameter: number } {
  const gap = arcminToPx(logmarToMar(logmar), g);
  return { gap, diameter: gap * 5 };
}

/** The best logMAR this screen can draw with a gap of at least `minGapPx` physical pixels. */
export function smallestLogmar(g: ScreenGeometry, minGapPx = 1): number {
  return marToLogmar(pxToArcmin(minGapPx, g));
}

/* ---------- contrast ---------- */

/** log contrast sensitivity from Weber contrast (0..1]. */
export const weberToLogCS = (weber: number): number => -Math.log10(weber);
export const logCSToWeber = (logcs: number): number => 10 ** -logcs;

/* ---------- stereo ---------- */

/** Smallest non-zero disparity the screen can show (one whole physical pixel), in arc seconds. */
export const stereoFloorArcsec = (g: ScreenGeometry): number => pxToArcsec(1, g);

/* ---------- calibration ---------- */

/** CSS px per mm from a screen diagonal in inches and the screen size in CSS pixels. */
export function cssPxPerMmFromDiagonal(diagonalInches: number, widthCss: number, heightCss: number): number {
  return Math.hypot(widthCss, heightCss) / (diagonalInches * 25.4);
}

/** CSS px per mm from an on-screen bar matched to an ISO/IEC 7810 ID-1 card (85.60 mm wide). */
export const CARD_WIDTH_MM = 85.6;
export const cssPxPerMmFromCard = (barWidthCss: number): number => barWidthCss / CARD_WIDTH_MM;
