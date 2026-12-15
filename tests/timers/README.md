# Lane timer tests

Checks on the phone lane timers in `index.html`. `lib.js` copies the timing functions out of the app unchanged so Node can run them.

- `check.js`: pass/fail checks (hundredths, ties, typed stopwatch times, tap time after the phone sleeps). Run `node tests/timers/check.js` from the repo root.
- `sim.js`: simulated race-day numbers using the app's own clock-matching code over a fake network. `HOST_RESYNC=1 node tests/timers/sim.js` shows the proposed fix of re-matching the host's clock before every heat. Network, drift, touch and speaker figures are assumptions listed at the top of the file, not measurements.

`FIXED=1 node tests/timers/sim.js` models the 2026-12-15 fixes.

Dated results: `2026-12-14-timer-log.md`, fixes in `../2026-12-15-fix-log.md`.
