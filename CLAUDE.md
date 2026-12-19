# CLAUDE.md — Holly (cleaning)

Recurring cleaning tasks on a floor plan of the house, with a daily budget
of steps. Tabs (code ids in brackets): Today "Draft the day" (`today`),
List "All tasks" (`list`), Kinds "Kinds of work" (`cats`), Estate "The
estate" (`rooms`), Stats "The ledger" (`stats`). Dev server port 5181, test
preview port 4181.

The look ("Lamplit"): a cared-for house at night, always dark. Midnight
navy (`--bg` #121A2B) with one lamp-gold accent (`--accent` #E2B05A);
Cormorant Garamond headings over Figtree; the floor plan on blueprint
paper (`.blueprint`, `--plan`) with typewritten capitals (Courier Prime);
a rare handwritten letter (Caveat) on cream paper (`--paper`).
Rooms are lit like lamps: lit (on track), burning low (due soon), needs
care (overdue), dark (never done). The wording is a quiet manor: "steps"
for points, Redraft for Shuffle, a day counter. The inspiration is a
puzzle game about a manor; keep it unnamed and its names, rooms and art out
of the repo — the feel only.

It began as a single-file claude.ai artifact (~1,000 dense lines) called
Home Rounds and was ported to TypeScript and Svelte, matching its screens
and behaviour. It was then renamed Holly and restyled; see
`docs/ROADMAP.md` for what changed.

## The workspace (read this first)

This repo is developed inside an npm workspace: a parent folder, not in any
repo, whose `package.json` lists this project with a few others and holds
the one shared install. The app stands alone and shares no code with them.

- Some files are deliberately the same in sibling apps of the workspace
  and are kept in step by hand: `eslint.config.js`, `.prettierrc.json`,
  `src/lib/db/` (the database layer, except `index.ts`), `scripts/icons.mjs`.
- Install only from the workspace root: `npm install` there. Never run
  `npm install` inside a project (it would create a stray lock file and a
  local `node_modules` that shadows the shared one).
- Every project pins the same tool versions (exact versions in each
  `package.json`). An upgrade is done in all of them at once, then
  everything is tested: `npm test` from the workspace root.
- Machine-specific and personal notes live in the workspace's own
  CLAUDE.md, outside the repos. Keep this file free of them.

## Environment and tools

- Node 22. Editor settings (`.vscode/`) are git-ignored and machine-specific.
- Svelte 5 with runes (`$state`, `$derived`, `$effect`, `$props`); shared
  reactive state lives in `.svelte.ts` modules. TypeScript 6, Vite 8,
  `@sveltejs/vite-plugin-svelte` 7, svelte-check 4. Playwright is pinned to 1.56.1; first run needs
  `npx playwright install chromium`.

## Code style

- **Prettier** formats everything (100 columns, single quotes,
  `prettier-plugin-svelte`). **ESLint** lints (recommended JS,
  typescript-eslint and Svelte rules, plus `curly: all`, `one-var: never`,
  `prefer-const`, unused names only with a leading `_`, `no-nested-ternary`
  as a warning — there are none; don't add any).
- Before finishing a change: `npm run format`, `npm run lint` (0 errors),
  `npm run check` (0 warnings), `npm test`.
- Spelled-out names, named constants instead of magic numbers, small
  functions. Short names remain only where they are part of the saved data
  (`pts`, `cat`, `every`, `unit`, `done`, `x1/y1/x2/y2`, `pts` of a room).
- Values saved to the database go through JSON (`db/local.ts`), which also
  copes with Svelte's reactive proxies — never `structuredClone` them.

## Data

Saved through `src/lib/db` — a small Firestore-shaped API (`doc`,
`collection`, `get`, `set`, `update`, `delete`, `onSnapshot`, `orderBy`,
`limit`). Signed out it is `LocalDatabase`: one localStorage key,
`holly.db.v1`, holding `{format, version, app, exportedAt,
collections}` — exactly the backup file format. Data under the old name's
key, `home-rounds.db.v1`, is copied to it on first start (`db/index.ts`).
Backups carry `"app": "holly"`; backups with `"app": "home-rounds"` restore
too (`DataCard.svelte`, so the shared `db/backup.ts` stays unchanged).
Backups act on whichever database is in use (the account when signed in).
Signed in it is `FirebaseDatabase` (see the Firebase section below).
Code and saved data keep the plain names: `points`/`pts`, `cats`, `rooms`.

The saved format must not break (existing backups must keep importing):

- `tasks/{id}`: `{name, room, cat, every, unit: 'd'|'w'|'m'|'y', pts, done:
number[] (ms), created, target?}`. `unit 'y'` means _times_ a year. Old
  category ids `windows`/`doors` are mapped to `glass`/`surfaces` on load.
  `target` (what the task is about: a piece id, `floor`, `windows`,
  `doors` or `none`) is optional; missing or `''` means guessed from the
  name (`guessTarget`).
- `plan/main`: `{rooms: [{id, name, pts: [[x,y]…], type?, furniture?}],
features: [{id, type: 'window'|'door', x1, y1, x2, y2}], updated}` —
  rooms are rectilinear polygons on a whole-unit grid; features lie on
  walls. A room's `type` and `furniture` (piece ids) are optional; unknown
  ids are ignored. Furniture positions are never saved: they are fitted
  into the room each time it is drawn (`lib/plan/furniture.ts`).
- `today/current`: `{date: 'YYYY-MM-DD', budget, ids, own?}`. `own: true`
  means the budget was changed by hand for that day; otherwise the day goes
  by the estimate (`lib/load.ts`), whatever `budget` says. A list without
  `own` is from when the budget was a lasting setting (`leaveOldBudget`).
- `budgets/{date}`: `{budget}` — a past day's budget, recorded when the next
  day's list starts, so its key never changes; `budgets/before` is the old
  lasting setting, for the days before. Optional: old backups have none.
- `meta/categories`: `{items: [{id, name}]}` (missing → the defaults).
- UI choices (tab, room, category, hide never-done, show furniture, the
  day the draft was ended with "Enough for today") are per device in
  localStorage `holly.ui` (read from `home-rounds.ui` if that is all
  there is).
- The hand of cards dealt while drafting the day is never saved: only the
  cards taken, in `today/current.ids`.
- The day counter, lamps, keys and sealed letter (`lib/house.ts`) are
  computed from the tasks; they add nothing to the saved format.

## Project notes

- Target is an Android phone: an installable PWA, served from Firebase
  Hosting (site `holly-gbs`; CI in `.github/workflows/` tests every push,
  previews pull requests, deploys the live site on `v*` tags).
- Always dark: there is no light mode, and none is planned.


## Commands (in this folder; install happens in the workspace root)

```
npm run dev        dev server with live reload
npm run check      svelte-check
npm run lint       ESLint (lint:fix fixes what it can)
npm run format     Prettier
npm test           builds, serves on the preview port, runs Playwright
npm run build      dist/ — the finished PWA
npm run icons      PNG icons from public/icon.svg
```


## Shape of the app

- `App.svelte` shows one tab (`ui.tab`) and whatever covers the page
  (`ui.overlay`: the task form, the today picker or the plan editor; plus
  the question box and the toast). Forms take over the page instead of
  floating, and the page underneath is hidden — on a phone a floating form
  drifts when the keyboard opens.
- `lib/state.svelte.ts` holds `app` (tasks, plan, today, categories, the
  clock) and `ui`, subscribes to the database, and has every action.
- `lib/ui/dialog.svelte.ts`: `await dialog({...})` for questions; `toast()`
  for messages with optional Undo.
- The floor plan is drawn as an SVG string (`lib/plan/render.ts`) inserted
  with `{@html}`; everything user-typed in it goes through `esc()`. The
  editor (`components/PlanEditor.svelte`) keeps its draft in plain objects
  and redraws by hand on every pointer move; the geometry is in
  `lib/plan/edit.ts` and `geometry.ts`.
- Room labels are measured with the web font (Courier Prime); `main.ts`
  clears the label cache when the font arrives.
- Room types and furniture: `lib/plan/furniture.ts` has the types, the
  pieces, the fitting (`arrangeRoom`: backs to walls, clear of door
  swings, tall pieces off windows, what doesn't fit left out; cached) and
  the guesses (`guessRoomType`, `guessTarget`); `furniture-draw.ts` draws
  the pieces. The plan editor's Room… button and + Room open
  `components/RoomSheet.svelte`.
- `lib/house.ts` — the house's own touches, pure functions: `dayNumber`,
  `countLamps`, `keysEarned`, `letterArrives` (when the sealed letter shows
  on Draft the day). `components/SealedLetter.svelte` draws it.
- Drafting the day: each morning `ensureToday` saves only what is placed
  for you (`placedForYou`); `dealHand` (`lib/today.ts`, pure) deals up to
  three cards that fit the steps left; `state.svelte.ts` keeps the table
  (`table.cards`, not saved) and the actions (`ensureHand`, `takeCard`,
  `redraft`, `endDraft`, `resumeDraft`, `draftForMe`, which runs
  `pickToday`). A card is `components/DraftCard.svelte`, its drawing
  `lib/plan/card.ts`, its kind symbol `lib/kinds.ts`.
- The load: `lib/load.ts` (pure) — steps a day the house needs (`loadOf`:
  steps over days between), the day's budget made from it
  (`suggestedSteps`), the split by room or kind (`loadGroups`), and the
  real pace it is judged against (`pace`, `judgeLoad`). Shown by
  `components/StepsNeeded.svelte` (The ledger), `LoadNote.svelte` (All
  tasks), and in text on Kinds and The estate. It counts every task, also
  never-done ones that are hidden.
- Default tasks: `lib/default-tasks.ts` (pure) lists them by room kind,
  furniture, windows and doors, and for the whole home;
  `components/DefaultTasksSheet.svelte` (overlay `defaults`, opened from
  The estate) offers those a room doesn't have yet, by name.

Tests: `tests/smoke.spec.ts` with made-up data in `tests/sample-backup.json`
(not real data). `tests/helpers.ts` taps like a phone.
`tests/furniture.spec.ts` tests the fitting and guessing as plain functions,
`tests/today.spec.ts` the dealing (with a seeded random),
`tests/default-tasks.spec.ts` the default tasks, `tests/load.spec.ts` the load, `tests/house.spec.ts` when
the sealed letter comes.

## Google backend: Firebase (Hosting, sign-in and sync)

Hosting: one Firebase project shared with the sibling apps
(`.firebaserc`), one Hosting site per app serving its `dist/` as a PWA
(`firebase.json`), deployed by GitHub Actions.

Google sign-in is optional: `src/lib/db/auth.ts` (loads Firebase lazily;
pop-up, falling back to a redirect), `lib/account.svelte.ts`, a corner
button on Draft the day ("Sign in", or the account's initial as a
gold-ringed monogram that leads to the Account card) and the Account card
on The ledger. The project settings are in
`src/lib/firebase-config.ts`; `authDomain` is the app's own `.web.app`
address in production (its `/__/auth/handler` is an authorized redirect
URI of the project's Google OAuth client), the project's firebaseapp.com
address elsewhere. The service worker leaves `/__/` paths to the server.
Firebase is pinned to 12.x, the last line that supports Node 22;
`vite.config.ts` dedupes `@firebase/app`, since the workspace install can
hold a second copy.

Sync: signed in, the data is in Firestore under `users/{uid}/apps/holly/…`
with the same documents as locally, offline persistence on, loaded lazily
(`db/firebase.ts`); `db/index.ts` picks the database and `state.svelte.ts`
re-subscribes when it changes. Writes don't wait for the server (offline
they never would). On sign-in, this browser's data is merged into the
account (`db/merge.ts`, Holly's rules in `lib/merge-docs.ts`: tasks keep
every completion from both, the plan saved last wins, the later day's
list wins, kinds of work from both). localStorage also holds
`holly.db.signed-in` (the uid signed in last) and `holly.db.merged`
(fingerprints of what was handed over). The security rules
(`users/{uid}/…` for its owner only) are one set for the whole project and
are deployed from a sibling app; this repo has no `firestore.rules`.
`db/auth.ts`, `firebase.ts`, `merge.ts` and `backup.ts` are shared files.
Tests can't reach Firebase: the merge has plain tests
(`tests/merge.spec.ts`), the sync is checked by hand.

See `docs/ROADMAP.md` for what is planned.
