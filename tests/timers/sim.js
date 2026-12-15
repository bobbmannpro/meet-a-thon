// Simulated race-day numbers for the phone timers, using the app's own clock-matching
// code (syncServerClock) against a fake network. Phones can't be measured from here,
// so the network, drift, touch and speaker figures below are assumptions, printed with
// the results. Change them at the top and run again.
// node tests/timers/sim.js [index.html] [runs]     FIXED=1 node tests/timers/sim.js: with the 2026-12-15 fixes
const path = require("path");
const HTML = process.argv[2] || path.join(__dirname, "../../index.html");
const RUNS = +process.argv[3] || 2000;
const load = require("./lib");

let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const expo = mean => -Math.log(1 - rnd()) * mean;
const uni = (a, b) => a + rnd() * (b - a);

const NETS = {
  "pool Wi-Fi": () => 6 + expo(8) + (rnd() < 0.05 ? uni(80, 400) : 0),   // one-way ms
  "cell (LTE)": () => 18 + expo(15) + (rnd() < 0.08 ? uni(100, 600) : 0),
};
const ASSUME = {
  clockDriftPpm: 20,          // phone clock speed error, ± parts per million
  hostSyncAgoMin: (process.env.HOST_RESYNC || process.env.FIXED) ? [0, 5] : [0, 120],   // the host matches its clock only at Go live; heats start 0-2 h later (HOST_RESYNC=1: before every heat, the proposed fix)
  laneSyncAgoMin: [0, 5],     // lane phones re-match before every heat
  touchMs: [20, 60],          // finger to tap event, fixed per phone model
  touchJitterMs: 8,           // ± per tap
  startHandlerMs: [2, 20],    // tap event to the tone being asked for
  speakerMs: { "phone speaker": [10, 40], "Bluetooth speaker": [150, 250] },
};

// One clock match with the app's real code, on a phone whose clock is `trueOff` ms behind the server.
async function measureOffset(net, trueOff) {
  let t = 1_800_000_000_000; let stored = null;
  const ref = { set: async () => { t += net(); stored = t + trueOff; t += net(); },
                once: async () => { t += net() * 2; return { val: () => stored }; }, remove: async () => {} };
  const clock = { offset: 0 };
  const app = load(HTML, { Date: { now: () => t }, rtdb: { ref: () => ref },
    firebase: { database: { ServerValue: { TIMESTAMP: {} } } }, SERVER_CLOCK: clock });
  const err = await app.syncServerClock("x");
  return { off: clock.offset, claimed: err, error: clock.offset - trueOff };
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]; };
const r0 = x => Math.round(x);

(async () => {
  console.log(`Runs: ${RUNS} per case. Assumptions: ${JSON.stringify(ASSUME)}\n`);
  console.log("1) How well one phone's clock gets matched to the server (app's own code)");
  for (const [name, net] of Object.entries(NETS)) {
    const errs = [], claims = []; let outside = 0;
    for (let i = 0; i < RUNS; i++) { const m = await measureOffset(net, uni(-5000, 5000)); errs.push(Math.abs(m.error)); claims.push(m.claimed); if (Math.abs(m.error) > m.claimed + 0.5) outside++; }
    console.log(`   ${name}: typical ${r0(pct(errs, 50))} ms, 95% within ${r0(pct(errs, 95))} ms, worst ${r0(pct(errs, 100))} ms; the ± it shows was beaten ${outside} times in ${RUNS}`);
  }

  console.log("\n2) Whole heat, 6 lanes: the recorded time minus (finger press − tone heard), before any human reaction");
  for (const [netName, net] of Object.entries(NETS)) for (const [spk, spkRange] of Object.entries(ASSUME.speakerMs)) {
    const all = [], spreads = [];
    for (let h = 0; h < RUNS / 4; h++) {
      const hostSync = await measureOffset(net, 0);
      const hostDrift = uni(-1, 1) * ASSUME.clockDriftPpm * 1e-6 * uni(...ASSUME.hostSyncAgoMin) * 60000;
      // Before the fix the clock starts this long before the tone is heard. With the fix (FIXED=1) the clock
      // starts at the tone, off only by how wrong the phone's own speaker-delay report is (assumed ±10 ms).
      const startLag = process.env.FIXED ? uni(-10, 10) : uni(...ASSUME.startHandlerMs) + 5 + uni(...spkRange);
      const lanes = [];
      for (let l = 0; l < 6; l++) {
        const laneSync = await measureOffset(net, 0);
        const laneDrift = uni(-1, 1) * ASSUME.clockDriftPpm * 1e-6 * uni(...ASSUME.laneSyncAgoMin) * 60000;
        const touch = uni(...ASSUME.touchMs) + uni(-1, 1) * ASSUME.touchJitterMs;
        const e = startLag + touch + (laneSync.error + laneDrift) - (hostSync.error + hostDrift);
        lanes.push(e); all.push(e);
      }
      spreads.push(Math.max(...lanes) - Math.min(...lanes));
    }
    console.log(`   ${netName}, ${spk}: times run long by ${r0(pct(all, 50))} ms typical (95% between ${r0(pct(all, 2.5))} and ${r0(pct(all, 97.5))} ms); lanes in one heat differ by up to ${r0(pct(spreads, 50))} ms typical, ${r0(pct(spreads, 95))} ms at worst 5%`);
  }
  console.log("\nFor scale: a person pressing at the touch (phone or stopwatch) is usually 100-300 ms late, and that varies by person and swim.");
})();
