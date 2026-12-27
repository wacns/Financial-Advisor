# Progress

State on 27 December 2026, about 19:15 UTC. Read [handover.md](handover.md) first.

**How to read the check results.** "GitHub" results were read from GitHub for the commit shown. "Local" results were reported by the agent that did the work, on Node 24, and were not run again for this handover.

## Merged

All five are security pull requests, merged on 27 December 2026. The production deployment succeeded after each one.

| Pull request | Merge commit |
| --- | --- |
| 37 | `9f79124` |
| 33 | `2527dd2` |
| 35 | `d6139e5` |
| 34 | `4862b89` |
| 32 | `b6a13f8` (current `main`) |

GitHub on `b6a13f8`: code scanning, Android build and all five Android device flows pass. The iOS jobs were skipped because they are opt-in.

## Open pull requests from this work

| Pull request | Branch | Head | State |
| --- | --- | --- | --- |
| 31, security | `dependabot/npm_and_yarn/ws-8.23.1` | `ae58cda` | Ready for review. Merges cleanly. |
| 43, security | `claude/project-thread-l1qefi` | `5dd569c` | Draft. Merges cleanly. 10 commits behind `main`. |
| 42, Monthly plan | `feat/monthly-plan` | `74eb9e7` | Draft. Up to date with `main`. |
| 41, draft recovery | `claude/project-thread-hr4fgx` | `8bb0f5c` | Draft. Merges cleanly. 10 commits behind `main`. |
| 40, phone fixes | `claude/project-thread-lq6glh` | `04ecde2` | Draft. Merges cleanly into `main`, but **conflicts with 41**. 10 commits behind `main`. |

None of them has a review or review comments.

### Check results

| Pull request | GitHub | Local |
| --- | --- | --- |
| 31 | All pass, including the Android device flows | Unit and browser tests pass |
| 43 | All pass, including the Android device flows | Lint, unit tests, web build, Linux desktop packaging and desktop smoke test pass |
| 42 | Code scanning, website preview, Android build and the `launch` flow pass. **The other four device flows were still running.** All five passed on the earlier commit `df63fe2`. | Lint, 136 unit tests, 36 browser tests, web build and native export pass |
| 41 | All pass, including the Android device flows | Lint, 128 unit tests, 39 browser tests, web build and native export pass. One of two `test:oauth` tests fails, as it does on `main`. |
| 40 | All pass, including the Android device flows, which now tap **Add transaction** | Lint, unit tests, 32 browser tests, web build and native export pass. `test:oauth` and the desktop smoke test were not run. |

The iOS checks were skipped on every one of these pull requests.

### The conflict between 41 and 40

Both change the same lines in `src/application/EntryModal.tsx`. A trial merge in the planned order (31, 43, 42, 41, 40) was clean until 40. The likely resolution is to keep 41's `disabled: busy || draft.checking` and 40's `fileName?: string` with its comment. This has not been applied or tested.

### Details that need tidying

- The check table in 42's description still shows its first run (134 unit tests, compared with `322b36e`).
- 42 commits its demo screenshots, about 2.9 MB, under `docs/images/monthly-plan`.

## Unfinished branches without a pull request

### Google sign-in on phones: `claude/project-thread-89hshb`, head `9211e5c`

- The owner sees "undefined is not a function" on the iPhone. The agents assumed this was on **Continue with Google**; the owner has not confirmed the button.
- **Cause, confirmed in the code but not on a phone:** `src/platform/polyfills.native.ts` creates a `crypto` object with only `randomUUID`. The installed Supabase library, `@supabase/auth-js` 2.118.0, calls `crypto.getRandomValues` whenever `crypto` exists. Creating an account by email fails the same way. Release 1.7.1 has the same code.
- **Done:** `tests/unit/native-crypto.test.ts`, with 3 tests that fail on purpose until the fix is in.
- **Not done:** the fix, lint, type checks and a pull request.

### Automatic updates: `claude/project-thread-md26pv`, head `dc7f0fa`

- **Done:** `src/domain/releases.ts` reads and validates a version feed. `src/platform/updates.native.ts` checks for updates after opening and every six hours. The iOS native module can detect LiveContainer, open an install page and close the app. Type checks and lint were reported to pass.
- **Not done:** the notice and button in the app, Arabic text, the page `install-ios.html`, writing `updates/mobile.json` during a release, notices for macOS and Linux DEB, tests and docs.
- The Swift code has never been compiled, and none of this has run on a phone. The iPhone button would open a page that does not exist yet. Do not release from this commit.
- `updates.native.ts` imports `expo-constants`, which `package.json` does not list directly.

## Release

Not released. `package.json`, `desktop/package.json` and `app.config.ts` still say 1.7.1, with mobile build number 6. The published downloads are at 1.7.1.

- The TypeScript conversion, the later dependency updates and the five merged security pull requests are all unreleased for phones and desktop.
- The release checks were made on `322b36e`: lint, 118 unit tests, 32 browser tests, web build, native export and the Linux desktop smoke test passed. They need repeating on the final commit.
- An Android lock test failed once on `main` in October. Later runs passed, including the one on `b6a13f8`, so it looks flaky. The cause is unknown.

## Other open pull requests

All are from Dependabot, and nobody has worked on them apart from the note on 28.

| Pull request | GitHub state |
| --- | --- |
| 28 | Checks pass and it merges into `main` today, but it conflicts with 31. It changes the mobile app, so it needs a phone test before merging. |
| 27 | Conflicts with `main` |
| 23, 21 | Checks from 1 November pass |
| 18 | Android build and website preview fail |
| 38 | Checks pass. Changes only GitHub workflows, including the release ones. |
| 39 | Website preview passes. The device checks do not run for desktop-only changes. |

## Not tested anywhere

- Anything on a real phone: Google sign-in, installing over 1.7.1 with real data, staying signed in, fingerprint or face unlock, camera receipts, the lock cover, **Add transaction** and the Monthly plan page.
- The next build inside LiveContainer.
- Windows and macOS installers since the TypeScript conversion. They are only built during a release.
- Draft recovery in the packaged desktop app.
- Pull requests 42, 41 and 40 combined.

## Could not be verified

- Whether `com.wacns.financialadvisor://auth/callback` is on Supabase's list of allowed redirect addresses. The sign-in address does redirect to Google for it, which does not prove the return works.
- Whether replacing the app in LiveContainer keeps its data, and whether updates downloaded inside the app survive there. See [specs.md](specs.md#automatic-updates).
- Whether push notifications work. 1.7.1 for Android contains no Firebase configuration.
