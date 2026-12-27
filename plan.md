# Plan

The remaining work, in the suggested order. Read [handover.md](handover.md) first. Current commits and check results are in [progress.md](progress.md), and requirements are in [specs.md](specs.md).

## Questions for the owner

Ask these together, because the answers shape the rest.

1. May the open pull requests be merged now, in the order below? Merging was approved once, then all work was stopped.
2. Should pull request 40 be tested on a phone before it is merged, or merged first and tested with the release build?
3. Is the next release fine without push notifications? An agent chose this, not the owner.
4. Is this repository meant to be public? `docs/RELEASES.md` still calls it private.

## 1. Fix Google sign-in on phones

Branch `claude/project-thread-89hshb`. It needs no decision, so it can start straight away. Nobody can sign in with Google in the phone app until this is fixed and installed, if the cause is right.

1. In `src/platform/polyfills.native.ts`, add `crypto.getRandomValues` and a SHA-256 `crypto.subtle.digest`, both from `expo-crypto`.
2. Make the 3 tests in `tests/unit/native-crypto.test.ts` pass, then run every check in [specs.md](specs.md#checks-to-run).
3. Open a draft pull request.
4. Build an unsigned IPA of the branch with the **iOS Build** workflow (configuration `Release`, signing off). This publishes nothing.
5. **Owner:** install it in LiveContainer, press **Continue with Google**, and confirm that the app opens the workspace. Then try an email confirmation link.
6. If Google opens but does not return to the app, check that `com.wacns.financialadvisor://auth/callback` is in Supabase's allowed redirect addresses. **Only the owner** should change that list.

## 2. Merge the open pull requests

Wait for the owner's yes. Then merge one at a time, in this order:

| Order | Pull request | Before merging |
| --- | --- | --- |
| 1 | 31 | Its checks passed on `ae58cda`. Confirm that is still the head. |
| 2 | 43 | Bring in `main`, rerun the checks and mark it ready for review. |
| 3 | 42 | Confirm the Android device flows passed, bring in `main`, rerun the checks, update the check table in the description and mark it ready. |
| 4 | 41 | Bring in `main`, rerun the checks and mark it ready. |
| 5 | 40 | Bring in `main`, resolve the conflict in `src/application/EntryModal.tsx`, rerun the checks and mark it ready. See question 2. |

For each one:

- Check that the head commit is still the one you tested. Dependabot can change its branches after another merge.
- After merging, confirm that the Vercel production deployment for the new `main` commit is ready. Use Vercel or the commit status on GitHub, not repeated automated visits to the live site, which trigger its bot protection.
- Stop and tell the owner if a check fails, a conflict needs a real decision or the site looks wrong.

After 42 and 41 are both in, test one combination that no one has tried: leave a Monthly plan form unfinished, reopen it and restore the draft.

## 3. Finish automatic updates

Branch `claude/project-thread-md26pv`. The design is in [specs.md](specs.md#automatic-updates).

1. **Owner, before the install page is built:** test the LiveContainer install link with the current release.
   1. In the app, open Settings and tap **Download backup**.
   2. Close LiveContainer fully.
   3. Paste this into Safari's address bar:

      ```
      livecontainer://install?url=https%3A%2F%2Fgithub.com%2Fwacns%2Ffinancial-advisor-releases%2Freleases%2Fdownload%2Fv1.7.1%2FFinancialAdvisor-1.7.1-ios-unsigned.ipa
      ```

   4. Report whether it offers **Replace**, and whether the data is still there afterwards.
2. If it works, build the rest:
   - show the "available" state, the button and a notice in the app, with Arabic text
   - add `install-ios.html` to the website
   - write `updates/mobile.json` from the release scripts, after the installers are uploaded
   - announce new versions on macOS and Linux DEB
   - add tests and update `docs/RELEASES.md`
3. If it does not work, keep the notice and link to the download page instead.
4. Compile the iOS code with the **iOS Build** workflow before opening a draft pull request for review.

This changes native code, so it only reaches phones in a new APK and IPA. Including it in the next release means every later release can be announced in the app.

## 4. Release the TypeScript version

Start when `main` has settled, so that the owner tests only once.

1. Rerun the checks on the final `main` commit, including `npm run build:native` and the Linux desktop smoke test.
2. Run the device checks with iOS switched on: put `[ios]` in a pull request title, or add the `ios` label.
3. **Owner:** do the phone test below and fill in the sign-off table in `docs/superpowers/specs/typescript-device-checklist.md`.
4. Agree the new version number with the owner. Raise it in `package.json`, `desktop/package.json` and `app.config.ts`. Raise the Android `versionCode` and iOS `buildNumber` above 6.
5. Write `docs/releases/X.Y.Z.md` with a `## What's Changed` section. The release fails without it.
6. **Only with the owner's go-ahead,** run **Application releases** on `main`. It publishes to the public downloads page as soon as every build passes. This will be the first Windows and macOS build since the conversion, and since 43, so watch those jobs.
7. Install the published files over 1.7.1 once more.
8. **Owner:** tell phone users to install the new version. Release 1.7.1 will not announce it.

### Phone test

**Get the build**

- **Android:** on a computer with the Android SDK, run `npm ci`, then `npx expo run:android --variant release` with the phone connected. Do not use an EAS build, because its signing key would normally stop it installing over 1.7.1.
- **iPhone:** run the **iOS Build** workflow on `main` with configuration `Release` and signing off, then download the `ipa` artifact.

**On each phone**

1. Install 1.7.1, sign in with Google, and note the balances and the latest three transactions. If Google sign-in fails with "undefined is not a function", that is the known bug. Try an existing email and password instead, which should not be affected.
2. Install the new build over it without uninstalling. In LiveContainer, choose the existing FinancialAdvisor entry, not **Install as new**, which adds a second copy without the data.
3. Open the app. The data should be the same, and an earlier sign-in should still hold.
4. Add an expense of 1.250, restart the app and check it is still there. Change it to 2.000, then delete it. The balance should return to where it started.
5. Photograph a receipt. A draft opens, and nothing is saved until you confirm.
6. With a screen lock set up, leave the app for 70 seconds and return. It should lock, and unlocking should show the workspace.
7. Close, reopen and unlock the app 10 times. It should never stick on a blank or locked screen.
8. Leave for 10 seconds and return. It should not ask to unlock.
9. Cancel the unlock prompt. The data stays hidden, and **Unlock workspace** asks again.
10. In Settings, tap **Check for updates**. It should show no error.
11. Sign out, then sign in with Google again. You should return to the app with the workspace open.

**Add these for whatever has been merged**

- **40:** the green lock cover reaches every edge, including behind the status bar. **Add transaction** opens the form on Home and Activity. In a project document, pick a file and then an agreement, save, and check that the file downloads under its original name.
- **41:** leave a form unfinished, reopen it, and try both **Restore draft** and **Discard draft**.
- **42:** open Monthly plan, add a line, enter a card bill and mark something paid. Check it in Arabic too.
- **Updater:** the notice appears when a newer version is announced, and the iPhone button opens the install page.

On Windows, install the new build over 1.7.1 and repeat the sign-in, data, expense and sign-out steps.

## 5. Later

- **Pull request 28:** let Dependabot rebase it after 31 is merged, then test it on a phone before merging.
- **Remaining security alerts:** after 31 and 43, look at the repository's Security tab. Some still have no pull request. Keep the details out of this public repository.
- **Other Dependabot pull requests:** 27 conflicts with `main`, 18 fails its build, and 38 changes the release workflows, so review it before a release.
- **`npm run test:oauth`:** one of its two tests fails on `main`, because its mock does not answer the newer `financial-assistant` request. With that answer added, both passed.
- **Arabic layout:** the shared `Row` in `src/application/ui.tsx` runs left to right in Arabic on the web. 42 corrects this only on its own page.
- **`docs/RELEASES.md` and `docs/TESTING.md`:** correct them if the repository is meant to be public.
- **Push notifications:** need the Firebase files in GitHub Actions secrets, which **only the owner** can add. LiveContainer does not support remote push.
