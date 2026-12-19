// The app shell: tab bar, page switching, importing, and click handling.

import './style.css';
import { isSwim, type Run, type RunType } from './model/run';
import type { PlannedRun } from './model/plan';
import { planStore, runStore, settingsStore } from './storage/db';
import { importFiles, newId, type ImportSummary } from './import/importRuns';
import { trimEnds, visibleSlice } from './analysis/privacy';
import { buildProfile } from './analysis/profile';
import {
  addStep, flatSteps, groupSteps, groupTop, itemAt, moveAt, nextMetres, nextSeconds, removeAt, setCount, starterWorkout,
  codeFromLink, ungroup, updateStep, workoutMetres, workoutSeconds, zonedCode,
} from './analysis/workout';
import type { WorkoutItem, WorkoutStep } from './model/plan';
import { findZonedWorkout, zonedLibrary, type ZonedWorkout } from './import/zonedCatalogue';
import { plansFromZoned, ZonedError, zonedPlanByTime } from './import/zonedPlan';
import { backupFileName, BackupError, makeBackup, newItems, parseBackup } from './import/backup';
import { dayKey, startOfWeek } from './analysis/weeks';
import { movePlan, planForDay, runDay } from './analysis/plans';
import { enablePlanDrag, lastDragEnd } from './ui/calendarDrag';
import { shownMonday, type CalendarId, type CalendarView } from './ui/calendar';
import { runsPageHtml, type ChartMetric } from './ui/runsPage';
import { defaultInterval, intervalResultHtml, runPageHtml, type DetailTab } from './ui/runPage';
import { needsBackupReminder, settingsPageHtml, type SettingsInfo } from './ui/settingsPage';
import { attachInterval } from './ui/intervalControl';
import { todayPageHtml } from './ui/todayPage';
import { newSwimDraft, swimDetailHtml, swimDraftFor, swimFormHtml, swimFromDraft, type SwimDraft } from './ui/swimPage';
import { addedSheetHtml } from './ui/addedSheet';
import { draftFor, emptyDraft, planFormHtml, planPageHtml, planPreviewHtml, planViewHtml, type PlanDraft } from './ui/planPage';
import { showRouteMap, type RouteMap } from './ui/runMap';
import { showRouteDrawing } from './ui/routeDrawing';
import { attachReplay, type Replay } from './ui/routeReplay';
import { typeInkHex } from './ui/colors';
import { esc, parseDuration } from './ui/format';
import { applyOfficial } from './analysis/stats';
import { icons } from './ui/icons';

type Tab = 'runs' | 'today' | 'plan';

const thisMonth = (open: boolean): CalendarView => {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth(), open, week: 0 };
};

const WEEK_MS = 7 * 24 * 3600 * 1000;
/** How many weeks the week containing `d` is away from this week. */
const weeksFromNow = (d: Date) => Math.round((startOfWeek(d).getTime() - startOfWeek(new Date()).getTime()) / WEEK_MS);

const state = {
  tab: 'today' as Tab,
  runs: [] as Run[],
  plans: [] as PlannedRun[],
  // Each page has its own calendar; Today starts folded to this week.
  calendars: { runs: thisMonth(true), today: thisMonth(false), plan: thisMonth(true) } as Record<CalendarId, CalendarView>,
  todayPick: undefined as string | undefined, // Today page: the day tapped in the calendar (undefined = today)
  message: '', // HTML of the banner shown after an import
  openRunId: undefined as string | undefined, // the run shown in detail, if any
  editing: false, // editing the open run's name/type/note
  detailTab: 'splits' as DetailTab, // tab shown on run detail
  interval: undefined as { from: number; to: number } | undefined, // selection on the Interval tab
  settingsOpen: false,
  statsSlide: 0, // Done page: which slide of the chart/stats area is shown (0 = weekly chart)
  chartMetric: 'time' as ChartMetric, // Done page chart: time (default since 2026-12-19) or km per week
  storage: {} as Pick<SettingsInfo, 'persisted' | 'usage'>,
  lastBackup: undefined as number | undefined,
  planDraft: undefined as PlanDraft | undefined, // the plan form, when open
  planViewId: undefined as string | undefined, // a planned activity's info page, when open (the form goes on top of it)
  planError: '',
  swimDraft: undefined as SwimDraft | undefined, // the form to log or edit a swim, when open
  swimError: '',
  zone: 400, // privacy zone in metres (changeable in Settings, step 5)
  showMap: true, // false: no map images are downloaded; the route is drawn on its own
  drawings: false, // Settings → "New drawings (preview)": twinkles and the "Run added!" sheet
  planTrail: true, // Settings → "Plan as a trail": the Plan page as a winding path
  added: undefined as string | undefined, // id of a just-imported run: shows the "Run added!" sheet
};

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <main id="page"></main>
  <nav class="tabbar" aria-label="Main">
    <button data-tab="runs">${icons.runs}<span>Done</span></button>
    <button data-tab="today">${icons.today}<span>Today</span></button>
    <button data-tab="plan">${icons.plan}<span>Plan</span></button>
  </nav>
  <input id="file-input" type="file" multiple hidden>
  <input id="backup-input" type="file" hidden>
  <input id="zoned-input" type="file" hidden>`;
// Note: no `accept=".gpx"` on purpose: iPhone's file picker sometimes greys out .gpx files when it's set.

const page = app.querySelector<HTMLElement>('#page')!;
const fileInput = app.querySelector<HTMLInputElement>('#file-input')!;
const backupInput = app.querySelector<HTMLInputElement>('#backup-input')!;
const zonedInput = app.querySelector<HTMLInputElement>('#zoned-input')!; // a plan exported from Zoned
let routeMap: RouteMap | undefined;
let replay: Replay | undefined;

const openRun = () => state.runs.find((r) => r.id === state.openRunId);

function render() {
  replay?.cancel();
  replay = undefined;
  routeMap?.remove();
  routeMap = undefined;

  const banner = state.message
    ? `<div class="banner" role="status"><div>${state.message}</div><button class="icon-btn" data-action="dismiss" aria-label="Close">${icons.close}</button></div>`
    : '';
  const run = openRun();
  const now = Date.now();
  let content: string;
  let activeTab = state.tab;
  if (state.swimDraft) {
    content = swimFormHtml(state.swimDraft, state.swimError);
    activeTab = run ? 'runs' : state.tab;
  } else if (run && isSwim(run)) {
    content = swimDetailHtml(run, planForDay(state.plans, runDay(run), true));
    activeTab = 'runs';
  } else if (run) {
    content = runPageHtml(run, {
      editing: state.editing,
      zone: state.zone,
      showMap: state.showMap,
      plan: planForDay(state.plans, runDay(run)),
      tab: state.detailTab,
      interval: state.interval,
    });
    activeTab = 'runs';
  } else if (state.settingsOpen) {
    content = settingsPageHtml({ zone: state.zone, showMap: state.showMap, drawings: state.drawings, planTrail: state.planTrail, runCount: state.runs.length, planCount: state.plans.length, lastBackup: state.lastBackup, ...state.storage }, now);
    activeTab = 'today';
  } else if (state.planDraft) {
    content = planFormHtml(state.planDraft, state.planError, now, state.plans);
    activeTab = 'plan';
  } else if (state.planViewId && state.plans.some((p) => p.id === state.planViewId)) {
    content = planViewHtml(state.plans.find((p) => p.id === state.planViewId)!, state.runs, now);
  } else if (state.tab === 'runs') content = runsPageHtml(state.runs, now, state.chartMetric, state.statsSlide);
  else if (state.tab === 'plan') content = planPageHtml(state.runs, state.plans, state.calendars.plan, now, state.planTrail);
  else content = todayPageHtml(state.runs, state.plans, state.calendars.today, now, needsBackupReminder(state.runs.length, state.lastBackup, now), state.drawings, state.todayPick);
  const added = state.added ? state.runs.find((r) => r.id === state.added) : undefined;
  const sheet = added ? addedSheetHtml(added, planForDay(state.plans, runDay(added)), now) : '';
  page.innerHTML = banner + content + sheet;

  // The map can only be created once its element is on the page.
  const mapEl = page.querySelector<HTMLElement>('#run-map');
  if (run && mapEl) {
    const show = state.showMap ? showRouteMap : showRouteDrawing;
    routeMap = show(mapEl, trimEnds(run.segments, state.zone), typeInkHex(run.type));
  }

  // What the map shows outside a replay: the interval on the Interval tab, else just the route.
  let restoreMap = () => routeMap?.highlight([]);

  // Play button on the map: draws the run from start to finish.
  const playBtn = page.querySelector<HTMLButtonElement>('[data-replay]');
  if (run && routeMap && playBtn) {
    replay = attachReplay({
      map: routeMap,
      segments: run.segments,
      profile: run.hasTime ? buildProfile(run.segments) : undefined,
      zone: state.zone,
      button: playBtn,
      clock: page.querySelector<HTMLElement>('.map-clock')!,
      onEnd: () => restoreMap(),
    });
  }

  // Interval tab: draggable handles, live numbers, and the stretch on the map.
  const graph = page.querySelector<SVGSVGElement>('svg.graph.is-interval');
  if (run && graph) {
    const profile = buildProfile(run.segments)!;
    const result = page.querySelector<HTMLElement>('#interval-result')!;
    let sel = state.interval ?? defaultInterval(profile);
    restoreMap = () => routeMap?.highlight(visibleSlice(run.segments, sel.from, sel.to, state.zone));
    const show = (next: { from: number; to: number }) => {
      sel = state.interval = next;
      result.innerHTML = intervalResultHtml(profile, sel);
      replay?.stop(); // dragging a handle ends a replay (which then shows the interval)
      restoreMap();
    };
    attachInterval(graph, sel, show);
    restoreMap();
  }

  app.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
    const active = b.dataset.tab === activeTab;
    b.classList.toggle('is-active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}

async function reload() {
  [state.runs, state.plans] = await Promise.all([runStore.allRuns(), planStore.allPlans()]);
  // Plans imported from Zoned by km before 2026-12-19: switch them to time once (see zonedPlanByTime).
  const byTime = state.plans.map(zonedPlanByTime).filter((p): p is PlannedRun => !!p);
  if (byTime.length) {
    for (const p of byTime) await planStore.putPlan(p);
    state.plans = await planStore.allPlans();
  }
  render();
}

/** Turns an import summary into a short message for the banner. */
function describe(s: ImportSummary): string {
  const lines: string[] = [];
  const n = s.imported.length;
  lines.push(n ? `<strong>Imported ${n} run${n > 1 ? 's' : ''}.</strong>` : '<strong>Nothing new imported.</strong>');
  if (s.duplicates.length) lines.push(`${s.duplicates.length} already in the app, skipped.`);
  for (const f of s.failed) lines.push(`Could not read ${esc(f.file)}: ${esc(f.reason)}`);
  for (const w of s.warnings) lines.push(`${esc(w.file)}: ${w.messages.map(esc).join(' ')}`);
  return lines.join('<br>');
}

// ---- pages on top of a tab (a run, the plan form) ----
// Opening one adds a browser history entry, so the browser's back button
// (or swipe back) closes it again.

function openOverlay(update: () => void) {
  update();
  history.pushState({ overlay: true }, '');
  render();
  window.scrollTo(0, 0);
}

function closeOverlay() {
  if (history.state?.overlay) {
    history.back(); // the popstate handler below does the rest
  } else {
    clearOverlay();
    render();
  }
}

function clearOverlay() {
  state.openRunId = undefined;
  state.editing = false;
  state.detailTab = 'splits';
  state.interval = undefined;
  state.settingsOpen = false;
  state.planDraft = undefined;
  state.planViewId = undefined;
  state.planError = '';
  state.swimDraft = undefined;
  state.swimError = '';
}

window.addEventListener('popstate', () => {
  // Back from editing a swim returns to that swim (unless it was just deleted).
  const keepRun = state.swimDraft?.id && state.openRunId;
  // Back from the plan form returns to that plan's info page (unless it was just deleted).
  const keepPlan = state.planDraft && state.planViewId;
  clearOverlay();
  if (keepRun && state.runs.some((r) => r.id === keepRun)) state.openRunId = keepRun;
  if (keepPlan && state.plans.some((p) => p.id === keepPlan)) state.planViewId = keepPlan;
  render();
});


// ---- events ----

app.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement;
  const tab = target.closest<HTMLElement>('[data-tab]')?.dataset.tab as Tab | undefined;
  if (tab) {
    if (history.state?.overlay) history.replaceState(null, '');
    clearOverlay();
    state.tab = tab;
    render();
    window.scrollTo(0, 0);
    return;
  }
  const el = target.closest<HTMLElement>('[data-action]');
  if (!el) return;
  const id = el.dataset.id;
  const cal = el.dataset.cal ? state.calendars[el.dataset.cal as CalendarId] : undefined;
  switch (el.dataset.action) {
    case 'import':
      fileInput.click();
      break;
    case 'import-zoned':
      zonedInput.click();
      break;
    case 'dismiss':
      state.message = '';
      render();
      break;
    case 'close-added':
      state.added = undefined;
      render();
      break;

    // calendar
    case 'cal-prev':
    case 'cal-next':
      stepCalendar(el.dataset.cal as CalendarId, el.dataset.action === 'cal-next' ? 1 : -1);
      break;
    case 'cal-today':
      if (cal) Object.assign(cal, thisMonth(cal.open));
      if (el.dataset.cal === 'today') state.todayPick = undefined; // the big card shows today again
      render();
      break;
    case 'pick-day':
      // Today page: the big card shows the tapped day (tap today, or "Today", to go back).
      state.todayPick = el.dataset.date === dayKey(new Date()) ? undefined : el.dataset.date;
      render();
      break;
    case 'cal-toggle':
      if (cal) {
        if (cal.open) {
          // Folding: this week if the current month is shown, else the week the shown month starts in.
          const now = new Date();
          const isThisMonth = cal.year === now.getFullYear() && cal.month === now.getMonth();
          cal.week = isThisMonth ? 0 : weeksFromNow(new Date(cal.year, cal.month, 1));
        } else {
          // Unfolding: the month of the shown week (by its Thursday).
          const thursday = new Date(shownMonday(cal, Date.now()));
          thursday.setDate(thursday.getDate() + 3);
          cal.year = thursday.getFullYear();
          cal.month = thursday.getMonth();
        }
        cal.open = !cal.open;
      }
      render();
      break;

    // runs
    case 'open-run':
      state.added = undefined; // "See your run" on the Run added! sheet
      if (id) openOverlay(() => (state.openRunId = id));
      break;
    case 'back':
      closeOverlay();
      break;
    case 'edit-run':
      state.editing = true;
      render();
      break;
    case 'cancel-edit':
      state.editing = false;
      render();
      break;
    case 'delete-run': {
      const run = openRun();
      if (run && confirm(`Delete this ${isSwim(run) ? 'swim' : 'run'}? This cannot be undone.`)) {
        await runStore.deleteRun(run.id);
        await reload();
        // From the swim form: go back past the form and the swim's own page.
        if (state.swimDraft && history.state?.overlay) history.go(-2);
        else closeOverlay();
      }
      break;
    }

    // swims (logged by hand)
    case 'log-swim': {
      const date = el.dataset.date ?? dayKey(new Date());
      openOverlay(() => (state.swimDraft = newSwimDraft(date, planForDay(state.plans, date, true))));
      break;
    }
    case 'edit-swim': {
      const run = openRun();
      if (run) openOverlay(() => (state.swimDraft = swimDraftFor(run)));
      break;
    }
    case 'close-swim':
      closeOverlay();
      break;
    case 'swim-pick':
    case 'swim-step': {
      const field = page.querySelector<HTMLInputElement>('#swim-min');
      if (!field) break;
      if (el.dataset.action === 'swim-pick') field.value = el.dataset.min!;
      else field.value = String(Math.max(5, (Number(field.value) || 0) + Number(el.dataset.step)));
      break;
    }

    case 'detail-tab':
      state.detailTab = (el.dataset.tabId as DetailTab) ?? 'splits';
      render();
      break;

    // settings and backup
    case 'open-settings':
      await refreshStorageInfo();
      openOverlay(() => (state.settingsOpen = true));
      break;
    case 'close-settings':
      closeOverlay();
      break;
    case 'chart-metric':
      state.chartMetric = el.dataset.metric === 'time' ? 'time' : 'distance';
      render();
      break;
    case 'stats-slide':
      showSlide(Number(el.dataset.i));
      break;
    case 'export-backup':
      await exportBackup();
      break;
    case 'import-backup':
      backupInput.click();
      break;

    // plans
    case 'new-plan':
    case 'new-plan-today':
      // No date yet: you choose it in the form (only tapping a calendar day picks one for you).
      openOverlay(() => (state.planDraft = emptyDraft()));
      break;
    case 'new-plan-on':
      if (el.dataset.date) openOverlay(() => (state.planDraft = emptyDraft(el.dataset.date)));
      break;
    case 'edit-plan': {
      // Tapping a plan (calendar, list, trail, Today's card) opens its info page first;
      // its "Edit" button (plan-edit) opens the form on top. (The action keeps its old name.)
      const plan = state.plans.find((p) => p.id === id);
      if (plan) openOverlay(() => (state.planViewId = plan.id));
      break;
    }
    case 'plan-edit': {
      const plan = state.plans.find((p) => p.id === id);
      if (plan) openOverlay(() => (state.planDraft = draftFor(plan)));
      break;
    }
    case 'close-plan':
      closeOverlay();
      break;
    // plan form: quick choices (they fill in the real form fields)
    case 'pick-date':
    case 'pick-km':
    case 'km-step': {
      const form = page.querySelector<HTMLFormElement>('form[data-form="plan"]');
      if (!form) break;
      const date = form.elements.namedItem('date') as HTMLInputElement;
      // The number field is "distance" (km) or "minutes" (planned by time).
      const dist = (form.elements.namedItem('distance') ?? form.elements.namedItem('minutes')) as HTMLInputElement;
      const smallest = dist.name === 'minutes' ? 5 : 0.5;
      if (el.dataset.action === 'pick-date') date.value = el.dataset.date!;
      if (el.dataset.action === 'pick-km') dist.value = el.dataset.km!;
      if (el.dataset.action === 'km-step') {
        const current = Number(dist.value.replace(',', '.')) || 0;
        dist.value = String(Math.max(smallest, Math.round((current + Number(el.dataset.step)) * 10) / 10));
      }
      updatePlanForm(form);
      break;
    }
    // ---- the workout builder in the plan form (see workoutHtml in planPage.ts) ----
    case 'wk-start':
      editWorkout((d) => {
        d.workout = { items: starterWorkout() };
        d.wk = {};
      });
      break;
    case 'wk-clear':
      if (confirm('Remove this workout from the plan?')) editWorkout((d) => {
        d.workout = undefined;
        d.wk = {};
      });
      break;
    case 'wk-pick': // tap a block: open (or close) its editor
      editWorkout((d) => {
        d.wk = { sel: d.wk?.sel === el.dataset.path ? undefined : el.dataset.path };
      });
      break;
    case 'wk-done':
      editWorkout((d) => {
        d.wk = {};
      });
      break;
    case 'wk-kind':
      editSelected(() => ({ kind: el.dataset.kind as WorkoutStep['kind'] }));
      break;
    case 'wk-zone':
      editSelected(() => ({ zone: Number(el.dataset.zone) || undefined }));
      break;
    case 'wk-unit': // Time | Distance for this block
      editSelected((s) => (el.dataset.unit === 'dist' ? { metres: s.metres || 400 } : { metres: undefined, seconds: s.seconds || 180 }));
      break;
    case 'wk-amount': {
      const dir = el.dataset.step === '1' ? 1 : -1;
      editSelected((s) => (s.metres ? { metres: nextMetres(s.metres, dir) } : { seconds: nextSeconds(s.seconds, dir) }));
      break;
    }
    case 'wk-move':
      editWorkout((d) => {
        const moved = moveAt(d.workout!.items, d.wk!.sel!, el.dataset.step === '1' ? 1 : -1);
        d.workout = { ...d.workout!, items: moved.items };
        d.wk = { sel: moved.path };
      });
      break;
    case 'wk-delete':
      editWorkout((d) => {
        d.workout = { ...d.workout!, items: removeAt(d.workout!.items, d.wk!.sel!) };
        d.wk = {};
      });
      break;
    case 'wk-add': // + Add block (at the end, or at the end of a repeat box); its editor opens
      editWorkout((d) => {
        const added = addStep(d.workout!.items, el.dataset.path ?? '', { name: '', seconds: 300, kind: 'active' });
        d.workout = { ...d.workout!, items: added.items };
        d.wk = { sel: added.path };
      });
      break;
    case 'wk-select': // Select mode on/off
      editWorkout((d) => {
        d.wk = d.wk?.select ? {} : { select: true, checked: [], count: d.wk?.count ?? 6 };
      });
      break;
    case 'wk-check':
      editWorkout((d) => {
        const i = Number(el.dataset.i);
        const checked = d.wk?.checked ?? [];
        d.wk = { ...d.wk, checked: checked.includes(i) ? checked.filter((x) => x !== i) : [...checked, i] };
      });
      break;
    case 'wk-rep-count':
      editWorkout((d) => {
        d.wk = { ...d.wk, count: Math.min(99, Math.max(2, (d.wk?.count ?? 6) + Number(el.dataset.step))) };
      });
      break;
    case 'wk-group': // the ticked blocks (from the first to the last) become a repeat box
      editWorkout((d) => {
        d.workout = { ...d.workout!, items: groupTop(d.workout!.items, d.wk?.checked ?? [], d.wk?.count ?? 6) };
        d.wk = {};
      });
      break;
    case 'wk-count': {
      const path = el.dataset.path!;
      editWorkout((d) => {
        const box = itemAt(d.workout!.items, path) as { count: number };
        d.workout = { ...d.workout!, items: setCount(d.workout!.items, path, box.count + Number(el.dataset.step)) };
      });
      break;
    }
    case 'wk-ungroup':
      editWorkout((d) => {
        d.workout = { ...d.workout!, items: ungroup(d.workout!.items, el.dataset.path!) };
        d.wk = {};
      });
      break;
    case 'plan-by': {
      // "Distance | Time": keep what was typed, then redraw the form with the other field.
      const form = page.querySelector<HTMLFormElement>('form[data-form="plan"]');
      if (form && state.planDraft) state.planDraft = { ...readPlanForm(form), by: el.dataset.by === 'time' ? 'time' : 'km' };
      render();
      break;
    }
    case 'delete-plan':
      if (state.planDraft?.id && confirm('Delete this planned activity?')) {
        await planStore.deletePlan(state.planDraft.id);
        await reload();
        closeOverlay();
      }
      break;
    case 'skip':
    case 'unskip': {
      const plan = state.plans.find((p) => p.id === id);
      if (plan) {
        await planStore.putPlan({ ...plan, skipped: el.dataset.action === 'skip' });
        await reload();
      }
      break;
    }
  }
});

// Enter in a workout block's name field: just close the keyboard (don't save the whole plan).
app.addEventListener('keydown', (e) => {
  const input = e.target as HTMLElement;
  if (e.key === 'Enter' && (input.dataset?.wkName !== undefined || input.dataset?.wkCode !== undefined)) {
    e.preventDefault();
    input.blur();
  }
});

app.addEventListener('submit', async (e) => {
  const form = e.target as HTMLFormElement;
  e.preventDefault();
  const data = new FormData(form);
  const text = (key: string) => String(data.get(key) ?? '').trim();

  // Saving a run's name / type / note.
  if (form.dataset.form === 'run-edit') {
    const run = openRun();
    if (!run) return;
    // Official numbers: empty = use the GPS; anything typed must be readable.
    const kmText = text('officialKm').replace(',', '.');
    const officialKm = kmText ? Number(kmText) : undefined;
    const officialTime = text('officialTime') ? parseDuration(text('officialTime')) : undefined;
    if (kmText && !(officialKm! > 0 && officialKm! < 500)) return alert('Please enter the distance in km, for example 10 or 21.1.');
    if (text('officialTime') && officialTime === undefined) return alert('Please enter the time like 49:12 or 1:45:30.');
    const updated: Run = applyOfficial(
      {
        ...run,
        name: text('name') || undefined,
        note: text('note') || undefined,
        type: (text('type') || undefined) as RunType | undefined,
      },
      { distance: officialKm ? Math.round(officialKm * 1000) : undefined, duration: officialTime },
    );
    await runStore.addRun(updated);
    state.editing = false;
    await reload();
  }

  // Saving a swim (new or edited).
  if (form.dataset.form === 'swim' && state.swimDraft) {
    const draft: SwimDraft = { ...state.swimDraft, date: text('date'), minutes: text('minutes'), metres: text('metres'), name: text('name'), note: text('note') };
    const old = draft.id ? state.runs.find((r) => r.id === draft.id) : undefined;
    const swim = swimFromDraft(draft, newId(), Date.now(), old);
    state.swimDraft = draft;
    if (typeof swim === 'string') {
      state.swimError = swim;
      return render();
    }
    await runStore.addRun(swim);
    await reload();
    closeOverlay();
  }

  // Saving a planned run.
  if (form.dataset.form === 'plan' && state.planDraft) {
    const draft = readPlanForm(form);
    const byTime = draft.by === 'time';
    const distance = byTime ? 0 : Number(draft.distance.replace(',', '.'));
    const minutes = byTime ? Math.round(Number(draft.minutes.replace(',', '.'))) : undefined;
    state.planDraft = draft;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) state.planError = 'Please choose a date.';
    else if (byTime && !(minutes! > 0 && minutes! < 1500)) state.planError = 'Please enter a time in minutes, for example 30 or 45.';
    else if (!byTime && !(distance > 0 && distance < 500)) state.planError = 'Please enter a distance in km, for example 5 or 6.5.';
    else state.planError = '';
    if (state.planError) return render();

    const old = state.plans.find((p) => p.id === draft.id);
    await planStore.putPlan({
      id: draft.id ?? newId(),
      date: draft.date,
      distance,
      minutes,
      name: draft.name.trim() || undefined,
      type: draft.type || undefined,
      skipped: old?.skipped && old.date === draft.date,
      workout: draft.workout, // the workout from Zoned stays with the plan
    });
    await reload();
    closeOverlay();
  }
});

// The privacy-zone slider: show the value while sliding, save when let go.
// The plan form: redraw the ticket preview while typing.
app.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.id === 'zone') page.querySelector('#zone-out')!.textContent = `${input.value} m`;
  // A block's name in the workout builder: saved in the draft as you type (no redraw, so the keyboard stays).
  if (input.dataset.wkName !== undefined && state.planDraft?.workout && state.planDraft.wk?.sel) {
    state.planDraft.workout = { ...state.planDraft.workout, items: updateStep(state.planDraft.workout.items, state.planDraft.wk.sel, { name: input.value }) };
    return;
  }
  // The Zoned code field (e.g. VMA-001, or a pasted zoned.run link). A code from Zoned's library fills
  // in that whole workout (in English). Otherwise it just updates the "Read more on Zoned" link,
  // without redrawing the form (a redraw could swallow a tap on "Add to plan").
  // If the plan has no type yet, the code picks it (VMA → Intervals…).
  if (input.dataset.wkCode !== undefined && state.planDraft) {
    const info = zonedCode(input.value);
    const typed = input.value;
    void findZonedWorkout(info.code).then((found) => {
      // Still the same text in the field, and not the workout that's already there?
      if (!found || input.value !== typed || !state.planDraft || codeFromLink(state.planDraft.workout?.link) === found.id) return;
      editWorkout((d) => fillFromZoned(d, found));
    });
    if (!state.planDraft.workout) return;
    state.planDraft.workout = { ...state.planDraft.workout, link: info.link };
    page.querySelector('.wk-link')?.remove();
    if (info.link) input.closest('.wk-code')!.insertAdjacentHTML('afterend', `<a class="wk-link" href="${info.link}" target="_blank" rel="noopener noreferrer">Read more on Zoned ›</a>`);
    const form = input.form;
    const typeRadio = form?.querySelector<HTMLInputElement>(`input[name="type"][value="${info.type}"]`);
    if (form && info.type && !new FormData(form).get('type') && typeRadio) typeRadio.checked = true;
    if (form) updatePlanForm(form);
    return;
  }
  const planForm = input.form?.dataset.form === 'plan' ? input.form : null; // (the name field is outside the <form>, linked to it)
  if (planForm) updatePlanForm(planForm);
});

/**
 * A change in the workout builder: keep what's typed in the form, change the draft, fit the plan's
 * time or distance to the workout, and redraw.
 */
function editWorkout(change: (d: PlanDraft) => void) {
  const form = page.querySelector<HTMLFormElement>('form[data-form="plan"]');
  if (!form || !state.planDraft) return;
  state.planDraft = readPlanForm(form);
  change(state.planDraft);
  fitAmountToWorkout(state.planDraft);
  render();
}

/**
 * Puts a workout from Zoned's library into the plan draft: its blocks, link, description and tips;
 * its name and type unless you already chose them; and Zoned's estimate of the time.
 */
function fillFromZoned(d: PlanDraft, w: ZonedWorkout) {
  const info = zonedCode(w.id);
  d.workout = { items: w.items, link: info.link, about: w.about || undefined, tips: w.tips.length ? w.tips : undefined };
  d.wk = {};
  if (!d.name.trim()) d.name = w.name;
  if (!d.type && info.type) d.type = info.type;
  // Zoned's own estimate of the whole session (blocks given as distances have no time of their own).
  if (w.minutes) Object.assign(d, { by: 'time', minutes: String(w.minutes) });
}

/** Changes the block whose editor is open. */
function editSelected(change: (s: WorkoutStep) => Partial<WorkoutStep>) {
  editWorkout((d) => {
    const path = d.wk?.sel;
    const step = path && d.workout ? (itemAt(d.workout.items, path) as WorkoutStep | undefined) : undefined;
    if (step) d.workout = { ...d.workout!, items: updateStep(d.workout!.items, path!, change(step)) };
  });
}

/** The plan's time (or distance) follows the workout: all blocks timed → minutes; all distances → km; mixed → left alone. */
function fitAmountToWorkout(d: PlanDraft) {
  const steps = flatSteps(d.workout?.items ?? ([] as WorkoutItem[]));
  if (!steps.length) return;
  if (steps.every((s) => !s.metres)) Object.assign(d, { by: 'time', minutes: String(Math.round(workoutSeconds(steps) / 60)) });
  // (a swim stays planned by time: that's how swims are planned, see CLAUDE.md "Swimming")
  else if (steps.every((s) => s.metres) && d.type !== 'Swim') Object.assign(d, { by: 'km', distance: String(+(workoutMetres(steps) / 1000).toFixed(1)) });
}

/** What's filled in in the plan form right now (the field that isn't shown keeps its last value). */
function readPlanForm(form: HTMLFormElement): PlanDraft {
  const data = new FormData(form);
  const draft = state.planDraft!;
  return {
    ...draft,
    date: String(data.get('date') ?? ''),
    distance: data.has('distance') ? String(data.get('distance')) : draft.distance,
    minutes: data.has('minutes') ? String(data.get('minutes')) : draft.minutes,
    name: String(data.get('name') ?? ''),
    type: String(data.get('type') ?? '') as RunType | '',
  };
}

/** Updates the preview ticket and the selected day in the plan form, without redrawing the form (keeps focus). */
function updatePlanForm(form: HTMLFormElement) {
  const draft = readPlanForm(form);
  page.querySelector('#plan-preview')!.innerHTML = planPreviewHtml(draft);
  form.querySelectorAll<HTMLElement>('.day-chip').forEach((chip) => {
    const on = chip.dataset.date === draft.date;
    chip.classList.toggle('is-selected', on);
    chip.setAttribute('aria-pressed', String(on));
  });
}
app.addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;

  // Plan form: picking Swim on a form without an amount yet switches to 60 minutes (swims are planned by time).
  if (input.name === 'type' && input.value === 'Swim' && input.form?.dataset.form === 'plan' && state.planDraft) {
    const draft = readPlanForm(input.form);
    if (!Number(draft.distance) && !Number(draft.minutes)) {
      state.planDraft = { ...draft, by: 'time', minutes: '60' };
      render();
    }
    return;
  }
  if (input.id === 'zone') {
    state.zone = Number(input.value);
    await settingsStore.set('privacyZone', state.zone);
  } else if (input.id === 'show-map') {
    state.showMap = input.checked;
    await settingsStore.set('showMap', state.showMap);
  } else if (input.id === 'drawings') {
    state.drawings = input.checked;
    await settingsStore.set('drawings', state.drawings);
  } else if (input.id === 'plan-trail') {
    state.planTrail = input.checked;
    await settingsStore.set('planTrail', state.planTrail);
  }
});

async function refreshStorageInfo() {
  const persisted = await navigator.storage?.persisted?.();
  const estimate = await navigator.storage?.estimate?.();
  state.storage = { persisted, usage: estimate?.usage };
}

/** Saves all runs, plans and settings as one file: via the share sheet on iPhone, else as a download. */
async function exportBackup() {
  const json = JSON.stringify(makeBackup(state.runs, state.plans, { privacyZone: state.zone }));
  const file = new File([json], backupFileName(), { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
    } else {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  } catch (err) {
    // Closing the share sheet without saving counts as "cancelled": not an error, no backup either.
    if ((err as Error).name === 'AbortError') return;
    state.message = `Could not export the backup: ${esc((err as Error).message)}`;
    return render();
  }
  state.lastBackup = Date.now();
  await settingsStore.set('lastBackup', state.lastBackup);
  state.message = '<strong>Backup exported.</strong> Keep the file somewhere safe, like iCloud Drive.';
  render();
}

backupInput.addEventListener('change', async () => {
  const file = backupInput.files?.[0];
  backupInput.value = '';
  if (!file) return;
  try {
    const { backup, skipped } = parseBackup(await file.text());
    const add = newItems(backup, state.runs, state.plans);
    const zoneChange = backup.settings.privacyZone !== undefined && backup.settings.privacyZone !== state.zone;
    const question =
      `This backup adds ${add.runs.length} activit${add.runs.length === 1 ? 'y' : 'ies'} and ${add.plans.length} planned activit${add.plans.length === 1 ? 'y' : 'ies'}.` +
      ' Activities already in the app stay as they are.' +
      (zoneChange ? ` The privacy zone becomes ${backup.settings.privacyZone} m.` : '') +
      ' Continue?';
    if (!confirm(question)) return;
    for (const r of add.runs) await runStore.addRun(r);
    for (const p of add.plans) await planStore.putPlan(p);
    if (zoneChange) {
      state.zone = backup.settings.privacyZone!;
      await settingsStore.set('privacyZone', state.zone);
    }
    state.message = `<strong>Backup imported:</strong> ${add.runs.length} activities and ${add.plans.length} planned activities added.` +
      (skipped ? ` ${skipped} broken item${skipped === 1 ? '' : 's'} skipped.` : '');
  } catch (err) {
    state.message = err instanceof BackupError ? esc(err.message) : `Could not read the backup: ${esc((err as Error).message)}`;
  }
  await refreshStorageInfo();
  await reload();
});

// Plan → Import: a workout exported from Zoned (zoned.run) with "Export → Garmin" (a .fit workout file).
// It opens as a new plan, filled in (name, type, time, the steps), so you only pick the day and add it.
zonedInput.addEventListener('change', async () => {
  const file = zonedInput.files?.[0];
  zonedInput.value = '';
  if (!file) return;
  // A whole plan (Zoned → plan → Export → JSON) is text starting with "{"; a workout is a .fit file.
  if ((await file.slice(0, 64).text()).trimStart().startsWith('{')) return importZonedPlan(file);
  try {
    const info = zonedCode(file.name);
    if (info.bike) throw new Error('This is a bike workout; only runs and swims can be planned here.');
    // A workout from Zoned's library: take it from there (English, repeats intact) instead of the file.
    const found = await findZonedWorkout(info.code);
    if (found) {
      state.message = '';
      openOverlay(() => {
        state.planError = '';
        state.planDraft = emptyDraft();
        fillFromZoned(state.planDraft, found);
      });
      return;
    }
    const { readFitWorkout } = await import('./parsers/fitWorkout'); // loads the FIT decoder only when needed
    const { name, steps } = readFitWorkout(new Uint8Array(await file.arrayBuffer()));
    state.message = '';
    openOverlay(() => {
      state.planError = '';
      state.planDraft = {
        ...emptyDraft(),
        by: 'time',
        minutes: String(Math.round(workoutSeconds(steps) / 60)),
        name: name ?? '',
        type: info.type ?? '',
        workout: { items: groupSteps(steps), link: info.link }, // repeats grouped back into boxes
      };
    });
  } catch (err) {
    state.message = `Could not import the workout: ${esc((err as Error).message)}`;
    render();
  }
});

// Plan → Import with a Zoned plan (.json): every run and swim session becomes a planned activity,
// with its workout from Zoned's library fitted to the plan's time (see zonedPlan.ts).
async function importZonedPlan(file: File) {
  try {
    const z = plansFromZoned(await file.text(), state.plans, Date.now(), newId, await zonedLibrary());
    const left = [
      z.taken && `${z.taken} on days that already have a plan`,
      z.past && `${z.past} in the past`,
      z.other && `${z.other} that aren’t a run or swim`,
    ].filter(Boolean);
    const leftOut = left.length ? ` Left out: ${left.join(', ')}.` : '';
    if (!z.plans.length) {
      state.message = `<strong>Nothing to add from this Zoned plan.</strong>${leftOut}`;
    } else {
      const n = z.plans.length;
      const from = new Date(z.plans[0].date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const to = new Date(z.plans[n - 1].date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      const question = `Add ${n} planned activit${n === 1 ? 'y' : 'ies'} from Zoned${z.name ? ` (“${z.name}”)` : ''}, ${from} – ${to}?${leftOut}`;
      if (!confirm(question)) return;
      for (const p of z.plans) await planStore.putPlan(p);
      state.message = `<strong>Added ${n} planned activit${n === 1 ? 'y' : 'ies'} from Zoned.</strong>${leftOut}`;
    }
  } catch (err) {
    state.message = err instanceof ZonedError ? esc(err.message) : `Could not read the plan: ${esc((err as Error).message)}`;
  }
  await reload();
}

fileInput.addEventListener('change', async () => {
  const files = Array.from(fileInput.files ?? []);
  fileInput.value = ''; // so choosing the same file again still triggers "change"
  if (!files.length) return;
  const summary = await importFiles(files, runStore, state.plans);
  // One new run with the new drawings on: a happy "Run added!" sheet instead of the banner
  // (the banner still appears if there is something else to tell, like a skipped duplicate).
  const single = state.drawings && summary.imported.length === 1 && !summary.failed.length;
  state.added = single ? summary.imported[0].id : undefined;
  state.message = single && !summary.duplicates.length && !summary.warnings.length ? '' : describe(summary);
  // Jump the Runs calendar to the newest imported run.
  const newest = [...summary.imported].sort((a, b) => (b.startTime ?? 0) - (a.startTime ?? 0))[0];
  if (newest?.startTime) {
    const d = new Date(newest.startTime);
    state.calendars.runs = { year: d.getFullYear(), month: d.getMonth(), open: true };
  }
  await reload();
});

/** Done page: show chart/stats slide `i` (0–3), sliding in from the side it comes from. */
const SLIDE_COUNT = 4;
function showSlide(i: number) {
  if (i < 0 || i >= SLIDE_COUNT || i === state.statsSlide) return;
  const from = state.statsSlide;
  state.statsSlide = i;
  render();
  page.querySelector('[data-pager]')?.classList.add(i > from ? 'slide-next' : 'slide-prev');
}

/** One month (or, when folded, one week) forward (+1) or back (-1), with a short slide. */
function stepCalendar(id: CalendarId, step: 1 | -1) {
  const cal = state.calendars[id];
  if (!cal) return;
  if (cal.open) {
    const d = new Date(cal.year, cal.month + step, 1);
    cal.year = d.getFullYear();
    cal.month = d.getMonth();
  } else {
    cal.week = (cal.week ?? 0) + step;
  }
  render();
  page.querySelector(`[data-cal-id="${id}"]`)?.classList.add(step > 0 ? 'slide-next' : 'slide-prev');
}

// Swiping a calendar sideways: left = next month/week, right = previous.
// The chart/stats area on the Done page works the same way (id 'pager': next/previous slide).
// Only clearly sideways swipes count, so scrolling the page still works.
let swipe: { id: CalendarId | 'pager'; x: number; y: number } | undefined;
page.addEventListener('touchstart', (e) => {
  const target = e.target as HTMLElement;
  const cal = target.closest<HTMLElement>('[data-cal-id]');
  const id = cal ? (cal.dataset.calId as CalendarId) : target.closest('[data-pager]') ? 'pager' : undefined;
  swipe = id && e.touches.length === 1 ? { id, x: e.touches[0].clientX, y: e.touches[0].clientY } : undefined;
}, { passive: true });
page.addEventListener('touchend', (e) => {
  if (!swipe || document.body.classList.contains('is-drag-active') || Date.now() - lastDragEnd < 500) return (swipe = undefined);
  const t = e.changedTouches[0];
  const dx = t.clientX - swipe.x;
  const dy = t.clientY - swipe.y;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
    if (swipe.id === 'pager') showSlide(state.statsSlide + (dx < 0 ? 1 : -1));
    else stepCalendar(swipe.id, dx < 0 ? 1 : -1);
  }
  swipe = undefined;
});

// Dragging a planned run to another day in the calendar (Today and Plan).
enablePlanDrag(page, () => dayKey(new Date()), async (id, date) => {
  for (const p of movePlan(state.plans, id, date)) await planStore.putPlan(p);
  await reload();
});

// Ask the browser to keep our data even when the phone is low on space.
navigator.storage?.persist?.();

Promise.all([settingsStore.get('privacyZone', 400), settingsStore.get<number | undefined>('lastBackup', undefined), settingsStore.get('showMap', true), settingsStore.get('drawings', false), settingsStore.get('planTrail', true)]).then(
  ([zone, lastBackup, showMap, drawings, planTrail]) => {
    state.zone = zone;
    state.showMap = showMap;
    state.drawings = drawings;
    state.planTrail = planTrail;
    state.lastBackup = lastBackup;
    reload();
  },
);
