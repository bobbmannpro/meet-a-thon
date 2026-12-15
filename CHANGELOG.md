# Changelog

## 2026-12-15 (afternoon)
- Results printout: Results → 📄 Meet results prints the whole meet in one of two looks, picked by tapping its picture: the Meet Manager look (one column, Last, First, seed, finals, points) or the swimmeet.studio look (two columns, a color band for each stroke, gold/silver/bronze place circles, a dot for each team). Events run one after another, each with one final list (no heat-by-heat list). The 🖨 Print Results button under one event uses the same look.
- Race: once every swimmer in the heat has a time, the host clock stops at the last finish and the app moves to the next heat by itself after 3 seconds. A ✋ Wait button holds it there (to mark a DQ or fix a time).
- Race: new start sound choice "No sound - my voice is the start". The clock starts at the START ALL tap, for when the starter says "Go" and taps with it.
- Meet date: an events file from a past meet no longer sets this meet's date or age-up date, so labels and results show this meet's day.
- Side branch only; not live.

## 2026-12-15
- Hy-Tek: setup import no longer makes a fake event from a results file; .hy3 DQ/no-show/scratch swims are left out; relay swimmers keep their labels past the splits line; .cl2 prelim-only times are kept; one label per swim when there's a prelim and a final; .hyv export writes the real age-up date.
- Lane timers: finishes are cut to the hundredth so equal times tie; tap times no longer drift after a phone sleeps; the host re-matches its clock between heats; the clock starts when the start tone is heard (allows for the speaker's delay, including Bluetooth).
- Details and test results: `tests/2026-12-15-fix-log.md`. Side branch only; not live.
- Entries import: a Team Manager zip with both a .hy3 and a .cl2 no longer shows a "…CL2 has no entries" line beside the real result (the .hy3 carries the entries). Side branch only; not live.

## 2026-12-14 (evening)
- Added lane timer tests (`tests/timers/`) and a timer accuracy log. No app changes yet; the log lists 6 problems with proposed fixes.

## 2026-12-14
- Added Hy-Tek file tests (`tests/hytek/`) and a debug log from 14 real Meet Manager results files. No app changes yet; the log lists 10 problems with proposed fixes.
