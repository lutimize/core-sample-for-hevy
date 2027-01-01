import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEMO_NOW, demoTemplates, demoWorkouts } from '../src/lib/demo.ts';
import { daysBetween, weekStart } from '../src/lib/dates.ts';
import { groupOf, GROUPS, HEVY_MUSCLES } from '../src/lib/groups.ts';
import { buildLayers, findCuts } from '../src/lib/layers.ts';
import { buildCore, buildRows, trayScale } from '../src/lib/model.ts';
import { e1rm, standingBests } from '../src/lib/records.ts';
import { comebackRoutine } from '../src/lib/routine.ts';
import { exerciseRanges, seamStats } from '../src/lib/seams.ts';
import type { ApiSet, ApiTemplate, ApiWorkout } from '../src/lib/types.ts';
import { describeSet, topSet, weight } from '../src/lib/units.ts';
import { placeRow } from '../src/ui/tray.ts';

const T: ApiTemplate[] = [
  { id: 'bench', title: 'Bench', type: 'weight_reps', primary_muscle_group: 'chest' },
  { id: 'squat', title: 'Squat', type: 'weight_reps', primary_muscle_group: 'quadriceps' },
  { id: 'plank', title: 'Plank', type: 'duration', primary_muscle_group: 'abdominals' },
];
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 18).toISOString();
const set = (weight_kg: number, reps: number, type = 'normal'): ApiSet => ({ type, weight_kg, reps });
const w = (id: string, when: string, ...ex: [string, ApiSet[]][]): ApiWorkout => ({
  id,
  title: id,
  start_time: when,
  end_time: new Date(Date.parse(when) + 3_600_000).toISOString(),
  exercises: ex.map(([t, sets]) => ({ title: t, exercise_template_id: t, sets })),
});

test('every muscle group in the Hevy enum has a place', () => {
  const documented = ['abdominals', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'calves', 'glutes', 'abductors', 'adductors', 'lats', 'upper_back', 'traps', 'lower_back', 'chest', 'cardio', 'neck', 'full_body', 'other'];
  assert.deepEqual([...HEVY_MUSCLES].sort(), documented.sort());
  assert.equal(groupOf('something_new'), 'other');
  assert.equal(groupOf(undefined), 'other');
});

test('the core counts working sets, keeps logged order and sorts oldest first', () => {
  const core = buildCore(
    [
      w('b', at(2026, 3, 4), ['squat', [set(60, 5, 'warmup'), set(100, 5), set(100, 5, 'failure'), set(80, 8, 'dropset')]], ['bench', [set(60, 8)]]),
      w('a', at(2026, 3, 2), ['bench', [set(60, 8), set(60, 8)]]),
      w('a', at(2026, 3, 2), ['bench', [set(60, 8), set(60, 8)]]), // the same workout seen on two pages
      w('only-warmups', at(2026, 3, 3), ['bench', [set(20, 10, 'warmup')]]),
    ],
    T,
  );
  assert.deepEqual(core.sessions.map((s) => s.id), ['a', 'b']);
  assert.equal(core.totalSets, 6);
  assert.deepEqual(core.sessions[1].bands.map((b) => [b.group, b.sets, b.from]), [['legs', 3, 2], ['chest', 1, 5]]);
  assert.equal(core.sessions[1].minutes, 60);
});

test('an exercise without a template is kept as Other and reported', () => {
  const core = buildCore([w('a', at(2026, 3, 2), ['mystery', [set(10, 5)]])], T);
  assert.equal(core.sessions[0].bands[0].group, 'other');
  assert.deepEqual(core.unmapped, ['mystery']);
});

test('weeks start on Monday and survive the clock change', () => {
  assert.equal(weekStart(new Date(2026, 2, 8, 23)).getDate(), 2); // Sunday belongs to the week before
  assert.equal(weekStart(new Date(2026, 2, 9, 1)).getDate(), 9);
  assert.equal(daysBetween(new Date(2026, 2, 1), new Date(2026, 3, 1)), 31);
});

test('short histories get month rows, long ones quarter rows, and empty quarters stay visible', () => {
  const short = buildRows(buildCore([w('a', at(2026, 1, 5), ['bench', [set(1, 1)]]), w('b', at(2026, 3, 5), ['bench', [set(1, 1)]])], T));
  assert.deepEqual(short.map((r) => [r.label, r.sets]), [['Jan', 1], ['Feb', 0], ['Mar', 1]]);
  const long = buildRows(buildCore([w('a', at(2025, 2, 5), ['bench', [set(1, 1)]]), w('b', at(2025, 11, 5), ['bench', [set(1, 1)]])], T));
  assert.deepEqual(long.map((r) => r.label), ['Q1', 'Q2', 'Q3', 'Q4']);
  assert.equal(long[3].spacers[0].days, 272);
});

test('a spacer appears at 10 empty days, not at 9', () => {
  const rows = (day: number) => buildRows(buildCore([w('a', at(2026, 3, 1), ['bench', [set(1, 1)]]), w('b', at(2026, 3, day), ['bench', [set(1, 1)]])], T));
  assert.equal(rows(11)[0].spacers.length, 0); // 2 to 10 March: 9 empty days
  assert.deepEqual(rows(12)[0].spacers, [{ before: 1, days: 10 }]);
});

test('one scale fits every row, and session widths are proportional to sets', () => {
  const rows = buildRows(buildCore(demoWorkouts(), demoTemplates));
  const scale = trayScale(rows, 780, 30);
  for (const r of rows) {
    const { x } = placeRow(r, scale);
    const right = Math.max(...[...x.values()].map(([l, wd]) => l + wd));
    assert.ok(right <= 780.001, `${r.label} ${r.sub} ends at ${right}`);
    for (const s of r.sessions) assert.ok(Math.abs(x.get(s.index)![1] - s.sets * scale) < 1e-9);
  }
});

test('estimated max uses Epley for 1 to 10 reps only', () => {
  assert.equal(e1rm(set(100, 1)), 100);
  assert.equal(Math.round(e1rm(set(100, 5))! * 100) / 100, 116.67);
  assert.equal(e1rm(set(100, 11)), null);
  assert.equal(e1rm(set(0, 5)), null);
  assert.equal(e1rm({ duration_seconds: 60 }), null);
});

test('a standing best is the first time the top estimate was reached, never a warm-up', () => {
  const days = [80, 100, 90, 100, 85, 95];
  const list = days.map((kg, i) => w(`s${i}`, at(2026, 1, 1 + i * 2), ['bench', [set(200, 5, 'warmup'), set(kg, 5)]]));
  const bests = standingBests(buildCore(list, T));
  assert.equal(bests.length, 1);
  assert.deepEqual([bests[0].session, bests[0].kg, bests[0].reps], [1, 100, 5]);
  assert.equal(standingBests(buildCore(list.slice(0, 5), T)).length, 0, 'five sessions are too few');
});

test('cuts are found where the weekly pattern shifts and nowhere else', () => {
  const noisy = (base: number[], n: number, seed: number) => Array.from({ length: n }, (_, i) => base.map((b, k) => Math.max(0, b + (((i * 7 + k * 5 + seed) % 5) - 2))));
  assert.deepEqual(findCuts(noisy([12, 12, 12], 40, 1)), [0]);
  assert.deepEqual(findCuts([...noisy([12, 12, 12], 20, 1), ...noisy([12, 30, 3], 20, 2)]), [0, 20]);
  assert.deepEqual(findCuts([[1], [9]]), [0]);
});

test('the layers recover the blocks the sample was generated from', () => {
  const core = buildCore(demoWorkouts(), demoTemplates);
  const layers = buildLayers(core, standingBests(core));
  // Programmed starts: 0, 13, 30 (3 weeks off), 33, 49, 67 (2 weeks off), 69, 89.
  assert.deepEqual(layers.map((l) => l.fromWeek), [0, 13, 30, 33, 49, 66, 69, 89]);
  assert.deepEqual(layers.map((l) => l.isBreak), [false, false, true, false, false, true, false, false]);
  const total = layers.reduce((a, l) => a + l.setsPerWeek * l.weeks, 0);
  assert.equal(Math.round(total), core.totalSets, 'no set is lost between layers');
  // After a break the comparison is with the last real block, not with the empty weeks.
  assert.ok(Math.abs(layers[3].change!.legs - (layers[3].mix.legs - layers[1].mix.legs)) < 1e-9);
  assert.equal(layers.reduce((a, l) => a + l.bests.length, 0), 12, 'each best belongs to one layer');
});

test('seam numbers: share, longest gap and the last four weeks', () => {
  const core = buildCore(
    [w('a', at(2026, 1, 1), ['squat', [set(1, 1), set(1, 1)]]), w('b', at(2026, 1, 11), ['bench', [set(1, 1), set(1, 1)]]), w('c', at(2026, 2, 20), ['squat', [set(1, 1), set(1, 1), set(1, 1), set(1, 1)]])],
    T,
  );
  const s = seamStats(core, { kind: 'group', group: 'legs' }, new Date(2026, 1, 25))!;
  assert.equal(s.share, 0.75);
  assert.equal(s.gap!.days, 50);
  assert.equal(s.gap!.open, false);
  assert.equal(s.recent, 1);
  assert.equal(s.typical, 6 / (56 / 7));
  const later = seamStats(core, { kind: 'group', group: 'legs' }, new Date(2026, 6, 1))!;
  assert.equal(later.gap!.open, true);
  assert.equal(seamStats(core, { kind: 'group', group: 'arms' }, new Date()), null);
});

test('an exercise is gone after six weeks, and its comeback uses the last logged working sets', () => {
  const list = [1, 3, 5].map((d, i) => w(`s${i}`, at(2026, 1, d), ['squat', [set(40, 5, 'warmup'), set(100 + i, 5), set(100 + i, 4, 'failure')]]));
  const core = buildCore(list, T);
  assert.equal(exerciseRanges(core, new Date(2026, 1, 16))[0].gone, false); // 42 days
  const r = exerciseRanges(core, new Date(2026, 1, 17))[0];
  assert.equal(r.gone, true);
  const body = comebackRoutine([r]);
  assert.deepEqual(body.routine.exercises[0].sets.map((s) => [s.type, s.weight_kg, s.reps]), [['normal', 102, 5], ['failure', 102, 4]]);
});

test('the routine body only uses fields and set types from the Hevy schema', () => {
  const spec = JSON.parse(readFileSync(new URL('./hevy-routine-schema.json', import.meta.url), 'utf8'));
  const core = buildCore(demoWorkouts(), demoTemplates);
  const { routine } = comebackRoutine(exerciseRanges(core, DEMO_NOW).filter((r) => r.gone));
  assert.ok(routine.exercises.length > 5);
  const only = (o: object, allowed: string[]) => assert.deepEqual(Object.keys(o).filter((k) => !allowed.includes(k)), []);
  only(routine, spec.routine);
  for (const e of routine.exercises) {
    only(e, spec.exercise);
    for (const s of e.sets) {
      only(s, spec.set);
      assert.ok(spec.setTypes.includes(s.type));
      for (const k of ['reps', 'distance_meters', 'duration_seconds'] as const) assert.ok(s[k] === null || Number.isInteger(s[k]));
    }
  }
});

test('weights and sets read the way lifters write them', () => {
  assert.equal(weight(100, 'kg'), '100 kg');
  assert.equal(weight(102.0582, 'lb'), '225 lb');
  assert.equal(describeSet(set(100, 5), 'kg'), '100 kg x 5');
  assert.equal(describeSet({ reps: 8 }, 'kg'), '8 reps');
  assert.equal(describeSet({ duration_seconds: 80 }, 'kg'), '1:20 min');
  assert.equal(describeSet({}, 'kg'), 'logged');
  assert.deepEqual(topSet([set(80, 10), set(100, 3), set(100, 4)]), set(100, 4));
});

test('the sample is the same every time and has the shape of the API', () => {
  assert.deepEqual(demoWorkouts(), demoWorkouts());
  const ids = new Set(demoTemplates.map((t) => t.id));
  for (const x of demoWorkouts()) for (const e of x.exercises) assert.ok(ids.has(e.exercise_template_id));
  const last = demoWorkouts().at(-1)!;
  assert.ok(new Date(last.start_time) < DEMO_NOW);
  assert.ok(GROUPS.every((g) => demoTemplates.some((t) => groupOf(t.primary_muscle_group) === g)));
});
