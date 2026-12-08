# CLAUDE.md — Private Running App

This file is the project brief. Read it at the start of every session. Keep it up to date: when a decision changes or a milestone is done, update the relevant section (especially **Current status**).

## What we're building

A **private, local-first running web app (PWA)** for personal use on an **iPhone 14**. It imports recorded runs as GPX files, analyses them (map, splits, intervals, pace graphs), and later helps plan runs. It is for one user only — no social features, no public sharing, no accounts.

## Why it's built this way (decisions already made)

These were decided in an earlier planning conversation. Don't revisit them unless the user asks.

- **No native iOS app.** A native app needs the €99/year Apple Developer account (or a Mac + re-signing every 7 days). A web app added to the home screen avoids that.
- **The app does not record runs.** iOS web apps can't track GPS in the background. Recording is done by existing apps:
  - Apple's **Workout app** (iPhone, or possibly an old Apple Watch Series 3 if it pairs) → saved to Apple Health with route.
  - **OutRun** (open-source iOS app) → can export GPX directly, but its GPX files were rejected as invalid by other apps.
- **Getting runs into the app:** the user exports a run with **WorkoutGPX** (preferred: no servers, no accounts, no analytics) or **GPX Export**, saves it to Files/iCloud Drive, then imports it in this app via a file picker. A few manual steps per run are fine for the user.
- **Local-first, no backend.** All run data is stored **only in the browser on the iPhone** (IndexedDB). The hosting only serves static code. Reasons: maximum privacy (GPS tracks reveal home location), zero maintenance, free. The user does **not** want to run a home server (Raspberry Pi etc.).
- **Hosting:** static hosting on **GitHub Pages** (Netlify/Vercel are fine alternatives).
- **Privacy is a top priority.** No analytics, no third-party trackers, no external requests except map tiles — and those can be switched off: Settings → **Show maps** (2026-12-07, setting `showMap`, default on). When off, no tiles are requested and the run page draws the route as a plain SVG (`src/ui/routeDrawing.ts`, same `RouteMap` interface incl. interval highlight; privacy zone still applied; note "Map off").

## v1 features

1. **GPX import** via file picker (single and multiple files).
   - Must be **tolerant**: accept `<trk>`/`<trkseg>` and `<rte>`; handle missing/odd namespaces and GPX 1.0/1.1; time formats with/without timezone and with fractional seconds; skip invalid points instead of rejecting the whole file.
   - If points have **no timestamps**, still import and show the route + distance, but mark pace/splits as unavailable.
   - Detect duplicates (same start time + similar distance) and don't import twice.
   - Test with a real OutRun export as soon as the user provides one (see Open questions).
2. **Run list / history**: date, distance, duration, average pace.
3. **Run detail**:
   - Map of the route (**Leaflet + OpenStreetMap** tiles).
   - **Splits per km** (metric units throughout: km, min/km).
   - **Pace graph** over time/distance (light smoothing to reduce GPS noise; drop points with impossible speed jumps).
   - **Custom intervals**: user selects a distance or time range on the run and sees pace for that segment. Nice to have: auto-detect fast/slow segments.
   - Elevation if present in the file.
4. **Privacy zone**: hide the first and last ~400 m of every run on the map (configurable distance). Stats may still use the full track; only the displayed route is trimmed.
5. **Backup**: "Export backup" (all runs + settings as one JSON file, saved via the share sheet/download) and "Import backup". Remind the user to back up periodically, because browser storage can be cleared.
6. **PWA**: manifest + icons + service worker so it installs to the iPhone home screen and works offline (except map tiles). Call `navigator.storage.persist()` to request persistent storage.
7. **Simple planning** (moved into v1 on 2026-12-06): a planned run is a **date + distance (km) + optional type** (easy, long, tempo, intervals, event). Added/edited on the Plan page. An imported run on the same date is linked to the plan automatically, so planned vs actual can be shown. Backup includes plans.

## Navigation / UX (decided 2026-12-06)

- Bottom tab bar with three tabs: **Runs** (left, past runs) · **Today** (middle, home page) · **Plan** (right, upcoming planned runs).
- **Today** shows the run planned for today (or "nothing planned"), plus last run, this week's totals, and a backup reminder. Import (+) is reachable from Today.
- **Settings** (privacy zone, backup, storage status) is a gear icon at the top, not a tab.
- **Run detail**: map on top, summary stats, then tabs Splits / Graph / Interval. Interval selection via two drag handles on the pace graph. **Replay** (2026-12-08): a play button on the map (or route drawing) draws the run start→finish in ~8 s with a dot for the runner and a clock (km · running time); with times the dot moves at the real pace (sped up), pauses skipped; tap = pause/resume; privacy zone still hidden; afterwards the map returns to normal (or the interval highlight). `src/ui/routeReplay.ts`, `RouteMap.replay`, `distanceAtTime` in `profile.ts`.
- **UI language: English. Light mode only for now** (dark mode postponed on 2026-12-06; may later follow the iPhone setting).
- **Shared calendar** on Today and Plan (removed from Runs on 2026-12-07; same component, below the page title): run days = filled dot in type colour (tap → run), planned days = ring (2.5 px) in the **full, bright type colour** with a dark number (option A on the canvas, chosen 2026-12-07; no legend in the app) (tap → edit plan; hold-and-drag (touch) or drag (mouse) to another day from today on, onto another plan = swap), empty days from today on (tap → plan a run on that date), small accent dot under today. All calendars can be **swiped** sideways (left = next, right = previous month/week, short slide animation; ignored right after a drag). Folds between **current week** (default on Today, header "This week · X km") and **month** (default on Runs/Plan) with ‹ › to change month; when folded, ‹ › change the **week** (header "This week"/"Next week"/"Last week"/"14–20 Dec", km run, or "X km planned" for future weeks; `week` offset in `CalendarView`; "Today" button when away). The fold toggle is just a chevron icon (no text, no background).
- **Today**: the planned run is a large card filled with its type colour (at the top; distance at a moderate 48px), then the calendar (week), **Coming up** (planned runs from tomorrow up to 7 days ahead, skipped ones left out, as the same tickets as on Plan, with their total km; `comingUpHtml`), last run, backup reminder.
- **Runs** (redesigned 2026-12-07 from canvas row "Runs tab"): header with **Stats** + Import buttons; **Distance** chart (last 8 weeks, each run a **stacked block** in its type colour, week total on top, current week label dark); then **all** runs as **postcards** in a 2-column grid under month headers (`postcardHtml`: date as small-caps postmark, small plain rounded stamp in the type colour (no perforation, no dashed frame — user's choice 2026-12-07 over the canvas options), route drawing in the ink colour, km in `--heading` (near-black) at a modest 16px, name/pace/time). **Planned runs = tickets, finished runs = postcards** (Today's "Recent runs" shows the latest 2 postcards). Less mauve: untyped runs are warm grey (`--untyped` #d3cec8).
- **Stats page** (overlay from Runs, `src/ui/statsPage.ts`, `src/analysis/records.ts`): three pages you **swipe or tap through** (normal text sizes, not oversized; totals 28px) (pills This year · Weeks · Bests; CSS scroll-snap pager, `state.statsSlide` remembers the page): this year's total km and total time, each with a bar split by type + legend; **last 18 weeks** as rounded squares (run days in type colour, tap → run); **personal bests** for 400 m, 1 km, 5 km, 10 km, 15 km = fastest stretch inside any run (`bestEffort`, cached per run), tap → run. No streaks or best week (user's choice). Back from a run opened here returns to Stats.
- **Visual style:** minimal, clean, a little playful (user preferred this over the "Paper", "Instrument" and "Sunny" style options on the canvas). Each run type has a colour (no icons: removed on user request 2026-12-06). **Palette** (inspired by user's colours #983628, #BDD358, #F7B2B7, #52154E, #F2CEE6; made a little cleaner/more saturated on 2026-12-07, canvas "Crisper colours · 4 Ink & paper"): Easy = lime #B4D43A, Long = plum #4D0F49, Tempo = rust #A8331F, Intervals = pink #FF9FB0, Event = marigold #FFB21E. **Colour comes only from the run types**: page #FAF9F6 (warm off-white), text, headings, key numbers, main buttons and the active tab are near-black #111, greys are neutral/warm (no pink tint), shadows neutral; `--tint` is a neutral #EFEDE8. Darker/lighter "ink" shades are used where colour sits on text or thin lines, for contrast. **Prefer visuals over text** where possible (week strip of dots, progress bars, route thumbnails, coloured split bars).
- **Style refinements** (chosen 2026-12-06 from canvas rows "Subtle style shifts" + "Shape ideas"; the plum UI colour was replaced by near-black on 2026-12-07, see Palette): page titles and key numbers in `--heading`, cards with a very soft shadow (`--shadow`), active tab = dark pill with white icon, gear in a light neutral circle, Import button white with dark text, today marked by a short dark line under the date. **Shapes**: today's planned run is a **ticket** (dashed tear line with a cut-out notch on each side, `.hero-tear`); calendar days are **rounded squares** (radius 9 px); the calendar has **no card of its own** (sits on the page between two thin lines). **Plan list**: each planned run is a **ticket**: the **distance** on a stub in the type colour, a dashed tear line (no notches since 2026-12-07; the big hero ticket on Today keeps its notches), then the **date once** ("Tue 8 December") with a relative line ("Today", "Tomorrow", "In 5 days", "· done"/"· skipped"), type name in ink colour on the right. The plan form's live preview is the same ticket. (A full-screen "big ticket" form was tried on the canvas and rejected on 2026-12-06: the user prefers building the ticket with the form below it.) On Plan the calendar is **sticky** (stays at the top while the list scrolls). **Plan form** (compact, 2026-12-07; simplicity like canvas "B · Timeline"): live ticket preview at the top, then no cards and **no lines**: sections separated by space, each with a header like the Plan week headers (bold, label left, field right): **When** (date field on the right; below a quiet row of the next 14 dates, only the chosen one in a filled dark rounded square, dot = day already has a plan — the user liked this from the calmer big-ticket mockup), **Distance** (thin-circle −/+ by 0.5 km around the number; quick picks 5/8/10/15/21.1 as plain text), **Type** (six small colour squares in a grid, each with its name under it — Easy, Long, Tempo, Intervals, Event, None — ring = chosen); a ticket **without a type has a white stub with dark text** (also in the list); a new plan starts with **no date** unless opened by tapping a calendar day; then "Add to plan" / "Save changes".
- Shared `ticketStyle()` in `colors.ts` (tickets for planned runs).
- **Km splits**: calm, not dramatic. One colour for all bars (neutral grey); bar length ∝ speed measured from zero (fastest = 100%), so small pace differences look small. Only a ★ marks the fastest km; no faster/slower colours or legend.
- Runs can have an **optional name and note** (editable on run detail); otherwise shown by date/time.

## Later (not v1)

- **Run planning (advanced)**: plan routes on the map, full training schedules.
- ~~FIT import~~ (done 2026-12-07, see Current status). Next with FIT: heart rate per split/interval.
- **Heart rate** display when present (GPX extensions or FIT).
- Optional **cloud sync** (e.g. Supabase, EU region, login + Row Level Security) only if the user later wants multiple devices or automatic uploads. Keep the data layer abstract enough that this can be added without a rewrite.
- Possible future recording sources that would upload files the same way: a cheap second-hand Android phone with a custom app, or a DIY ESP32 + GPS tracker. The import pipeline should treat all sources the same.

## Non-goals

- No user accounts, no backend, no social/sharing features, no ads or analytics.
- No GPS recording inside the web app.

## Technical guidelines

- Keep it simple and lightweight; the user is learning and wants to understand the code.
- Suggested stack (propose and confirm before building): **Vite + TypeScript** (or plain JS if simpler), **Leaflet** for maps, a small chart library (e.g. uPlot or Chart.js), **IndexedDB** via a tiny wrapper (e.g. `idb`). Avoid heavy frameworks unless there's a clear reason.
- Separate concerns: `parsers/` (GPX now, FIT later) → normalized run model → `analysis/` (distance, splits, intervals, smoothing) → `storage/` → UI.
- Normalized run model (suggestion): `{ id, source, importedAt, startTime, points: [{ t?, lat, lon, ele?, hr? }], stats: {...} }`.
- Distances with the haversine formula; units always metric.
- Write unit tests for the parser and the analysis functions (they're the part most likely to break). Keep sample GPX files in `test/fixtures/`, but **never commit the user's real runs** to a public repo — use synthetic or anonymised fixtures.
- Mobile-first UI: designed for iPhone 14 in Safari / home-screen mode.

## How we work together (read this first in a new chat)

**The user** is not a developer and is learning; explain changes in plain language, short and concrete. They write short, informal messages; answer in English. They test everything on their iPhone (installed PWA) and sometimes on a narrow laptop window.

**Two kinds of requests:**
- **Clear change** ("make X smaller", "remove Y", "add Z"): just build it in the app, test, push, report. Don't ask for confirmation.
- **Taste / look & feel** ("suggest a few styles", "I don't like how X looks", "more whimsical"): first make **3–5 options on the design canvas** (always include "Now" for comparison, same made-up data in every option, one short note per option), let the user pick or mix, then build the choice. The user often picks one element from several options; implement exactly what they name and nothing else they didn't mention (e.g. when they liked option 4's colours they said explicitly not to take its other shape changes).

**Design canvas** (artifact slug `5765e8ad-7f9e-4cfc-a19b-8c6a22fa3688`): rows of boards (`project/*.dc.html`, 390 px wide phone screens) plus `project/canvas.json` (board positions, titles, row title notes and pink explanation notes; new rows go below the last one, ~1400 px apart for 1000 px tall boards). Workflow:
1. `read_file` `project/canvas.json` (the canvas itself sometimes saves a version, so always start from the live one) and save it to the scratchpad.
2. Write a **self-contained** Python generator in the scratchpad (inline styles, Inter from Google Fonts is fine on the canvas only; each board loads `./support.js` and has an `<x-dc>` wrapper + `DCLogic` script like the existing boards). The scratchpad gets wiped between sessions, so don't rely on old generator scripts.
3. Add boards + notes to `canvas.json`, then `publish_files` in **patch** mode: first `canvas.json` + one board, then the rest (pass the returned version as `base_version`).
4. Give the user a link like `https://claude.ai/artifact/BnxFqnk6dar8QQSKbCaQAj#artboard-<BoardName>` and a short table of the options.
Pending on the canvas: row **"Whimsical — drawn extras on the new colours"** (A Doodles, B Paper bits, C Trail, D Little runner; the user likes the paper cut-out direction most) — waiting for the user to pick elements. The Laps tab design was parked by the user ("leave the laps tab for now").

**Every code change, in this order:**
1. Build in small steps; keep code simple and commented (the user reads it).
2. `export PATH="$HOME/.local/node/bin:$PATH" && npx tsc --noEmit --noUnusedLocals && npm test && npm run build` — all must pass; add/adjust tests for analysis, parsers and page HTML (pages are HTML strings, so tests check the markup).
3. Update this file (decision in the UX section, status/milestone in Current status, new open questions).
4. Commit with `~/.local/gitpkg/bin/git` (message describes the change; end with the `Co-Authored-By` line the session asks for), then `git push`.
5. **Verify the deploy** before saying it's live: poll `https://api.github.com/repos/Pinky463/run/actions/runs?per_page=1` with curl (no `gh` here) until the run for the pushed commit is `completed`/`success`. If only the `deploy-pages` step failed, push an empty commit "Redeploy (previous Pages deploy step failed)" and check again.
6. Report: what changed (plain words, bullets/table), that tests + build passed, that it's live, and honestly what was **not** visually checked (there is no browser here, so UI is only verified by tests — ask the user to look on their phone).

**Privacy rules (always):**
- Never commit the user's real runs/FIT/GPX/JSON files; tests use synthetic fixtures (FIT fixtures are built with the SDK's Encoder). If the user shares a file to inspect, keep it outside the repo and only print its structure, never coordinates.
- Never put the user's name or real email anywhere (commits use the GitHub noreply address set in the repo config).
- No new network requests except OSM tiles (which can be switched off); fonts/assets must be bundled locally, never loaded from a CDN in the app.
- Dev servers localhost only unless the user confirms home Wi-Fi.
- Don't create or change SSH keys/config yourself; the user does that (ask them to run commands with `!`).
- Ask before adding a dependency (say what it is, its size and licence).

## Working agreement

- Start each piece of work by proposing a short plan; build in small steps the user can test on their phone.
- After a milestone, update **Current status** below.
- Ask before adding dependencies or changing a decision listed above.

## Current status

- **Stack confirmed:** Vite + TypeScript (no framework), vite-plugin-pwa, Vitest; later Leaflet, uPlot, idb.
- **Hello-world PWA scaffolded** (2026-12-06): `index.html`, `src/main.ts` (status page: standalone / service worker / persistent storage / online), `vite.config.ts` (PWA manifest, `base: './'`), icons in `public/icons/`, GitHub Pages workflow in `.github/workflows/deploy.yml`. Placeholder name "Runlog", English UI (not yet confirmed by user).
- **Dev machine:** user has no sudo. Node.js v26.14.0 is installed in `~/.local/node` (official tarball, checksum verified) and is **not on PATH**, so prefix commands with `export PATH="$HOME/.local/node/bin:$PATH" &&`. git 2.51 is unpacked from Ubuntu's .deb into `~/.local/gitpkg`; use the wrapper `~/.local/gitpkg/bin/git` (sets GIT_EXEC_PATH).
- Deps installed (vite 8, typescript 7, vite-plugin-pwa 2, vitest 5). `npm run build` works; served correctly on localhost. 4 moderate npm-audit warnings in build-time-only deps (glob/minimatch via workbox-build), accepted.
- Dev servers are localhost-only by default; `npm run dev:phone` exposes on the LAN, used only on the user's home Wi-Fi.
- **Design canvas** (made-up data, private to the user): https://claude.ai/artifact/BnxFqnk6dar8QQSKbCaQAj — see "How we work together" below.
- **Hosted** (2026-12-06): public repo **Pinky463/run**, GitHub Pages via Actions (`.github/workflows/deploy.yml` runs tests + build on every push to main) → **https://pinky463.github.io/run/**. To publish: commit and `git push` (with the wrapper above). Repo-local git config: author `Pinky463` with the GitHub noreply address (never use the user's real email); `core.sshCommand` uses the deploy key `~/.ssh/github_run` (write access to this repo only) and the pinned host key in `.git/github_known_hosts`. The user's GitHub email settings keep their address private.
- **GPX parser done** (2026-12-06): `src/parsers/gpx.ts` is a tolerant tag scanner (no DOMParser), so it also reads invalid XML such as OutRun 2.x's unescaped names. Returns `ParsedTrack` (`src/model/run.ts`): segments kept separate (pauses), `startTime` = first point's time, times without timezone = UTC, invalid points skipped with warnings, partial times handled (≥90% timed → drop untimed, else ignore times). `src/analysis/distance.ts`: haversine + `trackDistance` (no distance across segment gaps). 37 tests in `test/` with synthetic fixtures (`?raw` imports, no @types/node needed).
- **Research on formats** (from source code): OutRun 2.x uses GPXKit (no XML escaping of name/desc; no HR/speed exported); OutRun 1.3 uses CoreGPX (metadata time = export time; one trkseg per active section). WorkoutGPX is closed source; its format is still assumed (`test/fixtures/standard-hr.gpx`).
- **Build plan** (agreed 2026-12-06), each step testable:
  1. ~~GPX parser + tests~~
  2. ~~Import + storage + Runs page~~ (done 2026-12-06): `idb` added (approved). `src/storage/db.ts` (`runStore`; DB "runlog", stores `runs` + `settings`), `src/import/importRuns.ts` (buildRun, findDuplicate: start ±1 min & distance ±5%, or for untimed: first point ≤25 m & distance ±1%), `src/analysis/stats.ts` (distance, duration excl. pauses, pace, elevation gain with 2 m hysteresis), `src/analysis/weeks.ts` (local-time calendar/week helpers), `src/ui/runsPage.ts` (activity calendar, km/week chart, month list; HTML strings, user text escaped with `esc`), `src/main.ts` (shell, tab bar, event delegation via `data-action`). Runs is the start tab until Today exists. Runs without a type use `--untyped` (now warm grey). File input has no `accept` filter (iOS greys out .gpx otherwise). No way to delete a run yet. 57 tests.
  3. ~~Run detail~~ (done 2026-12-06): Leaflet + @types/leaflet added (approved; OSM tiles are the only network requests). `src/analysis/privacy.ts` (`trimEnds`: cuts exactly at the zone distance, keeps segments, [] if run ≤ 2× zone → map not shown at all), `src/analysis/splits.ts` (`kmSplits`, interpolated boundaries, pauses excluded, last piece <50 m dropped), `src/ui/runPage.ts` (map, 4 stat tiles, edit form for name/type/note, delete with confirm, splits bars), `src/ui/runMap.ts`, `src/ui/colors.ts`. Opening a run pushes a history entry (browser back closes it). Privacy zone read from `settingsStore` key `privacyZone` (default 400; UI in step 5). `test/fixtures/sample-5k.gpx` is a synthetic 5 km loop for trying the map (other fixtures are shorter than 800 m, so their map is hidden). 69 tests.
  4. ~~Today + Plan~~ (done 2026-12-06): `src/model/plan.ts` (`PlannedRun`: id, date "YYYY-MM-DD", distance km, type?, skipped?), DB version 2 adds store `plans` (`planStore`). Run↔plan link is computed by same local day (`src/analysis/plans.ts`), not stored; on import a run without type gets the plan's type (`applyPlanType`, inside `importFiles`). Shared `src/ui/calendar.ts` ("activity" look on Runs, "detailed" on Today/Plan; separate view state per page; "Today" button appears when another month is shown). `src/ui/todayPage.ts` (hero card in type colour: Import/Skip → Done/Undo; Rest day), `src/ui/planPage.ts` (upcoming list grouped per week with subtle planned km (`plansByWeek`), drag via `src/ui/calendarDrag.ts` + `movePlan`; form with type radio pills, validation; distance field starts empty, no default). Today is now the start tab. Run detail shows "Planned X km Type · ran Y km". Overlays (run detail, plan form) push a history entry. 82 tests.
  5. ~~Pace graph, intervals, backup, Settings~~ (done 2026-12-06, no new dependencies): `src/analysis/profile.ts` (`buildProfile`: cumulative distance/running time per point, drops points >10 m/s, pace smoothed over ±15 s; `timeAt`, `intervalStats`, `bins`). `src/ui/paceGraph.ts` (plain SVG, faster = higher, 5–95% pace range, elevation shape behind), `src/ui/intervalControl.ts` (pointer-drag handles, tap moves nearest, min 50 m, updates without full re-render). Run detail tabs Splits / Graph / Interval (tabs only when the run has times); the interval is highlighted on the map via `visibleSlice` (never inside the privacy zone). `src/import/backup.ts` (JSON `{app:'runlog', version:1, runs, plans, settings}`; import merges by id, skips broken items, asks to confirm). Export uses the share sheet (`navigator.share` with a file) or falls back to a download; `lastBackup` stored in settings. `src/ui/settingsPage.ts` (privacy-zone slider 0–1000 m, backup, storage status), opened from a gear on Today. Today shows a backup reminder when there are runs and no backup for 14 days. 100 tests.
  7. ~~FIT import~~ (done 2026-12-07, approved): dependency **`@garmin/fitsdk`** (Garmin's official FIT SDK, FIT Protocol License, no sub-dependencies). `src/parsers/fit.ts` (`parseFit`: record messages → points with time, elevation, heart rate; positions from semicircles; timer stop/start events → segments, points while paused dropped; name from the workout message, sport from the session; no GPS → clear error "treadmill or indoor run?"), `src/parsers/fitHeader.ts` (`looksLikeFit`: ".FIT" in the header). `importRuns.readRunFile` detects FIT by its bytes, not the file name, and **lazy-loads** the decoder (separate ~65 kB gz chunk, precached for offline). `Run.source` is `'gpx' | 'fit'`. Tests build a synthetic FIT file with the SDK's Encoder (no binary fixture). Intended for the user's **Runna** export (a folder of FIT files + an `activities.json` with long number lists, format not yet inspected). 125 tests. Awaiting a test with a real Runna FIT file.
     **Laps** (2026-12-07): `parseFit` also reads lap messages (`Lap` in `src/model/run.ts`: start, distance, timer duration, intensity warmup/active/interval/rest/recovery/cooldown, workout-step name via `wktStepIndex`, avg/max HR); kept on `Run.laps` only when there are >1. Run detail gets a **Laps** tab (between Splits and Graph) only then: rows with kind ("Rep N" / step name / Warm-up …), distance · time · ♥, pace and a speed bar; reps in the run's type colour (Intervals pink if untyped), other laps quiet grey; header "N reps · avg pace" for structured workouts, else "N laps". Runs imported before this have no laps (delete + re-import). 127 tests.
  6. ~~Hosting~~ (done 2026-12-06, see above). Next: user installs it on the iPhone (Safari → Share → Add to Home Screen) and tests with real runs.

## Open questions for the user

- A real **OutRun** GPX imported fine on the iPhone (2026-12-06, user's own file, not in the repo). Still needed: a **WorkoutGPX** export to test with (its format is still assumed).
- App name? ("Runlog" is a placeholder.) UI language is decided: English.
