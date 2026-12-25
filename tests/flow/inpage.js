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
    // Anything sticking out past the side of the screen.
    wide: () => { const w = document.documentElement.clientWidth; const inScroll = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const o = getComputedStyle(x).overflowX; if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true; } return false; };
      return { page: document.documentElement.scrollWidth, screen: w, who: [...document.querySelectorAll("#root *")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 1.5 && vis(e) && !inScroll(e); }).slice(0, 5).map(e => e.tagName + ":" + full(e).slice(0, 50) + "@" + Math.round(e.getBoundingClientRect().right)) }; }
  };
})();
