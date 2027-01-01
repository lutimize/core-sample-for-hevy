import { daysBetween } from './dates.ts';
import type { ApiSet, Band, Core, Group } from './types.ts';

export type Seam = { kind: 'group'; group: Group } | { kind: 'exercise'; id: string; title: string };

export const inSeam = (b: Band, seam: Seam): boolean =>
  seam.kind === 'group' ? b.group === seam.group : b.exerciseId === seam.id;

export interface SeamStats {
  sets: number;
  share: number;
  sessions: number;
  /** Longest run of days with no session holding this seam, up to today. */
  gap: { days: number; from: Date; to: Date; open: boolean } | null;
  /** Average sets a week over the whole core, from the seam's first appearance. */
  typical: number;
  /** Average sets a week over the last four full weeks before today. */
  recent: number;
}

export function seamStats(core: Core, seam: Seam, now: Date): SeamStats | null {
  const hits = core.sessions
    .map((s) => ({ s, sets: s.bands.reduce((a, b) => a + (inSeam(b, seam) ? b.sets : 0), 0) }))
    .filter((h) => h.sets > 0);
  if (hits.length === 0) return null;
  const sets = hits.reduce((a, h) => a + h.sets, 0);
  let gap: SeamStats['gap'] = null;
  hits.forEach((h, i) => {
    const next = hits[i + 1]?.s.start ?? now;
    const days = daysBetween(h.s.start, next);
    if (!gap || days > gap.days) gap = { days, from: h.s.start, to: next, open: i === hits.length - 1 };
  });
  const days = Math.max(7, daysBetween(hits[0].s.start, now) + 1);
  let recent = 0;
  for (const h of hits) if (daysBetween(h.s.start, now) < 28) recent += h.sets;
  return { sets, share: sets / core.totalSets, sessions: hits.length, gap, typical: sets / (days / 7), recent: recent / 4 };
}

export const GONE_DAYS = 42;

export interface Range {
  id: string;
  title: string;
  group: Group;
  sets: number;
  sessions: number;
  first: Date;
  last: Date;
  /** Working sets in each calendar week of the core. */
  weekly: number[];
  /** Not logged in the last six weeks. */
  gone: boolean;
  /** Working sets from the last session that had this exercise. */
  lastSets: ApiSet[];
}

/** First and last appearance of each exercise, in order of first appearance. */
export function exerciseRanges(core: Core, now: Date, minSessions = 3): Range[] {
  const map = new Map<string, Range>();
  for (const s of core.sessions) {
    const fresh = new Set<string>();
    for (const b of s.bands) {
      let r = map.get(b.exerciseId);
      if (!r) {
        r = { id: b.exerciseId, title: b.title, group: b.group, sets: 0, sessions: 0, first: s.start, last: s.start, weekly: new Array(core.weeks).fill(0), gone: false, lastSets: [] };
        map.set(b.exerciseId, r);
      }
      if (!fresh.has(b.exerciseId)) {
        r.sessions++;
        r.lastSets = [];
        fresh.add(b.exerciseId);
      }
      r.title = b.title;
      r.last = s.start;
      r.sets += b.sets;
      r.weekly[s.week] += b.sets;
      r.lastSets.push(...b.raw);
    }
  }
  return [...map.values()]
    .filter((r) => r.sessions >= minSessions)
    .map((r) => ({ ...r, gone: daysBetween(r.last, now) > GONE_DAYS }));
}
