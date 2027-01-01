import { addDays } from './model.ts';
import { GROUPS } from './groups.ts';
import type { Best } from './records.ts';
import type { Core, Group } from './types.ts';

export interface Layer {
  letter: string;
  fromWeek: number;
  /** Exclusive. */
  toWeek: number;
  start: Date;
  end: Date;
  weeks: number;
  sessionsPerWeek: number;
  setsPerWeek: number;
  /** Average working sets a week for each muscle group. */
  mix: Record<Group, number>;
  /** A stretch with under a third of the usual weekly sets. */
  isBreak: boolean;
  /** Change against the last layer before it that was not a break. */
  change: Record<Group, number> | null;
  /** Standing bests that were set inside this layer. */
  bests: Best[];
}

export const MIN_WEEKS = 3;

/**
 * Finds the weeks where the training week itself changed: how many sets each muscle group got and
 * how many sessions there were. Exact least-squares segmentation (optimal partitioning) with a
 * penalty per extra cut, on square roots of the counts so that big weeks do not drown small ones.
 */
export function findCuts(weekly: number[][], minWeeks = MIN_WEEKS): number[] {
  const n = weekly.length;
  if (n < minWeeks * 2) return [0];
  const dims = weekly[0].length;
  const x = weekly.map((w) => w.map(Math.sqrt));

  // Week-to-week noise from the median step, so real shifts do not inflate it.
  const steps: number[] = [];
  for (let i = 1; i < n; i++) {
    let d = 0;
    for (let k = 0; k < dims; k++) d += (x[i][k] - x[i - 1][k]) ** 2;
    steps.push(d / 2);
  }
  steps.sort((a, b) => a - b);
  const noise = Math.max(steps[Math.floor(steps.length / 2)], 0.05);
  const penalty = 2.2 * noise * Math.log(n);

  const sum = Array.from({ length: n + 1 }, () => new Float64Array(dims));
  const sq = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < dims; k++) {
      sum[i + 1][k] = sum[i][k] + x[i][k];
      s += x[i][k] ** 2;
    }
    sq[i + 1] = sq[i] + s;
  }
  const cost = (a: number, b: number) => {
    let c = sq[b] - sq[a];
    for (let k = 0; k < dims; k++) c -= (sum[b][k] - sum[a][k]) ** 2 / (b - a);
    return c;
  };
  const best = new Float64Array(n + 1).fill(Infinity);
  const prev = new Int32Array(n + 1);
  best[0] = -penalty;
  for (let b = minWeeks; b <= n; b++) {
    for (let a = 0; a <= b - minWeeks; a++) {
      const c = best[a] + cost(a, b) + penalty;
      if (c < best[b]) {
        best[b] = c;
        prev[b] = a;
      }
    }
  }
  const cuts: number[] = [];
  for (let b = n; b > 0; b = prev[b]) cuts.unshift(prev[b]);
  return cuts;
}

export function weeklyCounts(core: Core): number[][] {
  const weekly = Array.from({ length: core.weeks }, () => new Array<number>(GROUPS.length + 1).fill(0));
  for (const s of core.sessions) {
    weekly[s.week][GROUPS.length]++;
    for (const b of s.bands) weekly[s.week][GROUPS.indexOf(b.group)] += b.sets;
  }
  return weekly;
}

/** Layers in time order, oldest first. */
export function buildLayers(core: Core, bests: Best[]): Layer[] {
  if (core.sessions.length === 0) return [];
  const weekly = weeklyCounts(core);
  const cuts = findCuts(weekly);
  const totals = weekly.map((w) => w.slice(0, GROUPS.length).reduce((a, b) => a + b, 0)).sort((a, b) => a - b);
  const usual = totals[Math.floor(totals.length / 2)];
  const layers: Layer[] = [];
  cuts.forEach((from, i) => {
    const to = cuts[i + 1] ?? core.weeks;
    const weeks = to - from;
    const mix = {} as Record<Group, number>;
    GROUPS.forEach((g, k) => {
      let t = 0;
      for (let w = from; w < to; w++) t += weekly[w][k];
      mix[g] = t / weeks;
    });
    let sessions = 0;
    for (let w = from; w < to; w++) sessions += weekly[w][GROUPS.length];
    const setsPerWeek = GROUPS.reduce((a, g) => a + mix[g], 0);
    const isBreak = setsPerWeek < usual / 3;
    const below = isBreak ? undefined : layers.findLast((l) => !l.isBreak);
    layers.push({
      letter: String.fromCharCode(65 + (i % 26)),
      fromWeek: from,
      toWeek: to,
      start: addDays(core.firstWeek, from * 7 + 0.1),
      end: addDays(core.firstWeek, to * 7 - 1 + 0.1),
      weeks,
      sessionsPerWeek: sessions / weeks,
      setsPerWeek,
      mix,
      isBreak,
      change: below ? (Object.fromEntries(GROUPS.map((g) => [g, mix[g] - below.mix[g]])) as Record<Group, number>) : null,
      bests: bests.filter((b) => core.sessions[b.session].week >= from && core.sessions[b.session].week < to),
    });
  });
  return layers;
}
