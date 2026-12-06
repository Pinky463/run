// Drag a planned run to another day in the calendar.
// - Phone: hold a planned day for a moment, then slide (a quick tap still
//   opens the plan, and swiping still scrolls the page).
// - Laptop: press and drag with the mouse.
// Only days from today on accept a drop. Built on plain pointer events, so it
// works the same on iPhone Safari and desktop browsers.

/** When the last drag ended (ms), so a drag isn't also taken as a swipe. */
export let lastDragEnd = 0;

const HOLD_MS = 350; // how long to hold before a touch becomes a drag
const SLOP = 8; // px a touch may move while holding before it counts as scrolling

export function enablePlanDrag(root: HTMLElement, today: () => string, onDrop: (planId: string, date: string) => void): void {
  let pending: { id: string; source: HTMLElement; x: number; y: number; pointer: number; timer?: number } | undefined;
  let drag: { id: string; source: HTMLElement; ghost: HTMLElement; target?: HTMLElement } | undefined;
  let swallowClick = false;

  const begin = () => {
    if (!pending) return;
    const { id, source, x, y } = pending;
    pending = undefined;
    const box = source.getBoundingClientRect();
    const ghost = source.cloneNode(true) as HTMLElement;
    ghost.className += ' drag-ghost';
    ghost.removeAttribute('data-date');
    ghost.style.width = `${box.width}px`;
    ghost.style.height = `${box.height}px`;
    document.body.append(ghost);
    source.classList.add('is-dragging');
    document.body.classList.add('is-drag-active');
    drag = { id, source, ghost };
    place(x, y);
  };

  const place = (x: number, y: number) => {
    if (!drag) return;
    drag.ghost.style.transform = `translate(${x - drag.ghost.offsetWidth / 2}px, ${y - drag.ghost.offsetHeight / 2 - 24}px) scale(1.25)`;
    // The ghost ignores the pointer (CSS), so this finds the day underneath.
    const day = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-date]');
    const ok = day && day !== drag.source && day.dataset.date! >= today() ? day : undefined;
    if (ok !== drag.target) {
      drag.target?.classList.remove('is-drop-target');
      ok?.classList.add('is-drop-target');
      drag.target = ok;
    }
  };

  const end = (drop: boolean) => {
    if (pending?.timer) clearTimeout(pending.timer);
    pending = undefined;
    if (!drag) return;
    const { id, source, ghost, target } = drag;
    drag = undefined;
    ghost.remove();
    source.classList.remove('is-dragging');
    target?.classList.remove('is-drop-target');
    document.body.classList.remove('is-drag-active');
    lastDragEnd = Date.now();
    swallowClick = true; // the release would otherwise also count as a tap
    setTimeout(() => (swallowClick = false), 400);
    if (drop && target) onDrop(id, target.dataset.date!);
  };

  root.addEventListener('pointerdown', (e) => {
    const source = (e.target as HTMLElement).closest<HTMLElement>('[data-drag-plan]');
    if (!source || e.button > 0) return;
    pending = { id: source.dataset.dragPlan!, source, x: e.clientX, y: e.clientY, pointer: e.pointerId };
    // Touch: wait for a hold. Mouse: start as soon as it moves (see pointermove).
    if (e.pointerType !== 'mouse') pending.timer = window.setTimeout(begin, HOLD_MS);
  });

  document.addEventListener('pointermove', (e) => {
    if (drag) return place(e.clientX, e.clientY);
    if (!pending || e.pointerId !== pending.pointer) return;
    const moved = Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > SLOP;
    if (!moved) return;
    if (e.pointerType === 'mouse') {
      pending.x = e.clientX;
      pending.y = e.clientY;
      begin();
    } else {
      end(false); // moved before the hold finished: it's a scroll, not a drag
    }
  });

  document.addEventListener('pointerup', () => end(true));
  document.addEventListener('pointercancel', () => end(false));

  // While dragging, stop the page from scrolling under the finger.
  document.addEventListener('touchmove', (e) => drag && e.preventDefault(), { passive: false });

  // Don't open the plan when a drag ends on top of a day.
  root.addEventListener('click', (e) => {
    if (swallowClick) {
      e.stopPropagation();
      e.preventDefault();
      swallowClick = false;
    }
  }, true);
}
