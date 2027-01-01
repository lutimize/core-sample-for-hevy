// Sample data for the demo mode: a fictional lifter, generated from a fixed seed in the same shape
// the Hevy API returns. No real person's training is in here.
import { addDays } from './model.ts';
import { weekStart } from './dates.ts';
import type { ApiSet, ApiTemplate, ApiWorkout } from './types.ts';

type Lift = [id: string, title: string, muscle: string, type: string, start: number, gain: number, reps: number];
const LIFTS: Lift[] = [
  ['squat', 'Squat (Barbell)', 'quadriceps', 'weight_reps', 70, 0.72, 5],
  ['bench', 'Bench Press (Barbell)', 'chest', 'weight_reps', 55, 0.4, 6],
  ['dead', 'Deadlift (Barbell)', 'glutes', 'weight_reps', 90, 0.85, 4],
  ['ohp', 'Overhead Press (Barbell)', 'shoulders', 'weight_reps', 32.5, 0.2, 6],
  ['row', 'Bent Over Row (Barbell)', 'upper_back', 'weight_reps', 50, 0.35, 8],
  ['pull', 'Pull Up', 'lats', 'reps_only', 0, 0.06, 6],
  ['lat', 'Lat Pulldown (Cable)', 'lats', 'weight_reps', 45, 0.25, 10],
  ['incline', 'Incline Bench Press (Dumbbell)', 'chest', 'weight_reps', 18, 0.13, 9],
  ['fly', 'Cable Fly Crossovers', 'chest', 'weight_reps', 12.5, 0.08, 12],
  ['lateral', 'Lateral Raise (Dumbbell)', 'shoulders', 'weight_reps', 7, 0.05, 13],
  ['rear', 'Face Pull', 'shoulders', 'weight_reps', 17.5, 0.1, 14],
  ['curl', 'Bicep Curl (Dumbbell)', 'biceps', 'weight_reps', 10, 0.06, 10],
  ['hammer', 'Hammer Curl (Dumbbell)', 'biceps', 'weight_reps', 12, 0.06, 10],
  ['push', 'Triceps Pushdown', 'triceps', 'weight_reps', 22.5, 0.12, 12],
  ['skull', 'Skullcrusher (Barbell)', 'triceps', 'weight_reps', 20, 0.12, 9],
  ['legp', 'Leg Press (Machine)', 'quadriceps', 'weight_reps', 110, 1.1, 10],
  ['rdl', 'Romanian Deadlift (Barbell)', 'hamstrings', 'weight_reps', 60, 0.5, 8],
  ['curlleg', 'Lying Leg Curl (Machine)', 'hamstrings', 'weight_reps', 30, 0.2, 11],
  ['calf', 'Standing Calf Raise (Machine)', 'calves', 'weight_reps', 50, 0.4, 13],
  ['split', 'Bulgarian Split Squat', 'quadriceps', 'weight_reps', 14, 0.12, 9],
  ['plank', 'Plank', 'abdominals', 'duration', 60, 0, 0],
  ['raise', 'Hanging Leg Raise', 'abdominals', 'reps_only', 0, 0.05, 10],
  ['rower', 'Rowing Machine', 'cardio', 'distance_duration', 0, 0, 0],
];
const byId = new Map(LIFTS.map((l) => [l[0], l]));

export const demoTemplates: ApiTemplate[] = LIFTS.map(([id, title, muscle, type]) => ({ id, title, type, primary_muscle_group: muscle }));

type Day = [title: string, weekday: number, plan: [lift: string, sets: number][]];
interface Block {
  weeks: number;
  /** Chance of each session actually happening. */
  show: number;
  days: Day[];
}
const FULL: Day[] = [
  ['Full body A', 0, [['squat', 3], ['bench', 3], ['row', 3], ['plank', 3]]],
  ['Full body B', 2, [['dead', 3], ['ohp', 3], ['lat', 3], ['raise', 3]]],
  ['Full body A', 4, [['squat', 3], ['bench', 3], ['row', 3], ['curl', 2], ['plank', 3]]],
];
const PUSH: [string, number][] = [['bench', 4], ['incline', 3], ['fly', 3], ['ohp', 3], ['lateral', 4], ['push', 3]];
const PULL: [string, number][] = [['row', 4], ['lat', 3], ['pull', 3], ['rear', 3], ['curl', 3], ['hammer', 3]];
const LEGS: [string, number][] = [['squat', 4], ['rdl', 3], ['legp', 3], ['curlleg', 3], ['calf', 4]];
const BLOCKS: Block[] = [
  { weeks: 13, show: 0.94, days: FULL },
  { weeks: 17, show: 0.92, days: [['Push', 0, PUSH], ['Pull', 1, PULL], ['Legs', 2, LEGS], ['Push', 3, PUSH], ['Pull', 4, PULL]] },
  { weeks: 3, show: 0, days: [] },
  { weeks: 16, show: 0.9, days: [['Push', 0, PUSH], ['Pull', 1, PULL], ['Arms', 3, [['curl', 4], ['skull', 4], ['hammer', 3], ['push', 3], ['lateral', 4]]], ['Push', 4, PUSH.slice(0, 5)]] },
  { weeks: 18, show: 0.95, days: [['Squat day', 0, [['squat', 6], ['split', 3], ['curlleg', 3], ['raise', 3]]], ['Bench day', 1, [['bench', 6], ['row', 4], ['skull', 3]]], ['Deadlift day', 3, [['dead', 5], ['rdl', 3], ['pull', 4], ['raise', 3]]], ['Press day', 5, [['ohp', 5], ['bench', 4], ['row', 4], ['rower', 1]]]] },
  { weeks: 2, show: 0, days: [] },
  { weeks: 20, show: 0.93, days: [['Upper', 0, [['bench', 4], ['row', 4], ['incline', 3], ['pull', 3], ['lateral', 3], ['curl', 3]]], ['Lower', 1, [['squat', 4], ['rdl', 3], ['split', 3], ['calf', 4]]], ['Upper', 3, [['ohp', 4], ['pull', 4], ['bench', 3], ['row', 3], ['skull', 3], ['hammer', 3]]], ['Lower', 4, [['dead', 3], ['legp', 4], ['curlleg', 3], ['calf', 4]]]] },
  { weeks: 14, show: 0.9, days: [['Upper', 0, [['bench', 5], ['incline', 4], ['row', 4], ['pull', 3], ['curl', 3]]], ['Lower', 2, [['squat', 4], ['rdl', 3], ['calf', 3]]], ['Upper', 4, [['ohp', 4], ['incline', 4], ['row', 4], ['lateral', 4], ['push', 3], ['curl', 3]]]] },
];
export const DEMO_WEEKS = BLOCKS.reduce((a, b) => a + b.weeks, 0);

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "Today" for the sample: the day after its last week, so the sample never looks abandoned. */
export const DEMO_NOW = new Date(2026, 11, 28, 9);

/** Two years of training, 6 January 2025 to 27 December 2026. */
export function demoWorkouts(): ApiWorkout[] {
  const rnd = mulberry(20270116);
  const first = addDays(weekStart(DEMO_NOW), -7 * DEMO_WEEKS + 0.1);
  const strength = new Map<string, number>();
  const out: ApiWorkout[] = [];
  let week = 0;
  for (const block of BLOCKS) {
    for (let w = 0; w < block.weeks; w++, week++) {
      const easy = w % 6 === 5;
      for (const [title, weekday, plan] of block.days) {
        const roll = rnd();
        const hour = 7 + Math.floor(rnd() * 12);
        if (roll > block.show) continue;
        const day = weekStart(addDays(first, week * 7));
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() + weekday, hour, Math.floor(rnd() * 60));
        const exercises = plan.map(([id, sets]) => {
          const [, name, , type, base, gain, reps] = byId.get(id)!;
          const level = (strength.get(id) ?? 0) + 1;
          strength.set(id, level);
          // Gains slow down with practice, and some days are simply worse than others.
          const progress = gain * 26 * Math.log1p(level / 16);
          const mood = 1 + (rnd() - 0.55) * 0.07;
          const count = easy ? Math.max(2, sets - 1) : sets;
          const list: ApiSet[] = [];
          const step = base >= 40 ? 2.5 : base >= 15 ? 2 : 1;
          const kg = Math.max(step, Math.round(((base + progress) * mood * (easy ? 0.9 : 1)) / step) * step);
          if (type === 'weight_reps' && base >= 50) list.push({ type: 'warmup', weight_kg: Math.round((kg * 0.5) / 2.5) * 2.5, reps: 8 });
          for (let i = 0; i < count; i++) {
            const tired = Math.floor(i / 2 + rnd() * 1.4);
            if (type === 'duration') list.push({ type: 'normal', duration_seconds: 45 + 5 * Math.floor(rnd() * 8) });
            else if (type === 'distance_duration') list.push({ type: 'normal', distance_meters: 2000, duration_seconds: 500 + Math.floor(rnd() * 60) });
            else if (type === 'reps_only') list.push({ type: 'normal', reps: Math.max(3, Math.round(reps + progress) - tired) });
            else list.push({ type: 'normal', weight_kg: kg, reps: Math.max(2, reps + 1 - tired) });
          }
          return { title: name, exercise_template_id: id, sets: list };
        });
        const minutes = 6 + exercises.reduce((a, e) => a + e.sets.length, 0) * 3 + Math.floor(rnd() * 9);
        out.push({
          id: `sample-${out.length}`,
          title,
          start_time: start.toISOString(),
          end_time: new Date(start.getTime() + minutes * 60_000).toISOString(),
          exercises,
        });
      }
    }
  }
  return out;
}
