# AGENTS.md: working on this repository with a coding agent

Park.AI is a static web app (no framework, no server). Read `README.md` first, then `docs/ARCHITECTURE.md`.

## Commands
```bash
npm install
npm run fetch-model     # one-time: the 36 MB detection model (not in git), checksum-verified
npm test                # builds dist/, then the model, detection and UI suites
npm run check:browser   # headless Chromium at phone and desktop width
npm run serve           # dist/ over local http (the camera and AI need http, not file://)
npm run check:rules     # database rules in the Firebase emulator (needs Java). Run after any change in firebase/
```

## Where things are
| Path | What |
|---|---|
| `src/model.js` | Pure logic (estimates, verdicts, ranking). No DOM. Every change needs a test in `test/model.test.cjs` |
| `src/app.js` | Page behaviour. Tested through a fake document in `test/ui.test.cjs` |
| `src/viewer.js` | three.js deck viewer |
| `src/detect.js`, `src/ai.js` | Detection maths (pure, tested) and the browser glue around the model |
| `data/` | The only source of deck facts: `deck.json`, `places.json`, raw field files in `data/field/` |
| `scripts/monitor.cjs`, `monitor/config.json` | The scheduled monitor and its limits. `evaluate()` is pure and tested in `test/monitor.test.cjs` |
| `firebase/` | Database rules: `rules.json` (live now) and `rules-signin.json` (with monitor sign-in). The console copy must match |
| `docs/` | Evidence, results, privacy, data sources. Update them in the same change as the code |
| `submission/` | Pitch deck, scripts, description |

## How changes ship (read `docs/SHIPPING.md`)
- Work on a branch named `claude/<what-it-does>` and open a pull request into `main`. Never push to `main`.
- Checks run on the pull request. When they are green, merging publishes the site and confirms it is live.
- Merge your own pull request only for changes students do not see (fixes, tests, documents, back end). Anything that
  changes how the app looks or reads, the database rules, what is collected, or security waits for Kell.
- One task, one branch, one pull request. Update from `main` before merging.
- When delegating, pick the agent by the job (table in `docs/SHIPPING.md`): the lead session plans and reviews, Opus does
  screens and sensitive code, Sonnet builds and tests, Haiku searches and renames. A different model reviews.

## Rules that are not negotiable
- **No invented facts.** A number on screen or in a document comes from `data/` or `docs/RESULTS.md`, or it is labelled as an estimate, a prediction or sample data.
- **Nothing old is shown as live.** Every count carries its age.
- **No plates, faces, names, device ids or location** are collected, stored or sent. Camera frames and photos stay in memory on the device.
- **Not a KSU system.** Do not add KSU logos or wording that implies endorsement.
- Run `npm test` and `npm run check:browser` before committing. Do not weaken a test to make it pass.
- Do not publish by hand or bypass the checks. If a check is wrong, fix the check in its own pull request.
- Record who did what in `docs/CONTRIBUTIONS.md` and what changed in `docs/CHANGELOG.md`.
