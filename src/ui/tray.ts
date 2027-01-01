import { fmtLong } from '../lib/dates.ts';
import { trayScale, type Row } from '../lib/model.ts';
import { inSeam } from '../lib/seams.ts';
import type { Session } from '../lib/types.ts';
import { drawFossil, paintStick } from '../rock.ts';
import type { Prefs, View } from '../state.ts';
import { dpr, h, plural } from './dom.ts';

export const SPACER = 30;

interface Placed {
  row: Row;
  el: HTMLElement;
  cursor: HTMLElement;
  /** Left edge and width of every session, in CSS pixels. */
  x: Map<number, [number, number]>;
}

/** Where each session of a row sits, with room for the spacer blocks. */
export function placeRow(row: Row, scale: number): { x: Map<number, [number, number]>; spacers: { x: number; days: number }[]; runs: { x: number; sessions: Session[] }[] } {
  const x = new Map<number, [number, number]>();
  const spacers: { x: number; days: number }[] = [];
  const runs: { x: number; sessions: Session[] }[] = [];
  let at = 0;
  for (const s of row.sessions) {
    const gap = row.spacers.find((g) => g.before === s.index);
    if (gap) {
      spacers.push({ x: at, days: gap.days });
      at += SPACER;
    }
    if (gap || runs.length === 0) runs.push({ x: at, sessions: [] });
    runs.at(-1)!.sessions.push(s);
    x.set(s.index, [at, s.sets * scale]);
    at += s.sets * scale;
  }
  return { x, spacers, runs };
}

export class Tray {
  private placed: Placed[] = [];
  private host: HTMLElement;
  private onSelect: (index: number, pinned: boolean) => void;

  constructor(host: HTMLElement, onSelect: (index: number, pinned: boolean) => void) {
    this.host = host;
    this.onSelect = onSelect;
    host.addEventListener('keydown', (e) => this.key(e));
  }

  private view!: View;
  private prefs!: Prefs;

  render(view: View, prefs: Prefs, drill: boolean): void {
    this.view = view;
    this.prefs = prefs;
    const probe = h('div', { class: 'row' }, h('div', { class: 'row-label' }, 'Q'), h('div', { class: 'bed' }));
    this.host.replaceChildren(probe);
    const bed = probe.lastElementChild as HTMLElement;
    const width = bed.clientWidth;
    const height = bed.clientHeight;
    const scale = trayScale(view.rows, width - 6, SPACER);
    this.host.classList.toggle('drill', drill);

    this.placed = view.rows.map((row, i) => {
      const { x, spacers, runs } = placeRow(row, scale);
      const cursor = h('div', { class: 'cursor', hidden: true });
      const bedEl = h('div', { class: 'bed' });
      for (const run of runs) {
        const c = h('canvas', { class: 'stick', 'aria-hidden': 'true' });
        paintStick(c, run.sessions.flatMap((s) => s.bands), scale, height, { light: prefs.light, dpr: dpr(), fade: prefs.seam ? (b) => !inSeam(b, prefs.seam!) : undefined });
        c.style.left = `${run.x}px`;
        bedEl.append(c);
      }
      for (const s of spacers) {
        const el = h('div', { class: 'spacer', title: `${plural(s.days, 'day')} with nothing logged` }, h('b', {}, String(s.days)), 'days');
        el.style.left = `${s.x}px`;
        bedEl.append(el);
      }
      if (row.sessions.length === 0) bedEl.append(h('p', { class: 'void' }, 'Nothing logged'));
      bedEl.append(this.fossils(row, x, width, height), cursor);

      const ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' });
      let last = -40;
      for (const m of row.months) {
        const left = x.get(m.session)![0];
        if (left - last < 26) continue;
        const t = h('span', {}, m.name);
        t.style.left = `${left}px`;
        ticks.append(t);
        last = left;
      }
      const el = h('div', { class: 'row' }, h('div', { class: 'row-label' }, h('strong', {}, row.label), h('span', {}, row.sub.split(' ')[0]), h('em', {}, plural(row.sets, 'set'))), bedEl, ticks);
      el.style.setProperty('--i', String(i));
      const pick = (e: PointerEvent, pinned: boolean) => {
        const px = e.clientX - bedEl.getBoundingClientRect().left;
        const hit = [...x].find(([, [l, w]]) => px >= l && px < l + w);
        if (hit) this.onSelect(hit[0], pinned);
      };
      bedEl.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && pick(e, false));
      bedEl.addEventListener('click', (e) => pick(e as PointerEvent, true));
      return { row, el, cursor, x };
    });
    this.host.replaceChildren(...this.placed.map((p) => p.el));
    this.mark(prefs.selected);
  }

  private fossils(row: Row, x: Placed['x'], width: number, height: number): HTMLCanvasElement {
    const c = h('canvas', { class: 'fossils', 'aria-hidden': 'true' });
    const d = dpr();
    c.width = width * d;
    c.height = height * d;
    c.style.width = `${width}px`;
    c.style.height = `${height}px`;
    const ctx = c.getContext('2d')!;
    ctx.scale(d, d);
    for (const b of this.view.bests) {
      const at = x.get(b.session);
      if (!at) continue;
      const s = row.sessions.find((r) => r.index === b.session)!;
      const band = s.bands.find((q) => q.exerciseId === b.exerciseId)!;
      if (this.prefs.seam && !inSeam(band, this.prefs.seam)) continue;
      const px = at[0] + ((band.from - s.from + band.sets / 2) / s.sets) * at[1];
      // Alternate lanes keep fossils from the same week apart.
      const lane = this.view.bests.indexOf(b) % 2 ? 0.32 : 0.68;
      drawFossil(ctx, Math.min(Math.max(px, 9), width - 9), height * lane, Math.min(8, height * 0.2), this.prefs.light);
    }
    return c;
  }

  mark(index: number): void {
    for (const p of this.placed) {
      const at = p.x.get(index);
      p.cursor.hidden = !at;
      if (at) {
        p.cursor.style.left = `${at[0]}px`;
        p.cursor.style.width = `${Math.max(at[1], 4)}px`;
      }
    }
    const s = this.view.core.sessions[index];
    if (s) {
      this.host.setAttribute('aria-valuenow', String(index + 1));
      this.host.setAttribute('aria-valuemax', String(this.view.core.sessions.length));
      this.host.setAttribute('aria-valuetext', `${fmtLong(s.start)}, ${s.title}, ${plural(s.sets, 'set')}`);
    }
  }

  private key(e: KeyboardEvent): void {
    const n = this.view.core.sessions.length;
    if (!n) return;
    const i = this.prefs.selected;
    const rowJump = (dir: number): number => {
      const r = this.placed.findIndex((p) => p.x.has(i));
      const here = this.placed[r].x.get(i)!;
      const mid = here[0] + here[1] / 2;
      for (let k = r + dir; k >= 0 && k < this.placed.length; k += dir) {
        let best = -1;
        let far = Infinity;
        for (const [s, [l, w]] of this.placed[k].x) {
          const d = Math.abs(l + w / 2 - mid);
          if (d < far) [best, far] = [s, d];
        }
        if (best >= 0) return best;
      }
      return i;
    };
    const to: Record<string, () => number> = {
      ArrowRight: () => Math.min(n - 1, i + 1),
      ArrowLeft: () => Math.max(0, i - 1),
      ArrowDown: () => rowJump(1),
      ArrowUp: () => rowJump(-1),
      Home: () => 0,
      End: () => n - 1,
    };
    const go = to[e.key];
    if (!go) return;
    e.preventDefault();
    this.onSelect(go(), true);
  }
}
