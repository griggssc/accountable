# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today.

- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/STANDARDS.md`: the coding standards every change follows

Each change has its own folder, `docs/changes/<branch name>/`, with its `intent.md` and `plan.md`. Read only the folder for the current branch. The others are records of past changes.

A change that alters what Accountable does or how it's built updates `docs/spec.md` on its branch, so the spec still describes the whole product once the change merges.

Update `docs/STATUS.md` when you finish a piece of work

## Checks and tests

Run `npm run check` from the project root before calling any work finished, and fix failures until it passes. Fix what a check finds rather than loosening its rule, and ask the project owner before changing a rule.

It runs Prettier and ESLint, ruff format and ruff check, a complexity limit of 15 per function, ty, and gitleaks across the repo, then `npm test`: the type check, the backend unit tests (pytest), the frontend unit tests (Vitest), each with at least 80% coverage, and the end-to-end tests (Playwright). It ends with a summary, and exits with an error if any of them failed. `npm run check:quick` does the same without the end-to-end tests, and `npm run format` fixes the formatting. It takes about two minutes on 10 cores, and uses its own temporary databases. It picks the number of end-to-end workers from the machine's cores and memory. `ACCOUNTABLE_TEST_WORKERS=2 npm test` sets it by hand.

Pytest and Playwright refuse to start on their own, because `npm test` is what sets up those databases.
