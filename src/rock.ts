// Draws the core. Each muscle group is a rock with its own colour and its own grain, so the bands
// stay apart without relying on colour alone.
import { GROUPS } from './lib/groups.ts';
import type { Band, Group } from './lib/types.ts';

export type Light = 'day' | 'uv';
type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;

/** Checked with a colour-vision simulator: every pair stays apart (OKLab delta E of 12 or more). */
export const PIGMENT: Record<Light, Record<Group, string>> = {
  day: { chest: '#a13205', back: '#123572', shoulders: '#d8af3e', arms: '#d788c1', legs: '#489268', core: '#9addf5', other: '#8b918f' },
  uv: { chest: '#d24b0d', back: '#676fe8', shoulders: '#fdde3c', arms: '#eb87d6', legs: '#4bc468', core: '#8defff', other: '#7d7894' },
};
const FADED: Record<Light, RGB> = { day: [198, 204, 202], uv: [44, 40, 60] };
const SEAM: Record<Light, RGB> = { day: [32, 38, 37], uv: [10, 8, 18] };

const hash = (x: number, y: number): number => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (x: number, y: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * u;
  const b = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * u;
  return a + (b - a) * v;
};
const textHash = (s: string): number => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** Grain of each rock: a brightness multiplier at a point given in CSS pixels. */
const GRAIN: Record<Group, (x: number, y: number) => number> = {
  // Short dashes, like shale.
  chest: (x, y) => (Math.floor(y) % 5 === 0 && smooth(x * 0.22, Math.floor(y) * 7) > 0.42 ? 0.68 : 1),
  // Pale flecks in a dark, tight stone.
  back: (x, y) => (hash(Math.floor(x / 1.5), Math.floor(y / 1.5)) > 0.94 ? 1.75 : 1),
  // Sand: dots on a staggered grid.
  shoulders: (x, y) => {
    const r = Math.floor(y / 4);
    const dx = ((x + (r % 2) * 2.5) % 5) - 2.5;
    const dy = (y % 4) - 2;
    return dx * dx + dy * dy < 1.1 ? 0.62 : 1;
  },
  // Slanted cleavage lines.
  arms: (x, y) => ((x + y) % 6 < 1.2 ? 0.74 : 1),
  // Large soft patches.
  legs: (x, y) => 0.78 + 0.44 * smooth(x * 0.16, y * 0.16),
  // Fine even laminae.
  core: (_x, y) => (y % 3 < 1 ? 0.8 : 1.02),
  other: () => 1,
};

export interface StickOptions {
  light: Light;
  dpr: number;
  /** Bands for which this returns true are faded to bare rock. */
  fade?: (b: Band) => boolean;
}

/** Paints a run of bands into `canvas` at `perSet` CSS pixels for each working set. */
export function paintStick(canvas: HTMLCanvasElement, bands: Band[], perSet: number, height: number, o: StickOptions): void {
  const sets = bands.reduce((a, b) => a + b.sets, 0);
  const cssW = sets * perSet;
  const W = Math.max(1, Math.round(cssW * o.dpr));
  const H = Math.round(height * o.dpr);
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${height}px`;
  if (sets === 0) return;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const out = new Uint32Array(img.data.buffer);

  // One lookup per device pixel along the core: which band, and is this its edge.
  const at = new Int32Array(W);
  const edge = new Uint8Array(W);
  let x0 = 0;
  let depth = 0;
  bands.forEach((b, i) => {
    depth += b.sets;
    const x1 = Math.min(W, Math.round(depth * perSet * o.dpr));
    at.fill(i, x0, x1);
    if (i > 0 && x0 < W) edge[x0] = bands[i - 1].session !== b.session ? 2 : 1;
    x0 = x1;
  });
  const colors = bands.map((b) => {
    if (o.fade?.(b)) return FADED[o.light];
    const c = rgb(PIGMENT[o.light][b.group]);
    // Two exercises for the same muscle sit side by side often: nudge each one's brightness.
    const k = 0.9 + 0.2 * textHash(b.exerciseId);
    return c.map((v) => v * k) as RGB;
  });
  const faded = bands.map((b) => o.fade?.(b) ?? false);
  const seam = SEAM[o.light];
  const wideEdges = perSet >= 0.9;
  const seed = bands[0].from;

  for (let y = 0; y < H; y++) {
    const cy = y / o.dpr;
    const v = (2 * (y + 0.5)) / H - 1;
    // Flat beds look like shallow arcs on a round core.
    const arc = (1 - v * v) * height * 0.09;
    const bend = arc - height * 0.05 + (smooth(3.1, cy * 0.16 + seed) - 0.5) * 2.2;
    const round = Math.sqrt(1 - v * v * 0.96);
    const shine = Math.exp(-((v + 0.42) ** 2) / 0.035);
    for (let x = 0; x < W; x++) {
      const cx = x / o.dpr;
      const rough = perSet > 0.7 ? (smooth(cx * 0.3, cy * 0.42) - 0.5) * 1.5 : 0;
      let ix = Math.round(x - (bend + rough) * o.dpr);
      // Broken ends: the arc leaves a chipped edge instead of a ruled line.
      if (ix < 0 || ix >= W) continue;
      const i = at[ix];
      const c = colors[i];
      let k = faded[i] ? 0.97 + 0.06 * hash(x, y) : GRAIN[bands[i].group](cx, cy) * (0.92 + 0.16 * hash(x, y));
      k *= o.light === 'day' ? 0.42 + 0.68 * round : 0.5 + 0.56 * round;
      const lift = o.light === 'day' ? shine * 34 : shine * 14;
      let r = c[0] * k + lift;
      let g = c[1] * k + lift;
      let b = c[2] * k + lift;
      const e = edge[ix];
      const m = e === 2 ? 0.75 : e === 1 && wideEdges ? 0.4 : 0;
      if (m > 0) {
        r += (seam[0] - r) * m;
        g += (seam[1] - g) * m;
        b += (seam[2] - b) * m;
      }
      const cl = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n | 0);
      out[y * W + x] = (255 << 24) | (cl(b) << 16) | (cl(g) << 8) | cl(r);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** A flat chip of one rock, for legends and lists. */
export function paintChip(canvas: HTMLCanvasElement, group: Group, w: number, h: number, light: Light, dpr: number): void {
  const band = (sets: number): Band => ({ exerciseId: 'chip', title: '', group, sets, raw: [], from: 0, session: 0 });
  paintStick(canvas, [band(1)], w, h, { light, dpr });
}

/** Ammonite marking a best that still stands. */
export function drawFossil(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, light: Light): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = light === 'day' ? '#f3f6f5' : '#14111f';
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.17);
  ctx.strokeStyle = light === 'day' ? '#17201e' : '#f4f1ff';
  ctx.stroke();
  ctx.beginPath();
  const turns = 2.35;
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const a = t * turns * Math.PI * 2 - 0.4;
    const q = r * 0.1 * Math.pow(8.2, t);
    if (t === 0) ctx.moveTo(Math.cos(a) * q, Math.sin(a) * q);
    else ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  ctx.stroke();
  ctx.restore();
}

export const isGroup = (s: string): s is Group => (GROUPS as readonly string[]).includes(s);
