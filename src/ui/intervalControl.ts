// Makes the two interval handles on the graph draggable (finger or mouse).
// Tapping elsewhere on the graph moves the nearest handle there.
// Updates the drawing directly (no full page redraw) so dragging stays smooth.

import { GRAPH, dOf, xOf } from './paceGraph';

export interface Selection {
  from: number; // metres
  to: number; // metres
}

const MIN_GAP = 50; // metres: the stretch can't get shorter than this

export function attachInterval(svg: SVGSVGElement, start: Selection, onChange: (sel: Selection) => void): void {
  const total = Number(svg.dataset.total);
  const sel = { ...start };
  const rect = svg.querySelector<SVGRectElement>('.g-sel')!;
  const handles = {
    from: svg.querySelector<SVGGElement>('[data-handle="from"]')!,
    to: svg.querySelector<SVGGElement>('[data-handle="to"]')!,
  };
  let dragging: keyof Selection | null = null;

  /** Converts a screen position to a distance along the run. */
  const distanceAt = (e: PointerEvent | MouseEvent) => {
    const box = svg.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * GRAPH.width;
    return dOf(x, total);
  };

  const draw = () => {
    const a = xOf(sel.from, total);
    const b = xOf(sel.to, total);
    rect.setAttribute('x', String(a));
    rect.setAttribute('width', String(b - a));
    handles.from.setAttribute('transform', `translate(${a} 0)`);
    handles.to.setAttribute('transform', `translate(${b} 0)`);
    onChange({ ...sel });
  };

  const move = (which: keyof Selection, d: number) => {
    if (which === 'from') sel.from = Math.min(d, sel.to - MIN_GAP);
    else sel.to = Math.max(d, sel.from + MIN_GAP);
    sel.from = Math.max(0, sel.from);
    sel.to = Math.min(total, sel.to);
    draw();
  };

  for (const which of ['from', 'to'] as const) {
    handles[which].addEventListener('pointerdown', (e) => {
      dragging = which;
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
  }
  svg.addEventListener('pointermove', (e) => {
    if (dragging) move(dragging, distanceAt(e));
  });
  const stop = () => (dragging = null);
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);
  svg.addEventListener('click', (e) => {
    if ((e.target as Element).closest('.g-handle')) return;
    const d = distanceAt(e);
    move(Math.abs(d - sel.from) < Math.abs(d - sel.to) ? 'from' : 'to', d);
  });
}
