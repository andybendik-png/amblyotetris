/**
 * Levitt (1971) transformed up-down staircase on a list of discrete levels.
 *
 * - Stereo uses 2-down/1-up (converges on 70.7 % correct) over whole-pixel disparities,
 *   a standard choice for stereo-threshold staircases.
 * - Balance uses 1-up/1-down (50 % point) over fellow-eye contrast levels.
 *
 * Levels are ordered from hardest (index 0) to easiest. "down" means harder.
 * The threshold is the mean level value at the last `useReversals` reversals.
 */

export interface StaircaseOptions {
  /** Level values, hardest first. */
  levels: number[];
  /** Start index into `levels`. */
  start: number;
  /** Consecutive correct answers needed to step down (harder). */
  down: number;
  /** Stop after this many reversals. */
  maxReversals: number;
  /** Hard cap on trials. */
  maxTrials: number;
  /** Reversals averaged for the threshold (taken from the end). */
  useReversals: number;
  /** Step in levels before the first reversal (larger steps speed up the start). */
  initialStep?: number;
}

export interface StairTrial {
  level: number;
  value: number;
  correct: boolean;
}

export class Staircase {
  readonly opts: Required<StaircaseOptions>;
  readonly trials: StairTrial[] = [];
  /** Level values at which the direction changed. */
  readonly reversals: number[] = [];
  private index: number;
  private run = 0;
  private lastDir: -1 | 1 | 0 = 0;

  constructor(opts: StaircaseOptions) {
    if (!opts.levels.length) throw new Error("Staircase: no levels");
    this.opts = { initialStep: 1, ...opts };
    this.index = Math.min(opts.levels.length - 1, Math.max(0, opts.start));
  }

  get level(): number {
    return this.index;
  }

  /** Value of the next stimulus. */
  next(): number {
    return this.opts.levels[this.index];
  }

  get done(): boolean {
    return this.reversals.length >= this.opts.maxReversals || this.trials.length >= this.opts.maxTrials;
  }

  record(correct: boolean): void {
    const { levels, down, initialStep } = this.opts;
    this.trials.push({ level: this.index, value: levels[this.index], correct });
    let dir: -1 | 1 | 0 = 0;
    if (correct) {
      this.run++;
      if (this.run >= down) {
        dir = -1;
        this.run = 0;
      }
    } else {
      dir = 1;
      this.run = 0;
    }
    if (dir === 0) return;
    if (this.lastDir !== 0 && dir !== this.lastDir) this.reversals.push(levels[this.index]);
    this.lastDir = dir;
    const step = this.reversals.length === 0 ? initialStep : 1;
    this.index = Math.min(levels.length - 1, Math.max(0, this.index + dir * step));
  }

  /** Mean of the last `useReversals` reversal values; falls back to the last value shown. */
  threshold(): number {
    const r = this.reversals.slice(-this.opts.useReversals);
    if (r.length === 0) return this.trials.length ? this.trials[this.trials.length - 1].value : this.next();
    return r.reduce((a, b) => a + b, 0) / r.length;
  }

  /** True if the staircase ran into its hardest level and kept answering correctly. */
  hitFloor(): boolean {
    const t = this.trials.slice(-3);
    return t.length === 3 && t.every((x) => x.level === 0 && x.correct);
  }
}
