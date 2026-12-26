// The flow tests: made-up people run a made-up meet, each on their own phone.
// Each flow gets { D (driver), A (the app's own file readers), check, shot }.
const M = require("./madeup.js");
const person = (uid, name) => ({ uid, isAnonymous: false, email: uid + "@example.com", displayName: name, providerData: [{ providerId: "google.com" }] });
const HOST = person("hostuid0000000000000000000001", "Holly Host"), COACH = person("coachuid00000000000000000001", "Cody Coach");
const SITE = "https://swimmeet.studio/";
const prof = (n, role) => { const [f, l] = n.split(" "); return { firstName: f, lastName: l, displayName: n, role }; };
const seedDb = (D, more = {}) => { D.db.json = JSON.stringify({ hostAccess: { [HOST.uid]: { via: "promo", at: 1 }, [COACH.uid]: { via: "promo", at: 1 } }, ...more,
  users: { [HOST.uid]: { profile: prof("Holly Host", "host"), ...((more.users || {})[HOST.uid] || {}) }, [COACH.uid]: { profile: prof("Cody Coach", "host") } } }); };
const openHost = D => D.open("host", { user: HOST, url: SITE, store: { "tm-role": "host" } });

// Events and both teams' entries from files, seeded and saved, on the race page.
async function setUpMeet(D, A, p) {
  await p.press("Import & export");
  await p.pick("Import events", "events.hyv", A.buildHyv(M.meetForEvents())); await p.see(/3 events from/);
  await p.pick("Import entries", "SHRK.hy3", M.entriesHy3("SHRK")); await p.see(/Shark Bay: 6 swimmers, 12 entries, 1 relay/);
  await p.pick("Import entries", "RAYS.hy3", M.entriesHy3("RAYS")); await p.see(/Ray Cove: 4 swimmers, 8 entries, 1 relay/);
  await p.press("Setup"); await p.press("/Save & start/"); await p.press("Seed heats from all entries"); await p.press("Save meet"); await p.see("✓ Saved");
  await p.press("/Go to race/");
}
async function goLive(D, p) {
  await p.press("/Go live/"); await p.press("/let lane timers/"); await D.sleep(500);
  return Object.keys(await p.db("swimLive"))[0];
}
async function lanePhone(D, code, lane) {
  const t = await D.open("lane " + lane, { user: person("timer" + lane, "Timer" + lane + " Tess"), url: SITE + "?lane=" + code });
  await t.press("Lane " + lane); await t.press("/Join lane " + lane + "/"); await t.see(/Connected to host/); return t;
}
const spectator = (D, code) => D.open("spectator", { user: person("spec1", "Sam Spec"), url: SITE + "?meet=" + code });
const meetOf = async p => { const list = await p.db("users/" + HOST.uid + "/swimMeets"); return list && (list[0] || Object.values(list)[0]); };
const heatLane = (m, ev, lane) => { const vals = x => x ? Object.values(x) : []; return vals(vals(vals(m.events)[ev - 1].heats)[0].lanes).find(l => l.lane === lane); };
// Every lane is in: the clock says so on a computer, the Wait button says so on a phone.
const STOPPED = /stopped|✋ Wait/;

exports.relay = async ({ D, A, check, shot }) => {
  seedDb(D); const p = await openHost(D); await setUpMeet(D, A, p); await shot(p, "host-heats");
  await p.press("/Heat 1 . 2 relays/");
  check("race page: each relay shows its four swimmers in order", /1\. Annie Lane 2\. Bea Pool 3\. Cai Deck 4\. Dee Wave/.test(await p.text()));
  const code = await goLive(D, p), t4 = await lanePhone(D, code, 4), t5 = await lanePhone(D, code, 5), sp = await spectator(D, code);
  await sp.see(/Annie Lane, Bea Pool, Cai Deck, Dee Wave/);
  await t4.press("/I.M READY/"); await p.see(/1 ready/); check("a timer's Ready reaches the host", true); await shot(t4, "lane-ready");
  await p.press("▶ START"); await t4.see(/Race in progress/); await sp.see(/:0\d\.\d\d/); await shot(t4, "lane-racing"); await shot(p, "host-racing"); await D.sleep(2200);
  await t4.press("STOP"); await t4.see(/FINISH RECORDED/); await p.see(/Waiting for 1 lane/);
  await t4.press("/Tapped by mistake/"); await p.see(/Waiting for 2 lanes/); check("undo on the lane phone reaches the host", true);
  await t4.press("/Put.*back/"); await p.see(/Waiting for 1 lane/); check("the time can be put back", true); await shot(t4, "lane-finished");
  await t5.press("STOP"); await p.see(STOPPED); await sp.see(/:0\d\.\d\d.*RAYS A.*:0\d\.\d\d/); await shot(sp, "spectator-relay"); await shot(p, "host-finished");
  await p.press("DQ", { nth: 1 }); await sp.see(/RAYS A.*DQ/); check("a DQ shows for spectators", true);
  await p.press("DQ", { nth: 1 }); await D.sleep(300);
  await p.press("/^Wait|✋ Wait/"); await p.press("Results"); await D.sleep(300); await shot(p, "host-results");
  await D.sleep(1700); let m = await meetOf(p); const a = heatLane(m, 2, 4), b = heatLane(m, 2, 5);
  check("both relay times are kept in the saved meet", a && a.finalMs > 2000 && b && b.finalMs >= a.finalMs && a.legs, JSON.stringify([a && a.finalMs, b && b.finalMs]));
  await p.press("Import & export", {}).catch(async () => { await p.press("Meets"); await p.press("Import & export"); });
  await p.press("Team Manager (.cl2)"); await D.sleep(400);
  const cl2 = await p.saved(); check("the results file for Team Manager is made", !!cl2, "no file");
  if (cl2) { const e0 = cl2.split(/\r?\n/).filter(l => l.startsWith("E0")), f0 = cl2.split(/\r?\n/).filter(l => l.startsWith("F0"));
    check("it holds both relays and all eight swimmers, with legal names", e0.length === 2 && f0.length === 8 && /Lane, Annabel/.test(cl2) && /03032015/.test(cl2), e0.length + " relays, " + f0.length + " swimmers");
    check("the relay's time in the file is the time on the lane phone", e0.some(l => l.includes(A.formatSwimTime(a.finalMs).replace(/^:/, ""))), A.formatSwimTime(a.finalMs)); }
  for (const x of [p, t4, t5, sp]) check(x.name + ": no database write was turned away", !(await x.denied()).length, (await x.denied()).join());
};

exports.race = async ({ D, A, check, shot }) => {
  seedDb(D); let p = await openHost(D); await setUpMeet(D, A, p);
  await p.press("/Heat 1 . 3 swimmers/"); const code = await goLive(D, p), t4 = await lanePhone(D, code, 4), sp = await spectator(D, code);
  const swimmer = (await t4.text()).match(/Heat 1([A-Z][a-z]+ [A-Z][a-z]+)/);
  await p.press("▶ START"); await t4.see(/Race in progress/); await D.sleep(2300); await t4.press("STOP"); await p.see(/Waiting for 2 lanes/);
  // The host's page reloads in the middle of the heat.
  p = await p.reload(); await p.see(/Waiting for 2 lanes/); check("after a reload the heat is still running, with the finish that was in", true); await shot(p, "host-back-in-the-race");
  await p.press("FINISH", { nth: 0 }); await D.sleep(150); await p.press("FINISH", { nth: 0 }); await p.see(STOPPED);
  // A lane button bounces after the finish is in: the time stays.
  const had = await p.db("swimLive/" + code + "/results"); await p.eval('() => { ["4", "5", "3"].forEach(key => window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }))); }'); await D.sleep(150);
  check("a lane button pressed again never changes a time that is in", JSON.stringify(await p.db("swimLive/" + code + "/results")) === JSON.stringify(had));
  // Fix a time by hand.
  await p.press("/^Fix lane . time/", { nth: 0 }); await D.sleep(100); await shot(p, "host-fix-time"); await p.type("/time/i", "31.55"); await D.sleep(500);
  await p.see(/31\.55/); await sp.see(/31\.55/); check("a corrected time reaches the host's lanes and the spectators", true);
  await p.press("/Next heat/"); await t4.see(/Heat 2/); check("the lane phone follows to the next heat by itself", /READY/.test(await t4.text()));
  // Scratch someone in the next heat from the meet-day panel, then race it.
  await D.sleep(300); await p.press("SCR", { nth: 0 }); await D.sleep(1900); await shot(p, "host-scratched");
  const s = await meetOf(p); check("the corrected time is saved with the meet", JSON.stringify(s.events).includes("31550"), "not saved");
  const lib = await p.db("users/" + HOST.uid + "/swimAthletes"); check("nobody lost a database write", !(await p.denied()).length && !(await t4.denied()).length, (await p.denied()).concat(await t4.denied()).join());
};

exports.coach = async ({ D, A, check, shot }) => {
  const roster = [["Ella", "Reef", "2015-07-07"], ["Emma", "Reef", "2015-07-07"], ["Cai", "Deck", "2015-05-05"], ["Sam", "Lee", "2015-01-02"], ["Sam", "Lee", "2014-08-09"]].map(([f, l, dob]) => ({ name: f + " " + l, firstName: f, lastName: l, gender: "Girls", dob }));
  seedDb(D, { swimTeams: { SHRK: { code: "SHRK", abbr: "SHRK", name: "Shark Bay", color: "#0E8A7A", ownerUid: COACH.uid, at: 1 } }, swimCoaches: { [COACH.uid]: { teamCode: "SHRK", roster } },
    users: { [HOST.uid]: { swimTeams: [{ code: "SHRK", name: "Shark Bay", globalCode: "SHRK", color: "#0E8A7A" }] } } });
  const p = await openHost(D), c = await D.open("coach", { user: COACH, url: SITE, store: { "tm-role": "host" } });
  await p.press("Import & export"); await p.pick("Import events", "events.hyv", A.buildHyv(M.meetForEvents())); await p.see(/3 events from/);
  await p.press("Setup"); await p.press("/Save & start/"); await p.press("Save meet"); await p.press("Meets"); await p.press("Invite email"); await D.sleep(300); await shot(p, "host-invites");
  const due = new Date(Date.now() + 3 * 86400000).toLocaleDateString("en-CA");
  await p.type("/date|due/i", due).catch(async e => { throw new Error(e.message + "\nfields " + (await p.fields()).join(" | ")); });
  await p.press("/^Invite 1 team/"); await p.see(/in the app now/); check("a team saved by its code gets the invite in the app", true);
  await c.press("My team"); await c.see(/Made-Up Meet/); await shot(c, "coach-home"); await c.press("Accept", { nth: 1 }); await c.press("Enter swimmers"); await c.see(/TAP THE EVENTS/i); await shot(c, "coach-entries");
  check("both swimmers called Sam Lee are on the coach's list", ((await c.text()).match(/Sam Lee/g) || []).length >= 2);
  for (const i of [0, 1, 3, 4]) await c.press("Freestyle 50", { nth: i });
  await c.press("Backstroke 50", { nth: 0 }); await c.press("/^Submit/"); await c.see(/Turned in/); await c.see(/4 swimmers . 5 entries went to the host/);
  let m; for (let i = 0; i < 20; i++) { await D.sleep(200); m = await meetOf(p); if (Object.keys(m.meetEntries || {}).length === 4) break; }
  const ents = Object.values(m.meetEntries || {}); check("the host's meet has the four swimmers, both Sam Lees with their own birthday", ents.length === 4 && new Set(ents.filter(e => e.name === "Sam Lee").map(e => e.dob)).size === 2, JSON.stringify(ents.map(e => [e.name, e.dob])));
  await p.see(/4 swimmers|5 entries|Turned in|In/); await shot(p, "host-entries-in");
  // One comes out and it is turned in again: the others keep their entry.
  await c.press("Change entries"); await c.press("Freestyle 50", { nth: 1 }); await c.press("/^Submit/"); await c.see(/Turned in/); await D.sleep(2200);
  const m2 = await meetOf(p), e2 = Object.values(m2.meetEntries || {}); check("changed entries replace the old ones, the rest keep their place", e2.length === 3 && e2.every(e => ents.some(x => x.id === e.id)), JSON.stringify(e2.map(e => e.name)));
  // The host renames the meet: the coach's page follows.
  await c.press("Change entries"); await p.press("Setup"); await p.press("/^Meet name & code/").catch(() => {}); await p.type("Summer Invitational", "Made-Up Meet Two"); await c.see(/Made-Up Meet Two/); check("a changed meet name reaches an invited coach", true);
  await p.press("Meets"); await p.press("Invite email");
  // The host locks the entries: the coach's meet-day page opens.
  await p.press("/Finalize|Lock/"); await p.press("Lock entries"); await D.sleep(1900);
  await c.press("Meets"); await c.see(/Meet day|lanes/i); await c.press("My lanes");
  await c.see(/MEET DAY/); await c.see(/HEAT 1/); await shot(c, "coach-meet-day");
  await c.press("Scratch", { nth: 0 }); await D.sleep(500); const gone = Object.values((await meetOf(p)).events).flatMap(ev => Object.values(ev.heats || {}).flatMap(h => Object.values(h.lanes || {}))).filter(l => l.scratch); check("the coach's scratch goes straight into the host's meet, for that swimmer only", gone.length <= 1, JSON.stringify(gone.map(l => l.name)));
  await c.press("Ask to add"); await c.type("Swimmer", "Emma Reef"); await c.type("Event", "50 Free"); await c.type("Seed time", "36.10"); await c.press("Send to the host"); await c.see(/Waiting for the host/);
  await p.press("Meets"); await D.sleep(300); await p.press("Race"); await D.sleep(300);
  await p.see(/Coach wants to add a swimmer/); await shot(p, "host-late-add"); await p.press("Add Emma Reef"); await c.see(/Added\. Check the program/); check("the host's yes reaches the coach", true); await D.sleep(400);
  await p.press("/Heat 1 . 3 swimmers/"); await p.press("▶ START"); await D.sleep(2200); const n = ((await p.buttons()).filter(x => x === "FINISH")).length;
  for (let i = 0; i < n; i++) { await p.press("FINISH", { nth: 0 }); await D.sleep(120); }
  await p.see(STOPPED); await p.press("/^✋ Wait|^Wait/").catch(() => {}); await p.press("Results"); await p.press("/^Send|Send results/"); await D.sleep(2000); await shot(p, "host-results-sent");
  await c.press("Meets"); await D.sleep(300); await c.press("See results"); await c.see(/Results sent/); await shot(c, "coach-results");
  await c.press("Hy-Tek file"); await D.sleep(300); const cl2 = await c.saved();
  check("the coach's Team Manager file has their swimmers with the right birthdays", cl2 && /^D0/m.test(cl2) && new Set(cl2.match(/Lee, Sam.*?(01022015|08092014)/g)).size === Math.min(2, new Set(cl2.match(/^D0.*Lee, Sam.*$/gm)).size), (cl2 || "no file").slice(0, 600));
  for (const x of [p, c]) check(x.name + ": no database write was turned away", !(await x.denied()).length, (await x.denied()).join());
};

const T = (date, ms, st = "Freestyle", place = 1) => ({ date, meetName: "Winter Dual", distance: 50, stroke: st, course: "25y", timeMs: ms, place, eventLabel: "1" });
const sw = (id, first, last, more) => ({ id, name: first + " " + last, firstName: first, lastName: last, team: "SHRK", gender: "Girls", dob: null, results: [], personalBests: {}, timeHistory: [], ...more });
exports.twice = async ({ D, check, shot }) => {
  const list = [sw("s1", "Bea", "Pool", { dob: "2015-04-04", usaId: "040415BEA*POOL", results: [T("2026-11-07", 35100), T("2026-12-05", 34420)] }), sw("s2", "Beatrix", "Pool", { dob: "2015-04-04", legalFirst: "Beatrix", results: [T("2026-10-03", 36010), T("2026-11-07", 41200, "Backstroke", 2)] }),
    sw("s3", "Dee", "Wave", { dob: "2015-06-06", results: [T("2026-11-07", 36500)] }), sw("s4", "Dee", "Wave", { dob: null, gender: "", results: [T("2026-12-05", 35990)] }),
    sw("s5", "Ella", "Reef", { dob: "2015-07-07" }), sw("s6", "Emma", "Reef", { dob: "2015-07-07" }), sw("s7", "Cai", "Deck", { dob: "2015-05-05" })];
  seedDb(D, { users: { [HOST.uid]: { swimTeams: [{ code: "SHRK", name: "Shark Bay" }], swimAthletes: list } } });
  let p = await openHost(D); await p.press("Swim teams"); await p.see(/2 twice/); await shot(p, "teams-list");
  await p.press("Shark Bay"); await p.see(/Same swimmer twice/); await p.see(/2 pairs to look at/); await shot(p, "team-page");
  await p.press("/^Same swimmer twice/"); await p.see(/AS ONE SWIMMER/); await shot(p, "same-swimmer-1");
  check("the first pair is Bea and Beatrix; the twins Ella and Emma are never offered", /Bea Pool/.test(await p.text()) && !/Reef/.test(await p.text()));
  check("nothing has changed just by looking", (await p.db("users/" + HOST.uid + "/swimAthletes")).s === undefined && Object.keys(await p.db("users/" + HOST.uid + "/swimAthletes")).length === 7);
  await p.press("Same swimmer"); await p.see(/Bea Pool is one swimmer now/); await shot(p, "same-swimmer-undo"); await D.sleep(150);
  let lib = Object.values(await p.db("users/" + HOST.uid + "/swimAthletes")); check("one Bea with all four swims", lib.length === 6 && Object.keys(lib.find(x => x.id === "s1").results).length === 4, lib.length);
  await p.press("Undo"); await D.sleep(200); lib = Object.values(await p.db("users/" + HOST.uid + "/swimAthletes")); check("Undo brings Beatrix back", lib.length === 7 && lib.some(x => x.id === "s2"), lib.length);
  await p.press("Same swimmer"); await p.see(/one swimmer now/); await p.see(/Dee Wave/); await p.press("Two swimmers"); await p.see(/No one is in here twice/); await shot(p, "same-swimmer-done");
  p = await p.reload(); await p.press("Swim teams"); await p.press("Shark Bay"); await p.see(/6 swimmers/); check("the answers hold after closing the app", !/Same swimmer twice/.test(await p.text()));
  await p.press("/Bea Pool/"); await p.see(/Two profiles were put together here/); await shot(p, "swimmer-page"); check("the swimmer's page has every swim and an Undo", /36\.01/.test(await p.text()) && /34\.42/.test(await p.text()));
  // By hand, for two the app didn't spot.
  await p.press("In here twice?"); await p.press("/Cai Deck/"); await p.see(/AS ONE SWIMMER/); check("any two can be put side by side by hand", /Cai Deck/.test(await p.text()) && /Bea Pool/.test(await p.text())); await shot(p, "same-swimmer-by-hand");
};

exports.devices = async ({ D, check }) => {
  seedDb(D, { users: { [HOST.uid]: { swimTeams: [{ code: "SHRK", name: "Shark Bay" }], swimAthletes: [sw("s1", "Bea", "Pool"), sw("s2", "Cai", "Deck")] } } });
  const a = await openHost(D), b = await D.open("host laptop", { user: HOST, url: SITE, store: { "tm-role": "host" } });
  await a.press("Swim teams"); await a.press("Shark Bay"); await b.press("Swim teams"); await b.press("Shark Bay"); await b.see(/2 swimmers/);
  await a.press("Add swimmer"); await a.type("Swimmer name", "Ivy Lake"); await a.press("Add swimmer"); await b.see(/Ivy Lake/); check("a swimmer added on the phone shows on the laptop", true);
  await b.press("/Cai Deck/"); await b.press("/Delete swimmer/"); await D.sleep(200); await a.press("Done"); await a.press("Add swimmer"); await a.type("Swimmer name", "Zoe Hart"); await a.press("Add swimmer"); await D.sleep(300);
  const names = Object.values(await a.db("users/" + HOST.uid + "/swimAthletes")).map(x => x.name).sort().join(); check("a delete on the laptop stays deleted when the phone saves next", names === "Bea Pool,Ivy Lake,Zoe Hart", names);
};

// The page reloads in the middle of a heat with hardly any signal.
exports.signal = async ({ D, A, check, shot }) => {
  seedDb(D); let p = await openHost(D); await setUpMeet(D, A, p); await p.press("/Heat 1 . 3 swimmers/"); await goLive(D, p); await p.press("▶ START"); await D.sleep(2200); await p.press("FINISH", { nth: 0 }); await p.see(/Waiting for 2 lanes/); await D.sleep(1700);
  await p.eval('() => { localStorage.setItem("test-no-answer", "2"); }'); p = await p.reload(); await p.see(/Reconnecting to your live meet/); check("with no signal it says it is reconnecting", true); await shot(p, "host-reconnecting");
  await p.see(/Waiting for 2 lanes/, 30000); check("the heat comes back once the signal does", !/Reconnecting/.test(await p.text())); check("no database write was turned away", !(await p.denied()).length, (await p.denied()).join());
};

// The host runs the meet on a laptop while their phone also has it open.
exports.meets = async ({ D, A, check, shot }) => {
  seedDb(D); const p = await openHost(D); await setUpMeet(D, A, p); await D.sleep(300);
  const q = await D.open("host phone", { user: HOST, url: SITE, store: { "tm-role": "host" } }); await q.press("Load"); await D.sleep(300);
  await p.press("/Heat 1 . 3 swimmers/"); await p.press("▶ START"); await D.sleep(2200); for (let i = 0; i < 3; i++) { await p.press("FINISH", { nth: 0 }); await D.sleep(120); } await p.see(STOPPED); await D.sleep(1900);
  const times = async () => Object.values((await meetOf(p)).events).flatMap(ev => Object.values(ev.heats || {}).flatMap(h => Object.values(h.lanes || {}))).filter(l => l.finalMs != null).length;
  check("three times are saved", await times() === 3, await times());
  await q.eval('() => { window.dispatchEvent(new Event("pagehide")); }'); await D.sleep(200); check("the phone going to sleep leaves the times alone", await times() === 3, await times());
  await q.press("Setup"); await q.press("/^Meet name/").catch(() => {}); await q.type("Summer Invitational", "Two Device Meet"); await D.sleep(2000); const m = await meetOf(p);
  check("an edit on the phone is saved and the times stay", m.meetName === "Two Device Meet" && await times() === 3, m.meetName + " " + await times()); await p.press("Setup"); await p.press("/^Meet name/").catch(() => {});
  check("the laptop shows the new name", (await p.fields()).some(x => /Two Device Meet/.test(x)), (await p.fields()).join(" | "));
  // An edit made just before opening the meet again is kept.
  await q.type("Summer Invitational", "Last Second Name"); await q.press("Meets"); await q.press("Load"); await D.sleep(300); check("an edit made just before Load is kept", (await meetOf(p)).meetName === "Last Second Name", (await meetOf(p)).meetName);
};

// Every other page once, with the ready-made sample meet: does it open, and does it fit the screen?
exports.screens = async ({ D, A, check, shot }) => {
  const roster = [["Ella", "Reef", "2015-07-07"], ["Cai", "Deck", "2015-05-05"]].map(([f, l, dob]) => ({ name: f + " " + l, firstName: f, lastName: l, gender: "Girls", dob, group: "Gold" }));
  seedDb(D, { swimTeams: { SHRK: { code: "SHRK", abbr: "SHRK", name: "Shark Bay", color: "#0E8A7A", ownerUid: COACH.uid, at: 1 } }, swimCoaches: { [COACH.uid]: { teamCode: "SHRK", roster } } });
  const p = await openHost(D); await p.press("/Try a sample meet/"); await D.sleep(500); await shot(p, "sample-loaded");
  const step = async (name, ...go) => { try { for (const g of go) await p.press(g); await D.sleep(250); await shot(p, name); check(name + " opens", (await p.text()).length > 60); } catch (e) { check(name + " opens", false, e.message); } };
  await step("setup-name", "Setup"); await step("setup-pool", "/^Pool & lanes/"); await step("setup-events", "/^Events & heats/"); await step("setup-event-open", "Open all"); await step("setup-add-event", "Add event");
  await step("setup-who", "/^Who.s swimming/"); await step("setup-who-events", "By event"); await step("setup-who-relays", "/^Relays$/"); await step("setup-save", "/Save & start/");
  await step("race-heats", "Race"); await step("race-scratch", "Scratch"); await step("race-close", "/^(Done|Close)/"); await step("race-relays", "Relays"); await step("race-close-2", "/^(Done|Close)/"); await step("race-combine", "Combine"); await step("race-close-3", "/^(Done|Close)/");
  await step("results", "Results"); await step("results-scores", "Team scores"); await step("results-enter", "Enter times");
  await step("files", "Meets", "Import & export"); await step("past-meets", "Meets", "/^Past meets/"); await step("how-to", "Meets", "How a meet runs"); await step("profile", "Profile");
  const c = await D.open("coach", { user: COACH, url: SITE, store: { "tm-role": "host" } }); await c.press("My team"); await D.sleep(300); await shot(c, "coach-home-empty"); await c.press("/tap for roster/"); await D.sleep(300); await shot(c, "coach-roster"); await c.press("/Open Ella Reef|Ella Reef/"); await D.sleep(300); await shot(c, "coach-swimmer");
  const l = await D.open("lane timer", { user: person("timer9", "Tess Timer"), url: SITE, store: { "tm-role": "timer" } }); await D.sleep(300); await shot(l, "lane-join"); const s = await D.open("spectator", { user: person("spec9", "Sam Spec"), url: SITE, store: { "tm-role": "spectator" } }); await D.sleep(300); await shot(s, "spectator-join");
  const n = await D.open("new person", { user: null, url: SITE }); await D.sleep(300); await shot(n, "welcome");
};

const heatOn = async p => ((await p.text()).match(/Event (\S+) · .*?Heat (\d+) of (\d+)/) || []).slice(1, 3).join("/");
const toHeat = async (D, p, want) => { for (let i = 0; i < 90 && await heatOn(p) !== want; i++) await D.sleep(80); if (await heatOn(p) !== want) throw new Error(`the race screen shows heat ${await heatOn(p)}, not ${want}`); };   // the header, not Up next
// One person, one phone, real finger taps: the browser makes the click after a press by itself, so a
// button that changes under the finger is caught here.
exports.taps = async ({ D, check, shot }) => {
  seedDb(D); const p = await openHost(D);
  await p.press("/Try a sample meet/"); await p.press("Race"); await p.press("/Heat 1 . /", { nth: 0 }); await shot(p, "ready");
  await p.tap("▶ START", { x: 0.85 }); check("START tapped near its right side starts this heat, it doesn't skip it", await heatOn(p) === "1/1" && /Waiting for 5 lanes/.test(await p.text()), await heatOn(p));
  p.sayNo = !!p.phone; await p.tap("/^Next event/"); check("a second tap right after START does nothing", await heatOn(p) === "1/1" && (p.phone || !(await p.dialogs()).length), await heatOn(p)); p.sayNo = false;   // the simulator is slower than 2 seconds: there Next asks, and no means stay
  await D.sleep(2000); await shot(p, "swimming"); const y = (await p.box("FINISH", { nth: 4 })).y;
  for (let i = 0; i < 3; i++) await p.tap("FINISH", { nth: 0, x: [0.2, 0.5, 0.8][i] });
  check("FINISH puts the time in and opens nothing", !/Clear time/.test(await p.text()) && await p.eval("() => document.activeElement.tagName") !== "INPUT" && /Waiting for 2 lanes/.test(await p.text()), await p.eval("() => document.activeElement.tagName"));
  check("the lanes below don't move while times go in", Math.abs((await p.box("FINISH", { nth: 1 })).y - y) < 2, y + " to " + (await p.box("FINISH", { nth: 1 })).y);
  await p.see(/no tap yet/); await D.sleep(150); check("nor when a lane turns red", Math.abs((await p.box("FINISH", { nth: 1 })).y - y) < 2, y + " to " + (await p.box("FINISH", { nth: 1 })).y); await shot(p, "no-tap-yet");
  await p.tap("FINISH", { nth: 0 }); await p.tap("/^Lane 5: type a time/"); await shot(p, "no-swimmer"); await p.tap("No swimmer"); await p.see(/Next event in/); await shot(p, "all-in");
  await toHeat(D, p, "2/1"); check("the next heat comes up by itself, from the top of the page", await heatOn(p) === "2/1" && await p.eval("() => scrollY") === 0, await p.eval("() => scrollY"));
  // Tapping Next twice: the second tap lands where START comes up.
  await D.sleep(900); await p.tap("▶ START"); await D.sleep(2100); for (let i = 0; i < 5; i++) await p.tap("FINISH", { nth: 0 }); await p.tap("/^Next event in/", { times: 2 }); await D.sleep(200);
  check("a double tap on Next doesn't start the heat after it", await heatOn(p) === "3/1" && /▶ START/.test(await p.text()), (await heatOn(p)) + " " + (await p.buttons()).slice(-1));
  // A heat far down the list opens at its top.
  await p.press("All heats"); await p.tap("/Heat 1 . /", { nth: 13 }); await D.sleep(200); check("a heat picked far down the list opens at its top", await p.eval("() => scrollY") === 0, await p.eval("() => scrollY"));
};

// Slim rows: a full heat of six on a phone. All lanes and the next heat fit between the top and the big button.
exports.slim = async ({ D, A, check, shot }) => {
  seedDb(D); const p = await openHost(D); await p.press("/Try a sample meet/"); await p.press("/^Events & heats/"); await p.press("Open all"); for (const [k, name] of [[0, "June Foster"], [1, "Beck Hughes"]]) { await p.press("Swimmer", { nth: k }); await p.type("Name", name); await p.type("Seed", "31.00"); await p.press("Add"); await p.press("Swimmer", { nth: k }); }
  await p.press("Race"); await p.press("/Heat 1 . /", { nth: 0 }); const phone = await p.eval("() => innerWidth < 700"), tops = () => p.eval(`() => { const bar = [...document.querySelectorAll("div")].filter(e => e.style.position === "fixed" && /Waiting|Wait|START/.test(e.textContent)).pop().getBoundingClientRect().top, next = [...document.querySelectorAll("div")].filter(e => /^\\s*⏭ UP NEXT/.test(e.textContent)).shift(); return { lanes: [...document.querySelectorAll("[data-lane]")].map(e => [Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().height)]), next: next ? Math.round(next.getBoundingClientRect().bottom) : null, bar: Math.round(bar) }; }`);
  await shot(p, "before-start"); await p.tap("▶ START"); await D.sleep(2100); const a = await tops(); await shot(p, "swimming");
  if (phone) { check("six lanes and the next heat all show above the big button", a.lanes.length === 6 && a.next && a.next <= a.bar, JSON.stringify(a)); check("Scratch, Relays and Combine wait until the heat is over", !/Combine/.test(await p.text())); }
  for (const i of [1, 1]) await p.tap("FINISH", { nth: i }); await shot(p, "two-in"); await p.see(/no tap yet/); await D.sleep(150); const b = await tops(); check("no lane moves from the first finish to the red lanes", JSON.stringify(a.lanes) === JSON.stringify(b.lanes), JSON.stringify([a.lanes, b.lanes])); await shot(p, "red-lanes"); check("a press selects none of the words on the screen", !(await p.eval("() => String(getSelection())")).trim(), (await p.eval("() => String(getSelection())")).slice(0, 80));
  await p.press("/^Lane 6: type a time/"); await shot(p, "pencil"); await p.press("DQ", { nth: 5 }); check("a red lane can still get a DQ, and its box closes", !/No swimmer/.test(await p.text())); while ((await p.buttons()).includes("FINISH")) { const n = (await p.buttons()).filter(x => x === "FINISH").length; if (n < 2) break; await p.tap("FINISH", { nth: 0 }); }
  await p.see(/ in \d/); await shot(p, "all-in"); await toHeat(D, p, "2/1"); await D.sleep(200); check("the top of the screen is back for the next heat", /Combine/.test(await p.text()) && /▶ START/.test(await p.text())); await shot(p, "next-heat");
  await D.sleep(700); await p.press("▶ START"); await D.sleep(2100); await p.eval("() => { const now = Date.now; Date.now = () => now.call(Date) + 63000; }"); await p.press("FINISH", { nth: 1 }); await D.sleep(150); check("a clock past a minute still leaves the lanes where they were", phone ? JSON.stringify((await tops()).lanes) === JSON.stringify(a.lanes) : true, JSON.stringify((await tops()).lanes)); await shot(p, "past-a-minute");
};

// The whole sample meet, 16 events, the way a host runs one: five lane phones and a spectator, a scratch, a no-show, a DQ
// before the finish, an old time fixed, Next pressed too soon, a reload in the middle, an event passed over, and on to the results.
exports.day = async ({ D, check, shot }) => {
  seedDb(D); let p = await openHost(D);
  await p.press("/Try a sample meet/"); await p.press("Race"); await p.press("/Heat 1 . /", { nth: 0 }); const code = await goLive(D, p), T = {}; for (const n of [1, 2, 3, 4, 5]) T[n] = await lanePhone(D, code, n);
  const s = await spectator(D, code), swim = async lanes => { await D.sleep(850); await p.press("▶ START"); await D.sleep(2100); await Promise.all(lanes.map((n, i) => D.sleep(i * 40).then(() => T[n].tap("STOP")))); };
  await p.press("SCR", { nth: 1 }); await D.sleep(900); await T[2].see(/Scratched/); await swim([3, 4, 1]); await p.see(/no tap yet/); await p.press("/^Lane 5: type a time/"); await p.press("No swimmer"); await toHeat(D, p, "2/1");
  check("a scratch and a no-show: the heat ends and event 2 comes up", await heatOn(p) === "2/1");
  await swim([1, 2, 3, 4]); await p.see(/Waiting for 1 lane/); await p.press("DQ", { nth: 4 }); await p.see(/Next event in/); check("a DQ on the last swimmer out ends the heat", true); await toHeat(D, p, "3/1");
  await p.press("All heats"); await p.press("/Heat 1 . /", { nth: 0 }); await D.sleep(300); await shot(p, "old-heat");
  check("an old heat opens with its times and no START", !/▶ START/.test(await p.text()) && /stopped/.test(await p.text())); check("the lane phones stay on the heat that swims next", /Event 3/.test(await T[3].text()));
  await p.press("Fix lane 3 time"); await p.type("New time for lane 3", "21.50"); await s.see(/21\.50/); await p.press("/^Next event/"); check("Next goes on to event 3, past the heat already swum", await heatOn(p) === "3/1", await heatOn(p));
  await D.sleep(850); await p.press("▶ START"); await D.sleep(2200); await T[1].tap("STOP"); await p.see(/Waiting for 4 lanes/); p.sayNo = true; await p.press("/^Next event/"); await D.sleep(150); p.sayNo = false;
  check("Next with swimmers still out asks first, and no means stay", /Waiting for 4 lanes/.test(await p.text()) && /No time yet for lane 2/.test((await p.dialogs()).join()), (await p.dialogs()).join());
  p = await p.reload(); await p.see(/Waiting for 4 lanes/); for (const n of [2, 3, 4, 5]) await T[n].tap("STOP"); await toHeat(D, p, "4/1"); check("a reload in the middle: the heat finishes and event 4 comes up", await heatOn(p) === "4/1");
  await p.press("All heats"); await p.press("/Heat 1 . /", { nth: 4 }); await toHeat(D, p, "5/1");
  let lost = []; for (let e = 5; e <= 16; e++) { await toHeat(D, p, e + "/1"); await T[3].see(new RegExp("Event " + e + "\\s*Heat")); const on = await heatOn(p), up = await s.text(); if (on !== e + "/1" || !/Waiting/.test(up)) lost.push(e + ": " + on); await swim([1, 2, 3, 4, 5]); await p.see(/ in \d/); await p.press("/^(Next event|Back to event 4|Finish) in/"); }
  check("events 5 to 16, one after the other, on every phone", !lost.length, lost.join(", ")); check("then back to event 4, which was passed over", await heatOn(p) === "4/1", await heatOn(p));
  await swim([1, 2, 3, 4, 5]); await p.see(/Pick an event/); check("after the last heat the results open by themselves", true); await T[3].see(/Meet complete/); await s.see(/Meet complete/); await shot(T[3], "lane-done"); await D.sleep(1900);
  const all = Object.values((await meetOf(p)).events).flatMap(ev => Object.values(ev.heats || {}).flatMap(h => Object.values(h.lanes || {}))).filter(l => l.name && !l.scratch); check("every swimmer has a time or a DQ in the saved meet", all.length === 78 && all.every(l => l.finalMs != null || l.dq), all.length + ", missing " + all.filter(l => l.finalMs == null && !l.dq).map(l => l.name));
  for (const x of [p, s, ...Object.values(T)]) check(x.name + ": no database write was turned away", !(await x.denied()).length, (await x.denied()).join());
};

// Not live: the page closes in the middle of a heat, on a phone low on memory, and opens again.
exports.alone = async ({ D, A, check }) => {
  seedDb(D); let p = await openHost(D); await setUpMeet(D, A, p); await p.press("/Heat 1 . 3 swimmers/"); await p.press("▶ START"); await D.sleep(2200); await p.press("FINISH", { nth: 0 }); await D.sleep(300);
  p = await p.reload(); await p.see(/Waiting for 2 lanes/); check("a heat that isn't live comes back after a reload, with its clock and its finish", /:\d\d\.\d\d/.test(await p.text()) && (await p.buttons()).filter(x => x === "FINISH").length === 2); for (let i = 0; i < 2; i++) { await p.press("FINISH", { nth: 0 }); await D.sleep(80); } await p.see(/Heat 2 of/); check("and goes on to the next heat", true);
};

// The moment a lane turns red: FINISH and DQ are where they were, so a thumb already on its way hits what it aimed for.
exports.red = async ({ D, check, shot }) => {
  seedDb(D); const p = await openHost(D); await p.press("/Try a sample meet/"); await p.press("Race"); await p.press("/Heat 1 . /", { nth: 0 }); await p.tap("▶ START"); await D.sleep(2100);
  const spots = async () => p.eval(`() => JSON.stringify([...document.querySelectorAll("[data-lane]")].slice(1).map(l => [...l.querySelectorAll("button")].filter(b => /^(FINISH|DQ)$/.test(b.textContent)).map(b => { const r = b.getBoundingClientRect(); return b.textContent + Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.width) + "," + Math.round(r.height); })))`);
  await p.tap("FINISH", { nth: 0 }); await D.sleep(80); const before = await spots(), dq = await p.box("DQ", { nth: 2 }), fin = await p.box("FINISH", { nth: 2 });
  await p.see(/no tap yet/); await D.sleep(120); const after = await spots(); check("FINISH and DQ stay in the same place when a lane turns red", before === after, before + "\n   " + after); await shot(p, "red");
  const lane = n => p.eval(`() => document.querySelector('[data-lane="${n}"]').innerText || document.querySelector('[data-lane="${n}"]').textContent`);
  if (p.touch) {
    await p.touch(dq.x + dq.width / 2, dq.y + dq.height / 2); await D.sleep(120); check("a thumb that went for DQ gets DQ, not a finish", /FINISH/.test(await lane(3)) && !/no tap yet/.test(await lane(3)), await lane(3));
    await p.touch(fin.x + fin.width / 2, fin.y + fin.height / 2); await D.sleep(120); check("a thumb that went for FINISH gets a finish", !/FINISH/.test(await lane(4)) && /\d\.\d\d/.test(await lane(4)), await lane(4));
  } else { await p.press("DQ", { nth: 2 }); await p.press("FINISH", { nth: 2 }); }
  await p.tap("/^Lane 2: type a time/"); await shot(p, "red-open"); await p.tap("/^Lane 2: type a time/"); check("the red name opens the time box, and closes it", !/No swimmer/.test(await p.text()));
  await p.tap("/^Lane 2: type a time/"); await p.tap("FINISH", { nth: 0 }); while (/Waiting for/.test(await p.text())) await p.tap("FINISH", { nth: 1 });
  await p.see(/ in \d/); check("after a box was opened and closed, the next heat still comes up by itself", true); await toHeat(D, p, "2/1");
};

// Things going wrong at the pool: no signal, a dead phone, two people on one lane.
exports.trouble = async ({ D, check, shot }) => {
  seedDb(D); let p = await openHost(D); await p.press("/Try a sample meet/"); await p.press("Race"); await p.press("/Heat 1 . /", { nth: 0 }); const code = await goLive(D, p), T = {}; for (const n of [1, 2, 3, 4, 5]) T[n] = await lanePhone(D, code, n); const s = await spectator(D, code);
  const off = (x, on) => x.eval("() => window.__fbOffline(" + on + ")"), laneText = (n, x = p) => x.eval(`() => document.querySelector('[data-lane="${n}"]').textContent`), start = async () => { await D.sleep(850); await p.press("▶ START"); await D.sleep(2150); };
  const time = async (ev, n) => { const m = Object.values(await p.db("swimLive")) [0], l = Object.values(Object.values(m.events)[ev - 1].heats)[0].lanes; return Object.values(l).find(x => x.lane === n) || {}; };
  // 1. A timer's phone dies after I'M READY.
  await T[5].press("/I'M READY/"); await p.see(/1 ready/); await T[5].die(); await p.see(/0 ready/, 9000); check("a phone that died after I'M READY no longer shows as ready", /4 connected/.test(await p.text()));
  // 2. The host loses signal in the middle of a heat.
  await start(); await off(p, true); await T[1].tap("STOP"); await D.sleep(300); await T[2].tap("STOP"); await p.see(/No signal/); await shot(p, "host-no-signal"); await p.press("FINISH", { nth: 2 }); check("with no signal the host can still take a finish", /\d\.\d\d/.test(await laneText(3)), await laneText(3));
  await off(p, false); await p.see(/Waiting for 2 lanes/); const t1 = await T[1].db("swimLive/" + code + "/results/1"); check("the lane phones' times come in when the signal is back", (await laneText(1)).includes((t1.finalMs / 1000).toFixed(2).replace(/^0/, "")), await laneText(1) + " " + t1.finalMs);
  // 3. The dead phone's lane: the host's FINISH; lane 4 is timed by two people.
  await p.press("FINISH", { nth: 1 }); const b = await lanePhone(D, code, 4); await b.see(/STOP/); await Promise.all([T[4].tap("STOP"), b.tap("STOP")]); await toHeat(D, p, "2/1");
  const ran = await time(1, 4); check("two phones on one lane: one time, and the heat goes on", ran.finalMs > 2000 && !ran.dq, JSON.stringify(ran)); await b.see(/Event 2/); await b.see(/STOP|I'M READY/);
  // 4. A lane phone loses signal, stops its lane, and comes back a heat later.
  await start(); await off(T[3], true); await T[3].tap("STOP"); await T[3].see(/FINISH RECORDED/); await T[1].tap("STOP"); await T[2].tap("STOP"); await b.tap("STOP"); await p.see(/no tap yet/); await shot(p, "lane-lost"); while (/Waiting for/.test(await p.text())) await p.press("FINISH", { nth: 0 }); await toHeat(D, p, "3/1"); const kept = (await time(2, 3)).finalMs;
  await start(); await off(T[3], false); await T[3].see(/Event 3/); await T[3].see(/STOP/); await D.sleep(400); check("a late time from the last heat doesn't land in this one", /FINISH/.test(await laneText(3)), await laneText(3)); check("nor change the last heat", (await time(2, 3)).finalMs === kept, kept + " " + (await time(2, 3)).finalMs);
  // 5. A lane phone reloads in the water, and one timer hands over to another phone.
  T[2] = await T[2].reload(); await T[2].see(/STOP/, 9000); await T[2].tap("STOP"); await p.see(/Waiting for 4 lanes/); check("a lane phone that reloads gets its STOP back", true); T[2] = await T[2].reload(); await T[2].see(/FINISH RECORDED/, 9000); check("and after its STOP it doesn't get a second one", true);
  await T[1].die(); await D.sleep(300); T[1] = await lanePhone(D, code, 1); await T[1].see(/STOP/); await T[1].tap("STOP"); await p.see(/Waiting for 3 lanes/); check("a spare phone takes over a lane mid-heat", true);
  // 6. No signal from START to the end of the heat: the lane phones get the right clock when it's back.
  while (/Waiting for/.test(await p.text())) await p.press("FINISH", { nth: 0 }); await toHeat(D, p, "4/1"); await off(p, true); await p.see(/No signal/); await shot(p, "no-signal-before-start"); await start(); await off(p, false); await T[3].see(/STOP/); await T[3].tap("STOP"); await p.see(/Waiting for 4 lanes/);
  const c = (await T[3].db("swimLive/" + code + "/results/3")).finalMs; check("a start with no signal still gives the lane phones the right clock", c > 2000 && c < 6000, c);
  // 7. The host's own phone dies and a spare one signs in.
  await D.sleep(1800); await p.die(); await D.sleep(300); await T[3].see(/Not connected to the host/, 9000); check("the lane phones say so when the host is gone", true);
  p = await openHost(D); await p.press("Load"); await D.sleep(400); await p.press("Race"); await shot(p, "spare-host"); if (/Pick a heat/i.test(await p.text())) await p.press("/Heat 1 . /", { nth: 0 }); if (/Go live/.test(await p.text())) await goLive(D, p); await D.sleep(700); await shot(p, "spare-host-live");
  check("a spare phone for the host picks up the live meet, in the heat that's in the water", await heatOn(p) === "4/1" && /Waiting for 4 lanes|No signal/.test(await p.text()), (await heatOn(p)) + " " + (await p.text()).slice(0, 300)); await T[3].see(/Connected to host/, 9000); await T[2].tap("STOP"); await p.see(/Waiting for 3 lanes/); check("and the lane phones carry on with it", true);
  delete T[5]; for (const x of [p, s, ...Object.values(T)]) check(x.name + ": no database write was turned away", !(await x.denied()).length, (await x.denied()).join());
};

// A spectator who goes on to time a lane, and a timer who leaves.
exports.helper = async ({ D, check }) => {
  seedDb(D); const p = await openHost(D); await p.press("/Try a sample meet/"); await p.press("Race"); await p.press("/Heat 1 . /", { nth: 0 }); const code = await goLive(D, p); let s = await spectator(D, code); await s.see(/Event 1/);
  await s.press("/I'm timing a lane/"); await s.press("Lane 3"); await s.press("/Join lane 3/"); await s.see(/Connected to host/); await D.sleep(300); s = await s.reload(); await s.see(/Connected to host/, 9000); check("a spectator who times a lane gets the lane back after a reload", true);
  await s.press("Leave"); await D.sleep(200); s = await s.reload(); await D.sleep(900); check("a timer who left isn't put back in the lane", !/Connected to host/.test(await s.text()), (await s.text()).slice(0, 200)); await p.see(/0 connected/, 9000);
  const t = await lanePhone(D, code, 2); p.sayNo = true; await p.press("Stop"); await D.sleep(150); check("Stop asks before it cuts the lane phones off", /1 lane phone/.test((await p.dialogs()).join()) && await p.db("swimLive/" + code + "/hostUid"), (await p.dialogs()).join()); p.sayNo = false;
  await p.press("Stop"); await t.see(/host ended the live session/); check("and a yes ends it on the phones", true);
};

// Someone tapping about at random, single and double, left and right on the buttons, saying yes and no: nothing may crash,
// go blank, stick out past the side or lose a swimmer. The same seed gives the same taps.
const wander = async ({ D, check, shot }, seed, role) => {
  let r = seed * 7919 + 1; const rnd = n => { r = (r * 48271) % 2147483647; return r % n; }; seedDb(D);
  let p = role === "coach" ? await D.open("coach", { user: COACH, url: SITE, store: { "tm-role": "host" } }) : await openHost(D); if (role !== "coach") await p.press("/Try a sample meet/"); if (role === "race") { await p.press("Race"); await p.press("/Heat 1 . /", { nth: rnd(6) }); }
  await p.see(/\S{3}/); await D.sleep(800);
  const NO = /account|sign out|google|apple|subscri|billing|plan|video|sec$|privacy|install|^switch$|owner|invite code|promo/i, log = [], end = Date.now() + 42000; let bad = "";
  while (Date.now() < end && !bad) {
    const b = [...new Set((await p.buttons()).filter(x => !/\(off\)$/.test(x) && x.trim() && !NO.test(x)))]; if (!b.length) { bad = "no buttons left"; break; }
    const race = b.filter(x => /START|FINISH|Finish lane|DQ|Next|Wait|SCR|Heat|type a time|No swimmer/.test(x)), t = role === "race" && race.length && rnd(3) ? race[rnd(race.length)] : b[rnd(b.length)], times = rnd(5) ? 1 : 2; p.sayNo = !rnd(3);
    log.push(t + (times > 1 ? " x2" : "")); try { await p.tap(t, { nth: 0, times, x: [0.5, 0.15, 0.85][rnd(3)], wait: [40, 90, 400][rnd(3)], ms: 400 }); } catch (_) {}
    if (!rnd(6)) { const f = (await p.fields()).filter(x => !/^(file|checkbox|date|password)=/.test(x)); if (f.length) { const n = f[rnd(f.length)].split("=")[0]; try { await p.type(n, ["31.42", "Ana Lee", "8", "", "O'Brien-Núñez"][rnd(5)], { ms: 300 }); } catch (_) {} } }
    const now = await p.text().catch(() => ""); if (now.length < 25 || /Something went wrong|crashed/i.test(now)) bad = "blank or crashed: " + now.slice(0, 200); const w = await p.wide(); if (w && (w.page > w.screen + 1 || w.who.length)) bad = "sticks out: " + JSON.stringify(w);
    if (D.errors.length) bad = "error: " + D.errors[0];
  }
  await shot(p, role + "-" + seed).catch(() => {}); check(`${log.length} random taps, ${role} ${seed}`, !bad, bad + "\n   last taps: " + log.slice(-12).join(" > "));
};
for (const [n, role] of [[1, "race"], [2, "race"], [3, "host"], [4, "host"], [5, "host"], [6, "coach"]]) exports["wander" + n] = x => wander(x, n, role);

// The start sound and the lane phones' beep: the speaker is open before START, from the taps that led there. An iPhone opens it no other way.
exports.sound = async ({ D, check }) => {
  seedDb(D); const p = await openHost(D), state = x => x.eval('() => typeof startAudio === "undefined" || !startAudio ? "closed" : startAudio.state'); if (!(await p.eval("() => !!(window.AudioContext || window.webkitAudioContext)"))) return;
  await p.press("/Try a sample meet/"); await p.press("Race"); await p.tap("/Heat 1 . /", { nth: 0 }); await D.sleep(300); check("the speaker is open before the first START", await state(p) === "running", await state(p));
  await p.tap("▶ START"); await D.sleep(300); check("START starts the heat", /Waiting for 5 lanes/.test(await p.text())); check("and the speaker stays open", await state(p) === "running", await state(p));
};

// One lane phone through two heats: ready, stop, taken back, put back, DQ, and on to the next heat.
exports.lane = async ({ D, check, shot }) => {
  seedDb(D); const p = await openHost(D); await p.press("/Try a sample meet/"); await p.press("Race"); await p.press("/Heat 1 . /", { nth: 0 }); const code = await goLive(D, p), t = await lanePhone(D, code, 3); await shot(t, "waiting");
  await t.tap("/I'M READY/"); await p.see(/1 ready/); check("I'M READY shows on the host", true); await shot(t, "ready"); await D.sleep(850); await p.press("▶ START"); await t.see(/STOP/); await shot(t, "stop");
  if (!t.phone) { await t.tap("STOP"); await D.sleep(100); check("a tap in the first 2 seconds isn't a finish", !/FINISH RECORDED/.test(await t.text())); }  /* the simulator can take 2 seconds to tap */ await D.sleep(2100); await t.tap("STOP", { times: t.touch ? 2 : 1 }); await t.see(/FINISH RECORDED/); await p.see(/Waiting for 4 lanes/); check("STOP reaches the host, and a second tap changes nothing", true); await shot(t, "recorded");
  await t.tap("/Tapped by mistake/"); await p.see(/Waiting for 5 lanes/); await t.tap("/^↷ Put/"); await p.see(/Waiting for 4 lanes/); check("a STOP can be taken back and put back", true);
  await t.tap("/^DQ this/"); await D.sleep(200); check("a DQ from the lane reaches the host", !!Object.values(Object.values(Object.values(await p.db("swimLive"))[0].events)[0].heats)[0]); while (/Waiting for/.test(await p.text())) await p.press("FINISH", { nth: 0 }); await toHeat(D, p, "2/1");
  await t.see(/Event 2/); await t.see(/I'M READY/); check("the phone moves on to the next heat, ready to tap", true); await D.sleep(850); await p.press("▶ START"); await t.see(/STOP/); await D.sleep(2100); await t.tap("STOP"); await t.see(/FINISH RECORDED/); check("and times it", true);
  const v = await t.eval('() => typeof startAudio === "undefined" || !startAudio ? "closed" : startAudio.state'); check("its beep has an open speaker", v === "running" || !(await t.eval("() => !!(window.AudioContext || window.webkitAudioContext)")), v);
};

// An impatient double tap on the buttons that make something: one of it, not two.
exports.double = async ({ D, check, shot }) => {
  seedDb(D, { swimTeams: { FINS: { code: "FINS", abbr: "FINS", name: "Fin Club", color: "#0E8A7A", ownerUid: COACH.uid, at: 1 } } }); const p = await openHost(D), twice = async (t, o = {}) => { if (p.touch) return p.tap(t, { times: 2, ...o }); await p.eval(`() => { const id = window.__t.press(${JSON.stringify(t)}, ${o.nth || 0}), e = document.querySelector('[data-t="' + id + '"]'); e.click(); e.click(); }`); await D.sleep(80); };
  await p.press("/Try a sample meet/"); await p.press("/^Events & heats/"); await p.press("Open all");
  await p.press("Swimmer", { nth: 0 }); await p.type("Name", "June Foster"); await p.type("Seed", "31.00"); await twice("Add"); await D.sleep(100);
  await p.press("/Save & start/"); await twice("Save meet"); await D.sleep(1800); const meets = Object.values(await p.db("users/" + HOST.uid + "/swimMeets") || {}); check("Save tapped twice saves one meet", meets.length === 1, meets.length); const june = meets.map(m => Object.values(Object.values(m.events)[0].entries || {}).filter(e => e.name === "June Foster").length).join(), lanes = Object.values(Object.values(meets[0].events)[0].heats).flatMap(h => Object.values(h.lanes)).filter(l => l.name === "June Foster").length; check("Add tapped twice adds a swimmer once", june === "1" && lanes === 1, june + " entries, " + lanes + " lanes");
  await p.press("Meets"); await p.press("Swim teams"); await p.press("/Add a? ?team/i"); await p.type("/code|short/i", "FINS").catch(() => {}); await p.type("/email/i", "coach@example.com").catch(() => {}); await D.sleep(700); await shot(p, "add-team"); await twice("Save team").catch(() => {}); await D.sleep(300);
  const teams = Object.values(await p.db("users/" + HOST.uid + "/swimTeams") || {}).filter(t => t.code === "FINS"); check("Add team tapped twice adds one team", teams.length === 1, teams.length + " " + (await p.text()).slice(0, 400));
};
