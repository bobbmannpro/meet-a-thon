// Finds things the way a person does: by the words on them.
(() => {
  const vis = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden") return false; } return true; };
  const txt = e => ((e.getAttribute && e.getAttribute("aria-label")) || e.innerText || e.textContent || "").replace(/\s+/g, " ").trim();
  const full = e => (e.innerText || e.textContent || "").replace(/\s+/g, " ").trim();
  const PRESS = "button,a[href],[role=button],[role=tab],summary,label,option,input[type=checkbox]";
  const match = (e, want) => { const re = want.startsWith("/") ? new RegExp(want.slice(1, want.lastIndexOf("/")), "i") : null; return [txt(e), full(e)].some(t => re ? re.test(t) : t === want || t.toLowerCase() === want.toLowerCase()); };
  const loose = (e, want) => !want.startsWith("/") && [txt(e), full(e)].some(t => t.toLowerCase().includes(want.toLowerCase()));
  let tag = 0;
  const mark = e => { const id = "t" + ++tag; e.setAttribute("data-t", id); return id; };
  window.__t = {
    press(want, nth = 0, within) {
      const root = within ? [...document.querySelectorAll("*")].filter(e => vis(e) && full(e).includes(within)).pop() : document; if (!root) return null;
      let area = root; for (let up = 0; up < (within ? 7 : 1); up++) {
        const all = [...area.querySelectorAll(PRESS)].filter(e => !e.disabled && vis(e));
        let hit = all.filter(e => match(e, want)); if (!hit.length) hit = all.filter(e => loose(e, want));
        if (hit[nth]) return mark(hit[nth]); if (!within || !area.parentElement) break; area = area.parentElement; }
      return null;
    },
    field(want, nth = 0) {
      const all = [...document.querySelectorAll("input,select,textarea")].filter(e => vis(e) && e.type !== "file");
      const name = e => [e.getAttribute("aria-label"), e.placeholder, e.closest("label") && full(e.closest("label")), e.previousElementSibling && full(e.previousElementSibling), e.parentElement && e.parentElement.previousElementSibling && full(e.parentElement.previousElementSibling)].filter(Boolean);
      const re = want.startsWith("/") ? new RegExp(want.slice(1, want.lastIndexOf("/")), "i") : null, ok = s => re ? re.test(s) : s.toLowerCase().includes(want.toLowerCase());
      const hit = all.filter(e => name(e).some(ok)); return hit[nth] ? mark(hit[nth]) : null;
    },
    file(nth = 0) { const e = [...document.querySelectorAll("input[type=file]")][nth]; return e ? mark(e) : null; },
    text: () => full(document.getElementById("root") || document.body),
    buttons: () => [...document.querySelectorAll(PRESS)].filter(e => vis(e)).map(e => txt(e).slice(0, 60) + (e.disabled ? " (off)" : "")),
    fields: () => [...document.querySelectorAll("input,select,textarea")].filter(vis).map(e => (e.getAttribute("aria-label") || e.placeholder || e.type) + "=" + (e.value || "").slice(0, 30)),
    // Buttons a finger can't hit: something lies over them wherever the page is scrolled, or they're tiny.
    audit: () => {
      const bad = [], y = window.scrollY, seen = window.__aud = window.__aud || {};
      const hits = e => { const r = e.getBoundingClientRect(), pts = [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5]]; return pts.every(([a, b]) => { const h = document.elementFromPoint(r.left + r.width * a, r.top + r.height * b); return h && (e.contains(h) || h.contains(e) && !h.contains(document.getElementById("root")) && h.closest("button,a,label,[role=button]") === e || (h.closest("label") && h.closest("label").contains(e))); }); };
      const inView = e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; };
      const modal = [...document.querySelectorAll("div")].filter(e => { const s = getComputedStyle(e); return s.position === "fixed" && vis(e) && e.getBoundingClientRect().height > innerHeight * 0.9 && e.getBoundingClientRect().width > innerWidth * 0.9; }).pop();
      [...(modal || document).querySelectorAll("button,a[href],[role=button],input[type=checkbox],select")].filter(e => !e.disabled && vis(e)).forEach(e => {
        const r = e.getBoundingClientRect(), name = txt(e).slice(0, 40); if (!r.width || !r.height || seen[name]) return; seen[name] = 1;
        if ((r.height < 30 || r.width < 30) && e.tagName !== "INPUT" && !(e.tagName === "A")) bad.push("small " + Math.round(r.width) + "x" + Math.round(r.height) + ": " + name);
        if (inView(e) && hits(e)) return; e.scrollIntoView({ block: "center", inline: "center" }); if (inView(e) && !hits(e)) { const q = e.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); bad.push("covered: " + name + " by " + (h ? h.tagName + " " + full(h).slice(0, 40) : "nothing")); } });
      window.scrollTo(0, y); return bad;
    },
    // Anything sticking out past the side of the screen.
    wide: () => { const w = document.documentElement.clientWidth; const inScroll = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const o = getComputedStyle(x).overflowX; if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true; } return false; };
      return { page: document.documentElement.scrollWidth, screen: w, who: [...document.querySelectorAll("#root *")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 1.5 && vis(e) && !inScroll(e); }).slice(0, 5).map(e => e.tagName + ":" + full(e).slice(0, 50) + "@" + Math.round(e.getBoundingClientRect().right)) }; }
  };
})();
