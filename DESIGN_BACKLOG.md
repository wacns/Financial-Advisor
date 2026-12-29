# Design and engineering backlog

The working list for `CLAUDE.md`, section 8. Check it before adding anything, move finished work to **Shipped**, and score only from evidence. Use invented names and amounts.

Severity: **high** blocks, confuses or slows a common task. **Medium** is felt often. **Low** is polish.

## Scores

| Cycle | Flow speed | Logic reliability | Apple HIG craft | Motion fluidity | Visual polish | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 0, before any work | 4 | 6 | 3 | 2 | 5 | Code reading and browser screenshots only. Nothing had been run on a phone or emulator. |

Target: 9.5 in every category. An open high-severity item caps its category at 6, an open medium one at 8, and anything untested on a real device at 9.

## Open

### Flow and process

| Id | Severity | Where | Problem | Next step |
| --- | --- | --- | --- | --- |
| F1 | high | `useWorkspace.ts` | Opening any page reloads the whole workspace from the server and shows a full-screen spinner, because loading depends on the route. | Load once per workspace; refresh quietly when the app comes back. |
| F2 | high | `App.tsx` | 26 pages sit in one flat menu, which opens at the top while its button is at the bottom. | Group them in a More sheet with search. |
| F3 | high | `Field.native.tsx` | Dates and months are typed by hand as `YYYY-MM-DD` on phones. | Native date picker. |
| F4 | medium | `EntryModal.tsx` | A form closed by accident loses what was typed. | Keep the draft and offer it again. |
| F5 | medium | `EntryModal.tsx` | No field has the focus when a form opens, and there is no Next or Done on number keyboards. | Focus the first field, add a keyboard bar. |
| F6 | medium | Transactions and others | Deleting needs a dialog and cannot be undone. | Delete at once, offer Undo in the pill. |
| F7 | medium | Transactions | Filters and search are forgotten when leaving the page. | Remember the last choices. |
| F8 | medium | Empty states | Most empty screens are one grey sentence. | One-tap starters. |

### Logic, state and architecture

| Id | Severity | Where | Problem | Next step |
| --- | --- | --- | --- | --- |
| L1 | high | `useWorkspace.ts` | A signed-in person without a connection is sent to the sign-in page and sees none of their data. | Open from a copy on the device, then sync. |
| L2 | medium | `useWorkspace.ts` | Every save waits for the server, and a second save meanwhile fails with "Please wait for the current save." | Show the change first, queue the writes, roll back on failure. |
| L3 | medium | `useWorkspace.ts` | The whole workspace is one row and the last writer wins, so two devices can overwrite each other. | Detect a newer row before writing. Needs care: no database change without the owner. |
| L4 | medium | Lists | Every transaction row is drawn at once in a scroll view, 50 at a time. | Virtualize and memoize. |

### Apple HIG craft

| Id | Severity | Where | Problem | Next step |
| --- | --- | --- | --- | --- |
| A1 | high | Everywhere | Icons are text characters such as ◈, ⇄ and ☰. | `Icon` with SF Symbols, Material Symbols and SVG. |
| A2 | high | `PrivacyGate.native.tsx` | The lock screen is laid out wrongly on phones. | Correct its layout and check it on the emulator. |
| A3 | medium | `App.tsx` | Each page starts with a slogan and a tagline, so the first number is far down. | Large title that collapses, no slogans. |
| A4 | medium | `EntryModal.tsx` | Forms are centered dialogs, not sheets. | Sheet with a grabber and drag to dismiss. |
| A5 | medium | Lists | Every row repeats four or five text buttons. | Swipe actions and a long-press menu, with one visible More button. |
| A6 | medium | Everywhere | Radius, spacing and type sizes are one-off numbers. | `theme.ts` tokens. |

### Motion, touch and state

| Id | Severity | Where | Problem | Next step |
| --- | --- | --- | --- | --- |
| M1 | medium | `Button`, `NavLink` | Pressing only changes opacity, with no haptic. | Spring press to 0.97, light haptic on commits. |
| M2 | medium | `App.tsx` | Loading is a generic spinner. | Skeletons in the shape of the page. |
| M3 | medium | `App.tsx` | Messages are a plain box that cannot be dismissed or acted on. | Floating pill with Undo. |
| M4 | low | Balances | Amounts jump when they change. | Rolling numbers, still when motion is reduced. |

## Shipped

| Cycle | Id | What changed | Checked with |
| --- | --- | --- | --- |
| 0 | — | Personal money: what each person has left in cash and on the card. | 20 unit tests, 138 browser tests |

## Not tested yet

- iOS: no Mac here, so nothing has been seen in an iOS Simulator. The workflow in `.github/workflows/iphone-checks.yml` can run it.
- Haptics, frame rate and gesture feel need a real phone.
- The Arabic wording needs an Arabic reader.
