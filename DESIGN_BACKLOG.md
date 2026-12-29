# Design and engineering backlog

The working list for `CLAUDE.md`, section 8. Check it before adding anything, move finished work to **Shipped**, and score only from evidence. Use invented names and amounts.

Severity: **high** blocks, confuses or slows a common task. **Medium** is felt often. **Low** is polish.

## Scores

| Cycle | Flow speed | Logic reliability | Apple HIG craft | Motion fluidity | Visual polish | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 0, before any work | 4 | 6 | 3 | 2 | 5 | Code reading and browser screenshots only. Nothing had been run on a phone or emulator. |
| 1 | 8 | 8 | 8 | 8 | 8.5 | Every page opened on an Android emulator in light, the main ones in dark, and in the browser at 320, 390 and 1280 px in English and Arabic. A release build measured with 5,000 entries. 150 browser tests, 16 signed-in browser tests, 348 unit tests. |

Target: 9.5 in every category. An open high-severity item caps its category at 6, an open medium one at 8, and anything untested on a real device at 9.

## Open

| Id | Severity | Area | Where | Problem | Next step |
| --- | --- | --- | --- | --- | --- |
| F10 | medium | Speed | Tabs | Going back to a tab builds its page again and starts at its top. | Keep the main pages while the app is open. |
| L3 | medium | Logic | `sync.ts` | Two devices that write in the same instant can still overwrite each other, and the same record changed on two devices keeps the later change. | Needs a database change, so it waits for the owner. |
| V2 | low | Visual | Android, with a keyboard attached | The focus highlight on round buttons is square. | React Native draws it; look again after an update. |

## Shipped

| Cycle | Id | What changed | Checked with |
| --- | --- | --- | --- |
| 0 | — | Personal money: what each person has left in cash and on the card. | 20 unit tests, 138 browser tests |
| 1 | A1 | One `Icon`: SF Symbols on iPhone, Material Symbols on Android, SVG in browsers. Categories have icons of their own. | Emulator, browser |
| 1 | A2 | The lock screen fills the phone, follows the theme, and shows its button only when there is something to do. | Emulator with a PIN, 4 unit tests |
| 1 | A3 | Large titles that shrink into the bar. No slogans or footers. One name per page everywhere. | Emulator, browser |
| 1 | A4 | Forms are sheets with a grabber and drag to close, and dialogs in wide windows. Errors sit at their field. | Emulator, browser tests |
| 1 | A5 | One More button per row, the same menu on a long press, and a detail sheet on a tap. | Emulator, browser tests |
| 1 | A6 | Tokens for space, corners, type and color in `theme.ts`. | Type check |
| 1 | A7 | The clock and Android's buttons change color with the theme. The Expo packages for them only set flags that newer Android versions ignore, so the app's own native module does it. | Release build on the emulator: 6 of 6 light starts, 3 of 3 dark starts, 12 theme changes |
| 1 | F1, L2 | The workspace loads once. Changes show at once, are saved in the background, survive a lost connection on phones, and say when they are not saved yet. | 16 signed-in browser tests, unit tests |
| 1 | F2 | A grouped More sheet with search. Enter opens the best match. | Emulator, browser tests |
| 1 | F3 | The phone's own date and month pickers. | Emulator |
| 1 | F4, F5 | An unfinished form is offered again. The first field has the focus, with Previous, Next and Done above the keyboard. | Emulator, browser tests |
| 1 | F6 | Deleting happens at once with Undo. Only accounts and projects ask first. | Emulator, browser tests |
| 1 | F9 | Templates can be edited. The receipt scanner shows the photo next to the form. | Unit tests, browser |
| 1 | M1 | Rows and buttons give way on touch, with a light haptic on commits. | Emulator, by eye |
| 1 | M2 | Skeletons in the shape of the page instead of a spinner. | Browser |
| 1 | M3 | Messages float above sheets and above the keyboard, can be flicked away, and wait longer when the phone asks for it. | Emulator, browser |
| 1 | M4 | Balances roll to their new value, after the sheet has left. They stand still when motion is reduced. | Emulator, unit tests |
| 1 | L1 | The app opens at once without a connection, from an encrypted copy on the phone, and saves what was added when the connection is back. | Emulator with a stand-in server, unit tests |
| 1 | L4 | 5,000 entries. Frames take as long as in Android's own Settings app on the same emulator (85 ms median for both), and the calculations of a page under 3 ms on a PC. | Release build on the emulator |
| 1 | F7 | Filters and search stay while the app is open, and are gone for the next person. | Browser test |
| 1 | F8 | Empty pages offer starters such as Cash, Salary or Rent that only need an amount. Without an account, the app asks for one first and then goes on to the bill. | Browser test, unit tests |
| 1 | V1 | 200% text on the main pages and sheets. | Emulator |
| 1 | L5 | Amounts, dates and rates read Arabic digits and separators everywhere. CSV errors name the row. | Unit tests |
| 1 | L6 | Money rules corrected: transfers and repayments between currencies, installment counts, what is left on agreements, repeated Save presses. | Unit tests |

## Not tested yet

- The phone flows in `tests/device/flows` and the desktop smoke test were rewritten for the new screens but not run.
- iOS: no Mac here, so nothing has been seen in an iOS Simulator. The workflow in `.github/workflows/iphone-checks.yml` can run it.
- Haptics, frame rate and gesture feel need a real phone.
- The Arabic wording needs an Arabic reader.
