# Changelog

## 2026-12-15
- Hy-Tek: setup import no longer makes a fake event from a results file; .hy3 DQ/no-show/scratch swims are left out; relay swimmers keep their labels past the splits line; .cl2 prelim-only times are kept; one label per swim when there's a prelim and a final; .hyv export writes the real age-up date.
- Lane timers: finishes are cut to the hundredth so equal times tie; tap times no longer drift after a phone sleeps; the host re-matches its clock between heats; the clock starts when the start tone is heard (allows for the speaker's delay, including Bluetooth).
- Details and test results: `tests/2026-12-15-fix-log.md`. Side branch only; not live.
- Entries import: a Team Manager zip with both a .hy3 and a .cl2 no longer shows a "…CL2 has no entries" line beside the real result (the .hy3 carries the entries). Side branch only; not live.

## 2026-12-14 (evening)
- Added lane timer tests (`tests/timers/`) and a timer accuracy log. No app changes yet; the log lists 6 problems with proposed fixes.

## 2026-12-14
- Added Hy-Tek file tests (`tests/hytek/`) and a debug log from 14 real Meet Manager results files. No app changes yet; the log lists 10 problems with proposed fixes.
