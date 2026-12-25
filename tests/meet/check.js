// Meet, results, coach and swimmer-list checks for swimmeet.studio (made-up swimmers).
// Run from the repo root:  node tests/meet/check.js
const path = require("path"), os = require("os"), fs = require("fs");
const root = path.join(__dirname, "..", ".."), tmp = path.join(os.tmpdir(), "swimmeet-meet-" + process.pid + ".js");
require("child_process").execFileSync("node", [path.join(root, "tests", "hytek", "extract.js"), path.join(root, "index.html"), tmp]);
const A = require(tmp);
let pass = 0, fail = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`); ok ? pass++ : fail++; };
const clone = x => JSON.parse(JSON.stringify(x));
const ent = (id, name, team, events, more) => ({ id, name, firstName: name.split(" ")[0], lastName: name.split(" ").slice(1).join(" "), team, gender: "Girls", age: 10, events: events.map(([n, ms]) => ({ eventNum: n, seedMs: ms, seedTime: ms ? A.formatSwimTime(ms) : "NT" })), ...more });
const ev = (n, stroke, more) => ({ eventNum: n, eventLabel: String(n), gender: "Girls", ageGroup: "9-10", minAge: 9, maxAge: 10, distance: 50, stroke, heats: [], ...more });
const names = ["Ella Reed", "Mia Fox", "Nora Bell", "Zoe Hart", "Ivy Lake", "Ada Moss"];
const base = () => ({ meetName: "Practice Meet", meetUid: "meet_1", date: "2027-01-09", pool: "25y", lanes: 6, teams: [{ code: "SHRK", name: "Sharks" }, { code: "RAYS", name: "Rays" }],
  events: [ev(1, "Freestyle"), ev(2, "Freestyle Relay", { relay: true, distance: 200 }), ev(3, "Backstroke")],
  meetEntries: names.map((n, i) => ent("e" + i, n, i < 4 ? "SHRK" : "RAYS", [[1, 30000 + i * 1000], [3, 40000 + i * 1000]], { athleteId: "a" + i })),
  relays: [{ id: "r1", eventNum: 2, team: "SHRK", letter: "A", legs: [0, 1, 2, 3].map(i => ({ id: "e" + i, name: names[i], age: 10 })), seedMs: 125000, seedTime: "2:05.00" }] });
const lanesOf = (m, n) => m.events.find(e => e.eventNum === n).heats.flatMap(h => h.lanes.filter(l => l.name).map(l => ({ ...l, ht: h.heatNum })));
const setLane = (m, n, who, patch) => ({ ...m, events: m.events.map(e => e.eventNum !== n ? e : { ...e, heats: e.heats.map(h => ({ ...h, lanes: h.lanes.map(l => l.name === who ? { ...l, ...patch } : l) })) }) });

// ── seeding ──
{
  const m = A.swimSeedMeet(base(), null, null);
  check("seed: every entry gets a lane, the relay too", lanesOf(m, 1).length === 6 && lanesOf(m, 2).length === 1 && lanesOf(m, 3).length === 6, lanesOf(m, 2));
  check("seed: the relay lane knows its four swimmers", A.legSlots(lanesOf(m, 2)[0].legs).map(g => g && g.name).join() === names.slice(0, 4).join(), lanesOf(m, 2)[0]);
  const swum = setLane(m, 1, "Ella Reed", { finalMs: 29990 }), again = A.swimSeedMeet(swum, null, null);
  check("seed again after a swim: the time stays", lanesOf(again, 1).find(l => l.name === "Ella Reed").finalMs === 29990, lanesOf(again, 1));
  const scr = setLane(m, 3, "Mia Fox", { scratch: true });
  const more = A.applyRosterChanges({ ...scr, meetEntries: [...scr.meetEntries, ent("e9", "Lia Park", "RAYS", [[3, 35000]])] }, null);
  check("a late add re-seeds the event and the scratch stays a scratch", lanesOf(more, 3).length === 7 && lanesOf(more, 3).find(l => l.name === "Mia Fox").scratch === true, lanesOf(more, 3).map(l => [l.name, l.scratch]));
  const drop = A.swimDropEvent(m, 3, null);
  check("deleting an event: entries let go of it and its number isn't used again", drop.events.length === 2 && drop.meetEntries.every(e => e.events.every(x => x.eventNum !== 3)) && A.swimNextEventNum(drop) === 4, A.swimNextEventNum(drop));
  const held = A.applyRosterChanges({ ...m, meetEntries: m.meetEntries.map(e => e.id === "e1" ? { ...e, events: e.events.map(x => ({ ...x, seedMs: 20000 })) } : e) }, { eventNum: 1, heatNum: 1 });
  check("the heat on the blocks doesn't move when a seed changes", JSON.stringify(lanesOf(held, 1).map(l => [l.lane, l.name])) === JSON.stringify(lanesOf(m, 1).map(l => [l.lane, l.name])), "moved");
}
{
  const end = (distance, relay, pool = "25y") => A.swimStartEnd({ pool }, { distance, relay, stroke: "Freestyle" });
  check("start end: a 25 at the far end, a 50 and a 100 relay at the timers' end", end(25) === "far" && end(50) === "near" && end(100, true) === "near" && end("4x25", true) === "near", [end(25), end(50), end(100, true)]);
}
// ── a meet from the database: empty legs and missing lists ──
{
  const m = A.swimSeedMeet(base(), null, null), db = clone(m);
  db.events[1].heats[0].lanes[0].legs = { 1: { id: "e1", name: "Mia Fox" } }; delete db.events[0].heats[0].lanes[0].legs;
  const back = A.normSavedMeets([{ id: "s1", ...db }])[0]; let ok = true, msg = "";
  try { A.heatSheetHtml(back); A.laneSheetsHtml(back); A.teamListHtml(back, "SHRK"); A.psychSheetHtml(back); } catch (e) { ok = false; msg = e.message; }
  check("every printout works when a relay has an empty spot", ok, msg);
}
// ── results: DQ, ties, relays, ribbons, file ──
{
  let m = A.swimSeedMeet(base(), null, null);
  m = setLane(m, 1, "Ella Reed", { finalMs: 30010 }); m = setLane(m, 1, "Mia Fox", { finalMs: 30010 }); m = setLane(m, 1, "Nora Bell", { finalMs: 31000 });
  m = setLane(m, 1, "Zoe Hart", { finalMs: 29000, dq: true }); m = setLane(m, 1, "Ivy Lake", { scratch: true, finalMs: 28000 });
  const relayName = lanesOf(m, 2)[0].name; m = setLane(m, 2, relayName, { finalMs: 124560 });
  const sw = A.meetSwims(m), of = n => sw.find(s => s.name === n);
  check("a tie shares the place and the next one skips", of("Ella Reed").place === 1 && of("Mia Fox").place === 1 && of("Nora Bell").place === 3, sw.map(s => [s.name, s.place]));
  check("a DQ has no place and a scratched lane is not in the results", of("Zoe Hart").dq && of("Zoe Hart").place == null && !of("Ivy Lake"), sw.length);
  const lab = A.ribbonRows(m, { maxPlace: 3, sort: "event" });
  check("ribbon labels: one for each relay swimmer, first place, with the relay letter", lab.filter(r => r.relayLetter === "A" && r.place === 1).length === 4, lab.map(r => [r.name, r.place]));
  const cl = A.meetResultsCl2(m), back = A.parseSdifResults(cl.text);
  check("results file for Team Manager reads back with the same times", back.swims.filter(s => s.timeMs === 30010).length === 2 && back.swims.some(s => s.dq) && !back.swims.some(s => s.name === "Ivy Lake"), back.swims.map(s => [s.name, s.timeMs, s.dq]));
  check("results file: the relay and its four swimmers", (cl.text.match(/^E0/gm) || []).length === 1 && (cl.text.match(/^F0/gm) || []).length === 4, "lines");
  check("results file: 9-10 age group code", A.sdifAgeCode(m.events[0]) === "0910" && A.sdifAgeCode({ minAge: 0, maxAge: 8 }) === "UN08" && A.sdifAgeCode({ minAge: 11, maxAge: 0 }) === "11OV", A.sdifAgeCode(m.events[0]));
  const pub = A.swimMeetFromPub(clone({ meet: A.swimPubMeet(m) }));
  check("what coaches see has no birthday or USA ID", !/dob|usaId/i.test(JSON.stringify(A.swimPubMeet({ ...m, meetEntries: m.meetEntries.map(e => ({ ...e, dob: "2016-03-04", usaId: "030416ELL*REED" })) }))), "leak");
  const own = A.meetResultsCl2(A.swimFillOwnTeam(pub, "SHRK", [{ name: "Ella Reed", firstName: "Eleanor", lastName: "Reed", pref: "Ella", dob: "2016-03-04", gender: "Girls", usaId: "030416ELE*REED" }]), "SHRK");
  check("a coach's results file has their own swimmer's birthday, legal name and USA ID", /Reed, Eleanor/.test(own.text) && /03042016/.test(own.text) && /030416ELE\*RE/.test(own.text), own.text.split("\r\n")[3]);
  // best times
  const key = A.eventKey(m.events[0]);
  const ath = names.map((n, i) => ({ id: "a" + i, name: n, team: "SHRK", results: [], personalBests: { [key]: { ms: 33000, time: ":33.00", date: "2026-06-01", meetName: "Old" } }, timeHistory: [] }));
  const one = A.swimRecordMeetTimes(ath, m), dq = A.swimRecordMeetTimes(one, setLane(m, 1, "Ella Reed", { dq: true }));
  check("best time saved after a heat, and taken back after a DQ", one[0].personalBests[key].ms === 30010 && dq[0].personalBests[key].ms === 33000, dq[0].personalBests);
}
// ── lane phones ──
{
  let m = A.swimSeedMeet(base(), null, null); const a = lanesOf(m, 1)[0], b = lanesOf(m, 1)[1];
  m = A.swimApplyLanes(m, 1, a.ht, [{ lane: a.lane, ms: 30123 }]);
  check("a phone's finish goes in, cut to the hundredth", lanesOf(m, 1).find(l => l.name === a.name).finalMs === 30120, lanesOf(m, 1));
  check("a second press doesn't change it", A.swimApplyLanes(m, 1, a.ht, [{ lane: a.lane, ms: 39990 }]) === m, "changed");
  const u = A.swimApplyLanes(m, 1, a.ht, [{ lane: a.lane, ms: null, undo: true }]);
  check("undo on the phone takes the time back", lanesOf(u, 1).find(l => l.name === a.name).finalMs == null, "still there");
  const typed = setLane(m, 1, b.name, { finalMs: 31000, typed: true, phone: false });
  check("undo on a phone never clears a time the host typed", A.swimApplyLanes(typed, 1, b.ht, [{ lane: b.lane, ms: null, undo: true }]) === typed, "cleared");
  const live = { activeEvent: 1, activeHeat: 2, startedAt: 500, results: { 3: { finalMs: 100, ev: 1, ht: 1, st: 100 } } };
  check("a late finish from the heat before is not this heat's", A.swimLaneResult(live, 3) === null, "mixed up");
  const fin = A.swimFinishedHeats({ status: "racing", activeEvent: 3, activeHeat: 1, events: m.events });
  check("spectators see a finished heat with places", fin.length === 1 && fin[0].rows[0].place === 1, fin.length);
  check("cheering: a relay swimmer's name finds the relay lane", A.swimLaneHas(lanesOf(m, 2)[0], "Nora Bell") && !A.swimLaneHas(lanesOf(m, 2)[0], "Ivy Lake"), "no");
}
// ── coach entries ──
{
  const m0 = A.swimSeedMeet(base(), null, null), team = { code: "SHRK", name: "Sharks" };
  const sub = { swimmers: [{ name: "Ella Reed", gender: "Girls", dob: "2016-03-04", events: [{ eventNum: 1, seedMs: 29000 }] }, { name: "New Kid", gender: "Girls", events: [{ eventNum: 3, seedMs: null }] }] };
  const inv = { ...m0, meetEntries: m0.meetEntries.map(e => e.team === "SHRK" ? { ...e, fromInvite: true } : e) };
  const m = A.mergeInviteSubmission(inv, team, sub), by = n => m.meetEntries.find(e => e.name === n);
  check("turned-in entries keep the swimmer's place in the meet", by("Ella Reed").id === "e0" && by("Ella Reed").athleteId === "a0" && by("Ella Reed").events.length === 1, by("Ella Reed"));
  check("a relay swimmer with no events of their own stays for the relay", ["e1", "e2", "e3"].every(id => m.meetEntries.some(e => e.id === id && !e.events.length)), m.meetEntries.map(e => e.name));
  check("the other team is untouched", m.meetEntries.filter(e => e.team === "RAYS").length === 2, "changed");
  const none = A.mergeInviteSubmission({ ...inv, relays: [] }, team, { swimmers: null });
  check("a coach can take everyone out", !none.meetEntries.some(e => e.team === "SHRK"), none.meetEntries.map(e => e.name));
  const late = A.mergeInviteSubmission({ ...inv, relays: [], meetEntries: [...inv.meetEntries, ent("e8", "Late Lucy", "SHRK", [], { fromInvite: true, events: [{ eventNum: 1, late: true, seedMs: null }] })] }, team, sub);
  check("a meet-day add the host took stays when entries come in again", late.meetEntries.some(e => e.name === "Late Lucy" && e.events.length === 1), late.meetEntries.map(e => e.name));
  const typed = A.mergeInviteSubmission({ ...m0, relays: [] }, team, sub);
  check("a swimmer the host typed in stays", typed.meetEntries.some(e => e.name === "Mia Fox"), "gone");
  const two = [{ name: "Sam Lee", dob: "2015-01-02" }, { name: "Sam Lee", dob: "2017-08-09" }];
  const tm = A.mergeInviteSubmission({ ...base(), relays: [], meetEntries: [ent("s1", "Sam Lee", "SHRK", [[1, null]], { dob: "2015-01-02", fromInvite: true }), ent("s2", "Sam Lee", "SHRK", [[3, null]], { dob: "2017-08-09", fromInvite: true })] }, team,
    { swimmers: [{ ...two[1], events: [{ eventNum: 3 }] }, { ...two[0], events: [{ eventNum: 1 }] }] });
  check("two swimmers with the same name stay two, each with their own lane", tm.meetEntries.map(e => e.id + e.dob).sort().join() === "s12015-01-02,s22017-08-09", tm.meetEntries.map(e => [e.id, e.dob]));
  const fix = A.mergeInviteSubmission({ ...base(), relays: [], meetEntries: [ent("s1", "Ida Cole", "SHRK", [[1, null]], { dob: "2015-01-02", fromInvite: true })] }, team, { swimmers: [{ name: "Ida Cole", dob: "2015-02-01", events: [{ eventNum: 1 }] }] });
  check("a corrected birthday is still the same swimmer", fix.meetEntries.length === 1 && fix.meetEntries[0].id === "s1" && fix.meetEntries[0].dob === "2015-02-01", fix.meetEntries);
  check("entries for replaced events read as out of date", A.swimSubStale(sub, [{ eventNum: 11 }]) && !A.swimSubStale(sub, m0.events), "no");
}
// ── one roster on two devices ──
{
  const ros = [{ name: "Ella Reed", firstName: "Ella", lastName: "Reed", dob: "2016-03-04", gender: "Girls", group: "Gold", aid: "a0" }];
  const r = A.swimReconcileTeam([], ros, "SHRK", false);
  check("a device that hasn't got a swimmer yet makes them under the same id", r.athletes[0].id === "a0" && A.swimDbJson(r.roster) === A.swimDbJson(ros), r.roster);
  const ath = [{ id: "zz", team: "SHRK", name: "Ella Reed", firstName: "Ella", lastName: "Reed", dob: "2016-03-04", results: [], timeHistory: [], personalBests: {} }];
  check("the roster's link wins, so two devices settle", A.swimReconcileTeam(ath, ros, "SHRK", false).roster[0].aid === "a0", "changed");
  const gone = A.swimReconcileTeam([{ id: "a5", team: "SHRK", name: "Old Star", inRoster: true, results: [], timeHistory: [], personalBests: { x: { ms: 1000 } } }], [], "SHRK", false);
  check("a swimmer taken off the roster keeps their best times", gone.athletes.length === 1 && gone.athletes[0].leftRoster, gone.athletes);
  const prev = A.swimReconcileTeam([], ros, "SHRK", false).athletes, next = prev.map(a => ({ ...a, results: [{ timeMs: 1, distance: 50, stroke: "Freestyle" }] }));
  check("new times alone don't rewrite the coach's roster", A.swimPushAthleteEdits(ros, prev, next, "SHRK") === null, "rewritten");
  const noDob = A.swimPushAthleteEdits(ros, prev, prev.map(a => ({ ...a, dob: null })), "SHRK");
  check("a birthday emptied by the host empties on the roster, the group stays", noDob && !noDob[0].dob && noDob[0].group === "Gold", noDob);
}
// ── saves with no signal ──
{
  const note = { dirty: 5, ids: ["m1", "m2"] };
  const out = A.swimPullMerge("swimMeets", [{ id: "m1", updatedAt: 10, meetName: "old" }, { id: "m2", updatedAt: 9 }, { id: "m4", updatedAt: 1 }], [{ id: "m1", updatedAt: 20, meetName: "new" }, { id: "m3", updatedAt: 21 }], note);
  check("saved with no signal: newer copy wins, new meet stays, a delete here holds, the other device's meet comes in", out.map(m => m.id).sort().join() === "m1,m3,m4" && out.find(m => m.id === "m1").meetName === "new", out);
  check("nothing waiting: the account's copy is used as it is", A.swimPullMerge("swimMeets", [{ id: "m1" }], [{ id: "m1", updatedAt: 99 }, { id: "x" }], { dirty: 0, ids: ["m1", "x"] }).length === 1, "mixed");
}
// ── the same swimmer twice ──
{
  const sw = (id, name, more) => ({ id, name, firstName: name.split(" ")[0], lastName: name.split(" ").slice(1).join(" "), team: "SHRK", gender: "Boys", results: [], timeHistory: [], personalBests: {}, ...more });
  const t = (date, ms, more) => ({ date, meetName: "Meet " + date, distance: 50, stroke: "Freestyle", course: "25y", timeMs: ms, place: 1, eventLabel: "1", ...more });
  const why = (a, b) => A.swimDupWhy(a, b), D = "2015-05-06";
  check("short name and legal name with one birthday: suggested", (why(sw("1", "Ben Ito", { dob: D }), sw("2", "Benjamin Ito", { dob: D })) || {}).level === 3, "no");
  check("Kate and Katherine: suggested", !!why(sw("1", "Kate Dunn", { gender: "Girls" }), sw("2", "Katherine Dunn", { gender: "Girls" })), "no");
  check("a typing slip in the name: suggested", !!why(sw("1", "Oliver Stone", { dob: D }), sw("2", "Olvier Stone", { dob: D })), "no");
  check("first and last swapped: suggested", !!why(sw("1", "Reed Owen"), sw("2", "Owen Reed")), "no");
  check("twins (same last name and birthday, other first names): never suggested", !why(sw("1", "Ella Reed", { dob: D }), sw("2", "Emma Reed", { dob: D })) , "suggested");
  check("same name, birthdays years apart: never suggested", !why(sw("1", "Sam Lee", { dob: "2013-02-03" }), sw("2", "Sam Lee", { dob: "2016-10-21" })), "suggested");
  check("same name, day and month swapped: suggested with a warning", (why(sw("1", "Sam Lee", { dob: "2015-02-03" }), sw("2", "Sam Lee", { dob: "2015-03-02" })) || { warn: [] }).warn.length === 1, "no warning");
  check("a boy and a girl: never suggested", !why(sw("1", "Alex Kim"), sw("2", "Alex Kim", { gender: "Girls" })), "suggested");
  check("two times in the same race: never suggested", !why(sw("1", "Max Cole", { results: [t("2026-06-01", 30000)] }), sw("2", "Max Cole", { results: [t("2026-06-01", 32000)] })), "suggested");
  check("other teams are left alone", !why(sw("1", "Max Cole"), sw("2", "Max Cole", { team: "RAYS" })), "suggested");
  const a = sw("1", "Ben Ito", { dob: D, inRoster: true, group: "Gold", results: [t("2026-06-01", 30000, { meetUid: "u1" }), t("2026-07-01", 29500)] });
  const b = sw("2", "Benjamin Ito", { usaId: "050615BEN*ITO*", legalFirst: "Benjamin", results: [t("2026-06-01", 30000), t("2026-05-01", 28000)], personalBests: { "100_Freestyle_25y": { ms: 65000, time: "1:05.00" } } });
  const lib = [a, b, sw("3", "Leo Park")], orig = JSON.stringify(lib), out = A.swimMergeIn(lib, a, b, {}), one = out.find(x => x.id === "1");
  check("merge: one profile, the same swim counted once, every other time kept", out.length === 2 && one.results.length === 3, one.results);
  check("merge: best times come from both", one.personalBests["50_Freestyle_25y"].ms === 28000 && one.personalBests["100_Freestyle_25y"].ms === 65000, one.personalBests);
  check("merge: blanks filled, the group kept, the other name remembered", one.usaId === "050615BEN*ITO*" && one.group === "Gold" && one.dob === D && one.aka.includes("Benjamin Ito") && one.name === "Ben Ito", one);
  check("merge: the host's pick wins", A.swimMergeTwo(a, b, { name: "b" }).name === "Benjamin Ito", "no");
  const again = A.addSwimsToAthletes(out, [{ name: "Benjamin Ito", firstName: "Benjamin", lastName: "Ito", team: "SHRK", gender: "Boys", usaId: "050615BEN*ITO*", date: "2026-08-01", distance: 50, stroke: "Freestyle", timeMs: 27900 }]);
  check("after a merge, the next results file finds the one swimmer", again.created === 0 && again.athletes.find(x => x.id === "1").results.length === 4, again.created);
  const undo = A.swimUnmerge(JSON.parse(JSON.stringify(again.athletes)), "1");
  check("undo: both come back, and a time added since stays with the kept one", undo.length === 3 && undo.find(x => x.id === "1").results.length === 3 && undo.find(x => x.id === "2").results.length === 2 && undo.find(x => x.id === "2").name === "Benjamin Ito", undo);
  check("undo right away gives back exactly what was there", A.swimUnmerge(out, "1").map(x => x.id + x.name + x.results.length).sort().join() === "1Ben Ito2,2Benjamin Ito2,3Leo Park0", "not the same");
  check("merging doesn't touch the lists it was given", JSON.stringify(lib) === orig, "changed");
  const meet = { meetEntries: [{ id: "e1", athleteId: "2" }, { id: "e2", athleteId: "1" }] }, linked = A.swimRelink(meet, "2", "1");
  check("meet entries follow the merge and the undo", linked.meetEntries.every(e => e.athleteId === "1") && A.swimUnlink(linked, "2", "1").meetEntries.map(e => e.athleteId).join() === "2,1", linked);
  check("\"Two swimmers\" keeps the pair off the list", A.swimFindDups([{ ...a, notSame: ["2"] }, b], "SHRK").length === 0 && A.swimFindDups([a, b], "SHRK").length === 1, "asked again");
}
// The same meet open on two devices, and the small print around it.
{
  const L = (lane, name, x) => ({ lane, name, team: "SHRK", entryId: "e" + name, seedMs: 30000, ...x });
  const saved = { id: "m1", meetName: "Dual", pool: "25y", updatedAt: 1000, events: [{ eventNum: 1, distance: 50, stroke: "Freestyle", heats: [{ heatNum: 1, lanes: [L(4, "Bea"), L(5, "Cai")] }] }, { eventNum: 2, distance: 50, stroke: "Backstroke", heats: [{ heatNum: 1, lanes: [L(4, "Dee")] }] }],
    meetEntries: [{ id: "eBea", name: "Bea", team: "SHRK", events: [{ eventNum: 1, seedMs: 30000 }] }, { id: "eCai", name: "Cai", team: "SHRK", events: [{ eventNum: 1 }] }, { id: "eDee", name: "Dee", team: "SHRK", events: [{ eventNum: 2 }] }] };
  const open = () => A.swimOpenMeet(JSON.parse(JSON.stringify(saved))), base = open(), lane = (m, e, l) => m.events[e].heats[0].lanes.find(x => x.lane === l);
  const same = (a, b) => A.swimDbJson(A.swimMeetSaved(a)) === A.swimDbJson(A.swimMeetSaved(b));
  const run = open(); lane(run, 0, 4).finalMs = 31000; lane(run, 0, 5).finalMs = 32000;
  check("an old copy left open takes the times saved on the other device", same(A.swimBlendMeet(base, open(), run), run) || lane(A.swimBlendMeet(base, open(), run), 0, 4).finalMs === 31000, "times lost");
  const edit = open(); edit.meetName = "Dual Meet"; lane(edit, 1, 4).finalMs = 40000; lane(edit, 0, 5).dq = true;
  const both = A.swimBlendMeet(base, edit, run);
  check("changes made on both devices are both kept, down to the lane", both.meetName === "Dual Meet" && lane(both, 0, 4).finalMs === 31000 && lane(both, 0, 5).finalMs === 32000 && lane(both, 0, 5).dq && lane(both, 1, 4).finalMs === 40000, both.events);
  const drop = open(); drop.meetEntries = drop.meetEntries.filter(e => e.id !== "eDee"); const add = open(); add.meetEntries.push({ id: "eEva", name: "Eva", team: "SHRK", events: [{ eventNum: 1 }] });
  check("a swimmer taken out here and one added there: both hold", A.swimBlendMeet(base, drop, add).meetEntries.map(e => e.name).join() === "Bea,Cai,Eva", "");
  const re = open(); re.events[0].heats[0].lanes = [L(4, "Cai"), L(5, "Bea")]; const mix = A.swimBlendMeet(base, re, run).events[0].heats[0].lanes;
  check("a heat seeded again on one device never mixes two line-ups", mix.map(l => l.name + l.finalMs).join() === "Bea31000,Cai32000", mix);
  check("a save always counts as later than the one it replaces, even with a slow clock", A.swimNextSave({ updatedAt: 9e15 }) === 9e15 + 1, "");
  check("a meet kept to its code stays that way after it's opened again", A.swimOpenMeet({ ...saved, ...A.swimMeetToSave({ ...base, listed: false }) }).listed === false && A.swimOpenMeet(saved).listed !== false, "");
  check("combined events stay on a coach's list", A.swimInviteEvents({ events: [{ eventNum: 1, stroke: "Freestyle", distance: 50 }, { eventNum: 2, stroke: "Freestyle", distance: 50, mergedInto: 1 }] }).length === 2, "");
  const rows = [{ name: "Sam Lee", dob: "2015-01-02", usaId: "A1" }, { name: "Sam Lee", dob: "2014-08-09", usaId: "B2" }, { name: "Sam Lee", dob: "2014-08-09", usaId: "B2" }], fill = ages => A.swimFillOwnTeam({ date: "2026-12-05", meetEntries: ages.map((age, i) => ({ id: "s" + i, name: "Sam Lee", team: "SHRK", age })) }, "SHRK", rows).meetEntries.map(e => e.dob || "-").join();
  check("two swimmers with one name keep their own birthday in the coach's file", fill([12, 11]) === "2014-08-09,2015-01-02" && fill([9]) === "-", fill([12, 11]) + " " + fill([9]));
  const sub = { at: 77, swimmers: [rows[1], rows[0]].map(r => ({ ...r, events: [{ eventNum: 1 }] })) }, got = A.swimPubMeet({ date: "2027-01-09", events: saved.events, ...A.mergeInviteSubmission({ events: saved.events, meetEntries: [], teams: [] }, { code: "SHRK", name: "Shark Bay" }, sub) });
  check("same name and same age: the line the coach turned in says which", A.swimFillOwnTeam(got, "SHRK", rows, sub).meetEntries.map(e => e.dob).join() === "2014-08-09,2015-01-02" && !/2014|2015|A1|B2/.test(JSON.stringify(got.meetEntries)), got.meetEntries);
  const meet = { ...A.swimOpenMeet(saved), meetEntries: [{ id: "eBea", name: "Bea", team: "SHRK", athleteId: "a1", events: [] }], date: "2026-12-05" }; lane(meet, 0, 4).finalMs = 31000;
  const once = A.swimRecordMeetTimes([{ id: "a1", name: "Bea", timeHistory: [], personalBests: {}, results: [] }], meet), twice = A.swimRecordMeetTimes(once, { ...meet, meetUid: "meet_x" });
  check("a meet that gets its lasting id later doesn't count its swims twice", twice[0].timeHistory.length === 1, twice[0].timeHistory);
}
fs.unlinkSync(tmp);
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
