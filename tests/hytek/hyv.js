const fs = require("fs"), path = require("path"), os = require("os");
const tmpApp = path.join(os.tmpdir(), "swimmeet-app-" + process.pid + ".js");
require("child_process").execFileSync("node", [path.join(__dirname, "extract.js"), path.join(__dirname, "../../index.html"), tmpApp]);
const A = require(tmpApp);
const dir = process.argv[2];
const key = e => [A.evLabel(e), e.gender, e.minAge, e.maxAge >= 99 ? 0 : e.maxAge, e.distance, e.stroke, !!e.relay].join("|");
for (const f of fs.readdirSync(dir).filter(f => /\.hyv$/i.test(f)).sort()) {
  const text = fs.readFileSync(path.join(dir, f), "latin1");
  const a = A.parseHyv(text);
  const meet = { meetName: a.meetName, date: "2027-06-12", ageUpDate: "2027-06-01", facility: a.facility, pool: a.course, events: a.events };
  const built = A.buildHyv(meet), b = A.parseHyv(built);
  const diffs = a.events.filter((e, i) => key(e) !== key(b.events[i] || {}));
  const tpl = A.SWIM_TEMPLATES.find(t => t.file.endsWith(f));
  const tplSame = tpl ? A.templateMeet(tpl).events.map(key).join() === a.events.map(key).join() : "no template";
  console.log(`${f}: ${a.events.length} events, header fields ${text.split(/\r?\n/)[0].split(";").length}, event fields ${text.split(/\r?\n/)[1].split(";").length}; round trip diffs ${diffs.length}; ageUp in ${meet.ageUpDate} -> out ${b.ageUpDate}; matches built-in template: ${tplSame}; genders ${[...new Set(a.events.map(e=>e.gender))]}`);
}
