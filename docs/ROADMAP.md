# Holly — roadmap

What is planned, roughly in order, then what has changed since the port.

## Drafting the day

Not to be implemented until asked. Today the whole list is picked at once
(`pickToday` in `lib/today.ts`, run by `ensureToday` each morning and by
Redraft). Instead, the day is drafted a card at a time:

- **The deal.** The house deals three task cards. You take one; it joins
  the day's list and its steps count against the budget. Three new cards
  are dealt, and so on until the budget is full or nothing left fits. Cards
  are drawn from the same pool and with the same weights as today: tasks
  at least a third of the way through their interval, more likely the more
  overdue, and never one bigger than the steps still free. If fewer than
  three fit, fewer are dealt.
- **A good hand.** At least one card in each deal is the most overdue task
  that fits, so the urgent work is always on offer; the others are drawn at
  random by weight. At most one never-done task is dealt per hand.
- **What is placed for you.** As now, tasks already done today and free
  tasks (0 steps) that are due go on the list without a card.
- **Redraft** deals three new cards in place of the current hand (the
  cards passed over go back into the pool, but not into the very next
  deal). It no longer throws away cards already taken.
- **Stopping early.** "Enough for today" ends the draft under budget. Add a
  task… (the picker) stays for choosing a particular task outside the deal.
- **"Draft for me"** fills the rest of the budget at once, the old way, for
  mornings with no time to choose.
- **The cards.** Each shows the task, its room (with the room's lamp state)
  and kind of work, its steps, and how late it is, on the cream paper of
  the staff notes, in the house's typewriter and hand.
- **The morning.** On the first open of a new day, Draft the day opens on
  the deal instead of a finished list; the staff note fits the moment ("the
  house has laid out three cards for you").

Saved format: `today/current` stays `{date, budget, ids}`, and each card
taken is saved at once, so closing the app mid-draft loses nothing but the
hand on the table. The hand is dealt again on reopening. Old backups keep
importing; nothing new must be saved. The dealing is a pure function beside
`pickToday` (`dealHand`, with a seeded `Math.random` in tests).

To decide when it is built: whether Redraft is unlimited, limited per day,
or costs a key; whether the hand is saved so reopening shows the same three
cards (an optional `hand` field on `today/current`, ignored by older
versions); and whether "Draft for me" stays or the old pick goes away.

## Focus sessions (pomodoro)

Not to be implemented until asked. Pomodoro-like mechanics for actually
doing the day's tasks: start a timed work session on a task from Draft the
day (25 minutes by default), then a short break (5 minutes), with a longer
break after every four sessions. A running session shows a countdown, can
be paused or abandoned, and finishing the task during it marks it done as
today. In the house's wording, perhaps a candle or lamp burning down while
you work. To decide when it is built: the lengths (fixed or set in the
app), whether finished sessions are saved (a new `sessions` collection,
which must not break existing backups) and shown on The ledger, and a sound
when time is up (the screen may be off on the phone).

## Ideas, not decided

- Unit tests for `lib/tasks.ts`, `lib/today.ts`, `lib/house.ts` and the plan
  geometry (all pure functions; `pickToday` needs a seeded `Math.random`).

## Changed since the port

- Renamed from Home Rounds to Holly and restyled (2026-10-31): midnight
  navy with lamp gold, Cormorant Garamond headings over Figtree, the floor
  plan drawn as a blueprint with typewritten room names, rooms lit like
  lamps (lit, burning low, needs care, dark). Points are called steps;
  Shuffle is Redraft; the screens are Draft the day, All tasks, Kinds of
  work, The estate and The ledger. It stays always dark: a light mode was
  dropped from the roadmap (2026-12-16).
- New touches, all computed from the saved data (nothing new is saved): a
  day counter (Day 1 = the first task or completion), a handwritten note
  from the staff on Draft the day (a welcome on a fresh install, "the house
  rearranged itself overnight" each morning, a word of encouragement, "the
  house is in order" when the day is done), lamps lit counted on The
  estate and The ledger, keys (days on which the steps done reached the
  budget), and a sealed letter on the rare day every lamp is lit and the
  day's list is done.
- Data saved under the old name (`home-rounds.db.v1`, `home-rounds.ui`) is
  copied over on first start, and backups made under the old name
  (`"app": "home-rounds"`) still restore.
- Firebase Hosting: the app is served over https from its own Hosting site
  (`holly-gbs`, in the shared Firebase project), so the phone installs it as
  a PWA. GitHub Actions runs the tests on every push, deploys a preview
  site for each pull request, and deploys the live site when a version tag
  (`v1.0.0`…) is pushed on main (`.github/workflows/`).
- Google sign-in and sync (2026-12-16), as in the sibling apps: optional
  sign-in on The ledger's Account card. Signed in, the house lives in
  Firestore under `users/{uid}/apps/holly/`, the same documents as in this
  browser, with an offline copy on the device, so the phone and the
  computer see the same tasks. Signed out, the app uses this browser's own
  data, as before. On signing in, what this browser holds that the account
  hasn't seen is merged in: a task in both places keeps every completion
  from both, the floor plan saved last wins, the list drafted for the later
  day wins, and kinds of work from both are kept. Backups act on the
  account while signed in. Known limits: a document changed on two devices
  while one is offline keeps whichever syncs last; and a device that opens
  with yesterday's list in its offline copy may draft a new list before
  the server's arrives, replacing one drafted elsewhere that morning.

## Fixed during the port

- Rooms, and Stats' rooms × categories cells, whose tasks were all never
  done were drawn solid black (the original had no colour for that state).
  They now use the plain floor colour.
- Undoing a room deletion in the plan editor now also cancels what was to
  happen to its tasks.
- A question asked from inside the task form (a new category) used to open
  below the form, out of sight; now the form hides while the question shows.
