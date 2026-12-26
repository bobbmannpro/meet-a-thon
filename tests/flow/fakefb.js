// A stand-in for Firebase, for the flow tests only: the same database calls, kept in memory
// and shared between the test's phones. It behaves like the real one where that matters:
// no undefined values, no empty lists, lists with gaps come back as objects, and lane phones
// and coaches can write only where the database rules let them.
(() => {
  const now = () => Date.now();
  const user = window.__user ? { updateProfile: () => Promise.resolve(), sendEmailVerification: () => Promise.resolve(), reload: () => Promise.resolve(), getIdToken: () => Promise.resolve("t"), ...window.__user } : null;   // who is signed in on this page
  let tree = JSON.parse(window.__db || "{}");
  const subs = [];                                            // { path, fn }
  const parts = p => String(p || "").split("/").filter(Boolean);
  const get = p => parts(p).reduce((o, k) => (o == null || typeof o !== "object" ? undefined : o[k]), tree);
  const clean = v => {
    if (v == null) return undefined;
    if (typeof v !== "object") return v;
    if (v[".sv"] === "timestamp") return now();
    const o = {}; Object.keys(v).forEach(k => { const x = clean(v[k]); if (x !== undefined) o[k] = x; });
    return Object.keys(o).length ? o : undefined;
  };
  const check = (v, where) => {
    if (v === undefined) throw new Error("set failed: value contains undefined in property '" + where + "'");
    if (typeof v === "number" && !isFinite(v)) throw new Error("set failed: value contains " + v + " in '" + where + "'");
    if (typeof v === "function") throw new Error("set failed: value contains a function in '" + where + "'");
    if (v && typeof v === "object") Object.keys(v).forEach(k => {
      if (k !== ".sv" && /[.#$/[\]]/.test(k)) throw new Error("set failed: bad key '" + k + "' in '" + where + "'");
      check(v[k], where + "." + k); });
  };
  const out = v => {                                          // as a snapshot gives it: lists become arrays
    if (v == null) return null;
    if (typeof v !== "object") return v;
    const ks = Object.keys(v), nums = ks.every(k => /^(0|[1-9]\d*)$/.test(k)), max = nums ? Math.max(...ks.map(Number)) : 0;
    if (nums && max < 2 * ks.length) { const a = []; for (let i = 0; i <= max; i++) a.push(v[i] === undefined ? null : out(v[i])); for (let i = 0; i <= max; i++) if (v[i] === undefined) delete a[i]; return a; }
    const o = {}; ks.forEach(k => { o[k] = out(v[k]); }); return o;
  };
  const put = (p, v) => {
    const ks = parts(p); if (!ks.length) { tree = v || {}; return; }
    const walk = (o, i) => {
      const n = { ...(o && typeof o === "object" ? o : {}) };
      if (i === ks.length - 1) { if (v === undefined) delete n[ks[i]]; else n[ks[i]] = v; }
      else { const x = walk(n[ks[i]], i + 1); if (x === undefined) delete n[ks[i]]; else n[ks[i]] = x; }
      return Object.keys(n).length ? n : undefined;
    };
    tree = walk(tree, 0) || {};
  };
  const snap = (p, v) => ({ key: parts(p).pop() || null, val: () => out(v), exists: () => v !== undefined, child: c => snap(p + "/" + c, parts(c).reduce((o, k) => (o == null ? undefined : o[k]), v)),
    forEach: f => { Object.keys(v || {}).some(k => f(snap(p + "/" + k, v[k])) === true); }, numChildren: () => Object.keys(v || {}).length });
  const tell = changed => subs.slice().forEach(s => {
    if (!subs.includes(s)) return;
    if (!changed.some(c => (c + "/").startsWith(s.path + "/") || (s.path + "/").startsWith(c + "/"))) return;
    const v = get(s.path), j = JSON.stringify(v); if (j === s.last) return; s.last = j; s.fn(snap(s.path, v));
  });
  // The rules that matter to these tests (firebase-rules-in-app-meets.txt and the swimLive block).
  const denied = (p, writes) => {
    const k = parts(p), uid = user && user.uid;
    if (k[0] === ".info") return false;
    if (!uid && k[0] !== "swimInvites") return true;
    if (k[0] === "users" || k[0] === "swimCoaches") return k[1] !== uid;
    if (k[0] === "swimLive") {
      const host = get("swimLive/" + k[1] + "/hostUid"); if (host === undefined || host === uid) return false;
      return !(["results", "timers", "clock"].includes(k[2]) && k.length >= 4);
    }
    if (k[0] === "swimMeetPub") { const h = get("swimMeetPub/" + k[1] + "/hostUid"); return h !== undefined && h !== uid; }
    if (k[0] === "swimInvites") {
      const inv = get("swimInvites/" + k[1]); if (!inv) return !uid || !writes.some(([q, v]) => (q.endsWith(k[1] + "/hostUid") && v === uid) || (v && v.hostUid === uid)); if (inv.hostUid === uid) return false;
      if (k[2] === "submission") return inv.status !== "open";
      if (k[2] === "openedAt") return !!inv.openedAt;
      if (k[2] === "reply") return false;
      if (k[2] === "changes") return k.length !== 4 || !!(inv.changes || {})[k[3]];
      return true;
    }
    return false;
  };
  window.__fbErrors = [];
  const apply = (writes, remote) => { writes.forEach(([p, v]) => put(p, v === null ? undefined : v)); tell(writes.map(w => parts(w[0]).join("/"))); if (!remote && window.__fbSend) window.__fbSend(JSON.stringify(writes.map(([p, v]) => [p, v === undefined ? null : v]))); };
  window.__fbApply = json => { if (off) inbox.push(JSON.parse(json)); else apply(JSON.parse(json), true); };
  window.__fbDump = () => JSON.stringify(tree);
  // No signal, the way Firebase does it: this page's own writes show at once and wait in line, nothing
  // from the others comes in, and no write is answered until the signal is back.
  let off = false; const line = [], inbox = [], waits = [], last = {};
  window.__fbOffline = on => {
    if (on === off) return; off = on;
    if (on) { put(".info/connected", false); tell([".info/connected"]); return; }
    inbox.splice(0).forEach(w => apply(w, true));
    line.splice(0).forEach(([w, done]) => write(w).then(done, done)); waits.splice(0).forEach(f => f());
    put(".info/connected", true); tell([".info/connected"]);
  };
  window.__fbGone = () => { const w = Object.keys(last).map(p => [p, null]); if (w.length && window.__fbSend) window.__fbSend(JSON.stringify(w)); };   // the server gives up on this page: its onDisconnect removes
  const write = writes => {
    writes.forEach(([p, v]) => { if (v !== null) check(v, p); });
    if (off) { writes.forEach(([p, v]) => put(p, v === null ? undefined : clean(v))); tell(writes.map(w => parts(w[0]).join("/"))); return new Promise(done => line.push([writes, done])); }
    const no = writes.find(([p]) => denied(p, writes));
    if (no) { window.__fbErrors.push("PERMISSION_DENIED " + no[0]); return Promise.reject(Object.assign(new Error("PERMISSION_DENIED: Permission denied"), { code: "PERMISSION_DENIED" })); }
    apply(writes.map(([p, v]) => [p, v === null ? undefined : clean(v)]));
    return new Promise(r => setTimeout(r, 5));
  };
  let n = 0;
  const pushId = () => "-" + now().toString(36) + (n++).toString(36).padStart(3, "0") + Math.random().toString(36).slice(2, 8);
  const ref = path => {
    const p = parts(path).join("/");
    const r = {
      key: parts(p).pop() || null, toString: () => p, child: c => ref(p + "/" + c), get parent() { return ref(parts(p).slice(0, -1).join("/")); },
      set: v => { if (v === undefined) throw new Error("set failed: value is undefined at " + p); return write([[p, v]]); },
      update: v => { Object.keys(v).forEach(k => { if (v[k] === undefined) throw new Error("update failed: undefined in " + p + "." + k); }); return write(Object.keys(v).map(k => [p + "/" + k, v[k]])); },
      remove: () => write([[p, null]]),
      push: v => { const c = ref(p + "/" + pushId()), done = v === undefined ? Promise.resolve() : c.set(v); c.then = (a, b) => done.then(() => a && a(ref(c.toString())), b); c.catch = f => done.catch(f); return c; },
      transaction: f => { const v = f(out(get(p))); if (v === undefined) return Promise.resolve({ committed: false, snapshot: snap(p, get(p)) }); return write([[p, v]]).then(() => ({ committed: true, snapshot: snap(p, get(p)) })); },
      once: (_, ok) => new Promise(res => { if (p.startsWith("swimLive")) { const left = +localStorage.getItem("test-no-answer") || 0; if (left) { localStorage.setItem("test-no-answer", String(left - 1)); return; } }   // no signal: no answer
        const go = () => { const s = snap(p, get(p)); if (ok) ok(s); res(s); }; if (off) { waits.push(go); return; }
        setTimeout(() => { go(); }, p.startsWith("hostAccess") ? 300 : 5); }),
      on: (_, fn) => { const s = { path: p, fn, last: null }; subs.push(s); setTimeout(() => { if (!subs.includes(s)) return; const v = get(p); s.last = JSON.stringify(v); fn(snap(p, v)); }, p.startsWith("hostAccess") ? 300 : 3); return fn; },
      off: (_, fn) => { for (let i = subs.length - 1; i >= 0; i--) if (subs[i].path === p && (!fn || subs[i].fn === fn)) subs.splice(i, 1); },
      onDisconnect: () => ({ set: () => Promise.resolve(), remove: () => { last[p] = 1; return Promise.resolve(); }, update: () => Promise.resolve(), cancel: () => { delete last[p]; return Promise.resolve(); } }),
      orderByChild: () => r, orderByKey: () => r, limitToLast: () => r, limitToFirst: () => r, equalTo: () => r, startAt: () => r, endAt: () => r
    };
    return r;
  };
  // The plan check answers a moment after everything else, as it can on a phone.
  put(".info", { connected: true, serverTimeOffset: 0 });
  const heard = [];
  const auth = { currentUser: user, onAuthStateChanged: f => { heard.push(f); setTimeout(() => f(auth.currentUser), 5); return () => {}; },
    signOut: () => { auth.currentUser = null; heard.forEach(f => f(null)); return Promise.resolve(); }, signInAnonymously: () => Promise.resolve({ user }),
    signInWithEmailAndPassword: () => Promise.reject({ code: "auth/no" }), createUserWithEmailAndPassword: () => Promise.reject({ code: "auth/no" }), sendPasswordResetEmail: () => Promise.resolve(), getRedirectResult: () => Promise.resolve({}), setPersistence: () => Promise.resolve() };
  const a = () => auth, P = function () { this.setCustomParameters = this.addScope = () => {}; }; a.GoogleAuthProvider = P; a.OAuthProvider = P; a.EmailAuthProvider = P; a.Auth = { Persistence: {} };
  const d = () => ({ ref, goOnline() {}, goOffline() {} }); d.ServerValue = { TIMESTAMP: { ".sv": "timestamp" }, increment: x => x };
  window.firebase = { initializeApp: () => ({}), apps: [], auth: a, database: d, functions: () => ({ httpsCallable: () => () => Promise.resolve({ data: {} }) }) };
})();
