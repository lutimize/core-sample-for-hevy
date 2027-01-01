import type { Range } from './seams.ts';

const SET_TYPES = ['normal', 'failure', 'dropset'];
const int = (n: number | null | undefined) => (n == null ? null : Math.round(n));

/** Body for POST /v1/routines: the exact working sets last logged for each chosen exercise. */
export function comebackRoutine(ranges: Range[]) {
  return {
    routine: {
      title: 'Comeback (Core Sample)',
      folder_id: null,
      notes: 'Sets copied from the last session you logged for each exercise. Adjust before you train.',
      exercises: ranges.map((r) => ({
        exercise_template_id: r.id,
        superset_id: null,
        rest_seconds: null,
        sets: r.lastSets.map((s) => ({
          type: SET_TYPES.includes(s.type ?? '') ? s.type : 'normal',
          weight_kg: s.weight_kg ?? null,
          reps: int(s.reps),
          distance_meters: int(s.distance_meters),
          duration_seconds: int(s.duration_seconds),
          custom_metric: s.custom_metric ?? null,
        })),
      })),
    },
  };
}
