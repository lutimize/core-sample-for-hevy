import { fmtDay } from './lib/dates.ts';
import { GROUP_LABEL, GROUPS } from './lib/groups.ts';
import { trayScale } from './lib/model.ts';
import { drawFossil, paintChip, paintStick } from './rock.ts';
import type { Prefs, View } from './state.ts';
import { plural } from './ui/dom.ts';
import { placeRow, SPACER } from './ui/tray.ts';

/** The whole tray as one picture, drawn in the browser. Nothing is uploaded. */
export async function savePoster(view: View, prefs: Prefs): Promise<void> {
  const W = 1200;
  const M = 72;
  const LABEL = 120;
  const ROW = 78;
  const STICK = 54;
  const top = 216;
  const H = top + view.rows.length * ROW + 150;
  const D = 2;
  const day = prefs.light === 'day';
  const [ground, bed, ink, soft] = day ? ['#e6eaea', '#cdd4d3', '#17201e', '#4d5856'] : ['#14111f', '#1d192c', '#f4f1ff', '#b3acc9'];
  const canvas = document.createElement('canvas');
  canvas.width = W * D;
  canvas.height = H * D;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(D, D);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, W, H);
  const text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    ctx.font = `${font} "Archivo Variable", sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  };
  const { core } = view;
  text(`${plural(core.weeks, 'week')} of lifting, laid end to end`, M, 122, '700 54px', ink);
  text(`${plural(core.sessions.length, 'session')}, ${plural(core.totalSets, 'working set')}, ${fmtDay(core.sessions[0].start)} to ${fmtDay(core.sessions.at(-1)!.start)}`, M, 166, '400 24px', soft);

  const width = W - 2 * M - LABEL;
  const scale = trayScale(view.rows, width, SPACER);
  view.rows.forEach((row, i) => {
    const y = top + i * ROW;
    text(`${row.label} ${row.sub.split(' ')[0]}`, M, y + 26, '700 20px', ink);
    text(plural(row.sets, 'set'), M, y + 48, '400 17px', soft);
    ctx.fillStyle = bed;
    ctx.fillRect(M + LABEL - 4, y - 4, width + 8, STICK + 8);
    const { x, spacers, runs } = placeRow(row, scale);
    for (const run of runs) {
      const c = document.createElement('canvas');
      const bands = run.sessions.flatMap((s) => s.bands);
      paintStick(c, bands, scale, STICK, { light: prefs.light, dpr: D });
      ctx.drawImage(c, M + LABEL + run.x, y, c.width / D, STICK);
    }
    for (const s of spacers) {
      text(String(s.days), M + LABEL + s.x + SPACER / 2, y + 27, '700 16px', ink, 'center');
      text('days', M + LABEL + s.x + SPACER / 2, y + 40, '500 11px', ink, 'center');
    }
    for (const b of view.bests) {
      const at = x.get(b.session);
      if (at) drawFossil(ctx, M + LABEL + at[0] + at[1] / 2, y + STICK * (view.bests.indexOf(b) % 2 ? 0.32 : 0.68), 9, prefs.light);
    }
  });
  let x = M;
  const y = H - 92;
  for (const g of GROUPS) {
    const chip = document.createElement('canvas');
    paintChip(chip, g, 26, 26, prefs.light, D);
    ctx.drawImage(chip, x, y - 20, 26, 26);
    text(GROUP_LABEL[g], x + 34, y, '500 19px', ink);
    x += 62 + ctx.measureText(GROUP_LABEL[g]).width;
  }
  drawFossil(ctx, x + 12, y - 7, 10, prefs.light);
  text('Best still standing', x + 32, y, '500 19px', ink);
  text(view.demo ? 'Sample data from a fictional lifter. Made with Core Sample for Hevy.' : 'Made with Core Sample for Hevy.', M, H - 44, '400 18px', soft);

  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = view.demo ? 'core-sample-demo.png' : 'core-sample.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
