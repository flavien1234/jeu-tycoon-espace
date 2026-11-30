'use strict';
// ============================================================
//  Sauvegarde, sons, boucle principale
// ============================================================
(function () {
  const KEY = 'astrofab_save_v1', SKEY = 'astrofab_settings_v1';

  // ---------- encodage ----------
  function b64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(str) {
    const s = atob(str), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }

  G.save = function () {
    const S = G.S;
    if (!S) return;
    const ents = [];
    for (const e of S.ents.values()) {
      const o = { t: e.type, x: e.x, y: e.y, r: e.rot };
      switch (e.kind) {
        case 'belt': if (e.items.length) o.i = e.items.map((it) => [it.t, Math.round(it.p * 1000) / 1000]); break;
        case 'splitter': o.b = e.buf.map((b) => [b.t, b.d]); break;
        case 'junction': o.b = e.buf.map((b) => (b ? b.t : 0)); break;
        case 'drill': o.p = e.progress; o.o = e.out; break;
        case 'furnace': o.f = [e.inItem, e.inCount, e.outItem, e.outCount, e.crafting, e.progress]; break;
        case 'assembler': o.rc = e.recipe; o.in = e.inputs; o.oc = e.outCount; o.cr = e.crafting; o.p = e.progress; break;
        case 'accumulator': o.c = Math.round(e.charge); break;
        case 'pad': o.h = e.have; break;
      }
      ents.push(o);
    }
    const data = {
      v: 1, seed: S.seed, time: S.time,
      fog: b64(S.fog), amt: b64(new Uint8Array(S.world.amt.buffer)),
      inv: S.inv, delivered: S.delivered, produced: S.produced, techs: S.techs, discovered: S.discovered,
      craft: S.craft, objIndex: S.objIndex, tuto: S.tuto, tutoDone: S.tutoDone, ships: S.ships, maxWorking: S.maxWorking,
      cam: { x: G.cam.x, y: G.cam.y, z: G.cam.z }, ents,
    };
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      G.lastSave = Date.now();
    } catch (err) { console.warn('Sauvegarde impossible', err); }
  };

  G.load = function () {
    let data;
    try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
    if (!data || data.v !== 1) return false;
    try {
      const S = (G.S = G.newState(data.seed));
      G.lists = null;
      S.fog.set(unb64(data.fog));
      const amtBytes = unb64(data.amt);
      S.world.amt.set(new Uint16Array(amtBytes.buffer, 0, S.world.amt.length));
      for (let i = 0; i < S.fog.length; i++) if (S.fog[i] && S.world.ore[i]) S.discovered[S.world.ore[i]] = 1;
      Object.assign(S, {
        time: data.time, inv: data.inv || {}, delivered: data.delivered || {}, produced: data.produced || {}, techs: data.techs || {},
        craft: data.craft || [], objIndex: data.objIndex || 0, tuto: data.tuto || 0, tutoDone: !!data.tutoDone, ships: data.ships || 0, maxWorking: data.maxWorking || 0,
      });
      Object.assign(S.discovered, data.discovered || {});
      for (const o of data.ents) {
        const e = G.place(o.t, o.x, o.y, o.r, { free: true, force: true });
        if (!e) continue;
        switch (e.kind) {
          case 'belt': if (o.i) e.items = o.i.map((a) => ({ t: a[0], p: a[1] })); break;
          case 'splitter': if (o.b) e.buf = o.b.map((a) => ({ t: a[0], d: a[1], a: 1 })); break;
          case 'junction': if (o.b) e.buf = o.b.map((t) => (t ? { t, a: 1 } : null)); break;
          case 'drill': e.progress = o.p || 0; e.out = o.o || []; break;
          case 'furnace': if (o.f) [e.inItem, e.inCount, e.outItem, e.outCount, e.crafting, e.progress] = o.f; break;
          case 'assembler': e.recipe = o.rc || null; e.inputs = o.in || {}; e.outCount = o.oc || 0; e.crafting = !!o.cr; e.progress = o.p || 0; break;
          case 'accumulator': e.charge = o.c || 0; break;
          case 'pad': if (o.h) e.have = o.h; break;
        }
      }
      if (data.cam) Object.assign(G.cam, data.cam);
      G.rebuildPower();
      S.started = true;
      return true;
    } catch (err) {
      console.error('Chargement impossible', err);
      return false;
    }
  };

  G.saveSettings = function () {
    try { localStorage.setItem(SKEY, JSON.stringify({ instant: G.input.instant, muted: G.muted })); } catch (e) {}
  };
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(SKEY) || '{}');
      G.input.instant = !!s.instant; G.muted = !!s.muted;
    } catch (e) {}
  }

  // ---------- sons ----------
  let actx = null;
  G.audio = function (kind) {
    if (kind === 'init') {
      if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
      if (actx && actx.state === 'suspended') actx.resume();
      return;
    }
    if (G.muted || !actx) return;
    const now = actx.currentTime;
    const tone = (f0, f1, dur, type, vol, delay) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, now + (delay || 0));
      o.frequency.exponentialRampToValueAtTime(f1, now + (delay || 0) + dur);
      g.gain.setValueAtTime(0.0001, now + (delay || 0));
      g.gain.exponentialRampToValueAtTime(vol || 0.08, now + (delay || 0) + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (delay || 0) + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(now + (delay || 0)); o.stop(now + (delay || 0) + dur + 0.02);
    };
    if (kind === 'place') tone(520, 260, 0.12, 'triangle', 0.09);
    else if (kind === 'remove') tone(220, 110, 0.15, 'sawtooth', 0.05);
    else if (kind === 'goal') { tone(523, 523, 0.12, 'sine', 0.07); tone(659, 659, 0.12, 'sine', 0.07, 0.1); tone(784, 784, 0.2, 'sine', 0.07, 0.2); }
    else if (kind === 'tech') { tone(392, 784, 0.3, 'sine', 0.08); }
    else if (kind === 'launch') { tone(80, 40, 3, 'sawtooth', 0.06); }
  };

  // ---------- partie ----------
  G.newGame = function () {
    try { localStorage.removeItem(KEY); } catch (e) {}
    G.resetChunks();
    G.initNewGame((Math.random() * 1e9) | 0);
    G.cam.x = G.W / 2 * G.T; G.cam.y = G.H / 2 * G.T; G.cam.z = 0.8;
    G.input.selected = null; G.input.pending = null; G.setTool(null);
    G.refreshTutorial(true);
    G.ui.refresh();
  };

  G.speed = 1; G.lastSpeed = 1;
  G.togglePause = function () {
    G.speed = G.speed === 0 ? (G.lastSpeed || 1) : 0;
    G.ui.refreshSpeed();
  };

  // ---------- boucle ----------
  let last = 0, acc = 0, saveT = 0;
  const STEP = 1 / G.SIM_HZ;
  function frame(now) {
    const real = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    acc += real * G.speed;
    let n = 0;
    while (acc >= STEP && n < 40) { G.step(STEP); acc -= STEP; n++; }
    if (n >= 40) acc = 0;
    G.render(now);
    G.ui.tick(real);
    G.progressTick(real);
    saveT += real;
    if (saveT > 20) { saveT = 0; G.save(); }
    requestAnimationFrame(frame);
  }

  window.addEventListener('load', () => {
    const canvas = document.getElementById('cv');
    G.initRender(canvas);
    G.initInput(canvas);
    loadSettings();
    if (!G.load()) {
      G.initNewGame((Math.random() * 1e9) | 0);
      G.cam.z = Math.min(1, Math.max(0.6, Math.min(window.innerWidth, window.innerHeight) / 1000));
    }
    G.ui.init();
    G.refreshTutorial(true);
    window.addEventListener('resize', () => G.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
    window.addEventListener('pagehide', () => G.save());
    document.getElementById('loading').remove();
    requestAnimationFrame(frame);
  });
})();
