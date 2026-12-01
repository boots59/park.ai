# Scaling: how many phones the app can serve

Measured on 2026-12-01 against the live site and database. Estimates are labelled.

## Two modes, two answers
| Mode | Limit | Why |
|---|---|---|
| The public link (the replay) | Thousands at once | Static files on GitHub Pages; the AI runs on each phone. One first visit downloads about 372 KB. GitHub's soft limit is 100 GB a month, about 268,000 first visits |
| Shared mode (`?live`) | Set by how much each phone downloads | Every open phone checks the database every 15 seconds. Firebase's free plan has a monthly download allowance and a cap of 100 simultaneous connections |

## What one phone downloads in shared mode
Measured sizes: the counts for 10 bays are 1.8 KB; a report is about 75 bytes; a past count is about 71 bytes; each reply carries about 0.33 KB of headers.

| | Before 2026-12-01 | Now |
|---|---|---|
| Every 15 seconds | All counts, the newest 300 reports and the newest 2,000 past counts | One number: the change stamp (about 0.35 KB with headers, estimated) |
| When something changes | (already downloading everything) | The counts and the newest 100 reports, once |
| Every 5 minutes | (already downloading everything) | The counts and the newest 100 reports, as a safety net |
| Past counts | Every 15 seconds | Once per visit, and again on a new day |
| While the page is in the background | Every 15 seconds | Nothing |

Per phone, per hour, with nothing changing (estimates from the measured sizes):

| Data in the database | Before | Now |
|---|---|---|
| As it is today (8 reports, 23 past counts) | about 1.2 MB | about 0.12 MB |
| Once the lists are full (300 reports, 2,000 past counts) | about 40 MB | about 0.2 MB |

Each change then costs every open phone one download of about 3 KB today, or about 11 KB with full lists.

## How it works
`src/sync.js` reads `/v1/stamp` first. The database sets that value to its own clock whenever a phone saves a count or a report. If it has not moved, the phone downloads nothing else. The rules for it are in `firebase/rules.json`; **until those rules are pasted into the Firebase console the stamp is refused and phones download on every check as before** (with 100 reports, not 300). Tests in `test/ui.test.cjs` count the requests in each case.

## What still limits it
| Limit | Status |
|---|---|
| Firebase free plan's monthly download allowance | Believed to be 10 GB; not confirmed from Firebase's documentation. Check the Usage tab in the console. When it runs out the database is switched off until the next month |
| 100 simultaneous connections on the free plan | Confirmed. Whether the app's short requests count toward it is not confirmed |
| A busy hour | Every change makes every open phone download once. With 2,000 phones and full lists that is about 22 MB per change |
| Anyone can move the stamp | It only makes phones download as often as they did before this change |

## Next steps, in order
1. Paste `firebase/rules.json` so the stamp is live, then measure a real phone for an hour in the Firebase console's Usage tab and replace the estimates above.
2. Trim what a change costs: download only the bay that changed, not all of them.
3. Monitor sign-in (`docs/SECURITY.md`), so only monitors can save counts.
4. Move to Firebase's paid plan with a spending cap before a pilot with more than a few dozen phones.
5. A scheduled function for the monitor, so checks run on time.
