# Holly — roadmap

What is planned, roughly in order, then what has changed since the port.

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

- Unit tests for `lib/tasks.ts`, `pickToday`, `lib/house.ts` and the plan
  geometry (all pure functions; `dealHand` already has them in
  `tests/today.spec.ts`).

## Changed since the port

- Adding to the day from any list (2026-12-21): each task in All tasks, Kinds
  of work and The estate has a + that puts it on today's list; once there,
  the row says so and the button is an x that takes it off again. It
  replaces "+ Add task" on Draft the day, whose one long list could not be
  filtered. The Stats tab is now labelled Ledger, like its screen.
- Steps the house needs (2026-12-19): the steps a day the list asks for are
  worked out from the tasks (steps over days between, added up), and the day
  is drafted by that, plus about 10% spare and never less than the biggest
  task. There is no lasting budget setting any more: the steps button on
  Draft the day changes today only. The ledger shows the load by room or by
  kind of work, with the heaviest tasks of each; Kinds of work and The
  estate show it per kind and per room; All tasks says what the list asks
  for, and warns when that is much more or much less than the steps really
  done a day over the last 30 days (after two weeks of a list). Keys are
  checked against each day's own number, now saved (`budgets/{date}`); days
  before this go by the old setting.
- The daily note from the staff on Draft the day is gone (2026-12-19): it
  took space and said little. The sealed letter still comes on its rare day.
- Drafting the day (2026-12-18): the day is drafted a card at a time
  instead of picked at once. Each morning the list starts with only what
  is placed for you (done today already, free tasks that are due); the
  house deals three cards (`dealHand` in `lib/today.ts`), fewer only when
  fewer tasks fit the steps left: due work first, always with the most
  overdue, then never-done tasks, then ones done lately. Take any of them; the rest
  stay, too-big ones dimmed. A new hand comes when the table is empty or
  nothing fits; Redraft deals sooner and as often as you like (the cards
  passed over come back only to fill up the hand). "Enough for today" stops the draft
  (remembered per device for the day, `draftEnded` in `holly.ui`; "Draft
  more" picks it up again); "Draft for me" fills the rest the old way.
  The hand is not saved; `today/current` is unchanged. The cards are
  architect's drawings of the task's room (`lib/plan/card.ts`,
  `components/DraftCard.svelte`): its shape, windows, doors with their
  swing and furniture, what the task is about in gold, dimension ticks,
  `No.NN` (order of creation), steps in a gold disc, the kind of work as
  a symbol (`lib/kinds.ts`), and a "N DAYS LATE" stamp on late tasks only.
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
- Default tasks (2026-12-18). On The estate, "Default tasks…" under the
  chosen room's list (or the whole home's) offers the usual tasks it
  doesn't have yet, with how often and how many steps; untick any, add the
  rest at once, Undo takes them back. A room's list follows its kind, its
  furniture, and whether it has windows and doors; a room with no kind goes
  by its name. Pet tasks are offered for the whole home, not ticked. The
  lists are in `lib/default-tasks.ts`; the tasks added are ordinary ones.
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
  the name ("Scrub the tub" → the bathtub). The cards of Drafting the day
  draw it in gold. Saved: optional `type` and
  `furniture` on a room, `target` on a task; old backups import as before.

## Fixed during the port

- Rooms, and Stats' rooms × categories cells, whose tasks were all never
  done were drawn solid black (the original had no colour for that state).
  They now use the plain floor colour.
- Undoing a room deletion in the plan editor now also cancels what was to
  happen to its tasks.
- A question asked from inside the task form (a new category) used to open
  below the form, out of sight; now the form hides while the question shows.
