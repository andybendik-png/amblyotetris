/**
 * Best PEST adaptive threshold estimation (Pentland 1980; Lieberman & Pentland 1982),
 * the procedure FrACT uses for acuity and contrast (Bach 1996, 2007).
 *
 * After each trial the threshold estimate is the maximum-likelihood fit of a psychometric
 * function to all responses so far, and the next stimulus is placed at that estimate.
 * The final result is the estimate after the last trial.
 *
 * Stimulus axis: a log value where larger = easier (logMAR for acuity, log10 Weber
 * contrast for contrast). Psychometric function: p(correct) = γ + (1 − γ − λ)·L((x − θ)/s),
 * L = logistic, γ = guess rate (1/8 for 8 Landolt orientations), λ = lapse rate.
 * As in standard Best PEST, the likelihood starts from two virtual responses
 * (correct at the easiest end, wrong at the hardest end) so the first estimates are finite.
 */

export interface BestPestOptions {
  /** Hardest stimulus the screen can show (lowest log value). */
  min: number;
  /** Easiest stimulus (highest log value). */
  max: number;
  /** First stimulus. */
  start: number;
  /** Guessing rate; 1/8 for 8 orientations, 1/4 for 4. */
  guess: number;
  /** Lapse rate (wrong answers at clearly visible sizes). */
  lapse?: number;
  /** Spread of the logistic in log units. */
  slope?: number;
  /** Grid resolution in log units. */
  step?: number;
}

export interface PestTrial {
  stim: number;
  correct: boolean;
}

export const DEFAULT_LAPSE = 0.01;
/** Logistic spread: 10 % → 90 % of the rising part spans about 0.15 log units. */
export const DEFAULT_SLOPE = 0.035;

export class BestPest {
  readonly opts: Required<BestPestOptions>;
  readonly grid: number[];
  private logL: number[];
  readonly trials: PestTrial[] = [];

  constructor(opts: BestPestOptions) {
    if (!(opts.min < opts.max)) throw new Error("BestPest: min must be below max");
    this.opts = { lapse: DEFAULT_LAPSE, slope: DEFAULT_SLOPE, step: 0.01, ...opts };
    const { min, max, step } = this.opts;
    // Thresholds may lie slightly outside the displayable range; extend the grid by 0.3.
    const lo = min - 0.3;
    const hi = max + 0.3;
    const n = Math.round((hi - lo) / step);
    this.grid = Array.from({ length: n + 1 }, (_, i) => Math.round((lo + i * step) * 1e6) / 1e6);
    this.logL = this.grid.map(() => 0);
    this.addLikelihood(max, true);
    this.addLikelihood(min, false);
  }

  /** p(correct) for stimulus `x` if the threshold were `theta`. */
  p(x: number, theta: number): number {
    const { guess, lapse, slope } = this.opts;
    return guess + (1 - guess - lapse) / (1 + Math.exp(-(x - theta) / slope));
  }

  private addLikelihood(x: number, correct: boolean) {
    for (let i = 0; i < this.grid.length; i++) {
      const p = this.p(x, this.grid[i]);
      this.logL[i] += Math.log(correct ? p : 1 - p);
    }
  }

  /** Maximum-likelihood threshold (centre of the maximum if it is flat). */
  estimate(): number {
    let best = -Infinity;
    for (const v of this.logL) best = Math.max(best, v);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < this.grid.length; i++) {
      if (this.logL[i] >= best - 1e-9) {
        sum += this.grid[i];
        count++;
      }
    }
    return sum / count;
  }

  /** Next stimulus: the current estimate, clamped to what the screen can show. */
  next(): number {
    if (this.trials.length === 0) return this.opts.start;
    return Math.min(this.opts.max, Math.max(this.opts.min, this.estimate()));
  }

  record(stim: number, correct: boolean): void {
    this.trials.push({ stim, correct });
    this.addLikelihood(stim, correct);
  }

  /** Final threshold, not clamped (can lie past the screen limit, which callers report). */
  result(): number {
    return this.estimate();
  }
}
