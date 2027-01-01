import { fmtLong } from '../lib/dates.ts';
import { GROUP_LABEL } from '../lib/groups.ts';
import { inSeam } from '../lib/seams.ts';
import { describeSet, topSet, weight } from '../lib/units.ts';
import { paintChip, paintStick } from '../rock.ts';
import type { Prefs, View } from '../state.ts';
import { dpr, h, plural } from './dom.ts';

/** The session under the cursor, cut out and enlarged. */
export function renderInspector(host: HTMLElement, view: View, prefs: Prefs): void {
  const s = view.core.sessions[prefs.selected];
  if (!s) return host.replaceChildren();
  const loupe = h('canvas', { class: 'loupe', 'aria-hidden': 'true' });
  const width = host.clientWidth - 2 * parseFloat(getComputedStyle(host).paddingLeft);
  const fade = prefs.seam ? (b: (typeof s.bands)[number]) => !inSeam(b, prefs.seam!) : undefined;
  paintStick(loupe, s.bands, width / s.sets, 68, { light: prefs.light, dpr: dpr(), fade });

  const list = h('ol', { class: 'cuttings' });
  for (const b of s.bands) {
    const chip = h('canvas', { class: 'chip', role: 'img', 'aria-label': GROUP_LABEL[b.group] });
    paintChip(chip, b.group, 16, 30, prefs.light, dpr());
    const best = view.bests.find((x) => x.session === s.index && x.exerciseId === b.exerciseId);
    list.append(
      h('li', { class: fade?.(b) ? 'faded' : '' }, chip, h('div', {}, h('strong', {}, b.title), h('span', {}, `${plural(b.sets, 'set')}, top ${describeSet(topSet(b.raw), prefs.unit)}`), best && h('span', { class: 'best' }, `Still your best: ${weight(best.kg, prefs.unit)} x ${best.reps}`))),
    );
  }
  host.replaceChildren(
    h('p', { class: 'when' }, fmtLong(s.start)),
    h('h2', {}, s.title),
    h('p', { class: 'facts' }, `${plural(s.sets, 'working set')}${s.minutes ? ` in ${s.minutes} min` : ''}`),
    loupe,
    list,
  );
  // Read by the small-screen layout, which lets only the top of the panel peek in.
  host.style.setProperty('--full', `${host.offsetHeight}px`);
}
