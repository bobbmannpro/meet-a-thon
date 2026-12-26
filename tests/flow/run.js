// node tests/flow/run.js <jsdom|chrome|iphone> <folder with node_modules> [flow ...] [--width 360] [--shots folder] [--fingers 1: every press is a finger tap, left, middle and right of the button]
const path = require("path"), fs = require("fs"), os = require("os");
const [kind, modules, ...rest] = process.argv.slice(2), opt = k => { const i = rest.indexOf("--" + k); return i < 0 ? null : rest.splice(i, 2)[1]; };
const fingers = !!opt("fingers"), width = +(opt("width") || 360), shots = opt("shots"), root = path.join(__dirname, "..", ".."), flows = require("./flows.js"), names = rest.length ? rest : Object.keys(flows);
const tmp = path.join(os.tmpdir(), "swim-flow-" + process.pid + ".js"); require("child_process").execFileSync("node", [path.join(root, "tests", "hytek", "extract.js"), path.join(root, "index.html"), tmp]); const A = require(tmp); fs.unlinkSync(tmp);
(async () => {
  let pass = 0, fail = 0;
  for (const n of names) {
    const D = await require("./" + kind + "-driver.js")(root, modules, { width, fingers }); const wide = [];
    const check = (what, ok, detail) => { console.log(`${ok ? "PASS" : "FAIL"}  ${n}: ${what}${ok ? "" : "  -> " + detail}`); ok ? pass++ : fail++; };
    let k = 0; const shot = async (p, name) => { const w = await p.wide(); if (w && (w.page > w.screen + 1 || w.who.length)) wide.push(name + " " + JSON.stringify(w)); if (shots) await p.shot(path.join(shots, `${n}-${String(++k).padStart(2, "0")}-${name}-${width}`)); };
    try { await flows[n]({ D, A, check, shot }); } catch (e) { check("runs to the end", false, e.message); if (D.last) await D.last(shots && path.join(shots, `${n}-FAILED-${width}`)); }
    if (D.finish) await D.finish();
    check("no errors on any page", !D.errors.length, [...new Set(D.errors)].slice(0, 5).join("\n   ")); if (kind !== "jsdom") check("nothing sticks out past the side of the screen", !wide.length, wide.join("\n   "));
    if (fingers) check("every button can be hit with a finger", !D.audit.size, [...D.audit].join("\n   "));
    await D.done();
  }
  const drv = require("./" + kind + "-driver.js"); if (drv.quit) await drv.quit();
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
