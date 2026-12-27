# Specs, decisions and rules

Read [handover.md](handover.md) first. "Owner" below means the person who owns this repository and gives the final word.

## Standing rules

**From the owner**

- The repository is public. Never commit real names, salaries, budget figures or budget workbooks. Use invented figures only.
- `main` deploys to production through Vercel. Work on a branch and open a draft pull request.
- Do not commit the file `monthly-plan-handoff.md`. Its requirements are summarised below.
- For the Monthly plan: leave alone the Dependabot branches, dependency versions, the app version, `northline_workspaces` and the demo storage key. Add no Supabase migration.
- A plan must never create a transaction or change an account balance.

**From how this work has been run**

- Ask the owner before any step that cannot be undone: a merge to `main`, a release, a published mobile update, a signing change or a database change.
- Refer to security work by pull request number only.
- Merge one pull request at a time, and check production after each.
- Do not commit to a branch that Dependabot owns.
- Say what was not tested. Do not claim that something works on a phone unless someone tried it on one.

**From the code** (see `docs/DEVELOPMENT.md` and `docs/TESTING.md`)

- Keep financial rules in pure TypeScript modules under `src/domain/`, and do money sums in whole fils.
- Shared screens use the React Native primitives in `ui.tsx`. Do not use HTML or `react-dom` there. Platform code goes in `.web` and `.native` files.
- Every new piece of text needs Arabic in `src/application/appearance.tsx`, and right-to-left layout needs checking.
- Lint rejects `any`, non-null `!` and unchecked type assertions.
- `android/` and `ios/` are generated. Change `app.config.ts` or a config plugin instead.

## Decisions

| Decision | Made by | Status |
| --- | --- | --- |
| Drafts stay off in browsers and on desktop until someone turns them on | Owner | Final |
| The app should have automatic updates, including the iPhone IPA | Owner | Final |
| No paid Apple Developer account; the iPhone runs the unsigned IPA in LiveContainer | Owner | Fact to design around |
| Merging the open pull requests | Owner | Approved on 27 December, then stopped the same day. **Ask again.** |
| The next release goes out without push notifications | Agent | **Not confirmed by the owner** |
| Merge order: security first, then 42, 41, 40 | Agent | Told to the owner, who did not object |
| Pull request 28 waits for a phone test | Agent | Told to the owner, who did not object |
| Draft recovery limits (see below) | Agent | **Not confirmed by the owner** |
| Monthly plan choices (see below) | Agent | **Not confirmed by the owner** |
| Updater design (see below) | Agent | **Not confirmed by the owner** |
| Keep the current Android signing key for the next release | Agent | Recommendation. A new key would force people to uninstall 1.7.1, which deletes data kept only on the phone. |

## Monthly plan

Pull request 42. It is a planned budget over many months, where this month's planned card charges become next month's card bill. The agent reported every requirement below as built and tested.

**Data.** Two collections in the workspace JSON, with `schemaVersion` still 2:

- `planLines`: a name, a category and a kind (income, deduction, card or cash). Each has amounts that apply from a month onwards, one-month overrides, an optional last month and a note.
- `planMonths`: for each month, the actual card bill, whether it is paid, and which cash lines are paid. A missing bill means the statement has not arrived; zero is a real bill.
- `settings.plan`: the start month and the number of people, from 1 to 20.

**Calculations**

| Value | Rule |
| --- | --- |
| Net income | Income minus deductions |
| Expected bill | The previous month's card lines. Unknown for the start month. |
| Bill used | The actual bill, or else the expected one, or else 0 with a prompt to add the first bill |
| Going out | Bill used plus cash lines |
| Left over | Net income minus going out |
| Each | Left over divided by people, rounded to the nearest fils |
| Typical card extra | The average of actual minus expected bills, never below 0 |
| Left over if the card runs over | Left over minus the typical extra, only when there is no actual bill |
| Still to pay | The bill unless paid, plus unpaid cash lines |

A range adds up each month's values, then works out "Each" from the total. From and To work in either order.

**Commands.** Add, edit, delete or end a line. Change an amount from a month onwards, or for one month only. Set or clear the actual bill. Mark the bill or a cash line as paid. Save the start month and people. Changing one month must never change an earlier one, and a failed command must leave everything as it was.

**Screen.** From and To, a summary, To pay, On the card this month, and Months. It needs an empty state, negative amounts that do not rely on colour alone, and no sideways scrolling at 360px. Amounts are in BHD.

**Also required.** Renaming and deleting categories handles plan lines, and older workspaces and backups still open. The worked example with invented figures is in `tests/unit/monthly-plan.test.ts`.

**Choices the agent made**

- An extra section, "All planned lines", because income and deductions had nowhere to be edited.
- "From this month on" also replaces a one-month amount in that same month. A later change that was already planned still applies.
- A one-month amount can be undone.
- Until a start month is saved, the plan starts at its earliest planned month.
- A range covers up to 120 months, from 2000 to 2099.

**Out of scope.** Formulas, spreadsheet import, paying a line from a specific income, a personal spending list, separate bills per card, other currencies, reminders and sharing plans.

## Draft recovery

Pull request 41. It comes from item 1 of "What to implement next" in `docs/BUDGET-FEATURE-AUDIT.md`.

- A form saves a draft while you type and shows whether it is saved. Reopening the same form offers **Restore draft** or **Discard draft**. Saving the entry deletes its draft.
- A draft belongs to one user, or the demo, and one form. It stays on the device and never enters the workspace, backups or the cloud.
- Attachments and anything that looks like a password, key or token are left out.
- The phone app keeps drafts in encrypted storage, with drafts on. Browser and desktop storage is not encrypted, so drafts are off there. The setting is under Settings, **Unfinished entries**.
- A browser asks before closing a page with changes that no draft holds. The desktop app does not ask.

**Choices the agent made**

- Drafts last 7 days, and only the 10 newest are kept.
- Signing out or leaving the demo deletes them. A sign-in that expires by itself does not.
- If the record changed after the draft was started, the draft is not offered.
- Shared account forms do not keep drafts yet, because restoring over another member's edit needs its own check.

## Phone fixes

Pull request 40. The bugs are listed in `docs/superpowers/specs/typescript-findings.md`.

- **Lock cover:** it must fill the whole screen. The app blocks screenshots, so only a person can check this.
- **Dropdowns:** choosing an option must not overwrite a file name. Records already saved with a number as the file name are not repaired.
- **Add transaction:** the button must be tappable on Home and Activity on a narrow screen. The fix also moves "Set a budget" and "New schedule".

## Google sign-in on phones

Branch `claude/project-thread-89hshb`.

- **Continue with Google** must open Google, return to the app and open the workspace. Creating an account by email must also work.
- The sign-in must use a random verifier and a SHA-256 challenge, not the plain fallback.
- The return address is `com.wacns.financialadvisor://auth/callback`.
- **Trap:** once `crypto.subtle` exists, Supabase's `getClaims()` would also expect `importKey` and `verify`. The app does not call `getClaims()` today.
- **Risk:** LiveContainer's documentation is reported to say that custom app links often fail, so the email confirmation link needs its own test there.

## Automatic updates

Branch `claude/project-thread-md26pv`.

**Today**

- Windows and Linux AppImage update themselves. macOS and Linux DEB are installed by hand.
- Phones can download small JavaScript updates, but only when someone runs **Publish mobile update**, and only in a build with a matching runtime fingerprint. 1.7.1 does not match `main`.
- Nothing tells phone users about a new APK or IPA.

**Design**

- Each release writes `updates/mobile.json` in the public `wacns/financial-advisor-releases` repository. It holds the `version`, and a `url`, `size` and `sha256` for both `android` and `ios`.
- The app compares that version with its own and shows a notice. A compatible JavaScript update goes first.
- On Android, the button opens the APK download.
- On iPhone, the button opens `install-ios.html` on the website. That page links to `livecontainer://install?url=<encoded IPA address>`. Inside LiveContainer, the app then closes so that it can be replaced.
- The app only opens its own files in the downloads repository.

**What is known about LiveContainer**

| Claim | How sure |
| --- | --- |
| It accepts install links since version 3.3.0 | The updater agent found this in [LiveContainer issue 372](https://github.com/LiveContainer/LiveContainer/issues/372) |
| The app must be closed before the install link works | Only [another project's pull request](https://github.com/sliver-exes/nuvio-enhanced/pull/5) says so, and it had not been tested on a phone |
| Choosing **Replace** keeps the data | Same source, not tested |
| `LC_HOME_PATH` or `LP_HOME_PATH` shows that the app runs inside it | Same source, not tested |
| JavaScript updates downloaded inside the app survive there | Unknown |

The owner was asked to test the install link and had not answered when work stopped.

## Release

- Phone users on 1.7.1 need a full new APK or IPA. The TypeScript conversion changed the runtime fingerprint, so an over-the-air update cannot reach them.
- The version must be above 1.7.1 and the same in all three version files.
- The unsigned IPA should be enough for LiveContainer, which signs apps itself when it needs to. This has not been tried with the new build.
- The app should behave as 1.7.1 did, apart from the changes merged on purpose.
- **Application releases** publishes without an approval step.

## Checks to run

Use Node 24.

```sh
npm ci
npm run lint
npm test
npm run test:e2e
npm run build
npm run build:native
```

Also run `npm run test:oauth` for sign-in changes. For desktop changes, run `npm run desktop:prepare` and then `npm run test:desktop`, which needs `xvfb-run` on Linux without a screen.

## Traps

- `npm run test:oauth` has one failing test on `main`. It is an old gap in the mock, not something you broke.
- Vite refuses a second development server for the same project. Stop `npm run dev` before running `npm run test:oauth`.
- To use an installed Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its path.
- npm 10 removes the `libc` fields from `package-lock.json`. Restore them if they disappear from your diff.
- The two overrides in pull request 43 must change together. One fails without the other.
- Firebase 27 breaks the iOS build, because this project links Firebase through CocoaPods. Dependabot is set to hold it back.
- The Android device checks take about 20 minutes. They only run when app, native, test or lockfile changes are pushed. iOS is opt-in.
- Logs from failed device checks are deleted after 3 days, so read them straight away.
