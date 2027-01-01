import type { ApiSet } from './types.ts';

export type Unit = 'kg' | 'lb';
const LB = 2.2046226218;

export function weight(kg: number, unit: Unit): string {
  const v = unit === 'kg' ? kg : kg * LB;
  // Plates step by 0.25 kg or 0.5 lb, so round to that instead of showing conversion noise.
  const r = unit === 'kg' ? Math.round(v * 4) / 4 : Math.round(v * 2) / 2;
  return `${r} ${unit}`;
}

export function clock(seconds: number): string {
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
}

/** One logged set in words, using whatever fields it has. */
export function describeSet(s: ApiSet, unit: Unit): string {
  const parts: string[] = [];
  if (s.weight_kg) parts.push(weight(s.weight_kg, unit));
  if (s.reps != null) parts.push(parts.length ? `x ${s.reps}` : `${s.reps} reps`);
  if (s.distance_meters) parts.push(unit === 'kg' ? `${(s.distance_meters / 1000).toFixed(2)} km` : `${(s.distance_meters / 1609.344).toFixed(2)} mi`);
  if (s.duration_seconds) parts.push(clock(s.duration_seconds));
  return parts.join(' ') || 'logged';
}

/** Heaviest set, then most reps, then longest. */
export function topSet(sets: ApiSet[]): ApiSet {
  const score = (s: ApiSet) => [s.weight_kg ?? 0, s.reps ?? 0, s.distance_meters ?? 0, s.duration_seconds ?? 0];
  return sets.reduce((a, b) => {
    const x = score(a);
    const y = score(b);
    const i = x.findIndex((v, k) => v !== y[k]);
    return i >= 0 && y[i] > x[i] ? b : a;
  });
}
