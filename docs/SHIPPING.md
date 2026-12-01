# How a change reaches students

Nothing is typed straight into the live site. Every change takes the same path, whoever makes it: Kell, Claude, or
another agent.

```mermaid
flowchart LR
  B[Branch] --> P[Pull request] --> C{Checks}
  C -- fail --> B
  C -- pass --> M[Merge to main] --> D[Publish] --> V{Live site serving this commit?}
  V -- no --> A[Workflow fails, GitHub emails the owner]
  V -- yes --> Done[Live]
```

## The path
1. **Branch.** Work on a branch, never on `main`. Agents name theirs `claude/<what-it-does>`.
2. **Pull request.** Open one into `main`. The template asks what changed, how it was checked and what was not.
3. **Checks** run by themselves (`.github/workflows/ci.yml`):
   - the app's tests (`npm test`) and the browser check at phone and desktop width;
   - the database rules in the Firebase emulator.
4. **Merge** when every check is green.
5. **Publish** runs by itself when `main` changes (`.github/workflows/pages.yml`): the same checks again, build, publish.
   A change that only touches documents does not publish.
6. **Confirm.** `scripts/verify-live.cjs` waits until the live site reports this exact commit in `version.json`,
   then checks the page and the AI model are there. If not, the workflow fails and GitHub emails the owner.

## Who may merge what
| Change | Who merges |
|---|---|
| Bug fixes, tests, documents, performance, back-end changes students do not see | The agent that made it, once checks are green |
| Anything that changes how the app looks or reads | Kell, after seeing before-and-after pictures in the pull request |
| `firebase/` rules | Kell: the rules only take effect when he pastes them into the Firebase console |
| Anything that collects new data, or touches sign-in, passwords or security settings | Kell |
| Emails, public posts, anything sent outside the repository | Kell |

## Several agents at once
- One branch and one pull request per task. Two agents never share a branch.
- Before starting, pull `main`. Before merging, update the branch from `main` so the checks ran on the real result.
- If two pull requests touch the same lines, the second one to merge resolves the conflict and waits for green again.
- `docs/CHANGELOG.md` and `docs/CONTRIBUTIONS.md` are append-only: add at the end, never rewrite earlier entries.

## Which agent does which job
Kell's rule, from a kitchen: you do not send the head chef to chop carrots. The session Kell talks to plans and
delegates; it picks the cheapest agent that can do each job well, and keeps the expensive one for decisions where a
mistake costs the most.

| Job | Who | Why |
|---|---|---|
| Planning a feature, splitting work into tasks, deciding the design | The lead session (the most capable model) | Mistakes here are the most expensive to undo |
| Security review, and the final read of any change to sign-in, rules or data collection | The lead session | The best available, always |
| Screens and anything a student sees; sign-in and other sensitive code; a bug nobody can find | Opus | Needs judgement, and for the last two, extra care |
| Building a feature that has already been planned; writing tests | Sonnet | The plan carries the hard thinking |
| Searching the code, renames, boilerplate, keeping documents in step | Haiku | Fast and many times cheaper |
| Reviewing a pull request | A different model from the one that wrote it | A second cook tastes the dish |

- Small jobs are done by whoever is already holding the context. Explaining a five-minute fix to another agent costs
  more than doing it.
- Every delegated task gets a written brief: the goal, the files, what is already known, what done looks like, and
  what not to touch. The agent knows nothing else.
- The lead session reads every pull request before it merges, whoever wrote it.
- How hard a model is asked to think (its effort level) is Kell's call. Do not raise it without being asked.

## Undoing a change
Press **Revert** on the merged pull request and merge the revert. That publishes the previous version through the
same path. To publish again without a change, run "publish demo" from the Actions tab.

## What this does not do
- **It does not stop a push straight to `main`.** That needs a branch protection rule, which only the repository owner
  can switch on: Settings → Branches → Add rule for `main` → require a pull request and require the checks
  "app tests and browser check" and "database rules".
- **The AI scan is not exercised in CI.** The test photo is not in the repository, so that part of the browser check is
  skipped there. It runs on a development machine that has the photo.
- **It does not paste database rules.** A change in `firebase/` passes the emulator and still does nothing until pasted.
- **Publishing takes a few minutes** from merge to live.
