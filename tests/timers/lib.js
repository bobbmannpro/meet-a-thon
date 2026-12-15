// Pulls the timing code out of index.html so it can run in Node, unchanged.
// Usage: const app = require("./lib")(pathToIndexHtml, mocks)
const fs = require("fs"), vm = require("vm");
function extract(src, name) {
  const re = new RegExp(`^\\s*((?:async )?function ${name}\\s*\\(|const ${name}\\s*=)`, "m");
  const m = re.exec(src); if (!m) throw new Error("not found in index.html: " + name);
  const start = m.index; const isFn = m[1].includes("function");
  let i = start + m[0].length, depth = 0;
  if (isFn) {
    let d = 1; while (d) { const c = src[i++]; if (c === "(") d++; else if (c === ")") d--; }
    while (src[i] !== "{") i++; i++; depth = 1;
    while (depth) { const c = src[i++]; if (c === "{") depth++; else if (c === "}") depth--; }
    return src.slice(start, i);
  }
  for (;; i++) { const c = src[i];
    if ("{[(".includes(c)) depth++; else if ("}])".includes(c)) depth--;
    else if (c === ";" && depth === 0) return src.slice(start, i + 1); }
}
const NAMES = ["cutHundredth", "formatSwimTime", "parseSeedTime", "parseTypedTime", "officialTime", "tiePlace", "tiePoints",
  "syncServerClock", "eventEpoch", "primeStartAudio", "START_SOUNDS", "startSoundChoice", "playStartTone"];
module.exports = function load(htmlPath, globals = {}) {
  const src = fs.readFileSync(htmlPath, "utf8");
  const code = "let startAudio = null;\n" + NAMES.map(n => extract(src, n)).join("\n\n") +
    "\nthis.app = {" + NAMES.join(",") + "};";
  const ctx = vm.createContext({ Math, String, Number, Object, Array, Promise, JSON, console, ...globals });
  vm.runInContext(code, ctx);
  return ctx.app;
};
