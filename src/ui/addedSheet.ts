// "Run added!": a short happy moment (the km big, twinkles around it) after importing one run (only with Settings → "New drawings").
// A sheet slides up from the bottom; tapping outside it or "Close" closes it.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { runDate } from '../storage/db';
import { dayKey } from '../analysis/weeks';
import { km } from './format';
import { sheetTwinkles } from './art';

/** The sheet for `run`; `plan` is the plan on the run's day, if there is one. */
export function addedSheetHtml(run: Run, plan: PlannedRun | undefined, now = Date.now()): string {
  const day = new Date(runDate(run));
  const dateText = day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const planText = !plan
    ? ''
    : dayKey(day.getTime()) === dayKey(now)
      ? '✓ That was today’s plan'
      : `✓ That was the plan for ${dateText}`;
  const party = sheetTwinkles(['var(--pink)', 'var(--easy)', 'var(--rust)', 'var(--event)', 'var(--plum)']);
  return `
    <div class="sheet-backdrop" data-action="close-added"></div>
    <section class="sheet added-sheet" role="dialog" aria-label="Run added">
      ${party}
      <div class="added-km">${km(run.stats.distance)}<span> km</span></div>
      <h2>Run added!</h2>
      <p class="muted">${dateText}${run.type ? ` · ${run.type}` : ''}</p>
      ${planText ? `<p class="added-plan">${planText}</p>` : ''}
      <button class="btn btn-primary added-open" data-action="open-run" data-id="${run.id}">See your run</button>
      <button class="link added-close" data-action="close-added">Close</button>
    </section>`;
}
