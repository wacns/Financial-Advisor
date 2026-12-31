# Design and engineering backlog

The working list for `CLAUDE.md`, section 8. Check it before adding anything, move finished work to **Shipped**, and score only from evidence. Use invented names and amounts.

Severity: **high** blocks, confuses or slows a common task. **Medium** is felt often. **Low** is polish.

## Scores

| Cycle | Flow speed | Logic reliability | Apple HIG craft | Motion fluidity | Visual polish | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 0, before any work | 4 | 6 | 3 | 2 | 5 | Code reading and browser screenshots only. Nothing had been run on a phone or emulator. |
| 1 | 8 | 8 | 8 | 8 | 8.5 | Every page opened on an Android emulator in light, the main ones in dark, and in the browser at 320, 390 and 1280 px in English and Arabic. A release build measured with 5,000 entries. 150 browser tests, 16 signed-in browser tests, 348 unit tests. |
| 2 | 8.5 | 8 | 8.5 | 9 | 8.5 | Sheets, swipes, tabs and cold starts measured and filmed in a release build on the emulator. |
| 3 | 9 | 8 | 9 | 9 | 9 | Two code reviews and one tester: 38 findings, all fixed except L10. A design review besides. The changed pages seen on the emulator in light, dark and Arabic. 155 browser tests, 16 signed-in browser tests, 379 unit tests. L3 holds logic at 8. |
| 4 | 9 | 8 | 9 | 9 | 9 | Seven code reviews, the last five of the fixes themselves: every finding fixed except L16 and L17. 10,000 random histories of a plan compared with a separate model, with no difference. 839,475 made-up messages: the reader never stores an amount where the more careful of its earlier versions asked. The changed pages seen on the emulator in light, dark and Arabic. 162 browser tests, 16 signed-in browser tests, 428 unit tests. L3 holds logic at 8, and no real phone holds the rest at 9. |

Target: 9.5 in every category. An open high-severity item caps its category at 6, an open medium one at 8, and anything untested on a real device at 9.

## Open

| Id | Severity | Area | Where | Problem | Next step |
| --- | --- | --- | --- | --- | --- |
| L3 | medium | Logic | `sync.ts` | Two devices that write in the same instant can still overwrite each other, and the same record changed on two devices keeps the later change. | Needs a database change, so it waits for the owner. |
| L10 | low | Logic | Salary | With a month that does not start on day 1, salaries recorded by version 1.8.0 or older keep the calendar month they were given. The first one recorded after the update counts for the following month, so one month in between can show no salary. | "Change salary month" corrects each one. Changing them all by itself could undo a month someone chose, so it belongs in the release notes. |
| L11 | low | Logic | Transactions, templates | A copy of a transfer, or a transfer made from a template, loses its tags, note, time and place. | Carry them over in `ledger.ts`. |
| L16 | low | Logic | Subscriptions | Version 1.8.0 does not know which payments came up during a pause, so it shows them as owed. Saving the subscription there makes them owed here as well. | Ends when every device has the next version. Belongs in the release notes. |
| L17 | low | Logic | Capture | A currency the app does not have, as in "Tokyo lunch JPY 1200", is read as the chosen currency. "Kuwaiti dinars" are read as Bahraini ones. In "Card 4321 BHD 5 May Flower" the 5 is taken for a date and 4321 for the amount. The app asks for the amount more often than it has to, as in "Dinner 20 BHD 4 people": a question is better than a wrong amount. | The entry is shown for review before anything is saved. |
| A8 | low | Accessibility | Sheets on phones | Nobody has checked where a screen reader goes when a sheet opens and closes, or its gesture for going back. | The emulator has no TalkBack. Try it on a phone. |
| L12 | low | Speed | Long lists | Every save draws all visible rows again. | Not measurable so far. Look again if a phone drops frames. |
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
| 2 | F10 | The main tabs stay as they were left, and are prepared in the background, so a first visit is quick as well. | Release build: a tab's first opening is done in 0.3 to 0.7 s on the emulator, against more than a second before |
| 2 | M5 | A sheet follows a flick at the finger's speed, can be caught while it moves, and leaves the way it came. Rows swiped away close the gap. Switches slide. A row no longer lights up when it is only scrolled past. | Films of the release build, frame by frame |
| 2 | M6 | The start picture has the page's own color in light and dark, and the skeleton no longer waits for the app's code. | Release build, cold starts |
| 3 | L7 | Money rules corrected after a review: loan installments and repayments, schedules whose rhythm changes, salary months, what is still to pay, project milestones, equal rows in a CSV file. | Unit tests |
| 3 | L8 | Pressing Enter twice on a delete no longer hides its Undo. An adjustment can lower a balance. "BD" in a message is read as dinars. A new loan starts at what is owed. | A tester's 15 reproductions, unit tests |
| 3 | L9 | A second review of this cycle: a new limit keeps a budget's currency; a repaid loan rests and is due again when it owes money; paid milestones and what is left on agreements no longer move with the rates; a CSV file imported twice adds nothing, also with times like 9:30 and names that begin with a minus; "BD.500" is no longer read as 500; the suggested salary month follows the first day of the month; a project may have no start date. | Failing tests first, then unit tests |
| 3 | F14 | The first digit of an amount can be corrected without losing the zeros behind it. A question about a delete closes with its page. | Browser tests |
| 3 | F11 | Categories, colors and icons are picked, not typed. Accounts with the same name are told apart. A problem is shown at the field it is about. | Emulator, browser tests, unit tests |
| 3 | F12 | An account with records says why it cannot be deleted, and leads to all of its transactions. One without records, and a project, ask in one sentence. | Emulator, browser tests |
| 3 | F13 | Reminders are set with switches in Settings instead of a form with "yes" and "no". | Browser test, emulator |
| 3 | V3 | Smaller day headings with the weekday, one month control in the same place on every page, a line under a sheet's bar only while content passes under it, and forms named after the button that opens them. | Emulator, browser |
| 3 | V4 | In Arabic on Android, filter rows begin at their first chip. A field low on a page rises above the keyboard. | Emulator |
| 4 | L13 | Money rules corrected after a third review: loan repayments and project milestones, subscriptions that go on after a pause, missed bills counted once in the calendar, the forecast, and records in another currency. | Unit tests |
| 4 | L14 | Nothing typed is lost: long notes, templates, categories with parts, plans, and backups up to 64 MB. Rows of another account are left out of a CSV import, and the message says so. | Unit tests |
| 4 | F15 | The second half of a double press no longer reaches what is behind a closing sheet, and someone who keeps pressing Delete deletes one record. | Browser tests |
| 4 | F16 | Undo can be reached with the keyboard. A problem without a field of its own is always in view. | Browser tests |
| 4 | F17 | A correction in the middle of a number stays where it was typed. Back and a dragged sheet no longer disagree. Reduce Motion is followed while the app is open. | Unit tests, emulator |
| 4 | F18 | The month control of Transactions names the dates in the list, and a month takes their place. | Browser tests, browser |
| 4 | F19 | A warranty starts with one year. A credit card shows what is used, its limit and what is left. "Record income" is a short form with the salary month. The backup is a labeled button, and has one name. | Unit tests, browser |
| 4 | L15 | A subscription keeps the number and date of every payment through a pause, so taking one back asks for the right month, also when the phone was offline. Income follows its category under any name. Card numbers and dates in a message are not read as amounts: when two numbers could be the amount, the app asks. Tags that differ only in capitals are one tag. | Unit tests that failed before, a random comparison with a separate model |
| 4 | V5 | Overdue plans have a heading of their own. Amounts stay in their column. The same thing has one name and one icon: Edit, Type, Repeats, Overdue. | Browser |
| 5 | F20 | Start fresh in Settings: a new start without the history, or everything cleared. It shows what goes, offers a backup, asks once more and can be undone. | Unit tests, browser tests |

## Not tested yet

- The phone flows in `tests/device/flows` and the desktop smoke test were rewritten for the new screens but not run.
- iOS: no Mac here, so nothing has been seen in an iOS Simulator. The workflow in `.github/workflows/iphone-checks.yml` can run it.
- Haptics, frame rate and gesture feel need a real phone.
- The Arabic wording needs an Arabic reader.
