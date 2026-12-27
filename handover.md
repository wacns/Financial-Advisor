# Handover: start here

Written 27 December 2026, about 19:15 UTC. All work was stopped at the owner's request so that another agent can continue. Nothing is running, and nobody is watching the pull requests.

FinancialAdvisor is an English and Arabic personal finance app for Bahrain. One React codebase runs on the web, iOS, Android and desktop. The latest release is 1.7.1.

## Where things stand

- `main` is at `b6a13f8`. It is deployed to production and its checks pass.
- Five security pull requests are merged: 37, 33, 35, 34 and 32. Two more are open: 31 and 43.
- Three finished features or fixes wait in draft pull requests: 42 (Monthly plan), 41 (draft recovery) and 40 (phone fixes).
- Two pieces of work are unfinished and have a branch but no pull request: Google sign-in on phones, and automatic updates.
- The TypeScript version of the app is on `main` but has not been released. No one has tried it on a real phone.

## Rules you must not break

1. **Ask the owner before merging anything.** Merging to `main` deploys the live website. The owner first said "Lead it and merge what you can", then asked for all work to stop. Treat the stop as current.
2. **Do not publish a release** or run a publishing workflow without the owner's go-ahead. The release workflow goes public without an approval step.
3. **This repository is public.** Never commit real names, salaries, budgets, email addresses, secrets or private links. Refer to security work by pull request number only.
4. Do not change the app version, signing or the Supabase database unless the owner asks.

The full list is in [specs.md](specs.md#standing-rules).

## Do this first

1. Run `git fetch` and compare the commits in [progress.md](progress.md) with GitHub. Dependabot can move its own branches at any time.
2. Ask the owner two things: may you merge, and should the sign-in fix come first? See [plan.md](plan.md).
3. While you wait, finish the Google sign-in fix on `claude/project-thread-89hshb`. The cause is known, the failing tests are written, and it needs no decision.

## What only the owner can do

- Approve each merge and the release.
- Test on real phones. The iPhone runs the app inside LiveContainer.
- Try the LiveContainer install link, which the updater design depends on.
- Confirm the choices in [specs.md](specs.md#decisions) that were made for them.

## The other files

| File | Use it for |
| --- | --- |
| [progress.md](progress.md) | What is merged, open, unfinished and untested, with commits and check results |
| [plan.md](plan.md) | The remaining work in order, with the next step for each item |
| [specs.md](specs.md) | Requirements, decisions, standing rules and traps |

These four files are on the branch `claude/project-thread-h9uxu6`, which holds nothing else. They are not meant to be merged into `main`.
