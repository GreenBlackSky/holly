# Holly — roadmap

What is planned, roughly in order, then what has changed since the port.

## Drafting the day

Not to be implemented until asked. Today the whole list is picked at once
(`pickToday` in `lib/today.ts`, run by `ensureToday` each morning and by
Redraft). Instead, the day is drafted a card at a time:

- **The deal.** The house deals three task cards. You take any of them —
  one, two or all three (decided 2026-12-18); each card taken joins the
  day's list at once and its steps count against the budget, and the rest
  stay on the table. A card that no longer fits the steps left is shown
  as too big and can't be taken. When the table is empty, or nothing on it
  fits, three new cards are dealt; Redraft deals them sooner. This goes on
  until the budget is full or nothing left fits. Cards are drawn from the same pool and with the same weights as today: tasks
  at least a third of the way through their interval, more likely the more
  overdue, and never one bigger than the steps still free. If fewer than
  three fit, fewer are dealt.
- **A good hand.** At least one card in each deal is the most overdue task
  that fits, so the urgent work is always on offer; the others are drawn at
  random by weight. At most one never-done task is dealt per hand.
- **What is placed for you.** As now, tasks already done today and free
  tasks (0 steps) that are due go on the list without a card.
- **Redraft** deals three new cards in place of the ones still on the table
  (those go back into the pool, but not into the very next deal). It no longer throws away cards already taken. It can be used as
  often as you like (decided 2026-12-17).
- **Stopping early.** "Enough for today" ends the draft under budget. Add a
  task… (the picker) stays for choosing a particular task outside the deal.
- **"Draft for me"** fills the rest of the budget at once, the old way, for
  mornings with no time to choose. It stays (decided 2026-12-18).
- **The cards** (chosen from mockups, 2026-12-17) are architect's drawings:
  a square tile of blueprint paper with the task's room drawn from the
  floor plan, its real shape, windows and doors (each door with a swing),
  filled with the room's lamp state. The room's furniture is drawn in
  plain lines and the thing the task is about in gold (the tub, the bed;
  gold hatching for a floor), from the room's type and the task's target
  (see "Room types and furniture" under "Changed since the port").
  Dimension lines along two edges (ticks only: the plan has no real
  units). In the corners: the task's number (`No.07`, worked out from the
  order tasks were created, nothing saved), its steps in a gold disc, and
  its kind of work as a symbol. Across a late task's plan, a rotated stamp
  in the lamp's colour ("9 DAYS LATE"); tasks on track have no stamp.
  Below the tile: the room in typewriter capitals, the task's name, and
  how often it repeats. The card's border takes the lamp's colour.
- **The morning.** On the first open of a new day, Draft the day opens on
  the deal instead of a finished list.

Saved format: `today/current` stays `{date, budget, ids}`, and each card
taken is saved at once, so closing the app mid-draft loses nothing but the
hand on the table. The hand itself is not saved (decided 2026-12-17): a new
one is dealt on reopening. Old backups keep importing; nothing new must be
saved. The dealing is a pure function beside `pickToday` (`dealHand`, with
a seeded `Math.random` in tests).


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
- Room types and furniture (2026-12-18). In the plan editor, + Room and
  Room… open a form for the room's kind (kitchen, bathroom, toilet,
  bedroom, living room, study, hall or other), its name and its furniture.
  Choosing a kind suggests the name (when the name is empty or another
  kind's name) and ticks that kind's pieces; any piece can be left out or
  added from the other kinds. A room with no kind yet gets the one its name
  suggests. The suggested sets:

  | Kind        | Furniture                                                   |
  | ----------- | ----------------------------------------------------------- |
  | Kitchen     | counter with sink, stove and oven, fridge, table and chairs |
  | Bathroom    | bathtub (or a shower, among the other pieces), sink with mirror, toilet |
  | Toilet      | toilet, small sink                                          |
  | Bedroom     | bed, nightstands, wardrobe                                  |
  | Living room | sofa, armchair, coffee table, shelves                       |
  | Study       | desk and chair, bookshelf                                   |
  | Hall        | coat rack, shoe rack, mat                                   |
  | Other       | none                                                        |

  The pieces are fitted into the room's real shape each time it is drawn:
  backs to the walls, clear of where doors swing, tall pieces away from
  windows, the stove by the counter and the nightstands beside the bed;
  what doesn't fit is left out. The estate draws them, with a Hide
  furniture / Show furniture switch (per device, on to start with). A task
  has a "What needs care" choice in its form: the floor, the windows, the
  doors, a piece of its room, or nothing; left alone, it is guessed from
  the name ("Scrub the tub" → the bathtub). Nothing shows the target yet:
  it is for the cards of Drafting the day. Saved: optional `type` and
  `furniture` on a room, `target` on a task; old backups import as before.

## Fixed during the port

- Rooms, and Stats' rooms × categories cells, whose tasks were all never
  done were drawn solid black (the original had no colour for that state).
  They now use the plain floor colour.
- Undoing a room deletion in the plan editor now also cancels what was to
  happen to its tasks.
- A question asked from inside the task form (a new category) used to open
  below the form, out of sight; now the form hides while the question shows.
