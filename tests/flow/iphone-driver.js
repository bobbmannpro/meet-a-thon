// Runs the flows in real iPhone Safari, in Apple's iPhone simulator on a Mac:
//   safaridriver -p 4444 &   node tests/flow/run.js iphone <folder with jsdom, react, babel> taps
// One page at a time can be on the iPhone: IPHONE says which one ("host" by default, or e.g. "lane 3").
// The other people's pages run without a browser (jsdom-driver.js) and share the same stand-in database.
const fs = require("fs"), path = require("path"), http = require("http");
const WD = "http://localhost:4444", ON = process.env.IPHONE || "host";
let ses = null;   // one Safari for the whole run: opening one takes long
const wd = async (method, p, body) => { const r = await fetch(WD + p, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok || (j.value && j.value.error)) throw new Error("safaridriver: " + JSON.stringify(j.value || r.status).slice(0, 300)); return j.value; };
module.exports = async function make(root, modules) {
  const D = await require("./jsdom-driver.js")(root, modules), here = n => fs.readFileSync(path.join(__dirname, n), "utf8"), sleep = D.sleep, rest = D.open, toPhone = [];
  let cur = null, first = true;
  const page0 = () => { const u = cur, s = `window.__user = ${JSON.stringify(u.user || null)}; window.__db = ${JSON.stringify(D.db.json)};${first ? `localStorage.clear(); Object.entries(${JSON.stringify(u.store)}).forEach(([k, v]) => localStorage.setItem(k, v));` : ""}
    window.__dialogs = []; window.confirm = m => { window.__dialogs.push(m); return !window.__sayNo; }; window.alert = m => { window.__dialogs.push(m); };
    window.__errs = []; window.addEventListener("error", e => window.__errs.push(String(e.error && e.error.stack || e.message).slice(0, 400))); window.addEventListener("unhandledrejection", e => window.__errs.push("rejection: " + String(e.reason && e.reason.stack || e.reason).slice(0, 400)));
    const ce = console.error; console.error = (...a) => { const t = a.map(x => x && x.stack ? x.stack.slice(0, 300) : String(x)).join(" "); if (!/DevTools|BABEL/.test(t)) window.__errs.push("console: " + t.slice(0, 300)); ce(...a); };
    window.__taps = []; ["pointerdown", "pointerup", "touchend", "click"].forEach(k => window.addEventListener(k, e => { window.__taps.push(k + (e.pointerType ? ":" + e.pointerType : "") + (e.clientX != null ? "@" + Math.round(e.clientX) + "," + Math.round(e.clientY) : "") + " " + (e.target && e.target.tagName) + " " + String(e.target && e.target.textContent || "").slice(0, 18)); if (window.__taps.length > 60) window.__taps.shift(); }, true));
    window.__fbSend = j => { if (navigator.sendBeacon("/__send", j)) return; const x = new XMLHttpRequest(); x.open("POST", "/__send", true); x.send(j); };
    setInterval(() => { fetch("/__poll").then(r => r.json()).then(l => l.forEach(j => window.__fbApply && window.__fbApply(j))).catch(() => {}); }, 60);`; first = false;
    return fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]*app-compat\.js"><\/script>/, () => "<script>" + here("fakefb.js") + "</script>").replace(/<script src="https:\/\/www\.gstatic\.com\/firebasejs[^>]*><\/script>/g, "").replace("<head>", () => "<head><script>" + (s + "\n" + here("inpage.js")).replace(/<\/script/g, "<\\/script") + "</script>"); };
  // The database as the server has it: what a page that opens now gets.
  const keep = json => { const t = JSON.parse(D.db.json || "{}"); JSON.parse(json).forEach(([p, v]) => { const k = p.split("/").filter(Boolean); let o = t; k.slice(0, -1).forEach(x => { o = o[x] && typeof o[x] === "object" ? o[x] : (o[x] = {}); }); if (v == null) delete o[k[k.length - 1]]; else o[k[k.length - 1]] = v; }); D.db.json = JSON.stringify(t); };
  const srv = http.createServer((q, r) => { const u = q.url.split("?")[0];
    if (u === "/__poll") { r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify(toPhone.splice(0))); }
    if (u === "/__send") { let b = ""; q.on("data", d => { b += d; }); q.on("end", () => { r.end("ok"); keep(b); D.pages.forEach(p => { if (!p.phone) try { p.w.__fbApply(b); } catch (_) {} }); }); return; }
    if (u === "/") { r.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" }); return setTimeout(() => r.end(page0()), 250); }   // the last page's final save lands first
    const f = path.join(root, decodeURIComponent(u)), T = { ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
    fs.readFile(f, (e, b) => { if (e || !f.startsWith(root)) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": T[path.extname(f)] || "application/octet-stream" }); r.end(b); } }); }).listen(0);
  await new Promise(r => srv.once("listening", r)); const base = `http://localhost:${srv.address().port}/`;
  if (!ses) { const make = () => wd("POST", "/session", { capabilities: { alwaysMatch: { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceType": "iPhone", ...(process.env.UDID ? { "safari:deviceUDID": process.env.UDID } : {}) } } }); let v; for (let k = 0; !v; k++) try { v = await make(); } catch (e) { if (k > 3) throw e; console.log("Safari is slow to open, trying again"); await sleep(5000); }; ses = "/session/" + v.sessionId; console.log("iPhone: " + JSON.stringify(v.capabilities).slice(0, 400)); }
  const js = (fn, ...a) => wd("POST", ses + "/execute/sync", { script: `return (${fn})(...arguments)`, args: a });
  async function open(name, o = {}) {
    if (name !== ON) return rest(name, o);
    const { user, url = "https://swimmeet.studio/", store = {} } = o; cur = { user, store }; first = true; toPhone.length = 0;
    const page = { name, phone: true, sayNo: false, w: { close() {}, __fbApply: j => toPhone.push(j) } };
    const wait = async (fn, what, ms = 12000) => { const end = Date.now() + ms; let last; for (;;) { const v = await fn().catch(e => { last = e; return null; }); if (v) return v; if (Date.now() > end) throw new Error(`${name} (iPhone): ${what} didn't show.\n  Screen: ${String(await js(() => window.__t.text()).catch(e => e.message)).slice(0, 600)}\n  Buttons: ${String(await js(() => window.__t.buttons().join(" | ")).catch(() => "")).slice(0, 700)}\n  Last touches: ${String(await js(() => window.__taps.slice(-8).join(" | ") + " // view " + innerWidth + "x" + innerHeight + " offset " + (visualViewport ? visualViewport.offsetTop + "," + visualViewport.scale : "") + " scroll " + scrollY).catch(e => e.message))} // sent ${JSON.stringify(lastTouch)}${last ? "\n  " + last.message.slice(0, 200) : ""}`); await sleep(40); } };
    const ready = () => wait(() => js(() => !!(window.firebase && window.__t && document.querySelector("#root button"))), "the app", 60000);
    const find = (t, o) => wait(() => js((a, b, c) => window.__t.press(a, b, c), t, o.nth || 0, o.within || null), `"${t}"`, o.ms);
    // safaridriver places a touch right only on a page that isn't scrolled, so a button further down is brought up
    // by moving the page's top margin, and the page is put back after the tap.
    const rect = id => js(id => { const e = document.querySelector(`[data-t="${id}"]`), top = document.documentElement.style; let fix = false; for (let x = e; x; x = x.parentElement) if (getComputedStyle(x).position === "fixed") fix = true;
      top.marginTop = ""; if (fix) { const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) e.scrollIntoView({ block: "center" }); scrollTo(0, 0); } else { scrollTo(0, 0); const r = e.getBoundingClientRect(); if (r.bottom > innerHeight - 190) top.marginTop = -(r.top - 300) + "px"; }
      const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }, id);
    // Down in one call and up in the next: the simulator holds a touch until the call after it.
    let lastTouch = null; const touch = async (x, y, times = 1) => { lastTouch = [Math.round(x), Math.round(y)]; for (let i = 0; i < times; i++) { await wd("POST", ses + "/actions", { actions: [{ type: "pointer", id: "finger", parameters: { pointerType: "touch" }, actions: [{ type: "pointerMove", duration: 0, x: lastTouch[0], y: lastTouch[1], origin: "viewport" }, { type: "pointerDown", button: 0 }] }] }); await wd("DELETE", ses + "/actions"); } };
    await wd("POST", ses + "/url", { url: base + (url.split("swimmeet.studio/")[1] || "") }); await ready(); D.pages.push(page);
    let n = 0; const say = () => js(v => { window.__sayNo = v; }, !!page.sayNo);
    return Object.assign(page, { touch,
      tap: async (t, o = {}) => { await say(); const b = await rect(await find(t, o)); await touch(b.x + b.width * (o.x == null ? 0.5 : o.x), b.y + b.height * (o.y == null ? 0.5 : o.y), o.times || 1); await sleep(50); await js(() => { document.documentElement.style.marginTop = ""; }); await sleep(o.wait || 60); },
      press: async (t, o = {}) => page.tap(t, { x: [0.5, 0.2, 0.8][n++ % 3], ...o }),
      box: async (t, o = {}) => js(id => { const r = document.querySelector(`[data-t="${id}"]`).getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }, await find(t, o)),
      type: async (f, v, o = {}) => { const id = await wait(() => js((a, b) => window.__t.field(a, b), f, o.nth || 0), `box "${f}"`); await js((id, v, enter, stay) => { const e = document.querySelector(`[data-t="${id}"]`), P = e.tagName === "SELECT" ? HTMLSelectElement : e.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement; e.focus(); if (e.tagName === "SELECT") { const op = [...e.options].find(x => x.value === v || x.textContent.trim() === v || x.textContent.includes(v)); v = op ? op.value : v; }
        Object.getOwnPropertyDescriptor(P.prototype, "value").set.call(e, v); ["input", "change"].forEach(k => e.dispatchEvent(new Event(k, { bubbles: true }))); if (enter) e.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); if (!stay) e.blur(); }, id, v, !!o.enter, !!o.stay); await sleep(60); },
      pick: async (t, fname, text, o = {}) => { await js(() => { const c = HTMLInputElement.prototype.click; window.__file = null; HTMLInputElement.prototype.click = function () { if (this.type === "file") window.__file = this; else c.call(this); }; }); await page.press(t, o); await wait(() => js(() => !!window.__file), "file box");
        await js((n, b) => { const d = new DataTransfer(), bin = Uint8Array.from(atob(b), c => c.charCodeAt(0)); d.items.add(new File([bin], n)); window.__file.files = d.files; window.__file.dispatchEvent(new Event("change", { bubbles: true })); }, fname, Buffer.from(text).toString("base64")); await sleep(300); },
      saved: async () => null,
      see: (t, ms) => wait(() => js((src, fl, s) => { const x = window.__t.text(); return s ? x.includes(s) : new RegExp(src, fl).test(x); }, t instanceof RegExp ? t.source : null, t instanceof RegExp ? t.flags : null, t instanceof RegExp ? null : t), `"${t}"`, ms),
      text: () => js(() => window.__t.text()), buttons: () => js(() => window.__t.buttons()), fields: () => js(() => window.__t.fields()), eval: f => wd("POST", ses + "/execute/sync", { script: `return (${f})()`, args: [] }),
      db: async p => { const t = JSON.parse(await js(() => window.__fbDump())); return p.split("/").reduce((o, k) => o == null ? o : o[k], t); },
      dialogs: () => js(() => window.__dialogs), denied: () => js(() => window.__fbErrors), taps: () => js(() => window.__taps),
      reload: async () => { await errs(); await wd("POST", ses + "/refresh", {}); await sleep(300); await ready(); return page; },
      close: async () => { D.pages.splice(D.pages.indexOf(page), 1); await wd("POST", ses + "/url", { url: "about:blank" }); }, wide: () => js(() => window.__t.wide()),
      shot: async f => { await sleep(150); fs.writeFileSync(f + "-iphone.png", Buffer.from(await wd("GET", ses + "/screenshot"), "base64")); } });
  }
  const errs = async () => { for (const e of await js(() => window.__errs || []).catch(() => [])) if (!/Load failed|Failed to load/.test(e)) D.errors.push(ON + " (iPhone): " + e); };
  return { ...D, open, last: async f => { if (f) fs.writeFileSync(f + "-iphone.png", Buffer.from(await wd("GET", ses + "/screenshot").catch(() => ""), "base64")); },
    finish: errs, done: async () => { await wd("POST", ses + "/url", { url: "about:blank" }).catch(() => {}); await D.done(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); } };
};
module.exports.quit = async () => { if (ses) await wd("DELETE", ses).catch(() => {}); };
