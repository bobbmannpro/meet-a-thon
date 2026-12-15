// Run every real Hy-Tek file through each importer in index.html and compare
// with counts read straight from the file's records.
const fs = require("fs"), path = require("path");
const os = require("os"), tmpApp = path.join(os.tmpdir(), "swimmeet-app-" + process.pid + ".js");
require("child_process").execFileSync("node", [path.join(__dirname, "extract.js"), path.join(__dirname, "../../index.html"), tmpApp]);
const A = require(tmpApp);
const dir = process.argv[2];
const out = [];
const sum = arr => arr.reduce((a, b) => a + b, 0);
for (const f of fs.readdirSync(dir).sort()) {
  const text = fs.readFileSync(path.join(dir, f), "latin1");
  const L = text.split(/\r?\n/), rec = c => L.filter(l => l.startsWith(c));
  const r = { file: f };
  // what the setup screen (Events & heats -> Import) does with it
  try { const p = A.parseHy3(text); r.setupImport = `${p.events.length} events, ${p.meetEntries.length} swimmers` + (p.events[0] ? ` (first: event ${p.events[0].eventNum} ${p.events[0].gender} ${p.events[0].distance} ${p.events[0].stroke})` : ""); }
  catch (e) { r.setupImport = "CRASH " + e.message; }
  if (/\.hy3$/i.test(f)) {
    const e2 = rec("E2"), code = l => l.charAt(12);
    const bad = e2.filter(l => "QFDRS".includes(code(l)) && code(l) !== " ");
    const good = e2.filter(l => !"QFDRS".includes(code(l)) || code(l) === " ").filter(l => parseFloat(l.slice(3, 11)) > 0);
    r.truth = { teams: rec("C1").length, swimmers: rec("D1").length, E1: rec("E1").length, validSwims: good.length,
      dq: e2.filter(l => "QFD".includes(code(l)) && code(l) !== " ").length, noshowScratch: e2.filter(l => "RS".includes(code(l)) && code(l) !== " ").length,
      prelim: e2.filter(l => l[2] === "P").length, final: e2.filter(l => l[2] === "F").length, relays: rec("F1").length,
      diving: rec("E1").filter(l => "FGH".includes(l.charAt(21))).length };
    try { const p = A.parseHytekHy3(text);
      r.app = { teams: p.teams.length, athletes: p.athletes.length, swims: p.swims.length, entries: p.entries.length,
        badTimes: p.swims.filter(s => !(s.timeMs > 0)).length };
    } catch (e) { r.app = "CRASH " + e.message; }
    try { const p = A.hy3LabelRows(text); r.labels = { rows: p.rows.length, relayLegs: p.rows.filter(x => x.relayLetter !== undefined).length,
      noPlace: p.rows.filter(x => !x.place).length }; } catch (e) { r.labels = "CRASH " + e.message; }
  } else if (/\.cl2$/i.test(f)) {
    const d0 = rec("D0"), fin = l => l.substr(115, 8).trim(), pre = l => l.substr(97, 8).trim();
    r.truth = { teams: rec("C1").length, swims: d0.length, finalsTime: d0.filter(l => /^\d/.test(fin(l))).length,
      prelimOnly: d0.filter(l => !fin(l) && /^\d/.test(pre(l))).length, codes: [...new Set(d0.map(fin).filter(x => !/^[\d:.]+$/.test(x)))].join(",") || "none",
      relays: rec("E0").length, relayLegs: rec("F0").length };
    try { const p = A.parseSdifResults(text);
      r.app = { teams: p.teams.length, swims: p.swims.length, withTime: p.swims.filter(s => s.timeMs > 0).length, dq: p.swims.filter(s => s.dq).length,
        noTimeNotDq: p.swims.filter(s => !(s.timeMs > 0) && !s.dq).length, dob: p.swims.filter(s => s.dob).length };
    } catch (e) { r.app = "CRASH " + e.message; }
    try { const p = A.sdifLabelRows(text); r.labels = { rows: p.rows.length, relayLegs: p.rows.filter(x => x.relayLetter !== undefined).length }; } catch (e) { r.labels = "CRASH " + e.message; }
  }
  out.push(r);
}
console.log(JSON.stringify(out, null, 1));
