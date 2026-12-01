# Esquiliano Attendance

Staff attendance and office workspace for Esquiliano Consulting & Bookkeeping.

[Open the app](https://attendance.esquilianoconsulting.com)

## Features

- Clock in and out, attendance history, schedules, and timesheet exports.
- Staff profiles, departments, and administrator controls.
- Loop conversations, notifications, and voice/video calls.
- Company portfolio, service pricing, sales records, and contract PDFs.
- Subscription tracking and payment receipt review.

## Technology

The app uses HTML, CSS, and JavaScript without a frontend build step. GitHub Pages serves the app. Supabase provides authentication, database access, realtime updates, and server functions. LiveKit carries call audio and video. Portfolio sample folders open in Google Drive.

## Project layout

| Location | Purpose |
| --- | --- |
| `index.html`, `app.js`, `app.css` | App shell, navigation, and attendance |
| `loop*` | Conversations, calls, sounds, and audio output |
| `portfolio*` | Portfolio, sales, contracts, and PDF downloads |
| `staff*`, `schedule.js`, `departments*` | Staff management and schedules |
| `workspace*`, `subscriptions.js` | Client work and subscriptions |
| `extensions/loop-listening/` | Browser listening-status extension |
| `supabase/` | Database migrations, server functions, and database tests |
| `tests/` | Client regression tests |
| `assets/`, `vendor/` | Images and third-party libraries |
| `sw.js`, `manifest.webmanifest` | Installable app and shell caching |

Feature files stay beside the app entry point because the deployed pages load them directly. File paths, script order, and service-worker asset versions are part of the deployment.

## Interface

`workspace-shell.css` styles the ivory and olive navigation independently of page content, presence indicators, and seasonal Clock artwork. Desktop navigation groups existing routes under General and Workforce, with account controls below; mobile keeps the original route order. `workspace-navigation.js` reuses existing buttons when updating selection, preserving keyboard focus.

Screen transitions use short opacity/transform animations and respect reduced-motion preferences. Clock labels are updated only when their text changes. Hidden pages skip Clock rendering, and background tabs pause decorative snowfall and catch up immediately when visible. Attendance, notification, presence, and call transport schedules remain unchanged. Regression checks are in `tests/workspace-navigation.cjs` and `tests/interface-rendering.cjs`.

## Local development

1. Clone the repository and open it in VS Code.
2. Serve the repository root with a local HTTP server, such as VS Code Live Server.
3. Open `index.html` through that server. Camera, location, and notifications require a secure context and browser permission.

`config.js` points to the configured backend. Local sessions can access real company data; use a separate test project for development that changes records. Public registration is not enabled. Administrators manage staff accounts in the app.

## Formatting and tests

Use Node.js 22 or later. Install the development tools and the isolated DOM test dependency:

```sh
npm ci
npm install --prefix tmp/test-runtime jsdom@26.1.0 --no-save --ignore-scripts
npm run format:check
npm test
```

Run `npm run format` to format source files. Formatting uses two-space indentation, consistent line breaks, and the checked-in Prettier configuration. Vendor assets, temporary files, and database migrations are excluded.

Client tests do not replace browser checks or the transactional database tests in `supabase/tests/`. Calls, device permissions, and push delivery also need checks on the receiving devices.

## Deployment

GitHub Pages publishes the root of `main`. The custom hostname is stored in `CNAME`. Changes to backend functions or the database require a separate deployment. Keep asset query versions and the service-worker cache version aligned when changing runtime behavior.

After changing app source, run `npm run format`, `npm run release`, and `npm run release:check` before committing. The release command derives a version from the app files, updates the page and service-worker asset versions, and writes `app-release.json`. Commit those generated files together with the source changes. This enables installed apps to detect each release and offer an update without clearing account storage.

Every Profile has an **Update the app** button. While the app is open, release checks also run on focus, reconnect, and periodically. A new release shows a notice with Update and Later actions. Updating waits for the worker to activate, then reloads the current app view. It does not clear authentication, registered devices, or notifications. Users should save unfinished work and finish calls before updating.

Only publishable client configuration belongs in `config.js`. Service-role keys, private push keys, and LiveKit secrets belong in backend secrets, never in GitHub or browser code.

## Documentation

- [Portfolio and permissions](PORTFOLIO.md)
- [Sales, signatures, and contracts](PORTFOLIO-CONTRACTS.md)
- [Calling setup](CALLING.md)
- [Implementation notes](docs/implementation-notes.md)

Third-party code and its license notices remain in `vendor/`.
