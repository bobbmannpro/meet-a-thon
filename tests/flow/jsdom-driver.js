// Runs the flows without a browser (no pictures): node tests/flow/run.js jsdom <folder with node_modules>
const fs = require("fs"), path = require("path"), { createRequire } = require("module");
module.exports = async function make(root, modules) {
  const req = createRequire(path.resolve(modules, "x.js")), { JSDOM, VirtualConsole } = req("jsdom"), Babel = req("@babel/standalone");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8"), here = n => fs.readFileSync(path.join(__dirname, n), "utf8");
  Babel.registerPreset("react-classic", { presets: [[Babel.availablePresets.react, { runtime: "classic" }]] });
  const app = html.match(/<script type="text\/babel" data-presets="react-classic">([\s\S]*?)<\/script>/)[1], code = Babel.transform(app, { presets: ["react-classic"], compact: false }).code;
  const umd = (p, f) => fs.readFileSync(path.join(modules, "node_modules", p, "umd", f), "utf8");
  const pages = [], errors = [];
  const db = { json: "{}" };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function open(name, { user, url = "https://swimmeet.studio/", store = {} } = {}) {
    const vc = new VirtualConsole();
    vc.on("jsdomError", e => { if (!/Not implemented|Babel is not/.test(e.message)) errors.push(name + ": " + (e.detail && e.detail.stack || e.message).split("\n").slice(0, 3).join(" ")); });
    vc.on("error", (...a) => { const s = a.map(x => x && x.stack ? x.stack.split("\n").slice(0, 3).join(" ") : String(x)).join(" "); if (!/act\(|Not implemented|DevTools/.test(s)) errors.push(name + " console: " + s.slice(0, 400)); });
    const body = html.replace(/<script[^>]*src=[^>]*><\/script>/g, "").replace(/<script type="text\/babel"[\s\S]*?<\/script>/, "").replace(/<video[\s\S]*?<\/video>/g, "");
    const dom = new JSDOM(body, { url, runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
      w.__user = user || null; w.__db = db.json; w.scrollTo = () => {}; w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = () => {}; w.__dialogs = []; w.confirm = m => { w.__dialogs.push(m); return !(w.__page && w.__page.sayNo); }; w.alert = m => { w.__dialogs.push(m); }; w.prompt = () => null;
      const clk = w.HTMLInputElement.prototype.click; w.HTMLInputElement.prototype.click = function () { if (this.type === "file") w.__lastFile = this; else clk.call(this); }; w.navigator.vibrate = () => true; w.URL.createObjectURL = b => { w.__lastBlob = b; return "blob:x"; }; w.URL.revokeObjectURL = () => {}; w.fetch = () => Promise.reject(new Error("offline"));
      w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; Object.entries(store).forEach(([k, v]) => w.localStorage.setItem(k, v));
      if (!w.File.prototype.text) { const rd = w.FileReader; w.Blob.prototype.text = function () { return new Promise(r => { const f = new rd(); f.onload = () => r(f.result); f.readAsText(this); }); }; }
      w.eval(here("fakefb.js")); w.eval(here("inpage.js"));
    } });
    const w = dom.window, page = { name, w }; w.__page = page;
    w.__fbSend = json => { pages.forEach(p => { if (p !== page) setTimeout(() => { try { p.w.__fbApply(json); } catch (_) {} }, 2); }); setTimeout(() => { db.json = w.__fbDump(); }, 0); };
    w.eval(umd("react", "react.production.min.js")); w.eval(umd("react-dom", "react-dom.production.min.js")); w.eval(code);
    pages.push(page);
    const el = id => w.document.querySelector(`[data-t="${id}"]`), fire = (e, t, o = {}) => e.dispatchEvent(new w.Event(t, { bubbles: true, cancelable: true, ...o }));
    const wait = async (fn, what, ms = 6000) => { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`${name}: ${what} didn't show.\n  Screen: ${w.__t.text().slice(0, 700)}\n  Buttons: ${w.__t.buttons().join(" | ").slice(0, 900)}`); await sleep(30); } };
    return Object.assign(page, {
      press: async (t, o = {}) => { const id = await wait(() => w.__t.press(t, o.nth || 0, o.within), `"${t}"${o.within ? " by " + o.within : ""}`, o.ms); const e = el(id); ["pointerdown", "mousedown", "pointerup", "mouseup"].forEach(x => fire(e, x)); e.click(); await sleep(o.wait || 60); },
      tap: async (t, o = {}) => { for (let i = 0; i < (o.times || 1); i++) await page.press(t, o); }, box: async () => ({ y: 0 }),
      type: async (f, v, o = {}) => { const id = await wait(() => w.__t.field(f, o.nth || 0), `box "${f}"`); const e = el(id), P = e.tagName === "SELECT" ? w.HTMLSelectElement : e.tagName === "TEXTAREA" ? w.HTMLTextAreaElement : w.HTMLInputElement;
        e.focus(); if (e.tagName === "SELECT") { const op = [...e.options].find(x => x.value === v || x.textContent.trim() === v || x.textContent.includes(v)); if (!op) throw new Error(`${name}: no "${v}" in "${f}": ${[...e.options].map(x => x.textContent).join(", ")}`); v = op.value; }
        Object.getOwnPropertyDescriptor(P.prototype, "value").set.call(e, v); fire(e, "input"); fire(e, "change"); if (o.enter) e.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); if (!o.stay) e.blur(); fire(e, "focusout"); await sleep(40); },
      pick: async (t, fname, text, o = {}) => { w.__lastFile = null; await wait(() => w.__t.press(t, o.nth || 0, o.within), `"${t}"`).then(id => el(id).click()); const e = await wait(() => w.__lastFile, "file box"); Object.defineProperty(e, "files", { configurable: true, value: [new w.File([text], fname)] }); fire(e, "change"); await sleep(200); },
      see: (t, ms) => wait(() => t instanceof RegExp ? t.test(w.__t.text()) : w.__t.text().includes(t), `"${t}"`, ms),
      text: async () => w.__t.text(), buttons: async () => w.__t.buttons(), fields: async () => w.__t.fields(), eval: async f => w.eval("(" + f + ")()"),
      db: async p => { const t = JSON.parse(w.__fbDump()); return p.split("/").reduce((o, k) => o == null ? o : o[k], t); },
      saved: async () => w.__lastBlob ? await w.__lastBlob.text() : null, dialogs: async () => w.__dialogs, denied: async () => w.__fbErrors,
      reload: async () => { w.dispatchEvent(new w.Event("pagehide")); await sleep(20); const s = {}; for (let i = 0; i < w.localStorage.length; i++) s[w.localStorage.key(i)] = w.localStorage.getItem(w.localStorage.key(i)); pages.splice(pages.indexOf(page), 1); await sleep(10); db.json = w.__fbDump(); const at = w.location.href; w.close(); return open(name, { user, url: at, store: s }); },
      die: async () => { pages.splice(pages.indexOf(page), 1); w.close(); },
      close: async () => { pages.splice(pages.indexOf(page), 1); w.close(); }, shot: async () => {}, wide: async () => null });
  }
  return { open, errors, pages, db, sleep, done: async () => { pages.forEach(p => p.w.close()); } };
};
