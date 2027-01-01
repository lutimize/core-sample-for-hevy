import type { Layer } from './lib/layers.ts';
import type { Best } from './lib/records.ts';
import type { Range, Seam } from './lib/seams.ts';
import type { Core } from './lib/types.ts';
import type { Unit } from './lib/units.ts';
import type { Row } from './lib/model.ts';
import type { Light } from './rock.ts';

export interface View {
  core: Core;
  rows: Row[];
  bests: Best[];
  layers: Layer[];
  ranges: Range[];
  now: Date;
  demo: boolean;
  username: string | null;
}
export interface Prefs {
  unit: Unit;
  light: Light;
  seam: Seam | null;
  selected: number;
}
