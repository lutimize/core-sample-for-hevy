type Child = Node | string | null | false | undefined;

/** Small element builder. Text always goes in as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | null> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null) continue;
    el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

export function icon(svg: string): HTMLSpanElement {
  const s = h('span', { class: 'icon', 'aria-hidden': 'true' });
  s.innerHTML = svg; // bundled Phosphor files only
  return s;
}

export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const dpr = (): number => Math.min(window.devicePixelRatio || 1, 2);
