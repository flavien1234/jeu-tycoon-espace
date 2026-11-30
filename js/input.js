'use strict';
// ============================================================
//  Commandes tactiles / souris / clavier
// ============================================================
(function () {
  const T = G.T, DX = G.DX, DY = G.DY;
  const I = (G.input = { tool: null, rot: 0, pending: null, selected: null, marked: new Set(), instant: false });
  const pointers = new Map();
  let gest = null;
  let backup = null;

  function tileAt(sx, sy) {
    const w = G.screenToWorld(sx, sy);
    return { x: Math.floor(w.x / T), y: Math.floor(w.y / T) };
  }
  function isBeltTool() { return I.tool && I.tool !== 'delete' && G.BUILDINGS[I.tool].kind === 'belt'; }
  function isBuildTool() { return I.tool && I.tool !== 'delete'; }

  G.setTool = function (tool) {
    I.tool = tool;
    I.pending = null;
    I.marked.clear();
    if (tool) I.selected = null;
    G.ui.refresh();
  };

  function snapshot() {
    return { pending: I.pending ? JSON.parse(JSON.stringify(I.pending)) : null, marked: new Set(I.marked) };
  }

  // ---------- tracé de tapis ----------
  function dirTo(a, b) {
    if (b.x > a.x) return 0; if (b.y > a.y) return 1; if (b.x < a.x) return 2; return 3;
  }
  function extendPath(path, t) {
    const last = path[path.length - 1];
    if (last.x === t.x && last.y === t.y) return;
    if (path.length >= 2) {
      const prev = path[path.length - 2];
      if (prev.x === t.x && prev.y === t.y) { path.pop(); fixDirs(path); return; }
    }
    let cx = last.x, cy = last.y, guard = 0;
    while ((cx !== t.x || cy !== t.y) && guard++ < 400) {
      const dx = t.x - cx, dy = t.y - cy;
      // garde la direction du dernier segment si possible
      const lastDir = path.length >= 2 ? dirTo(path[path.length - 2], path[path.length - 1]) : -1;
      let horiz = Math.abs(dx) >= Math.abs(dy);
      if (lastDir === 0 || lastDir === 2) { if (dx !== 0) horiz = true; }
      else if (lastDir === 1 || lastDir === 3) { if (dy !== 0) horiz = false; }
      if (horiz) cx += Math.sign(dx); else cy += Math.sign(dy);
      const idx = path.findIndex((p) => p.x === cx && p.y === cy);
      if (idx >= 0) path.length = idx + 1;
      else path.push({ x: cx, y: cy, rot: 0 });
    }
    fixDirs(path);
  }
  function fixDirs(path) {
    for (let i = 0; i < path.length - 1; i++) path[i].rot = dirTo(path[i], path[i + 1]);
    if (path.length >= 2) path[path.length - 1].rot = dirTo(path[path.length - 2], path[path.length - 1]);
    else path[0].rot = I.rot;
  }

  function buildingPending(tile) {
    const d = G.BUILDINGS[I.tool];
    return { type: I.tool, x: tile.x - Math.floor((d.w - 1) / 2), y: tile.y - Math.floor((d.h - 1) / 2), rot: I.rot };
  }
  function inPending(tile) {
    const p = I.pending;
    if (!p) return false;
    if (p.path) return p.path.some((q) => q.x === tile.x && q.y === tile.y);
    const d = G.BUILDINGS[p.type];
    return tile.x >= p.x && tile.y >= p.y && tile.x < p.x + d.w && tile.y < p.y + d.h;
  }

  // ---------- confirmation ----------
  G.pendingInfo = function () {
    const p = I.pending;
    if (!p) return null;
    if (p.path) {
      let n = 0, bad = 0, reason = '';
      for (const q of p.path) {
        const c = G.canPlace(p.type, q.x, q.y, q.rot);
        q.ok = c.ok; q.same = c.same;
        if (c.ok) n++; else if (!c.same) { bad++; reason = c.reason; }
      }
      const cost = {};
      for (const k in G.BUILDINGS[p.type].cost) cost[k] = G.BUILDINGS[p.type].cost[k] * n;
      return { count: n, bad, reason, cost, afford: G.canAfford(cost), ok: n > 0 };
    }
    const c = G.canPlace(p.type, p.x, p.y, p.rot);
    const cost = G.BUILDINGS[p.type].cost;
    return { count: c.ok ? 1 : 0, ok: c.ok, reason: c.reason, cost, afford: G.canAfford(cost), dust: c.dust };
  };

  G.confirmPending = function () {
    const p = I.pending;
    if (I.tool === 'delete') {
      let n = 0;
      for (const id of I.marked) { const e = G.S.ents.get(id); if (e && G.remove(e)) n++; }
      I.marked.clear();
      if (n) { G.audio && G.audio('remove'); G.toast(n + ' élément(s) démoli(s) – matériaux récupérés'); }
      G.ui.refresh();
      return;
    }
    if (!p) return;
    if (p.path) {
      let placed = 0, poor = false;
      for (const q of p.path) {
        const c = G.canPlace(p.type, q.x, q.y, q.rot);
        if (!c.ok) continue;
        if (!c.replace || c.replace.type !== p.type) {
          if (!G.canAfford(G.BUILDINGS[p.type].cost)) { poor = true; break; }
        }
        if (G.place(p.type, q.x, q.y, q.rot)) placed++;
      }
      if (poor) G.toast('Ressources insuffisantes : construction partielle', 'bad');
      if (placed) { G.audio && G.audio('place'); G.onBuilt && G.onBuilt(p.type); }
      // garde la direction pour la suite
      I.rot = p.path[p.path.length - 1].rot;
      I.pending = null;
    } else {
      const c = G.canPlace(p.type, p.x, p.y, p.rot);
      if (!c.ok) { G.toast(c.reason, 'bad'); return; }
      if (!G.canAfford(G.BUILDINGS[p.type].cost)) { G.toast('Ressources insuffisantes', 'bad'); return; }
      const e = G.place(p.type, p.x, p.y, p.rot, { recipe: I.copyRecipe });
      if (e) {
        G.audio && G.audio('place');
        G.onBuilt && G.onBuilt(p.type, e);
        I.pending = null;
        if (e.kind === 'assembler' && !e.recipe) { G.setTool(null); I.selected = e; G.ui.refresh(); G.toast('Choisissez une recette pour l\'assembleur'); return; }
      }
    }
    G.ui.refresh();
  };

  G.rotatePending = function () {
    const p = I.pending;
    if (p && p.path) {
      const last = p.path[p.path.length - 1];
      last.rot = (last.rot + 1) % 4;
      I.rot = last.rot;
    } else {
      I.rot = (I.rot + 1) % 4;
      if (p) p.rot = I.rot;
    }
    G.ui.refresh();
  };
  G.cancelPending = function () {
    if (I.pending || I.marked.size) { I.pending = null; I.marked.clear(); }
    else G.setTool(null);
    G.ui.refresh();
  };

  // ---------- gestes ----------
  function onTap(sx, sy) {
    const tile = tileAt(sx, sy);
    if (!I.tool) {
      const e = G.entAt(tile.x, tile.y);
      I.selected = e || null;
      G.ui.refresh();
      return;
    }
    if (I.tool === 'delete') {
      const e = G.entAt(tile.x, tile.y);
      if (e && e.kind !== 'base') { if (I.marked.has(e.id)) I.marked.delete(e.id); else I.marked.add(e.id); }
      G.ui.refresh();
      return;
    }
    if (I.pending && inPending(tile)) { G.confirmPending(); return; }
    if (isBeltTool()) I.pending = { type: I.tool, path: [{ x: tile.x, y: tile.y, rot: I.rot }] };
    else I.pending = buildingPending(tile);
    if (I.instant) { G.confirmPending(); return; }
    G.ui.refresh();
  }

  function singleMove(p) {
    const tile = tileAt(p.x, p.y);
    if (!I.tool) {
      G.cam.x -= (p.x - p.lx) / G.cam.z; G.cam.y -= (p.y - p.ly) / G.cam.z;
      G.clampCam();
      return;
    }
    if (I.tool === 'delete') {
      const e = G.entAt(tile.x, tile.y);
      if (e && e.kind !== 'base') I.marked.add(e.id);
      G.ui.refreshAction();
      return;
    }
    if (isBeltTool()) {
      if (!gest.path) {
        const st = tileAt(gest.sx, gest.sy);
        gest.path = [{ x: st.x, y: st.y, rot: I.rot }];
        I.pending = { type: I.tool, path: gest.path };
      }
      extendPath(gest.path, tile);
      G.ui.refreshAction();
      return;
    }
    I.pending = buildingPending(tile);
    G.ui.refreshAction();
  }

  function down(ev) {
    ev.preventDefault();
    G.audio && G.audio('init');
    try { ev.target.setPointerCapture(ev.pointerId); } catch (e) {}
    const p = { x: ev.clientX, y: ev.clientY, lx: ev.clientX, ly: ev.clientY, btn: ev.button };
    pointers.set(ev.pointerId, p);
    if (pointers.size === 1) {
      backup = snapshot();
      gest = { mode: ev.pointerType === 'mouse' && ev.button !== 0 ? 'pan' : 'single', sx: p.x, sy: p.y, t: performance.now(), moved: false };
    } else if (pointers.size === 2) {
      // annule le geste à un doigt
      if (gest && gest.mode === 'single' && backup) { I.pending = backup.pending; I.marked = backup.marked; G.ui.refreshAction(); }
      const [a, b] = Array.from(pointers.values());
      gest = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    }
  }
  function move(ev) {
    const p = pointers.get(ev.pointerId);
    if (!p) return;
    ev.preventDefault();
    p.lx = p.x; p.ly = p.y; p.x = ev.clientX; p.y = ev.clientY;
    if (!gest) return;
    if (gest.mode === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = Array.from(pointers.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const before = G.screenToWorld(cx, cy);
      G.cam.z *= d / (gest.d || d);
      G.clampCam();
      const after = G.screenToWorld(cx, cy);
      G.cam.x += before.x - after.x; G.cam.y += before.y - after.y;
      G.cam.x -= (cx - gest.cx) / G.cam.z; G.cam.y -= (cy - gest.cy) / G.cam.z;
      G.clampCam();
      gest.d = d; gest.cx = cx; gest.cy = cy;
      return;
    }
    if (gest.mode === 'pan') {
      G.cam.x -= (p.x - p.lx) / G.cam.z; G.cam.y -= (p.y - p.ly) / G.cam.z; G.clampCam();
      return;
    }
    if (gest.mode === 'single') {
      if (!gest.moved && Math.hypot(p.x - gest.sx, p.y - gest.sy) > 10) {
        gest.moved = true;
        // pour la démolition, inclure la case de départ
        if (I.tool === 'delete') { const st = tileAt(gest.sx, gest.sy); const e = G.entAt(st.x, st.y); if (e && e.kind !== 'base') I.marked.add(e.id); }
        p.lx = gest.sx; p.ly = gest.sy;
      }
      if (gest.moved) singleMove(p);
    }
  }
  function up(ev) {
    const p = pointers.get(ev.pointerId);
    if (!p) return;
    pointers.delete(ev.pointerId);
    if (!gest) return;
    if (gest.mode === 'single') {
      if (!gest.moved && performance.now() - gest.t < 600) onTap(p.x, p.y);
      else if (gest.moved && isBuildTool() && I.instant && I.pending) G.confirmPending();
      else G.ui.refresh();
      gest = null;
    } else if (pointers.size === 0) gest = null;
  }

  G.initInput = function (canvas) {
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const before = G.screenToWorld(ev.clientX, ev.clientY);
      G.cam.z *= Math.exp(-ev.deltaY * 0.0015);
      G.clampCam();
      const after = G.screenToWorld(ev.clientX, ev.clientY);
      G.cam.x += before.x - after.x; G.cam.y += before.y - after.y; G.clampCam();
    }, { passive: false });
    // bloque le zoom natif de Safari
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('gesturechange', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'r' || e.key === 'R') G.rotatePending();
      else if (e.key === 'Escape') G.cancelPending();
      else if (e.key === 'Enter') G.confirmPending();
      else if (e.key === ' ') { G.togglePause(); e.preventDefault(); }
    });
  };

  // ---------- dessin des aperçus ----------
  G.drawOverlay = function (c, t, v) {
    const S = G.S;
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    // zones d'alimentation
    const showPower = (I.tool && ['pole', 'drill', 'adv_drill', 'furnace', 'assembler', 'adv_assembler', 'solar', 'accumulator'].includes(I.tool)) || (I.selected && I.selected.kind === 'pole');
    if (showPower) {
      c.fillStyle = 'rgba(90,200,255,0.07)'; c.strokeStyle = 'rgba(90,200,255,0.35)'; c.lineWidth = 1.5;
      for (const e of S.ents.values()) {
        if (e.kind !== 'pole' && e.kind !== 'base') continue;
        const r = e.def.supply;
        c.fillRect((e.x - r) * T, (e.y - r) * T, (e.w + 2 * r) * T, (e.h + 2 * r) * T);
        c.strokeRect((e.x - r) * T, (e.y - r) * T, (e.w + 2 * r) * T, (e.h + 2 * r) * T);
      }
    }
    // sélection
    const s = I.selected;
    if (s && S.ents.has(s.id)) {
      c.strokeStyle = `rgba(120,220,255,${0.6 + 0.4 * pulse})`; c.lineWidth = 3;
      c.strokeRect(s.x * T - 3, s.y * T - 3, s.w * T + 6, s.h * T + 6);
      if (s.def.rot && s.kind !== 'belt') {
        c.fillStyle = 'rgba(232,162,60,0.25)';
        for (const [x, y] of G.outTiles(s)) c.fillRect(x * T, y * T, T, T);
      }
    } else if (s) I.selected = null;
    // démolition
    if (I.marked.size) {
      for (const id of I.marked) {
        const e = S.ents.get(id); if (!e) continue;
        c.fillStyle = `rgba(230,60,50,${0.3 + 0.15 * pulse})`; c.fillRect(e.x * T, e.y * T, e.w * T, e.h * T);
        c.strokeStyle = '#ff5a4a'; c.lineWidth = 2.5;
        c.beginPath(); c.moveTo(e.x * T + 6, e.y * T + 6); c.lineTo((e.x + e.w) * T - 6, (e.y + e.h) * T - 6);
        c.moveTo((e.x + e.w) * T - 6, e.y * T + 6); c.lineTo(e.x * T + 6, (e.y + e.h) * T - 6); c.stroke();
      }
    }
    // aperçu
    const p = I.pending;
    if (p) {
      if (p.path) {
        for (const q of p.path) {
          const ck = G.canPlace(p.type, q.x, q.y, q.rot);
          const prev = G.entAt(q.x, q.y);
          const extra = {};
          G.drawGhost(c, p.type, q.x, q.y, q.rot, ck.ok || ck.same, t, extra);
        }
      } else {
        const ck = G.canPlace(p.type, p.x, p.y, p.rot);
        const d = G.BUILDINGS[p.type];
        G.drawGhost(c, p.type, p.x, p.y, p.rot, ck.ok, t, d.kind === 'assembler' ? { recipe: I.copyRecipe } : null);
        if (d.rot && d.kind !== 'belt') {
          const tmp = { x: p.x, y: p.y, w: d.w, h: d.h, rot: p.rot };
          c.fillStyle = 'rgba(232,162,60,0.3)';
          for (const [x, y] of G.outTiles(tmp)) c.fillRect(x * T + 2, y * T + 2, T - 4, T - 4);
        }
        if (d.kind === 'pole') {
          c.strokeStyle = 'rgba(120,220,255,0.6)'; c.setLineDash([6, 6]); c.lineWidth = 2;
          c.beginPath(); c.arc(p.x * T + T / 2, p.y * T + T / 2, d.reach * T, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
          c.fillStyle = 'rgba(90,200,255,0.12)';
          c.fillRect((p.x - d.supply) * T, (p.y - d.supply) * T, (1 + 2 * d.supply) * T, (1 + 2 * d.supply) * T);
        }
      }
    }
    G.drawTutorialMarker && G.drawTutorialMarker(c, t);
  };
})();
