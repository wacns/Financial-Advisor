# FinancialAdvisor

An English/Arabic personal finance app for Bahrain, built with React, React Native, Expo, React Native Web, Vite, and Supabase. FinancialAdvisor has its own forest, ivory, and sage identity with account currencies, manual exchange rates and three-decimal precision. Shared React Native components render as React DOM on the web and native views on iOS/Android. Electron packages the shared web interface for Windows, macOS and Linux; mobile apps use native React Native views.

**Live app:** [financial-advisor-partner.vercel.app](https://financial-advisor-partner.vercel.app/)

**Installers:** [Public releases](https://github.com/wacns/financial-advisor-releases/releases) — Android APK/AAB, unsigned iOS IPA, Windows EXE and Linux AppImage/DEB. On a Mac, use the website; there is no Mac app any more. Assets retain their actual embedded versions. Preview signing and update requirements are explained in the [release guide](docs/RELEASES.md).

**New in 1.7.0:** shared accounts, subscription/installment trackers, payees/payers, custom tags/accounts/categories, advanced search/reports, budget pace, reviewed text/voice capture, local insights, currency tools and optional cloud AI. See [Walletry-inspired coverage and platform limits](docs/WALLETRY-PARITY.md).

**New in 1.7.1:** separate session-only BYOK and hosted prepaid AI funding, approval-gated ChatGPT identity foundations, version-tag release titles, and the [Budget Tracker feature audit](docs/BUDGET-FEATURE-AUDIT.md). Hosted purchases/pricing and ChatGPT subscription inference remain pending setup; see [AI funding and setup](docs/ASSISTANT.md).

**New in 1.7.2:** working Google sign-in and email sign-up in the phone apps, a sign-in page that fits narrow screens, a Settings crash fix, Electron 45 and updated dependencies. See the [1.7.2 notes](docs/releases/1.7.2.md).

**New in 1.8.0:** the whole app in Arabic, starting in the language used last, a tidier layout on every page, a message instead of a blank app when a page fails, and fixes for subscriptions and manual exchange rates. See the [1.8.0 notes](docs/releases/1.8.0.md).

**New in 1.9.0:** personal money for each person inside the budget, every page redesigned for phones in light and dark, Undo after a delete, phones that keep working with a poor connection, and a change that could be lost while saving is fixed. See the [1.9.0 notes](docs/releases/1.9.0.md).

**New in 1.9.1:** on an iPhone, only one Done is left above the number keyboard. The second one saved the form. See the [1.9.1 notes](docs/releases/1.9.1.md).

**New in 1.10.0:** Start fresh in Settings: remove the history and keep the accounts, budgets and bills, or clear everything. See the [1.10.0 notes](docs/releases/1.10.0.md).

**New in 1.10.1:** Deleting something without a connection and then undoing it no longer replaces a newer change from another device. See the [1.10.1 notes](docs/releases/1.10.1.md).

## Quick start

The repository root is the application root. Use Node.js 26 (`nvm use` reads `.nvmrc`).

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the root `.env.local` to enable sign-in. Set the corresponding `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for mobile builds. The demo works without live credentials. Never put Google client secrets or Supabase service-role keys in browser environment variables.

## Project structure

```text
.
├── src/                       # Application UI, auth, finance and planning logic
├── public/                    # Static assets served unchanged
├── src/application/           # Shared React screens, components, forms and state
├── src/platform/              # Web/native auth, storage, exports and push adapters
├── app.config.ts              # Expo identity, platform configuration and plugins
├── native-entry.ts            # Expo entry (iOS / Android)
├── eas.json                   # Development, preview and release build profiles
├── tests/
│   ├── unit/                  # Node unit tests
│   └── e2e/                   # Playwright browser tests
├── supabase/                  # Migrations, native push functions and scheduler setup
├── plugins/                   # Reproducible native notification configuration
├── docs/                      # Feature, authentication, testing and deployment guides
├── index.html                 # Vite web entry (src/main.tsx)
├── package.json               # Commands and pinned dependencies
├── package-lock.json          # Reproducible npm installs
├── playwright.config.ts       # Demo/browser test configuration
├── playwright.auth.config.ts  # Isolated mocked OAuth configuration
├── vercel.json                # Build and deployment configuration
├── .env.example               # Public client configuration template
├── .nvmrc                     # Node.js version
└── CHANGELOG.md
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm test` | Run unit tests |
| `npm run test:e2e` | Run browser workflows |
| `npm run test:oauth` | Run mocked Google OAuth checks |
| `npm run build` | Create the production build in `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | Check React hook dependencies and JavaScript errors |
| `npm start` | Start Expo for a development build |
| `npm run native:prebuild` | Generate native projects from Expo config |
| `npm run native:android` | Build and run Android locally |
| `npm run native:ios` | Build and run iOS on macOS |
| `npm run build:native` | Export Hermes bundles for both mobile platforms |
| `npm run desktop:start` | Build and open the Electron desktop app (install `desktop/` dependencies first) |
| `npm run desktop:build` | Package desktop installers for the current OS |

Install Chromium with `npx playwright install chromium` before running browser tests. See the [testing guide](docs/TESTING.md) for Linux dependencies and system-browser options.

## Documentation

- [Walletry-inspired features, verification and platform limits](docs/WALLETRY-PARITY.md).
- [Capture, Shortcuts and optional cloud assistant setup](docs/ASSISTANT.md).

- [Reference feature coverage and verification](docs/FEATURE-PARITY.md).
- [Features and Bahrain conventions](docs/FEATURES.md): accounts, transactions, budgets, goals, bills, salary, debts, project planning, payment calendars, transfers and account-specific reports.
- [Authentication and data ownership](docs/AUTHENTICATION.md): Supabase setup, protected routes and RLS.
- [Google sign-in setup](docs/GOOGLE_AUTH_SETUP.md).
- [Development conventions](docs/DEVELOPMENT.md).
- [Remote iOS builds with MobAI Builder](docs/IOS-BUILDER.md): GitHub macOS build workflow and signing requirements.
- [Installers, GitHub Releases and automatic updates](docs/RELEASES.md): APK/AAB, IPA, EXE, DMG/ZIP, AppImage/DEB, Expo Updates and desktop update feeds.
- [iOS, Android and push notifications](docs/MOBILE.md): native setup, Firebase/APNs and device testing.
- [Deployment and existing-checkout migration](docs/DEPLOYMENT.md).
- [Release history](CHANGELOG.md).

Pushes to `main` deploy through the existing Vercel Git integration. Vercel uses the repository root and runs unit tests before building. Local environment files, dependencies, generated output, browser artifacts and Vercel metadata are ignored by Git.
