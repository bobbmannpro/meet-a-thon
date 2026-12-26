// Runs the flows in real Chrome (GitHub Actions has it installed): node tests/flow/run.js chrome <folder with playwright-core>
const fs = require("fs"), path = require("path"), http = require("http"), { createRequire } = require("module");
module.exports = async function make(root, modules, { width = 360, fingers = false } = {}) {
  const { chromium } = createRequire(path.resolve(modules, "x.js"))("playwright-core");
  const here = n => fs.readFileSync(path.join(__dirname, n), "utf8"), TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".ico": "image/x-icon" };
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, b) => { if (e || !f.startsWith(root)) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(b); } }); }).listen(0);
  await new Promise(r => srv.once("listening", r)); const base = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch({ channel: "chrome", args: ["--autoplay-policy=no-user-gesture-required"] });
  const pages = [], errors = [], db = { json: "{}" }, sleep = ms => new Promise(r => setTimeout(r, ms)), phone = width < 700, audit = new Set(); let nTap = 0;
  async function open(name, { user, url = "https://swimmeet.studio/", store = {} } = {}) {
    const small = phone || /^lane|^spectator/.test(name), ctx = await browser.newContext({ viewport: small ? { width: phone ? width : 390, height: 780 } : { width, height: 900 }, deviceScaleFactor: small ? 2 : 1, isMobile: small, hasTouch: small, timezoneId: "America/Chicago", permissions: ["clipboard-read", "clipboard-write"] });
    const pg = await ctx.newPage(), page = { name, pg };
    let blob = null, chooser = null; const dialogs = [];
    pg.on("pageerror", e => errors.push(name + ": " + String(e.stack || e).split("\n").slice(0, 3).join(" ")));
    pg.on("console", m => { if (m.type() === "error" && !/Failed to load resource|BABEL|ERR_|favicon|DevTools|net::/.test(m.text())) errors.push(name + " console: " + m.text().slice(0, 300)); });
    pg.on("dialog", async d => { dialogs.push(d.message()); if (page.sayNo && d.type() === "confirm") return d.dismiss().catch(() => {}); await d.accept().catch(() => {}); });
    pg.on("filechooser", f => { chooser = f; });
    await ctx.exposeFunction("__fbSend", json => { pages.forEach(p => { if (p !== page) p.pg.evaluate(j => window.__fbApply && window.__fbApply(j), json).catch(() => {}); }); return pg.evaluate(() => window.__fbDump()).then(j => { db.json = j; }).catch(() => {}); });
    await ctx.exposeFunction("__blob", t => { blob = t; });
    await ctx.route(/gstatic\.com\/firebasejs\/.*app-compat/, r => r.fulfill({ contentType: "text/javascript", body: here("fakefb.js") }));
    await ctx.route(/gstatic\.com\/firebasejs\/.*(auth|database|functions)-compat/, r => r.fulfill({ contentType: "text/javascript", body: "" }));
    let first = true;
    await ctx.addInitScript({ content: `window.__user = ${JSON.stringify(user || null)}; (() => { const c = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { if (b && b.text) b.text().then(t => window.__blob(t)); return c(b); }; try { Object.defineProperty(navigator, "canShare", { value: () => false }); } catch (_) {} })();` });
    await ctx.addInitScript({ content: here("inpage.js") });
    const load = async () => { await ctx.route(base + "**", async r => { const u = new URL(r.request().url()); if (u.pathname === "/" && r.request().resourceType() === "document") { const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace("<head>", `<head><script>window.__db = ${JSON.stringify(db.json).replace(/</g, "\\u003c")};${first ? `Object.entries(${JSON.stringify(store)}).forEach(([k, v]) => localStorage.setItem(k, v));` : ""}</script>`); first = false; return r.fulfill({ contentType: "text/html", body: html }); } return r.continue(); }); };
    await load(); await pg.goto(base + (url.split("swimmeet.studio/")[1] || "")); pages.push(page);
    const wait = async (fn, what, ms = 9000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`${name}: ${what} didn't show.\n  Screen: ${(await pg.evaluate(() => window.__t.text()).catch(() => "?")).slice(0, 700)}\n  Buttons: ${(await pg.evaluate(() => window.__t.buttons().join(" | ")).catch(() => "?")).slice(0, 900)}`); await sleep(60); } };
    await wait(() => pg.evaluate(() => !!(window.firebase && document.querySelector("#root button"))), "the app", 40000);
    const at = id => pg.locator(`[data-t="${id}"]`);
    return Object.assign(page, {
      press: async (t, o = {}) => { if (fingers && small) { await page.tap(t, { x: [0.5, 0.2, 0.8][nTap++ % 3], ...o }); if (o.wait) await sleep(o.wait); (await pg.evaluate(() => window.__t.audit()).catch(() => [])).forEach(b => audit.add(name + ": " + b)); return; }
        const id = await wait(() => pg.evaluate(([a, b, c]) => window.__t.press(a, b, c), [t, o.nth || 0, o.within || null]), `"${t}"`, o.ms); await at(id).click({ timeout: 6000 }); await sleep(o.wait || 90); },
      // A finger on the glass, x and y as parts of the button (0.85 = near its right side): the browser itself makes the press and the click that follows it.
      tap: async (t, o = {}) => { const id = await wait(() => pg.evaluate(([a, b, c]) => window.__t.press(a, b, c), [t, o.nth || 0, o.within || null]), `"${t}"`, o.ms), l = at(id);
        await l.evaluate(e => { const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight - 200 && getComputedStyle(e.closest("[style*='position: fixed']") || e).position !== "fixed") e.scrollIntoView({ block: "center" }); }); const b = await l.boundingBox();
        for (let i = 0; i < (o.times || 1); i++) await (small ? pg.touchscreen.tap(b.x + b.width * (o.x == null ? 0.5 : o.x), b.y + b.height * (o.y == null ? 0.5 : o.y)) : pg.mouse.click(b.x + b.width * (o.x == null ? 0.5 : o.x), b.y + b.height * (o.y == null ? 0.5 : o.y))); await sleep(o.wait || 90); },
      box: async (t, o = {}) => { const id = await wait(() => pg.evaluate(([a, b, c]) => window.__t.press(a, b, c), [t, o.nth || 0, o.within || null]), `"${t}"`, o.ms); return at(id).boundingBox(); },
      type: async (f, v, o = {}) => { const id = await wait(() => pg.evaluate(([a, b]) => window.__t.field(a, b), [f, o.nth || 0]), `box "${f}"`), l = at(id);
        if (await l.evaluate(e => e.tagName) === "SELECT") { const val = await l.evaluate((e, v) => { const op = [...e.options].find(x => x.value === v || x.textContent.trim() === v || x.textContent.includes(v)); return op ? op.value : null; }, v); if (val == null) throw new Error(`${name}: no "${v}" in "${f}"`); await l.selectOption(val); }
        else { await l.fill(v); if (o.enter) await l.press("Enter"); if (!o.stay) await l.blur().catch(() => {}); } await sleep(60); },
      pick: async (t, fname, text) => { chooser = null; const id = await wait(() => pg.evaluate(a => window.__t.press(a, 0), t), `"${t}"`); await at(id).click(); const f = await wait(async () => chooser, "file box"); await f.setFiles({ name: fname, mimeType: "application/octet-stream", buffer: Buffer.from(text) }); await sleep(250); },
      see: (t, ms) => wait(() => pg.evaluate(([src, fl, s]) => { const x = window.__t.text(); return s ? x.includes(s) : new RegExp(src, fl).test(x); }, t instanceof RegExp ? [t.source, t.flags, null] : [null, null, t]), `"${t}"`, ms),
      text: () => pg.evaluate(() => window.__t.text()), buttons: () => pg.evaluate(() => window.__t.buttons()), fields: () => pg.evaluate(() => window.__t.fields()),
      db: async p => { const t = JSON.parse(await pg.evaluate(() => window.__fbDump())); return p.split("/").reduce((o, k) => o == null ? o : o[k], t); },
      saved: async () => { await sleep(200); return blob; }, dialogs: async () => dialogs, eval: f => pg.evaluate("(" + f + ")()"), denied: () => pg.evaluate(() => window.__fbErrors),
      touch: small ? (x, y) => pg.touchscreen.tap(x, y) : null,
      die: async () => { pages.splice(pages.indexOf(page), 1); await ctx.close(); },   // battery gone
      reload: async () => { await pg.reload(); await wait(() => pg.evaluate(() => !!(window.firebase && document.querySelector("#root button"))), "the app", 40000); return page; },
      close: async () => { pages.splice(pages.indexOf(page), 1); await ctx.close(); }, wide: () => pg.evaluate(() => window.__t.wide()),
      shot: async f => { await pg.evaluate(() => document.fonts && document.fonts.ready).catch(() => {}); await sleep(150); await pg.screenshot({ path: f + ".jpg", type: "jpeg", quality: 72, animations: "disabled" }); } });
  }
  return { open, errors, audit, db, sleep, last: async f => { for (const p of pages) if (f) await p.pg.screenshot({ path: f + "-" + p.name.replace(/ /g, "") + ".jpg", type: "jpeg", quality: 60 }).catch(() => {}); }, done: async () => { await browser.close(); srv.close(); } };
};
