import { fmtMonth } from '../lib/dates.ts';
import { GROUP_LABEL } from '../lib/groups.ts';
import type { Range } from '../lib/seams.ts';
import { PIGMENT } from '../rock.ts';
import type { Prefs, View } from '../state.ts';
import { dpr, h, plural } from './dom.ts';

const LIMIT = 24;

/** The most-trained exercises, ordered by first appearance so the starts read as a staircase. */
export const pickRanges = (all: Range[]): Range[] =>
  [...all].sort((a, b) => b.sets - a.sets).slice(0, LIMIT).sort((a, b) => a.first.getTime() - b.first.getTime() || b.sets - a.sets);

export function renderRanges(host: HTMLElement, view: View, prefs: Prefs, chosen: Set<string>, onToggle: () => void, onFind: (r: Range) => void): void {
  const ranges = pickRanges(view.ranges);
  const peak = Math.max(1, ...ranges.flatMap((r) => r.weekly));
  const items = ranges.map((r) => {
    const find = h('button', { class: 'text-button name', type: 'button', title: 'Show in tray' }, r.title);
    find.addEventListener('click', () => onFind(r));
    const plot = h('canvas', { role: 'img', 'aria-label': `${GROUP_LABEL[r.group]}, ${fmtMonth(r.first)} to ${r.gone ? fmtMonth(r.last) : 'now'}` });
    let action: HTMLElement = h('span', { class: 'still' }, 'Still in');
    if (r.gone) {
      const box = h('input', { type: 'checkbox', 'aria-label': `Bring back ${r.title}` });
      box.checked = chosen.has(r.id);
      box.addEventListener('change', () => {
        if (box.checked) chosen.add(r.id);
        else chosen.delete(r.id);
        onToggle();
      });
      action = h('label', { class: 'back' }, box, 'Bring back');
    }
    const li = h('li', { class: r.gone ? 'range gone' : 'range' }, h('div', { class: 'range-name' }, find, h('span', {}, `${plural(r.sets, 'set')}${r.gone ? `, last in ${fmtMonth(r.last)}` : ''}`)), h('div', { class: 'range-plot' }, plot), action);
    return { li, plot, r };
  });
  host.replaceChildren(...items.map((i) => i.li));
  const ink = getComputedStyle(host).getPropertyValue('--rule').trim();
  for (const { plot, r } of items) {
    const box = plot.parentElement!;
    const w = box.clientWidth;
    const hgt = box.clientHeight;
    const d = dpr();
    plot.width = w * d;
    plot.height = hgt * d;
    plot.style.width = `${w}px`;
    plot.style.height = `${hgt}px`;
    const ctx = plot.getContext('2d')!;
    ctx.scale(d, d);
    const step = w / r.weekly.length;
    const first = r.weekly.findIndex((v) => v > 0);
    const last = r.weekly.findLastIndex((v) => v > 0);
    ctx.fillStyle = ink;
    ctx.fillRect(first * step, hgt / 2 - 0.5, (last - first + 1) * step, 1);
    ctx.fillStyle = PIGMENT[prefs.light][r.group];
    // Spindle: thickness of the line is that week's sets.
    r.weekly.forEach((v, i) => {
      if (v === 0) return;
      const t = Math.max(3, (v / peak) * hgt);
      ctx.fillRect(i * step, (hgt - t) / 2, Math.max(1.5, step - (step > 4 ? 1 : 0.4)), t);
    });
  }
}
