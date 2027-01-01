import type { ApiSet, Core } from './types.ts';

/** Estimated one-rep max (Epley). Only sets of 1 to 10 reps: the formula drifts beyond that. */
export function e1rm(s: ApiSet): number | null {
  const kg = s.weight_kg ?? 0;
  const reps = s.reps ?? 0;
  if (kg <= 0 || reps < 1 || reps > 10) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export interface Best {
  exerciseId: string;
  title: string;
  session: number;
  kg: number;
  reps: number;
  e1rm: number;
}

const MIN_SESSIONS = 6;

/** The still-unbeaten best set of each regular lift, for the `limit` most-trained lifts. */
export function standingBests(core: Core, limit = 12): Best[] {
  const seen = new Map<string, { count: number; best: Best | null }>();
  for (const s of core.sessions) {
    const counted = new Set<string>();
    for (const b of s.bands) {
      if (core.types.get(b.exerciseId) !== 'weight_reps') continue;
      const entry = seen.get(b.exerciseId) ?? { count: 0, best: null };
      seen.set(b.exerciseId, entry);
      if (!counted.has(b.exerciseId)) entry.count++;
      counted.add(b.exerciseId);
      for (const set of b.raw) {
        const est = e1rm(set);
        // Strictly greater: a tie keeps the earlier date.
        if (est !== null && (!entry.best || est > entry.best.e1rm + 1e-9)) {
          entry.best = { exerciseId: b.exerciseId, title: b.title, session: s.index, kg: set.weight_kg!, reps: set.reps!, e1rm: est };
        }
      }
    }
  }
  return [...seen.values()]
    .filter((e) => e.best && e.count >= MIN_SESSIONS)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((e) => e.best!);
}
