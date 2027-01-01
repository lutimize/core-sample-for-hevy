import { fmtDay } from '../lib/dates.ts';
import { GROUP_LABEL, GROUPS } from '../lib/groups.ts';
import type { Layer } from '../lib/layers.ts';
import type { Band } from '../lib/types.ts';
import { paintStick } from '../rock.ts';
import type { Prefs, View } from '../state.ts';
import { dpr, h, plural } from './dom.ts';

const one = (n: number) => n.toFixed(n < 10 ? 1 : 0);

/** The two or three muscle groups whose weekly sets moved most, if they moved by two sets or more. */
export function topChanges(l: Layer): string[] {
  if (!l.change) return [];
  return GROUPS.map((g) => ({ g, d: l.change![g] }))
    .filter((c) => Math.abs(c.d) >= 2)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    .slice(0, 3)
    .map((c) => `${GROUP_LABEL[c.g]} ${c.d > 0 ? 'up' : 'down'} ${one(Math.abs(c.d))}`);
}

export function renderLayers(host: HTMLElement, view: View, prefs: Prefs, show: (l: Layer) => void): void {
  const widest = Math.max(...view.layers.map((l) => l.setsPerWeek), 1);
  const items = [...view.layers].reverse().map((l) => {
    const bar = h('div', { class: 'week' });
    const changes = topChanges(l);
    const text = l.isBreak
      ? h('p', {}, l.setsPerWeek === 0 ? 'Nothing logged.' : `A light stretch: ${one(l.setsPerWeek)} sets a week.`)
      : h(
          'p',
          {},
          `${one(l.setsPerWeek)} sets a week over ${one(l.sessionsPerWeek)} sessions. `,
          l.change ? (changes.length ? 'Weekly sets against the block before: ' : 'Close to the block before.') : 'The bottom of your core.',
          l.change && changes.length > 0 && h('strong', {}, `${changes.join(', ')}.`),
        );
    const li = h(
      'li',
      { class: l.isBreak ? 'layer break' : 'layer' },
      h('div', { class: 'layer-when' }, h('strong', {}, plural(l.weeks, 'week')), h('span', {}, `${fmtDay(l.start)} to ${fmtDay(l.end)}`)),
      bar,
      h('div', { class: 'layer-text' }, text, l.bests.length > 0 && h('p', { class: 'laid' }, `Bests still standing from here: ${l.bests.map((b) => b.title).join(', ')}.`)),
    );
    if (!l.isBreak) {
      const b = h('button', { class: 'text-button', type: 'button' }, 'Show in tray');
      b.addEventListener('click', () => show(l));
      li.lastElementChild!.append(b);
    }
    return { li, bar, l };
  });
  host.replaceChildren(...items.map((i) => i.li));
  for (const { bar, l } of items) {
    if (l.setsPerWeek === 0) continue;
    const width = bar.clientWidth;
    let from = 0;
    const bands: Band[] = GROUPS.filter((g) => l.mix[g] > 0.05).map((g) => {
      const b = { exerciseId: 'chip', title: g, group: g, sets: l.mix[g], raw: [], from, session: 0 };
      from += l.mix[g];
      return b;
    });
    const c = h('canvas', { role: 'img', 'aria-label': bands.map((b) => `${GROUP_LABEL[b.group]} ${one(b.sets)}`).join(', ') + ' sets a week' });
    paintStick(c, bands, width / widest, 40, { light: prefs.light, dpr: dpr() });
    const key = h('div', { class: 'week-key', 'aria-hidden': 'true' });
    for (const b of bands) {
      const label = `${GROUP_LABEL[b.group]} ${one(b.sets)}`;
      // Only where the words fit under their own segment.
      if ((b.sets * width) / widest < label.length * 6.1) continue;
      const s = h('span', {}, label);
      s.style.left = `${(b.from * width) / widest}px`;
      key.append(s);
    }
    bar.append(c, key);
  }
}
