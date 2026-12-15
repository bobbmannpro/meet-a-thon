// Pass/fail checks on the lane timer math, run on the code in index.html as it is.
// node tests/timers/check.js            (from the repo root)
const path = require("path");
const HTML = process.argv[2] || path.join(__dirname, "../../index.html");
const load = require("./lib");
let pass = 0, fail = 0;
function check(name, ok, detail) { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); ok ? pass++ : fail++; }

const app = load(HTML, { Date: { now: () => 1_800_000_000_000 } });
const { formatSwimTime: fmt, parseTypedTime: typed, officialTime, tiePlace, tiePoints } = app;

// 1. A finish is shown cut to the hundredth (swimming rule: drop the thousandths, never round up).
check("23.459 s shows as :23.45 (cut, not rounded)", fmt(23459) === ":23.45", fmt(23459));
check("1:03.999 shows as 1:03.99", fmt(63999) === "1:03.99", fmt(63999));

// 2. Two phones 8 thousandths apart show the same time, so they should tie.
const two = [{ finalMs: 23451 }, { finalMs: 23459 }].sort((a, b) => a.finalMs - b.finalMs);
const p = [tiePlace(two, 0), tiePlace(two, 1)];
check("23.451 and 23.459 (both show :23.45) tie for 1st", p[0] === 1 && p[1] === 1, `places ${p.join(" and ")}`);
const pts = [tiePoints(two, 0, [6, 4, 3, 2, 1]), tiePoints(two, 1, [6, 4, 3, 2, 1])];
check("...and split the points 5 and 5", pts[0] === 5 && pts[1] === 5, `points ${pts.join(" and ")}`);

// 3. Typing a backup stopwatch time.
const cases = [["2345", 23450], ["10345", 63450], ["23.45", 23450], [":23.45", 23450], ["1:03.45", 63450], ["23.4", 23400],
  ["1:3.45", 63450], ["6000", null], ["", null], ["abc", null]];
const bad = cases.filter(([s, want]) => typed(s) !== want).map(([s, want]) => `${JSON.stringify(s)}→${typed(s)} (want ${want})`);
check("Stopwatch times typed as digits or with : and . come out right", !bad.length, bad.join(", ") || `${cases.length} cases`);
check("Typing just \"23\" is read as 0.23 s (watch out)", typed("23") === 230, `"23" → ${typed("23")} ms`);
check("One watch is the time", officialTime([23450]) === 23450);
check("Two watches are averaged and cut to the hundredth", officialTime([23450, 23470]) === 23460 && officialTime([23450, 23460]) === 23450, `${officialTime([23450, 23460])}`);
check("Three watches use the middle time", officialTime([23500, 23450, 23470]) === 23470);

// 4. Tap time after the phone slept. Some phones' tap clock stops while asleep,
// so it falls behind the wall clock by the time slept.
function tapAfterSleep(sleptMs) {
  const wall = 1_800_000_000_000, tapDelay = 12;   // the handler runs 12 ms after the finger
  const lagging = load(HTML, { Date: { now: () => wall },
    performance: { timeOrigin: 1_799_999_000_000 - sleptMs, now: () => 1_000_000 } });
  const e = { timeStamp: 1_000_000 - tapDelay };     // tap 12 ms ago on the phone's tap clock
  return lagging.eventEpoch(e) - (wall - tapDelay);  // error vs the real tap moment
}
check("Tap time right after no sleep", tapAfterSleep(0) === 0, `off by ${tapAfterSleep(0)} ms`);
check("Tap time right after the phone slept 1.5 s", tapAfterSleep(1500) === 0, `off by ${tapAfterSleep(1500)} ms`);
check("Tap time right after the phone slept 1 minute", Math.abs(tapAfterSleep(60000)) <= 15, `off by ${tapAfterSleep(60000)} ms`);

// 5. The clock starts when the start tone comes out of the speaker, not at the tap.
function toneLead(outputLatency, state = "running") {
  const node = () => ({ connect() {}, gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, frequency: { value: 0 }, start() {}, stop() {},
    threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, attack: { value: 0 }, release: { value: 0 } });
  function Ctx() { return { state, currentTime: 10, outputLatency, baseLatency: 0.01, destination: {}, resume() {},
    createGain: node, createDynamicsCompressor: node, createOscillator: node }; }
  const a = load(HTML, { Date: { now: () => 0 }, window: { AudioContext: Ctx }, localStorage: { getItem: () => null } });
  return a.playStartTone();
}
check("Start tone on the phone speaker (20 ms): clock starts 25 ms after the tap", toneLead(0.02) === 25, `${toneLead(0.02)} ms`);
check("Start tone on a Bluetooth speaker (200 ms): clock starts 205 ms after the tap", toneLead(0.2) === 205, `${toneLead(0.2)} ms`);
check("Sound not ready: clock starts at the tap, as before", toneLead(0.2, "suspended") === null, `${toneLead(0.2, "suspended")}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
