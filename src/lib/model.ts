import { DAY, daysBetween, monthName, weekStart } from './dates.ts';
import { groupOf } from './groups.ts';
import type { ApiSet, ApiTemplate, ApiWorkout, Band, Core, Session } from './types.ts';

export const isWorking = (s: ApiSet): boolean => s.type !== 'warmup';

/** Lays every logged exercise end to end, oldest first. Depth is counted in working sets. */
export function buildCore(workouts: ApiWorkout[], templates: ApiTemplate[]): Core {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const unmapped = new Set<string>();
  // Paging can hand back the same workout twice when one is saved mid-download.
  const unique = [...new Map(workouts.map((w) => [w.id, w])).values()]
    .filter((w) => !Number.isNaN(Date.parse(w.start_time)))
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));

  const sessions: Session[] = [];
  let depth = 0;
  let firstWeek = new Date(0);
  for (const w of unique) {
    const start = new Date(w.start_time);
    const index = sessions.length;
    const from = depth;
    const bands: Band[] = [];
    for (const e of w.exercises ?? []) {
      const raw = (e.sets ?? []).filter(isWorking);
      if (raw.length === 0) continue;
      const t = byId.get(e.exercise_template_id);
      if (!t) unmapped.add(e.title);
      bands.push({
        exerciseId: e.exercise_template_id,
        title: e.title,
        group: groupOf(t?.primary_muscle_group),
        sets: raw.length,
        raw,
        from: depth,
        session: index,
      });
      depth += raw.length;
    }
    if (bands.length === 0) continue;
    if (index === 0) firstWeek = weekStart(start);
    const minutes = Math.max(0, Math.round((Date.parse(w.end_time) - start.getTime()) / 60_000)) || 0;
    sessions.push({
      index,
      id: w.id,
      title: w.title,
      start,
      minutes,
      week: Math.floor(daysBetween(firstWeek, start) / 7),
      sets: depth - from,
      from,
      bands,
    });
  }
  const last = sessions.at(-1);
  return {
    sessions,
    totalSets: depth,
    weeks: last ? last.week + 1 : 0,
    firstWeek,
    unmapped: [...unmapped],
    types: new Map(templates.map((t) => [t.id, t.type])),
  };
}

/** Days without a session that earn a spacer block, the way missing rock does in a core box. */
export const LOST_DAYS = 10;

export interface Spacer {
  /** The spacer sits just before this session. */
  before: number;
  days: number;
}
export interface Row {
  label: string;
  sub: string;
  sessions: Session[];
  sets: number;
  spacers: Spacer[];
  /** First session of each calendar month in the row. */
  months: { name: string; session: number }[];
}

/** Splits the core into tray rows: one per quarter, or one per month for short histories. */
export function buildRows(core: Core): Row[] {
  if (core.sessions.length === 0) return [];
  const byMonth = core.weeks <= 26;
  const key = (d: Date) => d.getFullYear() * 12 + (byMonth ? d.getMonth() : Math.floor(d.getMonth() / 3) * 3);
  const step = byMonth ? 1 : 3;
  const first = key(core.sessions[0].start);
  const last = key(core.sessions.at(-1)!.start);
  const rows: Row[] = [];
  for (let k = first; k <= last; k += step) {
    const d = new Date(Math.floor(k / 12), k % 12, 1);
    const end = new Date(Math.floor(k / 12), (k % 12) + step - 1, 1);
    rows.push({
      label: byMonth ? monthName(d) : `Q${Math.floor(d.getMonth() / 3) + 1}`,
      sub: byMonth ? String(d.getFullYear()) : `${d.getFullYear()} ${monthName(d)}-${monthName(end)}`,
      sessions: [],
      sets: 0,
      spacers: [],
      months: [],
    });
  }
  core.sessions.forEach((s, i) => {
    const row = rows[(key(s.start) - first) / step];
    const prev = core.sessions[i - 1];
    if (prev) {
      const days = daysBetween(prev.start, s.start) - 1;
      if (days >= LOST_DAYS) row.spacers.push({ before: i, days });
    }
    const month = monthName(s.start);
    if (row.months.at(-1)?.name !== month) row.months.push({ name: month, session: i });
    row.sessions.push(s);
    row.sets += s.sets;
  });
  return rows;
}

/** One scale for every row, so a longer stick always means more sets. */
export function trayScale(rows: Row[], width: number, spacerWidth: number): number {
  let scale = Infinity;
  for (const r of rows) {
    if (r.sets > 0) scale = Math.min(scale, (width - r.spacers.length * spacerWidth) / r.sets);
  }
  return Number.isFinite(scale) ? Math.min(scale, 6) : 1;
}

export const addDays = (d: Date, n: number): Date => new Date(d.getTime() + n * DAY);
