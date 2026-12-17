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

// 6. Results printout: one final list per event, events run on, both looks.
{
  const lane = (lane, name, team, ms, extra = {}) => ({ lane, name, firstName: name.split(" ")[0], lastName: name.split(" ")[1], team, age: 9, seedTime: "NT", finalMs: ms, ...extra });
  const meet = { meetName: "Fictional Test Meet", date: "2027-06-12", pool: "25y", facility: "Test Pool", teams: [{ code: "AAA", name: "Alpha Swim" }, { code: "BBB", name: "Beta Swim" }],
    events: [
      { eventNum: 1, gender: "Girls", ageGroup: "9-10", distance: 25, stroke: "Freestyle", heats: [
        { heatNum: 1, lanes: [lane(1, "Ann Zed", "AAA", 20500), lane(2, "Bea Young", "BBB", 19000)] },
        { heatNum: 2, lanes: [lane(1, "Cat Xu", "AAA", 18000), lane(2, "Dee Wu", "BBB", null, { dq: true }), lane(3, "Eve Vo", "AAA", null)] }] },
      { eventNum: 2, gender: "Boys", ageGroup: "9-10", distance: 25, stroke: "Backstroke", heats: [{ heatNum: 1, lanes: [lane(1, "Fin Ude", "AAA", null)] }] },
      { eventNum: 3, gender: "Boys", ageGroup: "9-10", distance: 50, stroke: "Freestyle", heats: [{ heatNum: 1, lanes: [lane(1, "Gus Tam", "BBB", 40100)] }] }] };
  const evs = A.resultsEventsOf(meet);
  check("results printout skips events with no times", evs.map(e => e.eventNum).join() === "1,3", `events: ${evs.map(e => e.eventNum).join()}`);
  const rows = A.resultsRowsOf(evs[0]);
  check("results printout puts both heats in one final list", rows.map(r => r.place || r.mark).join() === "1,2,3,DQ,NS" && rows[0].s.name === "Cat Xu", rows.map(r => `${r.s.name}:${r.place || r.mark}`).join(", "));
  const mm = A.resultsReportHtml(meet, evs, "hytek"), st = A.resultsReportHtml(meet, evs, "studio");
  check("Meet Manager look: Last, First, yard events, no heat lines", mm.includes("Xu, Cat") && mm.includes("25 Yard Freestyle") && !/Heat/.test(mm) && mm.includes("Alpha Swim"), "layout text missing");
  check("swimmeet.studio look: first-last names, no heat lines", st.includes("Cat Xu") && !/Heat/.test(st), "layout text missing");
}

// 7. Race screen: which end the start is at, and who swims next.
{
  const L = (lane, name) => ({ lane, name, scratch: false, finalMs: null });
  const meet = { pool: "25y", meetEntries: [], events: [
    { eventNum: 1, distance: "25", stroke: "Freestyle", heats: [{ heatNum: 1, lanes: [L(1, "Ann Zed")] }, { heatNum: 2, lanes: [L(1, "Bea Young")] }] },
    { eventNum: 2, distance: "50", stroke: "Freestyle", heats: [{ heatNum: 1, lanes: [L(1, "")] }] },
    { eventNum: 3, distance: "50", stroke: "Backstroke", heats: [{ heatNum: 1, lanes: [L(2, "Cat Xu")] }] }] };
  check("25s start at the far end, 50s at the timers' end", A.swimStartEnd(meet, meet.events[0]) === "far" && A.swimStartEnd(meet, meet.events[2]) === "near" && A.swimStartEnd({ pool: "50m" }, { distance: "50" }) === "far", "start end wrong");
  const n1 = A.swimNextUp(meet, 1, 1), n2 = A.swimNextUp(meet, 1, 2), n3 = A.swimNextUp(meet, 3, 1);
  check("up next: next heat, then skips an empty event, then nothing", n1.ht.heatNum === 2 && n1.ev.eventNum === 1 && n2.ev.eventNum === 3 && n3 === null, "next heat wrong");
}

// 8. The Hy-Tek results file coaches download reads back in with the right times, places and DQs.
{
  const L = (lane, name, team, ms, dq) => ({ lane, name, firstName: name.split(" ")[0], lastName: name.split(" ")[1], team, age: 10, seedMs: null, finalMs: ms, dq: !!dq });
  const meet = { meetName: "Test Splash", date: "2027-01-07", pool: "25y", teams: [{ code: "SHRK", name: "Sharks" }, { code: "DOLF", name: "Dolphins" }], meetEntries: [], events: [
    { eventNum: 1, distance: 50, stroke: "Freestyle", gender: "Girls", minAge: 9, maxAge: 10, heats: [{ heatNum: 1, lanes: [L(3, "Ava Fish", "SHRK", 31250), L(4, "Mia Wave", "DOLF", 30110), L(5, "Zoe Reef", "SHRK", null, true)] }] },
    { eventNum: 2, distance: 25, stroke: "Backstroke", gender: "Boys", minAge: null, maxAge: 8, heats: [{ heatNum: 1, lanes: [L(4, "Leo Tide", "SHRK", 22870)] }] }] };
  const all = A.meetResultsCl2(meet), mine = A.meetResultsCl2(meet, "SHRK");
  const r = A.parseSdifResults(all.text), by = n => r.swims.find(x => x.name === n);
  check("results .cl2: 160-wide lines, one team filters", all.swims === 4 && mine.swims === 3 && all.text.split("\r\n").filter(Boolean).every(l => l.length === 160), "cl2 shape wrong");
  check("results .cl2 reads back: times, places, DQ", r.meetName === "Test Splash" && by("Ava Fish").timeMs === 31250 && by("Ava Fish").place === 2 && by("Mia Wave").place === 1 && by("Zoe Reef").dq && by("Leo Tide").stroke === "Backstroke", "cl2 round trip wrong");
}

fs.unlinkSync(tmp);
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
