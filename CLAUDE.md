# FinancialAdvisor: working contract

One React Native codebase renders iOS and Android (Expo SDK 58, React Native 0.88), the website (Vite and React Native Web) and the desktop app (Electron). Read `docs/DEVELOPMENT.md` for the layout, `docs/TESTING.md` for the checks and `docs/MOBILE.md` for native builds.

## 1. Silent mode

- Work without progress reports. Keep every reply to one or two lines. Give a detailed report only when the user types **report**.
- Do not ask for confirmation between steps, passes or cycles. Choose, act, verify, commit, continue.
- Silence never covers a problem. Say so in one line when a check fails, a step was skipped, or something could not be verified.

These always need the owner's explicit yes, in any mode:

- merging to `main` (it deploys the live website), publishing a release, sending an Expo update, or running a publishing workflow
- changing the Supabase database, the signing setup or the app version
- deleting data or files that this work did not create

**This repository is public.** Never commit real names, salaries, budgets, email addresses, workbooks, secrets or private links. Tests, screenshots and documents use invented names and amounts only.

## 2. Skills to use on every UI task

Load these without being asked. They live in `~/.claude/skills/` or as plugins.

| Question | Skills |
| --- | --- |
| What is this screen for? | `intent` (`journey`, `organize`, `articulate`, `fortify`, `include`) |
| Does it look and feel like iOS? | `apple-design`, `expo-native-ui`, `ui-ux-pro-max` |
| Does it move well? | `creating-reanimated-animations`, `animate-expo`, `expo-animation` |
| Is it built well? | `react-native-design`, `vercel-react-native-skills`, `expo-data-fetching`, `simplify` |
| Does the text read well? | `better-typography`, `impeccable` `clarify` |
| Is it finished? | `impeccable` (`critique`, `distill`, `clarify`, `harden`, `polish`, `delight`) |
| Why is it broken? | `systematic-debugging`, before any fix |

Skills advise; this file and the code decide. Known conflicts, already settled:

- The app has its own hash router with 26 pages. Do not add Expo Router or restructure the project because a skill assumes it.
- `apple-design` and `better-typography` give CSS. Apply the idea on native and the CSS only in `.web.tsx` files.
- Use `react-native-menu` for long-press menus, not `zeego`: it needs fewer native modules.

## 3. Product intent

- Every screen has **one** primary action and shows the number the person came for first. No slogans, taglines or decoration above it.
- Trace the whole journey, not one screen. Remove taps, extra screens and blocking dialogs. Prefer inline actions, smart defaults and undo over confirmation.
- Focus the first field when a sheet opens, and give number and text keyboards a bar with **Next** and **Done**. Remember the last filters and choices. Keep an unfinished form when it is closed by accident.
- Validate beside the field, while the person can still fix it. Say what is wrong and what to do.
- An empty screen offers one tap that starts it.

## 4. Apple HIG craft

- Large titles that collapse on scroll, grouped inset cards, hairline separators, generous space.
- All color, type, spacing and radius values come from `src/application/theme.ts`. No raw hex values or one-off sizes in screens.
- `expo-blur` on floating bars, headers and sheets on iOS only. Android gets a solid surface with a hairline, and so does anyone who reduces transparency.
- Icons come from the shared `Icon` component: SF Symbols through `expo-symbols` on iOS, Material Symbols on Android, SVG on the web. Every icon needs a name for all three, so none is ever blank on Android. No text characters or emoji as icons.
- Touch targets are at least 44×44pt (48dp on Android). Respect safe areas on every edge.
- Android keeps its own conventions: the system back gesture, Material icons, its own date picker.
- Light and dark are equal. Text meets WCAG AA (4.5:1, or 3:1 from 24px) in both.
- Arabic is a full right-to-left language here, not a translation. Every new text needs Arabic, and tests enforce it.

## 5. Typography and words

- `fontVariant: ["tabular-nums"]` on every amount, count, date column and timer. An amount never wraps in the middle.
- Use the named text styles in the theme. Respect the system text size up to 200%: no fixed heights around text.
- Short, plain labels. No orphan words in headings. One name per thing across the app.

## 6. Motion, touch and state

- The target is 120 frames per second. Reanimated runs on the UI thread (`useSharedValue`, `useAnimatedStyle`, `withSpring`, `withTiming`). No `setState` or `scheduleOnRN` per frame.
- Springs are crisp, not bouncy: `spring.crisp` in `kit/timing.ts` (320ms, no wobble), and `spring.lively` only after a flick. Everything else takes 150–350ms, ease-out.
- Everything is interruptible and starts from where it is on screen.
- Animate state changes, feedback and spatial moves. Tabs never slide. Entrances stagger once, on a page's first view, for at most six items.
- Press feedback starts on touch down: scale `0.97`.
- Fields and sheets follow the keyboard frame by frame with `react-native-keyboard-controller`.
- Headers and cards respond to scrolling, sheets can be dragged away, and swipe actions click into place with a haptic at each detent.
- Key amounts roll to their new value.
- Gestures always have a visible alternative: a swipe action or long-press menu is also a button somewhere.
- Haptics: `selection` for a change of choice, `Light` for a snap or commit, `success`/`error` for a result. One per event, never on scroll, never the only feedback.
- `useReducedMotion()` and the app's own Animations setting turn movement into fades.
- Loading shows a shimmering skeleton in the shape of the content, not a spinner. Results show as a floating pill that does not block; destructive actions offer **Undo** there.
- The web uses the same component names through `.web.tsx` files with CSS transitions, so Reanimated stays out of the web bundle.

## 7. Architecture and logic

- Every change to a workspace goes through `applyEntry` (`src/application/workspace.ts`). Money is counted in whole fils (`toFils`), never as floating-point sums. Dates use Bahrain time (`bahrainDate`).
- One rule lives in one place. Before adding logic to a screen, look for it in `src/domain/`.
- Guard every save against a double tap. Update the screen first, then sync, and put the old state back with a clear message if saving fails.
- Open from a local copy at once, sync in the background, retry by itself, and load what the next screen needs early.
- Avoid prop drilling, duplicate rules, navigation dead ends and renders that cascade through the app.
- Never lose what someone typed: not offline, not on an error, not on an app switch.
- Virtualize long lists, memoize rows, pass ids and stable callbacks, and derive instead of copying state.
- Find the root cause before fixing. Reproduce it in a test first where a test can show it.

## 8. The cycle

Every cycle runs these steps, then starts again from the backlog.

1. **Audit in parallel** with three subagents that only read:
   - **Process and logic surgeon**: race conditions, stale state, redundant taps, missing optimistic updates, offline failures, slow renders.
   - **Apple HIG and motion director**: hierarchy, type rhythm, materials, springs, gestures, haptics.
   - **Adversarial QA breaker**: 0, 100 and 500 items, huge amounts, long names, rapid double taps, keyboard overlap, 200% text, Arabic, dark mode, offline.
2. **Record** confirmed findings in `DESIGN_BACKLOG.md`. Check it first, so nothing is reported or fixed twice.
3. **Implement** the highest-value items in real code.
4. **Drive the app** on the Android emulator (section 9): every tab, sheet, menu, empty state and error, in light and dark, in English and Arabic. Capture each state and look at every image.
5. **Fix** any clipping, drift, awkward wrap, low contrast or generic styling seen there. Minor flaws count.
6. **Check**: `npm run lint`, `npm test`, `npx playwright test`, `npx expo-doctor`.
7. **Commit** on a work branch once the checks pass. No attribution lines.
8. **Score** the app in `DESIGN_BACKLOG.md` and write down the next best items.

### Scoring

Score 1–10 for **Flow speed**, **Logic reliability**, **Apple HIG craft**, **Motion fluidity** and **Visual polish**. The target is 9.5 in each.

- A score needs evidence from the current build: a screenshot, a test or a measured time. Name it beside the score.
- An open high-severity issue caps its category at 6, and an open medium one at 8.
- Anything not tried on a real device caps at 9 and is listed as untested.
- Never raise a score to reach the target.

## 9. Emulator

The owner's PC runs Windows, so the **Android Emulator** is the only device here. There is no macOS or iOS Simulator: never claim that something was seen on iOS.

- Use the project's own virtual device, `fa_pixel`, and name it in every command (`adb -s emulator-5580 …`). Never use, stop or install on another device or emulator that happens to be connected.
- Screenshots: `adb -s emulator-5580 exec-out screencap -p > shot.png`.
- Dark and light: `adb -s emulator-5580 shell cmd uimode night yes`, then `no`. The app must be set to follow the system theme.
- Text size: `adb -s emulator-5580 shell settings put system font_scale 2.0`, then `1.0`.
- After any change to a native package or the Expo version: run `npx expo-doctor`, rebuild, and confirm that the app starts without a red screen or a crash in `adb logcat` before doing anything else.
- Use the demo workspace. Never sign in with a real account for a screenshot.
- Generated `android/` and `ios/` folders are ignored. Change `app.config.ts` or `plugins/` instead.
