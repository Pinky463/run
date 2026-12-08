// "Run added!": a short happy moment after importing one run (only with Settings → "New drawings").
// A sheet slides up from the bottom; tapping outside it or "Close" closes it.

import type { Run } from '../model/run';
import type { PlannedRun } from '../model/plan';
import { runDate } from '../storage/db';
import { dayKey } from '../analysis/weeks';
import { km } from './format';
import { typeColor, typeOnColor } from './colors';
import { confetti, flagFriend, runner } from './art';

/** The sheet for `run`; `plan` is the plan on the run's day, if there is one. */
export function addedSheetHtml(run: Run, plan: PlannedRun | undefined, now = Date.now()): string {
  const day = new Date(runDate(run));
  const dateText = day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const planText = !plan
    ? ''
    : dayKey(day.getTime()) === dayKey(now)
      ? '✓ That was today’s plan'
      : `✓ That was the plan for ${dateText}`;
  const party = confetti(['var(--intervals)', 'var(--easy)', 'var(--tempo)', 'var(--event)', 'var(--long)'], 'art-confetti sheet-confetti');
  return `
    <div class="sheet-backdrop" data-action="close-added"></div>
    <section class="sheet added-sheet" role="dialog" aria-label="Run added">
      <span class="sheet-grip" aria-hidden="true"></span>
      <div class="added-art">${party}${runner('done', typeColor(run.type), typeOnColor(run.type), 'art added-runner')}${flagFriend('art added-flag')}</div>
      <h2>Run added!</h2>
      <p class="muted">${dateText} · <strong class="added-km">${km(run.stats.distance)} km</strong>${run.type ? ` · ${run.type}` : ''}</p>
      ${planText ? `<p class="added-plan">${planText}</p>` : ''}
      <button class="btn btn-primary added-open" data-action="open-run" data-id="${run.id}">See your run</button>
      <button class="link added-close" data-action="close-added">Close</button>
    </section>`;
}
