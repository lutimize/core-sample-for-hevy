import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import downloadIcon from '@phosphor-icons/core/regular/download-simple.svg?raw';
import lampIcon from '@phosphor-icons/core/regular/flashlight.svg?raw';
import sunIcon from '@phosphor-icons/core/regular/sun.svg?raw';
import { DEMO_NOW, demoTemplates, demoWorkouts } from './lib/demo.ts';
import { fmtDay } from './lib/dates.ts';
import { GROUP_LABEL, GROUPS } from './lib/groups.ts';
import { createRoutine, fetchHistory, HevyError } from './lib/hevy.ts';
import { buildLayers } from './lib/layers.ts';
import { buildCore, buildRows } from './lib/model.ts';
import { standingBests } from './lib/records.ts';
import { comebackRoutine } from './lib/routine.ts';
import { exerciseRanges, inSeam, seamStats, type Seam } from './lib/seams.ts';
import * as session from './lib/session.ts';
import type { ApiTemplate, ApiWorkout } from './lib/types.ts';
import { describeSet } from './lib/units.ts';
import { savePoster } from './poster.ts';
import { paintChip } from './rock.ts';
import type { Prefs, View } from './state.ts';
import { $, dpr, h, icon, plural } from './ui/dom.ts';
import { renderInspector } from './ui/inspector.ts';
import { renderLayers } from './ui/layers.ts';
import { renderRanges } from './ui/ranges.ts';
import { Tray } from './ui/tray.ts';

const savedLight = localStorage.getItem('light');
const savedUnit = localStorage.getItem('unit');
const prefs: Prefs = {
  unit: savedUnit === 'kg' || savedUnit === 'lb' ? savedUnit : /-(US|LR|MM)$/.test(navigator.language) ? 'lb' : 'kg',
  light: savedLight === 'day' || savedLight === 'uv' ? savedLight : matchMedia('(prefers-color-scheme: dark)').matches ? 'uv' : 'day',
  seam: null,
  selected: 0,
};
document.documentElement.dataset.light = prefs.light;

let view: View;
const chosen = new Set<string>();
const tray = new Tray($('tray'), select);

function makeView(workouts: ApiWorkout[], templates: ApiTemplate[], now: Date, demo: boolean, username: string | null): View {
  const core = buildCore(workouts, templates);
  const bests = standingBests(core);
  return { core, rows: buildRows(core), bests, layers: buildLayers(core, bests), ranges: exerciseRanges(core, now), now, demo, username };
}

function notice(text: string | null, kind: 'info' | 'error' = 'info'): void {
  const el = $('notice');
  el.hidden = text === null;
  el.dataset.kind = kind;
  el.textContent = text;
}

function select(index: number, pinned: boolean): void {
  if (index === prefs.selected && !pinned) return;
  prefs.selected = index;
  tray.mark(index);
  renderInspector($('inspector'), view, prefs);
}

function followSeam(seam: Seam | null): void {
  prefs.seam = seam;
  // Move to the latest session that holds the seam, so the enlarged cut is never empty.
  const holds = (i: number) => !seam || view.core.sessions[i].bands.some((b) => inSeam(b, seam));
  if (!holds(prefs.selected)) prefs.selected = view.core.sessions.findLastIndex((s) => holds(s.index));
  renderChips();
  renderSeam();
  tray.render(view, prefs, false);
  renderInspector($('inspector'), view, prefs);
}

function renderChips(): void {
  const present = GROUPS.filter((g) => view.core.sessions.some((s) => s.bands.some((b) => b.group === g)));
  $('chips').replaceChildren(
    ...present.map((g) => {
      const on = prefs.seam?.kind === 'group' && prefs.seam.group === g;
      const c = h('canvas', { 'aria-hidden': 'true' });
      paintChip(c, g, 22, 22, prefs.light, dpr());
      const b = h('button', { type: 'button', class: 'chip-button', 'aria-pressed': String(on) }, c, GROUP_LABEL[g]);
      b.addEventListener('click', () => followSeam(on ? null : { kind: 'group', group: g }));
      return b;
    }),
  );
}

function renderSeam(): void {
  const el = $('seam');
  const seam = prefs.seam;
  if (!seam) {
    const bests = view.bests.length ? ` Spirals mark ${plural(view.bests.length, 'best')} you have not beaten yet.` : '';
    el.replaceChildren(`Pick a muscle to follow it through the core.${bests}`);
    return;
  }
  const s = seamStats(view.core, seam, view.now)!;
  const name = seam.kind === 'group' ? GROUP_LABEL[seam.group] : seam.title;
  const gap = s.gap && s.gap.days > 7 ? ` Longest gap: ${s.gap.days} days, ${fmtDay(s.gap.from)} to ${s.gap.open ? 'today' : fmtDay(s.gap.to)}.` : '';
  const clear = h('button', { type: 'button', class: 'text-button' }, 'Show all');
  clear.addEventListener('click', () => followSeam(null));
  el.replaceChildren(h('strong', {}, `${name}: ${(s.share * 100).toFixed(s.share < 0.1 ? 1 : 0)}% of your sets.`), `${gap} Last four weeks: ${s.recent.toFixed(1)} sets a week, against ${s.typical.toFixed(1)} since it first appeared. `, clear);
}

function renderComeback(): void {
  const host = $('comeback');
  const picked = view.ranges.filter((r) => chosen.has(r.id));
  host.hidden = picked.length === 0;
  if (picked.length === 0) return;
  const status = h('p', { role: 'status', class: 'comeback-status' });
  const save = h('button', { type: 'button', class: 'solid' }, view.demo ? 'Connect Hevy' : 'Create routine in Hevy');
  save.addEventListener('click', async () => {
    if (view.demo) return void openAsk();
    save.disabled = true;
    status.textContent = 'Saving to Hevy...';
    try {
      await createRoutine(session.token, comebackRoutine(picked));
      status.textContent = 'Saved. Look for "Comeback (Core Sample)" in your Hevy routines.';
    } catch (e) {
      status.textContent = e instanceof HevyError ? e.message : 'Something went wrong. Nothing was saved.';
      save.disabled = false;
    }
  });
  const parts = [
    h('h3', {}, 'Comeback routine'),
    h('ul', {}, ...picked.map((r) => h('li', {}, h('strong', {}, r.title), h('span', {}, r.lastSets.map((s) => describeSet(s, prefs.unit)).join(', ')), h('em', {}, `Logged ${fmtDay(r.last)}`)))),
    h('p', {}, 'These are the exact sets from the last time you logged each one. Adjust them in Hevy before you train.'),
    ...(view.demo ? [h('p', {}, 'This is sample data. Connect your own account to save a routine.')] : []),
    save,
    status,
  ];
  host.replaceChildren(...parts);
}

function renderAll(drill: boolean): void {
  const { core } = view;
  document.body.dataset.state = core.sessions.length ? 'ready' : 'empty';
  if (core.sessions.length === 0) {
    $('title').textContent = 'No core to show yet';
    $('lede').textContent = 'Hevy has no workouts with working sets on this account. Log one, then reload this page.';
    return;
  }
  $('title').textContent = `${plural(core.weeks, 'week')} of lifting, laid end to end`;
  renderChips();
  renderSeam();
  tray.render(view, prefs, drill);
  renderInspector($('inspector'), view, prefs);
  renderBelow();
}

function renderBelow(): void {
  renderLayers($('layers'), view, prefs, (l) => {
    const first = view.core.sessions.find((s) => s.week >= l.fromWeek)!;
    prefs.seam = null;
    followSeam(null);
    select(first.index, true);
    toTray();
  });
  renderRanges($('ranges'), view, prefs, chosen, renderComeback, (r) => {
    followSeam({ kind: 'exercise', id: r.id, title: r.title });
    toTray();
  });
  renderComeback();
}

function toTray(): void {
  $('title').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('tray').focus({ preventScroll: true });
}

function show(v: View): void {
  view = v;
  chosen.clear();
  prefs.seam = null;
  prefs.selected = v.bests.length ? Math.max(...v.bests.map((b) => b.session)) : v.core.sessions.length - 1;
  renderAll(true);
}

// Connection
const ready = session.canConnect();
async function openAsk(): Promise<void> {
  if (await ready) return $<HTMLDialogElement>('ask').showModal();
  notice('This copy of Core Sample has no Hevy credentials, so only the sample is available.', 'error');
  scrollTo({ top: 0 });
}
$('ask-close').addEventListener('click', () => $<HTMLDialogElement>('ask').close());

function header(username: string | null, connected: boolean): void {
  $('who').textContent = connected && username ? username : '';
  const b = $('connect');
  b.textContent = connected ? 'Disconnect' : 'Connect Hevy';
  b.className = connected ? 'quiet' : 'solid';
  b.onclick = connected
    ? async () => {
        await session.disconnect();
        location.assign('/');
      }
    : openAsk;
}

function showDemo(): void {
  show(makeView(demoWorkouts(), demoTemplates, DEMO_NOW, true, null));
  header(null, false);
}

async function showMine(username: string | null): Promise<void> {
  header(username, true);
  document.body.dataset.state = 'loading';
  $('title').textContent = 'Pulling your core';
  $('lede').textContent = 'Reading your workouts from Hevy, straight into this tab.';
  const { workouts, templates } = await fetchHistory(session.token, (done, total) => {
    $('lede').textContent = `Reading your workouts from Hevy: page ${done} of ${total}.`;
  });
  $('lede').textContent = 'Each band is one exercise. The wider the band, the more working sets you logged.';
  show(makeView(workouts, templates, new Date(), false, username));
  if (view.core.unmapped.length) notice(`${plural(view.core.unmapped.length, 'exercise')} could not be matched to a muscle and ${view.core.unmapped.length === 1 ? 'is' : 'are'} shown as Other.`);
}

async function start(): Promise<void> {
  const why = new URLSearchParams(location.search).get('connect');
  if (location.search) history.replaceState(null, '', location.pathname);
  // Paint the sample first so the page is never blank while the sign-in is checked.
  await document.fonts.ready;
  showDemo();
  notice('Sample data from a made-up lifter. Connect Hevy to see your own core.');
  if (why === 'declined') notice('You declined the connection in Hevy. The sample is still here to explore.');
  if (why === 'expired' || why === 'failed') notice('The connection did not complete. Press Connect Hevy to try again.', 'error');

  if (!(await ready)) return;
  try {
    const me = await session.restore();
    if (!me) return;
    notice(null);
    await showMine(me.username);
  } catch (e) {
    const lost = e instanceof HevyError && e.code === 'signed-out';
    showDemo();
    if (!lost) header(null, true);
    notice(`${e instanceof HevyError ? e.message : 'Your history could not be read.'} Showing sample data for now.`, 'error');
    if (!(e instanceof HevyError)) console.error(e);
  }
}

// Controls
function setLight(): void {
  document.documentElement.dataset.light = prefs.light;
  const b = $('light');
  b.replaceChildren(icon(prefs.light === 'day' ? lampIcon : sunIcon));
  const label = prefs.light === 'day' ? 'Switch to ultraviolet light' : 'Switch to daylight';
  b.setAttribute('aria-label', label);
  b.title = label;
}
setLight();
$('light').addEventListener('click', () => {
  prefs.light = prefs.light === 'day' ? 'uv' : 'day';
  localStorage.setItem('light', prefs.light);
  setLight();
  renderAll(false);
});
$('unit').textContent = prefs.unit;
$('unit').addEventListener('click', () => {
  prefs.unit = prefs.unit === 'kg' ? 'lb' : 'kg';
  localStorage.setItem('unit', prefs.unit);
  $('unit').textContent = prefs.unit;
  renderInspector($('inspector'), view, prefs);
  renderComeback();
});
$('poster').prepend(icon(downloadIcon));
$('poster').addEventListener('click', () => savePoster(view, prefs));

let width = innerWidth;
let timer: ReturnType<typeof setTimeout> | undefined;
addEventListener('resize', () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (innerWidth === width || !view?.core.sessions.length) return;
    width = innerWidth;
    renderAll(false);
  }, 150);
});

void start();
