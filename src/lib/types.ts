// The parts of the Hevy API response this app reads (openapi.json, developers.hevy.com/docs).
export interface ApiSet {
  type?: string;
  weight_kg?: number | null;
  reps?: number | null;
  distance_meters?: number | null;
  duration_seconds?: number | null;
  custom_metric?: number | null;
}
export interface ApiExercise {
  title: string;
  exercise_template_id: string;
  sets: ApiSet[];
}
export interface ApiWorkout {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  exercises: ApiExercise[];
}
export interface ApiTemplate {
  id: string;
  title: string;
  type: string;
  primary_muscle_group: string;
}

export type Group = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core' | 'other';

/** One exercise inside one session: a single band of the core. */
export interface Band {
  exerciseId: string;
  title: string;
  group: Group;
  /** Working sets. Warm-up sets are left out. */
  sets: number;
  raw: ApiSet[];
  /** Depth of the band's top edge, in working sets since the first session. */
  from: number;
  session: number;
}
export interface Session {
  index: number;
  id: string;
  title: string;
  start: Date;
  minutes: number;
  /** Calendar week counted from the week of the first session. */
  week: number;
  sets: number;
  from: number;
  bands: Band[];
}
export interface Core {
  sessions: Session[];
  totalSets: number;
  /** Calendar weeks from the first session to the last one, inclusive. */
  weeks: number;
  firstWeek: Date;
  /** Exercises whose template could not be found, shown as "Other". */
  unmapped: string[];
  types: Map<string, string>;
}
