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
  check("up next: next heat, then skips an empty event", n1.ht.heatNum === 2 && n1.ev.eventNum === 1 && !n1.back && n2.ev.eventNum === 3, "next heat wrong");
  check("up next: after the last heat, back to one that was passed over", n3 && n3.back && n3.ev.eventNum === 1 && n3.ht.heatNum === 1, "passed-over heat left out");
  const swum = (e, h) => { meet.events[e].heats[h].lanes[0].finalMs = 20000; };
  swum(0, 0); swum(0, 1); const n4 = A.swimNextUp(meet, 1, 1), n5 = A.swimNextUp(meet, 3, 1);
  check("up next: a heat already swum isn't offered again, and nothing is left at the end", n4.ev.eventNum === 3 && n5 === null, "a swum heat came up again");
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

// 9. Swimmer details: Team Manager's D1 line gives the legal name, middle initial,
//    "goes by" name, USA ID and school year; they reach the host with an entry and
//    go out in the results file (D0 USA ID, D3 preferred name), never group or status.
{
  const D1 = ("D1F  777" + "Riverly".padEnd(20) + "Katherine".padEnd(20) + "Kate".padEnd(20) + "J" + "071514KATJRIVE".padEnd(14)).padEnd(88) + "07152014" + " 12" + "Jr" + "".padEnd(11) + "USA";
  const p = A.parseHytekHy3("A107\nC1FAKE  Fake Team\n" + D1 + "\n");
  const a = p.athletes[0] || {};
  check(".hy3 D1 reads legal name, middle, goes-by, USA ID, school year", a.legalFirst === "Katherine" && a.middle === "J" && a.pref === "Kate" && a.usaId === "071514KATJRIVE" && a.schoolYear === "Jr" && a.citizen === "USA" && a.name === "Kate Riverly",
    JSON.stringify(a));
  const r = A.swimRosterFromHy3(a);
  check("roster row from .hy3 keeps legal first name and goes-by", r.firstName === "Katherine" && r.pref === "Kate" && r.name === "Kate Riverly" && r.usaId === "071514KATJRIVE", JSON.stringify(r));
  check("Build ID: MMDDYY + 3 first + middle + 4 last", A.swimBuildUsaId({ firstName: "Katherine", middle: "j", lastName: "Riverly", dob: "2014-07-15" }) === "071514KATJRIVE"
    && A.swimBuildUsaId({ firstName: "Al", lastName: "Wu", dob: "2015-01-02" }) === "010215AL**WU**" && A.swimBuildUsaId({ firstName: "Al", lastName: "Wu" }) === "", "ID shape wrong");
  const old = A.swimDetail({ name: "Ben  Tide", gender: "Boys", dob: "2016-03-01" });
  check("an older roster row splits its name", old.firstName === "Ben" && old.lastName === "Tide" && old.citizen === "USA", JSON.stringify(old));
  const host = A.swimHostDetails({ ...r, group: "Gold", started: "2023-01-09", status: "Exhibition", inactive: true, club2: "High school" });
  check("host gets name, USA ID, school year; not group, start date, status", host.usaId === "071514KATJRIVE" && host.legalFirst === "Katherine" && host.schoolYear === "Jr"
    && !("group" in host) && !("started" in host) && !("status" in host) && !("inactive" in host) && !("club2" in host), JSON.stringify(host));
  const meet = { meetName: "Detail Dash", date: "2027-01-07", pool: "25y", teams: [], meetEntries: [], events: [{ eventNum: 1, distance: 50, stroke: "Freestyle", gender: "Girls", minAge: 11, maxAge: 12, heats: [] }] };
  const m = A.mergeInviteSubmission(meet, { code: "FAKE", name: "Fake Team" }, { swimmers: [{ name: "Kate Riverly", gender: "Girls", dob: "2014-07-15", age: 12, ...host, group: "Gold", events: [{ eventNum: 1, seedMs: 35000 }] }] });
  const e = m.meetEntries[0];
  check("host entry carries USA ID and legal name, not group", e.usaId === "071514KATJRIVE" && e.legalFirst === "Katherine" && e.lastName === "Riverly" && e.firstName === "Kate" && !("group" in e), JSON.stringify(e));
  meet.meetEntries = m.meetEntries; meet.teams = m.teams;
  meet.events[0].heats = [{ heatNum: 1, lanes: [{ lane: 4, name: "Kate Riverly", firstName: "Kate", lastName: "Riverly", team: "FAKE", entryId: e.id, age: 12, finalMs: 34120 }] }];
  const out = A.meetResultsCl2(meet), lines = out.text.split("\r\n");
  const d0 = lines.find(l => l.startsWith("D0")) || "", d3 = lines.find(l => l.startsWith("D3")) || "";
  check("results .cl2: legal name + middle, USA ID in D0, goes-by in D3", d0.slice(11, 39).trim() === "Riverly, Katherine J" && d0.slice(39, 51) === "071514KATJRI" && d0.slice(51, 55) === "AUSA"
    && d3.slice(2, 16) === "071514KATJRIVE" && d3.slice(16, 31).trim() === "Kate" && lines.filter(Boolean).every(l => l.length === 160), `D0 "${d0.slice(0, 64)}" D3 "${d3.slice(0, 32)}"`);
  const back = A.parseSdifResults(out.text).swims[0] || {};
  check("results .cl2 with D3 still reads back", back.timeMs === 34120 && back.lastName === "Riverly", JSON.stringify(back));
}

// 10. One team: the host's own team and the coach roster become one swimmer list.
//     Joining fills blanks both ways and keeps a swimmer once; after that the roster's
//     details win, times stay with the host's swimmers, and a coach removal only drops
//     a swimmer who has no times.
{
  const ath = [
    { id: "a1", name: "Kate Riverly", firstName: "Kate", lastName: "Riverly", team: "COOP", gender: "Girls", dob: "2014-07-15", results: [{ timeMs: 34120 }] },
    { id: "a2", name: "Ben Tide", firstName: "Ben", lastName: "Tide", team: "COOP", gender: "Boys", dob: null, results: [] },
    { id: "x1", name: "Ava Fish", firstName: "Ava", lastName: "Fish", team: "PIKE", gender: "Girls", results: [] }];
  const roster = [{ name: "Kate Riverly", firstName: "Katherine", pref: "Kate", lastName: "Riverly", usaId: "071514KATJRIVE", group: "Gold", gender: "Girls" },
    { name: "Mia Wave", firstName: "Mia", lastName: "Wave", gender: "Girls", dob: "2015-02-02" }];
  const j = A.swimReconcileTeam(ath, roster, "COOP", true);
  const coop = j.athletes.filter(a => a.team === "COOP");
  check("join: one list of 3, each swimmer once, other teams untouched", coop.length === 3 && j.roster.length === 3 && j.athletes.some(a => a.id === "x1" && !("inRoster" in a)), JSON.stringify(j.roster.map(r => r.name)));
  const kate = j.roster.find(r => r.name === "Kate Riverly"), kA = j.athletes.find(a => a.id === "a1");
  check("join: blanks filled both ways, times kept, rows linked", kate.aid === "a1" && kate.dob === "2014-07-15" && kA.usaId === "071514KATJRIVE" && kA.group === "Gold" && kA.legalFirst === "Katherine" && kA.results.length === 1
    && j.roster.every(r => r.aid && j.athletes.some(a => a.id === r.aid)), JSON.stringify(kate));
  const again = A.swimReconcileTeam(j.athletes, j.roster, "COOP", false);
  check("after joining, a second pass changes nothing", A.swimStableJson(again.athletes) === A.swimStableJson(j.athletes) && A.swimStableJson(again.roster) === A.swimStableJson(j.roster), "not stable");
  const r2 = j.roster.map(r => r.aid === "a1" ? { ...r, group: "Silver", schoolYear: "Jr" } : r).filter(r => r.aid !== "a2" && r.name !== "Mia Wave" || r.aid === "a1");
  const g = A.swimReconcileTeam(j.athletes, r2, "COOP", false);
  check("coach edits reach the host side; removed swimmer without times goes", g.athletes.find(a => a.id === "a1").group === "Silver" && !g.athletes.some(a => a.id === "a2") && g.athletes.filter(a => a.team === "COOP").length === 1, JSON.stringify(g.athletes.map(a => a.name)));
  const r3 = j.roster.filter(r => r.aid !== "a1");
  const h = A.swimReconcileTeam(j.athletes, r3, "COOP", false), kept = h.athletes.find(a => a.id === "a1");
  check("removed swimmer with times stays on the host side, not re-added", kept && kept.leftRoster && h.roster.length === 2 && A.swimReconcileTeam(h.athletes, h.roster, "COOP", false).roster.length === 2, JSON.stringify(h.roster.map(r => r.name)));
  const edited = j.athletes.map(a => a.id === "a2" ? { ...a, dob: "2016-03-01" } : a).concat([{ id: "a9", name: "Zoe Reef", firstName: "Zoe", lastName: "Reef", team: "COOP", gender: "Girls", results: [] }]);
  const pushed = A.swimPushAthleteEdits(j.roster, j.athletes, edited, "COOP");
  check("host edits go onto the roster: changed and new swimmers", pushed && pushed.find(r => r.aid === "a2").dob === "2016-03-01" && pushed.some(r => r.aid === "a9" && r.name === "Zoe Reef") && pushed.length === 4, JSON.stringify(pushed));
  check("host edits to other teams leave the roster alone", A.swimPushAthleteEdits(j.roster, j.athletes, j.athletes.map(a => a.id === "x1" ? { ...a, dob: "2015-01-01" } : a), "COOP") === null, "roster changed");
}

// 11. Gaps from the Dec 15 test run: nicknames, relays in entries files, relays in the results file.
{
  // .cl2 D3 carries the preferred name and long USA ID; the swim keeps its legal name.
  const D1 = ("D1F  777" + "Riverly".padEnd(20) + "Katherine".padEnd(20) + "Kate".padEnd(20) + "J" + "071514KATJRIVE".padEnd(14)).padEnd(88) + "07152014" + " 12";
  const tm = A.parseHytekHy3("A107\nC1FAKE  Fake Team\n" + D1 + "\n");
  const meet = { meetName: "Nick Dash", date: "2027-01-07", pool: "25y", teams: [{ code: "FAKE", name: "Fake Team" }], meetEntries: [{ id: "e1", name: "Kate Riverly", firstName: "Kate", lastName: "Riverly", legalFirst: "Katherine", pref: "Kate", usaId: "071514KATJRIVE", team: "FAKE", gender: "Girls", dob: "2014-07-15" }],
    events: [{ eventNum: 1, distance: 50, stroke: "Freestyle", gender: "Girls", minAge: 11, maxAge: 12, heats: [{ heatNum: 1, lanes: [{ lane: 4, name: "Kate Riverly", firstName: "Kate", lastName: "Riverly", team: "FAKE", entryId: "e1", age: 12, finalMs: 34120 }] }] }] };
  const sw = A.parseSdifResults(A.meetResultsCl2(meet).text).swims[0] || {};
  check(".cl2 D3 gives the preferred name and USA ID, name stays legal", sw.pref === "Kate" && sw.usaId === "071514KATJRIVE" && sw.name === "Katherine Riverly", JSON.stringify(sw));
  const lib1 = A.addAthletesToLibrary([], tm.athletes).athletes;
  const lib2 = A.addSwimsToAthletes(lib1, [sw]);
  check("Team Manager swimmer + results file = one swimmer (nickname)", lib2.athletes.length === 1 && lib2.created === 0 && lib2.athletes[0].results.length === 1, JSON.stringify(lib2.athletes.map(a => a.name)));
  // No USA ID: legal first name on the profile still matches the results file's name.
  const ben = { name: "Ben Tide", firstName: "Ben", legalFirst: "Benjamin", lastName: "Tide", team: "COOP", gender: "Boys", dob: "2015-02-03" };
  const lib3 = A.addAthletesToLibrary([], [ben]).athletes;
  const swims = [{ name: "Benjamin Tide", firstName: "Benjamin", lastName: "Tide", team: "COOP", gender: "Boys", dob: "2015-02-03", distance: 25, stroke: "Freestyle", course: "25y", timeMs: 19000, date: "2026-06-01" },
    { name: "Bella Tide", firstName: "Bella", lastName: "Tide", team: "COOP", gender: "Girls", dob: "2017-05-05", distance: 25, stroke: "Freestyle", course: "25y", timeMs: 25000, date: "2026-06-01" },
    { name: "Ben Tide", firstName: "Ben", lastName: "Tide", team: "COOP", gender: "Boys", dob: "2011-09-09", distance: 50, stroke: "Freestyle", course: "25y", timeMs: 33000, date: "2026-06-01" }];
  const lib4 = A.addSwimsToAthletes(lib3, swims);
  check("legal first name matches; a sister and a same-name swimmer with another birthday stay apart", lib4.athletes.length === 3 && lib4.athletes.find(a => a.legalFirst === "Benjamin").results.length === 1, JSON.stringify(lib4.athletes.map(a => [a.name, a.dob, a.results.length])));

  // Team Manager entries export: a relay is F1 (no F2 after it) and an F3 line of legs.
  const d1 = (id, last, first, g) => ("D1" + g + String(id).padStart(5) + last.padEnd(20) + first.padEnd(20)).padEnd(88) + "01012015" + " 11";
  const f1 = ("F1FAKE A   0" + "FFF   100A 11 12").padEnd(38) + "  8 " + "       0Y  101.70Y";
  const legs = [[11, "Lane", "F1"], [12, "Pool", "F2"], [13, "Deck", "F3"], [14, "Wave", "F4"]].map(([id, n, L]) => "F" + String(id).padStart(5) + n.padEnd(5) + L).join("");
  const ent = A.parseHytekHy3(["A107", "C1FAKE  Fake Team", d1(11, "Lane", "Ann", "F"), d1(12, "Pool", "Bea", "F"), d1(13, "Deck", "Cai", "F"), d1(14, "Wave", "Dee", "F"), f1, "F3" + legs, ""].join("\n"));
  const rl = ent.relays[0] || {};
  check(".hy3 entries file: relay with 4 legs and seed comes in", ent.relays.length === 1 && rl.letter === "A" && rl.eventLabel === "8" && rl.seedMs === 101700 && rl.stroke === "Freestyle Relay"
    && rl.legs.map(a => a && a.firstName).join() === "Ann,Bea,Cai,Dee", JSON.stringify(rl));
  const res = A.parseHytekHy3(A.parseHytekHy3 && (["A107", "C1FAKE  Fake Team", d1(11, "Lane", "Ann", "F"), f1, "F2F  109.71Y       0  2  1  3   3", "F3" + legs].join("\n")));
  check(".hy3 results file: a swum relay is not an entry", res.relays.length === 0, JSON.stringify(res.relays));

  // Results file: relays go out as E0 with an F0 for each leg.
  const rmeet = { meetName: "Relay Dash", date: "2027-01-07", pool: "25y", teams: [{ code: "FAKE", name: "Fake Team" }, { code: "OTHR", name: "Other Team" }],
    meetEntries: [11, 12, 13, 14].map((id, i) => ({ id: "m" + id, name: ["Ann Lane", "Bea Pool", "Cai Deck", "Dee Wave"][i], firstName: ["Ann", "Bea", "Cai", "Dee"][i], lastName: ["Lane", "Pool", "Deck", "Wave"][i], team: "FAKE", gender: "Girls", dob: "2015-01-01", age: 11 })),
    relays: [{ id: "r1", eventNum: 8, team: "FAKE", letter: "A", legs: [11, 12, 13, 14].map(id => ({ id: "m" + id, name: "x", age: 11 })), seedMs: 101700 }],
    events: [{ eventNum: 8, distance: 100, stroke: "Freestyle Relay", relay: true, gender: "Girls", minAge: 11, maxAge: 12, heats: [{ heatNum: 1, lanes: [
      { lane: 3, name: "FAKE A", firstName: "FAKE", lastName: "A", team: "FAKE", entryId: "r1", legs: [11, 12, 13, 14].map(id => ({ id: "m" + id, name: "x", age: 11 })), seedMs: 101700, finalMs: 99870 },
      { lane: 4, name: "OTHR A", firstName: "OTHR", lastName: "A", team: "OTHR", entryId: "r2", legs: [], finalMs: 98000 }] }] }] };
  const rc = A.meetResultsCl2(rmeet), rlines = rc.text.split("\r\n").filter(Boolean);
  const e0 = rlines.find(l => l.startsWith("E0") && l.slice(12, 18).trim() === "FAKE") || "", f0 = rlines.filter(l => l.startsWith("F0"));
  check("results .cl2: relay E0 (letter, team, stroke, time, place) and 4 F0 legs in order", e0.charAt(11) === "A" && e0.charAt(25) === "6" && e0.slice(72, 80).trim() === "1:39.87" && e0.slice(92, 95).trim() === "2"
    && f0.length === 4 && f0.map(l => l.slice(22, 50).trim()).join("|") === "Lane, Ann|Pool, Bea|Deck, Cai|Wave, Dee" && f0.map(l => l.charAt(78)).join("") === "1234" && f0[0].slice(65, 73) === "01012015"
    && rlines.every(l => l.length === 160), `E0 "${e0.slice(0, 100)}"`);
  check("results .cl2: whole meet has both teams; one team filters", rc.swims === 2 && A.meetResultsCl2(rmeet, "FAKE").swims === 1 && rlines.filter(l => l.startsWith("C1")).length === 2, String(rc.swims));
  const rb = A.parseSdifResults(rc.text);
  check("results .cl2 with relays still reads back (relay legs give birthdays)", rb.swims.length === 0 && rb.teams.length === 2, JSON.stringify(rb.teams));
}

fs.unlinkSync(tmp);
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
