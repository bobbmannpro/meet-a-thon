// Hy-Tek import/export checks for swimmeet.studio.
// Run from the repo root:  node tests/hytek/check.js
// It pulls the parsers out of index.html (extract.js), then checks them
// against the made-up files in fixtures/. Each check says what Meet Manager /
// Team Manager files actually contain and what the app should do with it.
const fs = require("fs"), path = require("path"), os = require("os");
const here = __dirname, root = path.join(here, "..", "..");
const tmp = path.join(os.tmpdir(), "swimmeet-app-" + process.pid + ".js");
require("child_process").execFileSync("node", [path.join(here, "extract.js"), path.join(root, "index.html"), tmp]);
const A = require(tmp);
const fx = n => fs.readFileSync(path.join(here, "fixtures", n), "latin1");
let pass = 0, fail = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); ok ? pass++ : fail++; };

const hy3 = fx("fictional-results.hy3"), cl2 = fx("fictional-results.cl2");

// 1. A results/team file picked on the setup screen must not turn into events.
for (const [n, t] of [["hy3", hy3], ["cl2", cl2]]) {
  const p = A.parseHy3(t);
  check(`setup import of a results .${n} makes no events`, p.events.length === 0,
    `${p.events.length} event(s), first is "Event ${p.events[0] && p.events[0].eventNum}" (read from the meet name/date line)`);
}

// 2. .hy3 E2 column 13: Q = DQ, F = false start, D = DNF, R = no-show, S = scratch.
{
  const p = A.parseHytekHy3(hy3);
  const who = p.swims.map(s => s.firstName).sort().join(",");
  check(".hy3 swims skip DQ, no-show and scratch", who === "Ann,Ann", `swims came in for: ${who}`);
}

// 3. Labels: relay legs survive the G1 split line between F2 and F3; no labels
//    for DQ/scratch; a prelim swim isn't labelled when the final was swum.
{
  const p = A.hy3LabelRows(hy3);
  const legs = p.rows.filter(r => r.relayLetter !== undefined).length;
  check(".hy3 labels include all 4 relay swimmers", legs === 4, `${legs} relay swimmers`);
  const ind = p.rows.filter(r => r.relayLetter === undefined).map(r => r.firstName).sort().join(",");
  check(".hy3 labels: one label for Ann's final, none for DQ/scratch", ind === "Ann", `individual labels for: ${ind}`);
}

// 4. .cl2 D0: a swimmer who only swam prelims has a prelim time (cols 98-105)
//    and a blank finals time. That time should still count.
{
  const p = A.parseSdifResults(cl2);
  const timed = p.swims.filter(s => s.timeMs > 0).map(s => s.firstName).sort().join(",");
  check(".cl2 keeps prelim-only times", timed === "Ann,Beth", `times kept for: ${timed}`);
  const dq = p.swims.filter(s => s.dq).map(s => s.firstName).join(",");
  check(".cl2 marks the DQ", dq === "Cara", `DQ for: ${dq}`);
}

// 5. .hyv export: age-up date and end date go in their own header fields.
{
  const t = A.SWIM_TEMPLATES[0];
  const m = { ...A.templateMeet(t), meetName: "Fictional Test Meet", date: "2027-06-12", ageUpDate: "2027-06-01", pool: "25y" };
  const b = A.parseHyv(A.buildHyv(m));
  const same = A.templateMeet(t).events.every((e, i) => A.evLabel(e) === A.evLabel(b.events[i]) && e.stroke === b.events[i].stroke && e.distance === b.events[i].distance);
  check(".hyv round trip keeps every event", same, "events changed");
  check(".hyv round trip keeps the age-up date", b.ageUpDate === "2027-06-01", `age-up date came back as ${b.ageUpDate}`);
}

fs.unlinkSync(tmp);
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
