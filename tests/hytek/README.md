# Hy-Tek file tests

Checks for the Hy-Tek imports and exports in `index.html` (Meet Manager / Team Manager `.hy3`, `.cl2`, `.hyv`).
The app is one file, so `extract.js` copies the parser functions out of it and Node runs them.

- `check.js` — pass/fail checks against the made-up files in `fixtures/`. Run `node tests/hytek/check.js` from the repo root.
- `run.js <folder>` — compares every `.hy3`/`.cl2` in a folder with counts read straight from the file.
- `hyv.js <folder>` — round-trips every `.hyv` in a folder.
- `make_fixture.py`, `make_cl2.py` — build the made-up fixtures from a real file's column layout.

Real meet files have real kids' names and birthdays, so keep them out of this repo.
`run.js` and `hyv.js` pull the parsers out of `index.html` themselves.
Dated results: `2026-12-14-debug-log.md`, fixes in `../2026-12-15-fix-log.md`.
