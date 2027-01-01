import type { Group } from './types.ts';

export const GROUPS: readonly Group[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'core', 'other'];

export const GROUP_LABEL: Record<Group, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  legs: 'Legs',
  core: 'Abs',
  other: 'Other',
};

/** Every value of Hevy's MuscleGroup enum. */
const MAP: Record<string, Group> = {
  chest: 'chest',
  lats: 'back',
  upper_back: 'back',
  lower_back: 'back',
  traps: 'back',
  shoulders: 'shoulders',
  neck: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  forearms: 'arms',
  quadriceps: 'legs',
  hamstrings: 'legs',
  glutes: 'legs',
  calves: 'legs',
  abductors: 'legs',
  adductors: 'legs',
  abdominals: 'core',
  cardio: 'other',
  full_body: 'other',
  other: 'other',
};
export const HEVY_MUSCLES = Object.keys(MAP);

export const groupOf = (muscle: string | undefined): Group => MAP[muscle ?? ''] ?? 'other';
