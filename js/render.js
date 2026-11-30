'use strict';
// ============================================================
//  Rendu : terrain (cache par blocs), bâtiments, objets, effets
// ============================================================
(function () {
  const T = G.T, W = G.W, H = G.H, DX = G.DX, DY = G.DY;
  const CH = 16, CT = 24; // blocs de 16 cases, 24 px par case dans le cache
  const PI = Math.PI;

  G.cam = { x: (W / 2) * T, y: (H / 2) * T, z: 1 };
  G.particles = [];
  G.shake = 0;

  let canvas, ctx, dpr = 1;
  G.initRender = function (c) {
    canvas = c; ctx = c.getContext('2d');
    G.resize();
  };
  G.resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    G.vw = window.innerWidth; G.vh = window.innerHeight;
    canvas.width = Math.round(G.vw * dpr); canvas.height = Math.round(G.vh * dpr);
    canvas.style.width = G.vw + 'px'; canvas.style.height = G.vh + 'px';
  };
  G.screenToWorld = (sx, sy) => ({ x: (sx - G.vw / 2) / G.cam.z + G.cam.x, y: (sy - G.vh / 2) / G.cam.z + G.cam.y });
  G.worldToScreen = (wx, wy) => ({ x: (wx - G.cam.x) * G.cam.z + G.vw / 2, y: (wy - G.cam.y) * G.cam.z + G.vh / 2 });
  G.clampCam = function () {
    const c = G.cam;
    c.z = Math.max(0.22, Math.min(2.2, c.z));
    c.x = Math.max(0, Math.min(W * T, c.x));
    c.y = Math.max(0, Math.min(H * T, c.y));
  };

  // ---------- utilitaires ----------
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  G.rr = rr;
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // ============================================================
  //  Icônes d'objets
  // ============================================================
  function gearPath(c, r, teeth, inner) {
    c.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a0 = (i / (teeth * 2)) * PI * 2, a1 = ((i + 1) / (teeth * 2)) * PI * 2;
      const rad = i % 2 ? r * 0.78 : r;
      c.lineTo(Math.cos(a0) * rad, Math.sin(a0) * rad);
      c.lineTo(Math.cos(a1) * rad, Math.sin(a1) * rad);
    }
    c.closePath();
    if (inner) { c.moveTo(r * inner, 0); c.arc(0, 0, r * inner, 0, PI * 2, true); }
  }
  G.gearPath = gearPath;

  function drawItem(c, id, s) {
    // dessine l'objet centré en (0,0), taille ~s
    const it = G.ITEMS[id], col = it.color;
    const h = s / 2;
    c.lineJoin = 'round';
    if (id.endsWith('_ore') || id === 'stone') {
      c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = s * 0.06;
      c.beginPath();
      const pts = [[-0.8, -0.2], [-0.35, -0.75], [0.35, -0.7], [0.85, -0.1], [0.55, 0.65], [-0.2, 0.8], [-0.75, 0.45]];
      pts.forEach((p, i) => (i ? c.lineTo : c.moveTo).call(c, p[0] * h * 0.9, p[1] * h * 0.9));
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.beginPath(); c.arc(-h * 0.25, -h * 0.25, h * 0.18, 0, PI * 2); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.beginPath(); c.arc(h * 0.3, h * 0.25, h * 0.2, 0, PI * 2); c.fill();
      return;
    }
    if (id === 'iron_plate' || id === 'copper_plate' || id === 'titanium_plate') {
      c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = s * 0.06;
      rr(c, -h * 0.85, -h * 0.6, h * 1.7, h * 1.2, h * 0.15); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.35)';
      rr(c, -h * 0.7, -h * 0.48, h * 1.4, h * 0.3, h * 0.1); c.fill();
      return;
    }
    if (id === 'silicon') {
      c.fillStyle = '#3b4560'; c.strokeStyle = '#9fb3d9'; c.lineWidth = s * 0.05;
      c.beginPath(); c.arc(0, 0, h * 0.85, 0, PI * 2); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(160,190,240,0.45)'; c.lineWidth = s * 0.03;
      for (let k = -2; k <= 2; k++) {
        c.beginPath(); c.moveTo(k * h * 0.3, -h * 0.7); c.lineTo(k * h * 0.3, h * 0.7); c.stroke();
        c.beginPath(); c.moveTo(-h * 0.7, k * h * 0.3); c.lineTo(h * 0.7, k * h * 0.3); c.stroke();
      }
      return;
    }
    if (id === 'lithium') {
      c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = s * 0.06;
      c.beginPath(); c.moveTo(-h * 0.85, h * 0.4); c.lineTo(-h * 0.5, -h * 0.4); c.lineTo(h * 0.5, -h * 0.4); c.lineTo(h * 0.85, h * 0.4); c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(-h * 0.4, -h * 0.3, h * 0.8, h * 0.14);
      return;
    }
    if (id === 'gear') {
      c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = s * 0.05;
      gearPath(c, h * 0.9, 8, 0.3); c.fill('evenodd'); c.stroke();
      return;
    }
    if (id === 'cable') {
      c.strokeStyle = '#7a4a22'; c.lineWidth = s * 0.2;
      c.beginPath(); c.arc(0, 0, h * 0.55, 0, PI * 2); c.stroke();
      c.strokeStyle = col; c.lineWidth = s * 0.12;
      c.beginPath(); c.arc(0, 0, h * 0.55, 0, PI * 2); c.stroke();
      c.strokeStyle = '#ffd0a0'; c.lineWidth = s * 0.04;
      c.beginPath(); c.arc(0, 0, h * 0.55, -2.5, -1.2); c.stroke();
      return;
    }
    if (id === 'circuit') {
      c.fillStyle = '#2f7d43'; c.strokeStyle = '#123d1e'; c.lineWidth = s * 0.05;
      rr(c, -h * 0.85, -h * 0.85, h * 1.7, h * 1.7, h * 0.15); c.fill(); c.stroke();
      c.strokeStyle = '#f0c75a'; c.lineWidth = s * 0.06;
      c.beginPath(); c.moveTo(-h * 0.6, -h * 0.4); c.lineTo(0, -h * 0.4); c.lineTo(h * 0.4, 0); c.lineTo(h * 0.6, 0);
      c.moveTo(-h * 0.6, h * 0.4); c.lineTo(h * 0.1, h * 0.4); c.stroke();
      c.fillStyle = '#1a1a1a'; c.fillRect(-h * 0.3, -h * 0.15, h * 0.5, h * 0.4);
      return;
    }
    if (id === 'battery') {
      c.fillStyle = '#2b3138'; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = s * 0.05;
      rr(c, -h * 0.45, -h * 0.75, h * 0.9, h * 1.6, h * 0.15); c.fill(); c.stroke();
      c.fillStyle = '#c0c8d0'; c.fillRect(-h * 0.18, -h * 0.92, h * 0.36, h * 0.2);
      c.fillStyle = col; c.fillRect(-h * 0.45, -h * 0.05, h * 0.9, h * 0.8);
      c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(-h * 0.35, -h * 0.65, h * 0.15, h * 1.3);
      return;
    }
    if (id === 'processor') {
      c.fillStyle = '#c0c6cc';
      for (let k = -2; k <= 2; k++) {
        c.fillRect(k * h * 0.3 - h * 0.05, -h * 0.95, h * 0.1, h * 1.9);
        c.fillRect(-h * 0.95, k * h * 0.3 - h * 0.05, h * 1.9, h * 0.1);
      }
      c.fillStyle = '#1e2230'; c.strokeStyle = '#000'; c.lineWidth = s * 0.04;
      rr(c, -h * 0.7, -h * 0.7, h * 1.4, h * 1.4, h * 0.1); c.fill(); c.stroke();
      c.fillStyle = col; rr(c, -h * 0.35, -h * 0.35, h * 0.7, h * 0.7, h * 0.08); c.fill();
      return;
    }
    if (id === 'hull') {
      c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = s * 0.06;
      c.beginPath(); c.moveTo(-h * 0.85, -h * 0.5); c.quadraticCurveTo(0, -h * 0.95, h * 0.85, -h * 0.5);
      c.lineTo(h * 0.85, h * 0.6); c.quadraticCurveTo(0, h * 0.2, -h * 0.85, h * 0.6); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#5a6470';
      for (const [a, b] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.35], [0.6, 0.35], [0, -0.45]]) { c.beginPath(); c.arc(a * h, b * h, h * 0.08, 0, PI * 2); c.fill(); }
      return;
    }
    if (id === 'thruster') {
      c.fillStyle = '#7d8794'; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = s * 0.05;
      rr(c, -h * 0.4, -h * 0.9, h * 0.8, h * 0.6, h * 0.1); c.fill(); c.stroke();
      c.fillStyle = '#4a525c';
      c.beginPath(); c.moveTo(-h * 0.3, -h * 0.3); c.lineTo(h * 0.3, -h * 0.3); c.lineTo(h * 0.75, h * 0.55); c.lineTo(-h * 0.75, h * 0.55); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = col; c.beginPath(); c.ellipse(0, h * 0.62, h * 0.6, h * 0.25, 0, 0, PI * 2); c.fill();
      return;
    }
    if (id === 'navmod') {
      c.fillStyle = '#3a3550'; c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = s * 0.05;
      rr(c, -h * 0.8, -h * 0.55, h * 1.6, h * 1.25, h * 0.15); c.fill(); c.stroke();
      c.fillStyle = col; rr(c, -h * 0.55, -h * 0.35, h * 1.1, h * 0.6, h * 0.08); c.fill();
      c.strokeStyle = '#e8dcff'; c.lineWidth = s * 0.05;
      c.beginPath(); c.moveTo(-h * 0.4, 0); c.lineTo(-h * 0.1, -h * 0.2); c.lineTo(h * 0.15, h * 0.05); c.lineTo(h * 0.4, -h * 0.15); c.stroke();
      c.strokeStyle = '#9aa'; c.beginPath(); c.moveTo(h * 0.5, -h * 0.55); c.lineTo(h * 0.7, -h * 0.95); c.stroke();
      return;
    }
    c.fillStyle = col; c.beginPath(); c.arc(0, 0, h * 0.7, 0, PI * 2); c.fill();
  }

  const iconCache = {}, iconURL = {};
  G.itemSprite = function (id) {
    let c = iconCache[id];
    if (!c) {
      c = mk(48, 48);
      const x = c.getContext('2d');
      x.translate(24, 24);
      drawItem(x, id, 44);
      iconCache[id] = c;
    }
    return c;
  };
  G.itemIcon = function (id) {
    if (!iconURL[id]) iconURL[id] = G.itemSprite(id).toDataURL();
    return iconURL[id];
  };

  // ============================================================
  //  Terrain par blocs
  // ============================================================
  const chunks = new Map();
  const dirty = new Set();
  G.markChunkDirty = function (x, y) {
    const cx = (x / CH) | 0, cy = (y / CH) | 0;
    dirty.add(cx + ',' + cy);
    const lx = x % CH, ly = y % CH;
    if (lx === 0 && cx > 0) dirty.add((cx - 1) + ',' + cy);
    if (lx === CH - 1) dirty.add((cx + 1) + ',' + cy);
    if (ly === 0 && cy > 0) dirty.add(cx + ',' + (cy - 1));
    if (ly === CH - 1) dirty.add(cx + ',' + (cy + 1));
  };
  G.resetChunks = function () { chunks.clear(); dirty.clear(); };

  const ORE_COL = [null, ['#8fa1b6', '#5a6a7d'], ['#d9844a', '#8a4a22'], ['#c9b994', '#7d6f52'], ['#d6a6ea', '#7d4f94'], ['#7fe0d6', '#2f8a83']];

  function renderChunk(cx, cy, canv) {
    const S = G.S, wd = S.world, ter = wd.terrain, ore = wd.ore, amt = wd.amt, sh = wd.shade, fog = S.fog;
    const c = canv || mk(CH * CT, CH * CT);
    const x = c.getContext('2d');
    const x0 = cx * CH, y0 = cy * CH;
    const tAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= W || ty >= H) ? 1 : ter[ty * W + tx];
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
      const tx = x0 + i, ty = y0 + j;
      if (tx >= W || ty >= H) continue;
      const k = ty * W + tx, t = ter[k], s = sh[k] / 255;
      const px = i * CT, py = j * CT;
      if (t === 0 || t === 3) {
        const l = 15 + s * 8;
        x.fillStyle = t === 3 ? `hsl(28,14%,${l + 9}%)` : `hsl(${8 + s * 14},12%,${l}%)`;
        x.fillRect(px, py, CT, CT);
        const hh = G.hash2(tx, ty, 5);
        if (hh < 0.35) {
          x.fillStyle = t === 3 ? 'rgba(255,240,220,0.06)' : 'rgba(255,255,255,0.045)';
          x.fillRect(px + hh * 60 % CT, py + (hh * 997) % CT, 2, 2);
        }
        if (t === 3 && hh > 0.6) {
          x.strokeStyle = 'rgba(255,235,210,0.06)'; x.lineWidth = 1;
          x.beginPath(); x.moveTo(px + 2, py + CT * hh); x.quadraticCurveTo(px + CT / 2, py + CT * (hh - 0.3), px + CT - 2, py + CT * hh); x.stroke();
        }
      } else if (t === 1) {
        x.fillStyle = `hsl(270,6%,${27 + s * 8}%)`;
        x.fillRect(px, py, CT, CT);
        x.fillStyle = 'rgba(255,255,255,0.08)';
        if (tAt(tx, ty - 1) !== 1) x.fillRect(px, py, CT, 3);
        if (tAt(tx - 1, ty) !== 1) x.fillRect(px, py, 3, CT);
        x.fillStyle = 'rgba(0,0,0,0.3)';
        if (tAt(tx, ty + 1) !== 1) x.fillRect(px, py + CT - 4, CT, 4);
        if (tAt(tx + 1, ty) !== 1) x.fillRect(px + CT - 3, py, 3, CT);
        const hh = G.hash2(tx, ty, 11);
        x.fillStyle = 'rgba(0,0,0,0.15)';
        x.beginPath(); x.arc(px + 6 + hh * 12, py + 6 + (hh * 31 % 1) * 12, 3 + hh * 3, 0, PI * 2); x.fill();
      } else if (t === 2) {
        x.fillStyle = '#0b0a0f'; x.fillRect(px, py, CT, CT);
        x.fillStyle = 'rgba(120,100,130,0.25)';
        if (tAt(tx, ty - 1) !== 2) x.fillRect(px, py, CT, 2);
        if (tAt(tx - 1, ty) !== 2) x.fillRect(px, py, 2, CT);
        if (tAt(tx, ty + 1) !== 2) x.fillRect(px, py + CT - 2, CT, 2);
        if (tAt(tx + 1, ty) !== 2) x.fillRect(px + CT - 2, py, 2, CT);
      }
    }
    // cratères décoratifs (y compris ceux des blocs voisins qui débordent)
    for (let ny = cy - 1; ny <= cy + 1; ny++) for (let nx = cx - 1; nx <= cx + 1; nx++)
    for (let k = 0; k < 4; k++) {
      const h1 = G.hash2(nx, ny, 30 + k), h2 = G.hash2(nx, ny, 60 + k), h3 = G.hash2(nx, ny, 90 + k);
      if (h3 > 0.65) continue;
      const lx = (nx - cx) * CH * CT + h1 * CH * CT, ly = (ny - cy) * CH * CT + h2 * CH * CT, r = (0.6 + h3 * 2.2) * CT;
      if (lx + r < 0 || ly + r < 0 || lx - r > CH * CT || ly - r > CH * CT) continue;
      const ttx = x0 + Math.floor(lx / CT), tty = y0 + Math.floor(ly / CT);
      if (tAt(ttx, tty) !== 0) continue;
      x.fillStyle = 'rgba(0,0,0,0.16)';
      x.beginPath(); x.ellipse(lx, ly, r, r * 0.9, 0, 0, PI * 2); x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.06)'; x.lineWidth = 2;
      x.beginPath(); x.ellipse(lx, ly, r, r * 0.9, 0, PI * 0.15, PI * 1.05); x.stroke();
      x.strokeStyle = 'rgba(0,0,0,0.18)';
      x.beginPath(); x.ellipse(lx, ly, r, r * 0.9, 0, PI * 1.15, PI * 2.05); x.stroke();
    }
    // minerais
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
      const tx = x0 + i, ty = y0 + j;
      if (tx >= W || ty >= H) continue;
      const k = ty * W + tx, o = ore[k], a = amt[k];
      if (!o || a <= 0) continue;
      const px = i * CT, py = j * CT;
      const n = 2 + Math.min(5, Math.floor(a / 45));
      const col = ORE_COL[o];
      x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(px + 1, py + 1, CT - 2, CT - 2);
      for (let q = 0; q < n; q++) {
        const hx = G.hash2(tx * 7 + q, ty, 21), hy = G.hash2(tx, ty * 7 + q, 22);
        const sx = px + 3 + hx * (CT - 6), sy = py + 3 + hy * (CT - 6), r = 2 + G.hash2(tx + q, ty + q, 23) * 2.6;
        x.fillStyle = col[1]; x.beginPath(); x.arc(sx + 0.8, sy + 0.8, r, 0, PI * 2); x.fill();
        x.fillStyle = col[0]; x.beginPath(); x.arc(sx, sy, r, 0, PI * 2); x.fill();
      }
    }
    // brouillard
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
      const tx = x0 + i, ty = y0 + j;
      if (tx >= W || ty >= H) continue;
      const k = ty * W + tx;
      const px = i * CT, py = j * CT;
      if (!fog[k]) {
        x.fillStyle = 'rgba(6,6,11,0.93)'; x.fillRect(px, py, CT, CT);
        const hh = G.hash2(tx, ty, 77);
        if (hh < 0.04) { x.fillStyle = 'rgba(200,210,255,0.25)'; x.fillRect(px + hh * 500 % CT, py + hh * 2000 % CT, 1.5, 1.5); }
      } else {
        let edge = 0;
        if (ty > 0 && !fog[k - W]) edge++;
        if (ty < H - 1 && !fog[k + W]) edge++;
        if (tx > 0 && !fog[k - 1]) edge++;
        if (tx < W - 1 && !fog[k + 1]) edge++;
        if (edge) { x.fillStyle = `rgba(6,6,11,${0.25 + edge * 0.12})`; x.fillRect(px, py, CT, CT); }
      }
    }
    return c;
  }

  function drawTerrain(c, x0, y0, x1, y1) {
    const cx0 = Math.max(0, Math.floor(x0 / CH)), cy0 = Math.max(0, Math.floor(y0 / CH));
    const cx1 = Math.min(Math.ceil(W / CH) - 1, Math.floor(x1 / CH)), cy1 = Math.min(Math.ceil(H / CH) - 1, Math.floor(y1 / CH));
    let budget = 6;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const key = cx + ',' + cy;
      let ch = chunks.get(key);
      if (!ch) { ch = renderChunk(cx, cy); chunks.set(key, ch); dirty.delete(key); }
      else if (dirty.has(key) && budget > 0) { budget--; ch.getContext('2d').clearRect(0, 0, ch.width, ch.height); renderChunk(cx, cy, ch); dirty.delete(key); }
      c.drawImage(ch, cx * CH * T, cy * CH * T, CH * T + 0.5, CH * T + 0.5);
    }
  }

  // ============================================================
  //  Tapis
  // ============================================================
  // position le long d'un tapis (coordonnées monde) et angle de déplacement
  G.beltPos = function (b, p) {
    const cx = b.x * T + T / 2, cy = b.y * T + T / 2;
    let lx, ly, ang;
    const rel = b.curve >= 0 ? (b.curve - b.rot + 4) % 4 : 0;
    if (rel === 1 || rel === 3) {
      const C = rel === 1 ? [T / 2, -T / 2] : [T / 2, T / 2];
      const a = rel === 1 ? PI - p * PI / 2 : PI + p * PI / 2;
      lx = C[0] + Math.cos(a) * T / 2; ly = C[1] + Math.sin(a) * T / 2;
      ang = rel === 1 ? a - PI / 2 + PI : a + PI / 2;
      ang = rel === 1 ? Math.atan2(-Math.cos(a), Math.sin(a)) : Math.atan2(Math.cos(a), -Math.sin(a));
    } else {
      lx = (p - 0.5) * T; ly = 0; ang = 0;
    }
    const r = b.rot * PI / 2, co = Math.cos(r), si = Math.sin(r);
    return { x: cx + lx * co - ly * si, y: cy + lx * si + ly * co, a: ang + r };
  };

  function drawBeltBase(c, b, t, ghost) {
    const px = b.x * T, py = b.y * T;
    const fast = b.type === 'fast_belt';
    c.fillStyle = '#25272d';
    c.fillRect(px + 1, py + 1, T - 2, T - 2);
    const rail = b.jam ? '#d2642c' : fast ? '#3f73ad' : '#545a64';
    const rel = b.curve >= 0 ? (b.curve - b.rot + 4) % 4 : 0;
    c.save();
    c.translate(px + T / 2, py + T / 2);
    c.rotate(b.rot * PI / 2);
    c.strokeStyle = rail; c.lineWidth = 3;
    if (rel === 1 || rel === 3) {
      const cy = rel === 1 ? -T / 2 : T / 2;
      const a0 = rel === 1 ? PI / 2 : PI, a1 = rel === 1 ? PI : 1.5 * PI;
      c.beginPath(); c.arc(T / 2, cy, T - 4, a0, a1); c.stroke();
      c.beginPath(); c.arc(T / 2, cy, 4, a0, a1); c.stroke();
    } else {
      c.beginPath(); c.moveTo(-T / 2, -T / 2 + 3.5); c.lineTo(T / 2, -T / 2 + 3.5); c.moveTo(-T / 2, T / 2 - 3.5); c.lineTo(T / 2, T / 2 - 3.5); c.stroke();
    }
    c.restore();
    // chevrons animés
    const off = b.jam ? 0 : (t * b.def.speed * (ghost ? 0 : 1)) % 0.5;
    c.fillStyle = fast ? 'rgba(120,180,240,0.55)' : 'rgba(210,170,80,0.42)';
    for (let k = 0; k < 2; k++) {
      const p = (k * 0.5 + off + 0.25) % 1;
      const q = G.beltPos(b, p);
      c.save(); c.translate(q.x, q.y); c.rotate(q.a);
      c.beginPath(); c.moveTo(4, 0); c.lineTo(-3, -7); c.lineTo(-6, -7); c.lineTo(1, 0); c.lineTo(-6, 7); c.lineTo(-3, 7); c.closePath(); c.fill();
      c.restore();
    }
  }

  function drawBeltItems(c, b) {
    const its = b.items;
    for (let i = 0; i < its.length; i++) {
      const q = G.beltPos(b, its[i].p);
      c.drawImage(G.itemSprite(its[i].t), q.x - 8, q.y - 8, 16, 16);
    }
  }

  // ============================================================
  //  Bâtiments
  // ============================================================
  function outArrow(c, e, col) {
    const s = e.w * T;
    c.save();
    c.translate(e.x * T + s / 2, e.y * T + s / 2);
    c.rotate(e.rot * PI / 2);
    c.fillStyle = col || '#e8a23c';
    c.beginPath(); c.moveTo(s / 2 - 1, 0); c.lineTo(s / 2 - 9, -7); c.lineTo(s / 2 - 9, 7); c.closePath(); c.fill();
    c.restore();
  }

  function plate(c, x, y, w, h, fill, stroke) {
    rr(c, x + 2, y + 2, w - 4, h - 4, 5);
    c.fillStyle = fill; c.fill();
    c.lineWidth = 2; c.strokeStyle = stroke || '#1b1d22'; c.stroke();
  }

  function drawDrill(c, e, t) {
    const x = e.x * T, y = e.y * T, s = T * 2, adv = e.type === 'adv_drill';
    plate(c, x, y, s, s, adv ? '#33494a' : '#3d424b');
    // coins hachurés
    c.fillStyle = adv ? '#43c0b0' : '#e0a83c';
    for (const [cx, cy, sx, sy] of [[x + 4, y + 4, 1, 1], [x + s - 4, y + 4, -1, 1], [x + 4, y + s - 4, 1, -1], [x + s - 4, y + s - 4, -1, -1]]) {
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 12 * sx, cy); c.lineTo(cx, cy + 12 * sy); c.closePath(); c.fill();
    }
    c.fillStyle = '#23262c';
    c.beginPath(); c.arc(x + s / 2, y + s / 2, 21, 0, PI * 2); c.fill();
    c.strokeStyle = '#59606b'; c.lineWidth = 2; c.stroke();
    c.save(); c.translate(x + s / 2, y + s / 2); c.rotate(e.anim || 0);
    c.fillStyle = '#c3cad3';
    for (let k = 0; k < 3; k++) {
      c.rotate(PI * 2 / 3);
      c.beginPath(); c.moveTo(0, -4); c.quadraticCurveTo(14, -8, 18, 0); c.lineTo(4, 4); c.closePath(); c.fill();
    }
    c.fillStyle = adv ? '#43c0b0' : '#e0a83c';
    c.beginPath(); c.arc(0, 0, 5, 0, PI * 2); c.fill();
    c.restore();
    outArrow(c, e, adv ? '#43c0b0' : '#e8a23c');
  }

  function drawFurnace(c, e, t) {
    const x = e.x * T, y = e.y * T, s = T * 2;
    plate(c, x, y, s, s, '#4b4542');
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1;
    for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(x + 4, y + k * 16); c.lineTo(x + s - 4, y + k * 16); c.stroke(); }
    const heat = e.status === 'working' || e.status === 'low_power' ? 1 : 0;
    e.glow = (e.glow || 0) + ((heat ? 1 : 0) - (e.glow || 0)) * 0.05;
    const g = e.glow;
    c.fillStyle = '#1c1512';
    c.beginPath(); c.arc(x + s / 2, y + s / 2 + 2, 16, 0, PI * 2); c.fill();
    if (g > 0.02) {
      const fl = 0.85 + 0.15 * Math.sin(t * 13 + e.id);
      const gr = c.createRadialGradient(x + s / 2, y + s / 2 + 2, 2, x + s / 2, y + s / 2 + 2, 16);
      gr.addColorStop(0, `rgba(255,230,140,${g * fl})`);
      gr.addColorStop(0.5, `rgba(255,120,30,${g * 0.9 * fl})`);
      gr.addColorStop(1, 'rgba(120,30,0,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(x + s / 2, y + s / 2 + 2, 16, 0, PI * 2); c.fill();
    }
    c.strokeStyle = '#6a625d'; c.lineWidth = 3;
    c.beginPath(); c.arc(x + s / 2, y + s / 2 + 2, 16, 0, PI * 2); c.stroke();
    c.fillStyle = '#2b2725'; c.fillRect(x + 8, y + 7, 10, 10);
    c.fillStyle = '#151312'; c.fillRect(x + 10, y + 9, 6, 6);
    if (e.inItem && e.inCount > 0) c.drawImage(G.itemSprite(e.inItem), x + s - 20, y + 6, 14, 14);
    outArrow(c, e);
  }

  function drawAssembler(c, e, t) {
    const x = e.x * T, y = e.y * T, s = T * 3, adv = e.type === 'adv_assembler';
    plate(c, x, y, s, s, adv ? '#3a3c4e' : '#38465a');
    c.fillStyle = adv ? '#2b2c3a' : '#2a3443';
    rr(c, x + 10, y + 10, s - 20, s - 20, 6); c.fill();
    c.strokeStyle = adv ? '#d6a94e' : '#5d7aa0'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#7d8aa0';
    for (const [bx, by] of [[x + 6, y + 6], [x + s - 6, y + 6], [x + 6, y + s - 6], [x + s - 6, y + s - 6]]) { c.beginPath(); c.arc(bx, by, 2.5, 0, PI * 2); c.fill(); }
    if (e.recipe) {
      const out = Object.keys(G.RECIPES[e.recipe].out)[0];
      c.globalAlpha = 0.9;
      c.drawImage(G.itemSprite(out), x + s / 2 - 16, y + s / 2 - 16, 32, 32);
      c.globalAlpha = 1;
    }
    // bras articulé
    const a = e.anim || 0;
    const bx = x + 18, by = y + 18;
    const a1 = 0.6 + Math.sin(a) * 0.7, a2 = Math.cos(a * 1.3) * 1.1;
    const ex = bx + Math.cos(a1) * 30, ey = by + Math.sin(a1) * 30;
    const fx = ex + Math.cos(a1 + a2) * 22, fy = ey + Math.sin(a1 + a2) * 22;
    c.strokeStyle = adv ? '#e4c272' : '#d9a441'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.lineTo(fx, fy); c.stroke();
    c.lineCap = 'butt';
    c.fillStyle = '#20242c';
    c.beginPath(); c.arc(bx, by, 6, 0, PI * 2); c.fill();
    c.beginPath(); c.arc(ex, ey, 3.5, 0, PI * 2); c.fill();
    if (e.progress > 0 && e.crafting) {
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x + 14, y + s - 16, s - 28, 5);
      c.fillStyle = adv ? '#e4c272' : '#64c2f0'; c.fillRect(x + 14, y + s - 16, (s - 28) * Math.min(1, e.progress), 5);
    }
    outArrow(c, e, adv ? '#e4c272' : '#64c2f0');
  }

  function drawSolar(c, e, t) {
    const x = e.x * T, y = e.y * T, s = T * 2;
    plate(c, x, y, s, s, '#2c313a');
    const light = G.daylight();
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const cx = x + 5 + i * 28, cy = y + 5 + j * 28;
      const gr = c.createLinearGradient(cx, cy, cx + 26, cy + 26);
      gr.addColorStop(0, '#2d5c94'); gr.addColorStop(1, '#16304f');
      c.fillStyle = gr; c.fillRect(cx, cy, 26, 26);
      c.strokeStyle = 'rgba(150,190,240,0.25)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(cx + 13, cy); c.lineTo(cx + 13, cy + 26); c.moveTo(cx, cy + 13); c.lineTo(cx + 26, cy + 13); c.stroke();
    }
    c.fillStyle = `rgba(255,255,255,${0.05 + light * 0.12})`;
    c.beginPath(); c.moveTo(x + 6, y + 30); c.lineTo(x + 30, y + 6); c.lineTo(x + 40, y + 6); c.lineTo(x + 6, y + 40); c.closePath(); c.fill();
    if (e.eff < 1) { c.fillStyle = 'rgba(170,140,110,0.35)'; c.fillRect(x + 5, y + 5, s - 10, s - 10); }
  }

  function drawAccumulator(c, e, t) {
    const x = e.x * T, y = e.y * T, s = T * 2;
    plate(c, x, y, s, s, '#353b42');
    const f = e.charge / e.def.cap;
    for (const cx of [x + 18, x + s - 18]) {
      c.fillStyle = '#4c5661'; c.beginPath(); c.arc(cx, y + 22, 12, 0, PI * 2); c.fill();
      c.strokeStyle = '#2a2f35'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#69a76f'; c.beginPath(); c.arc(cx, y + 22, 5, 0, PI * 2); c.fill();
    }
    c.fillStyle = '#1e2227'; c.fillRect(x + 8, y + s - 18, s - 16, 9);
    c.fillStyle = f > 0.2 ? '#6ad27a' : '#d2a43c'; c.fillRect(x + 9, y + s - 17, (s - 18) * f, 7);
  }

  function drawPole(c, e, t) {
    const x = e.x * T + T / 2, y = e.y * T + T / 2;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + 2, y + 3, 9, 0, PI * 2); c.fill();
    c.fillStyle = '#3c424c'; c.fillRect(x - 6, y - 6, 12, 12);
    c.strokeStyle = '#8a93a2'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x - 11, y - 3); c.lineTo(x + 11, y - 3); c.stroke();
    c.fillStyle = e.net && e.net.sat > 0.5 ? '#79e3ff' : '#ff6a5a';
    c.beginPath(); c.arc(x, y - 3, 3, 0, PI * 2); c.fill();
  }

  function drawSplitter(c, e, t) {
    const x = e.x * T, y = e.y * T;
    plate(c, x, y, T, T, '#3d424b');
    c.strokeStyle = '#e0a83c'; c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(x + 8, y + 16); c.lineTo(x + 24, y + 16);
    c.moveTo(x + 16, y + 8); c.lineTo(x + 16, y + 24);
    c.stroke();
    c.fillStyle = '#e0a83c';
    for (let d = 0; d < 4; d++) {
      c.save(); c.translate(x + 16, y + 16); c.rotate(d * PI / 2);
      c.beginPath(); c.moveTo(13, 0); c.lineTo(8, -4); c.lineTo(8, 4); c.closePath(); c.fill(); c.restore();
    }
    if (e.buf && e.buf.length) c.drawImage(G.itemSprite(e.buf[0].t), x + 9, y + 9, 14, 14);
  }
  function drawJunction(c, e, t) {
    const x = e.x * T, y = e.y * T;
    plate(c, x, y, T, T, '#3d424b');
    c.fillStyle = '#25272d';
    c.fillRect(x + 4, y + 11, T - 8, 10); c.fillRect(x + 11, y + 4, 10, T - 8);
    c.strokeStyle = '#7ab0e0'; c.lineWidth = 1.5;
    c.strokeRect(x + 4, y + 11, T - 8, 10); c.strokeRect(x + 11, y + 4, 10, T - 8);
    if (e.buf) for (let d = 0; d < 4; d++) {
      const b = e.buf[d]; if (!b) continue;
      const f = Math.min(1, b.a / 0.12) - 0.5;
      c.drawImage(G.itemSprite(b.t), x + 16 + DX[d] * f * 18 - 6, y + 16 + DY[d] * f * 18 - 6, 12, 12);
    }
  }

  function drawBase(c, e, t) {
    const x = e.x * T, y = e.y * T, s = T * 3, cx = x + s / 2, cy = y + s / 2;
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.arc(cx + 4, cy + 5, s / 2, 0, PI * 2); c.fill();
    c.beginPath();
    for (let k = 0; k < 8; k++) { const a = k * PI / 4 + PI / 8; c.lineTo(cx + Math.cos(a) * (s / 2 - 1), cy + Math.sin(a) * (s / 2 - 1)); }
    c.closePath(); c.fillStyle = '#495266'; c.fill(); c.strokeStyle = '#1d2027'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#e0a83c'; c.lineWidth = 3; c.setLineDash([6, 6]);
    c.beginPath(); c.arc(cx, cy, s / 2 - 9, 0, PI * 2); c.stroke(); c.setLineDash([]);
    const gr = c.createRadialGradient(cx - 8, cy - 8, 3, cx, cy, 26);
    gr.addColorStop(0, '#b9c7dc'); gr.addColorStop(1, '#5b6a82');
    c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, 26, 0, PI * 2); c.fill();
    c.strokeStyle = '#2a3140'; c.lineWidth = 2; c.stroke();
    // antenne
    c.save(); c.translate(cx, cy); c.rotate(t * 0.6);
    c.strokeStyle = '#e9eef5'; c.lineWidth = 3;
    c.beginPath(); c.arc(0, -8, 9, PI * 0.15, PI * 0.85); c.stroke();
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -6); c.stroke();
    c.restore();
    if (e.flash > 0) { c.strokeStyle = `rgba(120,230,255,${e.flash * 2})`; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 30, 0, PI * 2); c.stroke(); }
  }

  function drawShip(c, cx, cy, sc, have, alpha) {
    c.save(); c.translate(cx, cy); c.scale(sc, sc);
    const req = G.SHIP_REQ;
    const fh = have ? have.hull / req.hull : 1, ft = have ? have.thruster / req.thruster : 1, fn = have ? have.navmod / req.navmod : 1;
    // silhouette
    c.beginPath();
    c.moveTo(0, -62); c.quadraticCurveTo(16, -40, 18, -5); c.lineTo(46, 30); c.lineTo(46, 44); c.lineTo(18, 36); c.lineTo(14, 52);
    c.lineTo(-14, 52); c.lineTo(-18, 36); c.lineTo(-46, 44); c.lineTo(-46, 30); c.lineTo(-18, -5); c.quadraticCurveTo(-16, -40, 0, -62); c.closePath();
    c.setLineDash([5, 4]); c.strokeStyle = 'rgba(140,220,255,0.6)'; c.lineWidth = 2; c.stroke(); c.setLineDash([]);
    c.save(); c.clip();
    c.fillStyle = `rgba(205,214,226,${alpha})`;
    c.fillRect(-50, 56 - 120 * fh, 100, 120 * fh);
    c.restore();
    if (fh > 0) { c.strokeStyle = `rgba(60,70,85,${alpha * fh})`; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -55); c.lineTo(0, 48); c.stroke(); }
    // propulseurs
    const nt = Math.round(ft * 4);
    const tx = [-30, -10, 10, 30];
    for (let k = 0; k < nt; k++) { c.fillStyle = '#5c6570'; c.fillRect(tx[k] - 5, 44, 10, 12); c.fillStyle = '#f08a3c'; c.fillRect(tx[k] - 4, 54, 8, 3); }
    // cockpit
    if (fn > 0) {
      c.fillStyle = `rgba(176,124,240,${0.3 + 0.7 * fn})`;
      c.beginPath(); c.ellipse(0, -30, 7, 14 * Math.max(0.3, fn), 0, 0, PI * 2); c.fill();
    }
    c.restore();
  }

  function drawPad(c, e, t) {
    const x = e.x * T, y = e.y * T, s = T * 5, cx = x + s / 2, cy = y + s / 2;
    plate(c, x, y, s, s, '#3c3e44');
    c.save(); rr(c, x + 6, y + 6, s - 12, s - 12, 4); c.clip();
    for (let k = -10; k < 20; k++) {
      c.fillStyle = k % 2 ? '#d9a33a' : '#26272b';
      c.beginPath(); c.moveTo(x + k * 12, y); c.lineTo(x + k * 12 + 12, y); c.lineTo(x + k * 12 + 12 - s, y + s); c.lineTo(x + k * 12 - s, y + s); c.closePath(); c.fill();
    }
    c.restore();
    c.fillStyle = '#44474e'; c.fillRect(x + 14, y + 14, s - 28, s - 28);
    c.strokeStyle = '#5e626b'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 56, 0, PI * 2); c.stroke();
    if (e.launchT >= 0) {
      const lt = e.launchT;
      const rise = lt < 2.5 ? 0 : Math.pow(lt - 2.5, 2) * 40;
      const sc = 1 + Math.max(0, lt - 2.5) * 0.25;
      // fumée/flamme
      const fl = Math.min(1, lt / 1.5);
      const gr = c.createRadialGradient(cx, cy + 50 - rise * 0.2, 4, cx, cy + 50 - rise * 0.2, 70 * fl);
      gr.addColorStop(0, `rgba(255,240,180,${0.9 * fl})`); gr.addColorStop(0.4, `rgba(255,140,40,${0.6 * fl})`); gr.addColorStop(1, 'rgba(255,80,0,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(cx, cy + 50 - rise * 0.2, 70 * fl, 0, PI * 2); c.fill();
      c.fillStyle = `rgba(0,0,0,${0.35 / sc})`; c.beginPath(); c.ellipse(cx + rise * 0.3, cy + rise * 0.1, 40 / sc, 50 / sc, 0, 0, PI * 2); c.fill();
      drawShip(c, cx, cy - rise, sc * 0.85, null, 1);
    } else {
      drawShip(c, cx, cy, 0.85, e.have, 1);
    }
  }

  const DRAW = { drill: drawDrill, furnace: drawFurnace, assembler: drawAssembler, solar: drawSolar, accumulator: drawAccumulator, pole: drawPole, splitter: drawSplitter, junction: drawJunction, base: drawBase, pad: drawPad };

  G.drawEntity = function (c, e, t, ghost) {
    if (e.kind === 'belt') { drawBeltBase(c, e, t, ghost); return; }
    const f = DRAW[e.kind];
    if (f) f(c, e, t);
  };

  // icônes de bâtiments pour la barre d'outils
  const bIcon = {};
  G.buildingIcon = function (type) {
    if (bIcon[type]) return bIcon[type];
    const d = G.BUILDINGS[type];
    const c = mk(96, 96), x = c.getContext('2d');
    const s = d.w * T;
    const sc = 80 / Math.max(s, 40);
    x.translate(48, 48); x.scale(sc, sc); x.translate(-s / 2, -s / 2);
    const e = { type, kind: d.kind, def: d, x: 0, y: 0, w: d.w, h: d.h, rot: 0, anim: 0.4, items: [], curve: -1, charge: d.cap ? d.cap * 0.7 : 0, have: { hull: 20, thruster: 6, navmod: 3 }, launchT: -1, eff: 1 };
    if (d.kind === 'assembler') e.recipe = 'gear';
    if (d.kind === 'belt') {
      x.translate(-T * 0.5, 0);
      for (let k = 0; k < 2; k++) { e.x = k; drawBeltBase(x, e, 0, true); }
      e.items = [{ t: 'iron_plate', p: 0.5 }]; e.x = 1; drawBeltItems(x, e);
    } else G.drawEntity(x, e, 0.5, true);
    bIcon[type] = c.toDataURL();
    return bIcon[type];
  };

  // ============================================================
  //  Particules & lumières
  // ============================================================
  G.addParticle = function (type, tx, ty) {
    if (G.particles.length > 250) return;
    G.particles.push({ type, x: tx * T + (Math.random() - 0.5) * 10, y: ty * T + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 8, vy: type === 'smoke' ? -14 - Math.random() * 6 : (Math.random() - 0.5) * 8, life: 0, max: type === 'smoke' ? 2.2 : 0.9 });
  };
  function drawParticles(c, dt) {
    const ps = G.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life >= p.max) { ps.splice(i, 1); continue; }
      const f = p.life / p.max;
      if (p.type === 'smoke') { c.fillStyle = `rgba(160,160,170,${0.35 * (1 - f)})`; c.beginPath(); c.arc(p.x, p.y, 4 + f * 10, 0, PI * 2); c.fill(); }
      else { c.fillStyle = `rgba(190,160,120,${0.5 * (1 - f)})`; c.beginPath(); c.arc(p.x, p.y, 2 + f * 3, 0, PI * 2); c.fill(); }
    }
  }

  const lightSpr = {};
  function lightSprite(col) {
    if (lightSpr[col]) return lightSpr[col];
    const c = mk(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    lightSpr[col] = c; return c;
  }
  function light(c, x, y, r, col, a) {
    c.globalAlpha = a;
    c.drawImage(lightSprite(col), x - r, y - r, r * 2, r * 2);
  }

  // ============================================================
  //  Icônes d'état
  // ============================================================
  function statusIcon(c, e, t, s) {
    const st = e.status;
    let bg = null, sym = null;
    if (st === 'no_power') { bg = '#c0392b'; sym = 'bolt'; if (Math.floor(t * 2.5) % 2) return; }
    else if (st === 'low_power') { bg = '#b7791f'; sym = 'bolt'; }
    else if (st === 'output_full') { bg = '#c46a1c'; sym = 'full'; }
    else if (st === 'no_input' && e.kind !== 'pad') { bg = '#4a5262'; sym = 'in'; }
    else if (st === 'depleted' || st === 'no_ore') { bg = '#6b2f2f'; sym = 'x'; }
    else if (st === 'no_recipe') { bg = '#4a5262'; sym = '?'; }
    else if (st === 'ready') { bg = '#2e9e5b'; sym = 'ok'; }
    if (!bg) return;
    const cx = e.x * T + e.w * T / 2, cy = e.y * T + Math.min(e.h * T / 2, 20);
    c.save(); c.translate(cx, cy); c.scale(s / 20, s / 20);
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.arc(1, 2, 11, 0, PI * 2); c.fill();
    c.fillStyle = bg; c.beginPath(); c.arc(0, 0, 11, 0, PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.lineCap = 'round';
    if (sym === 'bolt') { c.beginPath(); c.moveTo(2, -8); c.lineTo(-4, 1); c.lineTo(0, 1); c.lineTo(-2, 8); c.lineTo(4, -1); c.lineTo(0, -1); c.closePath(); c.fillStyle = '#ffe14a'; c.fill(); }
    else if (sym === 'full') { c.beginPath(); c.moveTo(-6, 0); c.lineTo(3, 0); c.moveTo(0, -4); c.lineTo(4, 0); c.lineTo(0, 4); c.moveTo(6, -6); c.lineTo(6, 6); c.stroke(); }
    else if (sym === 'in') {
      if (e.missing || (e.kind === 'furnace' && !e.inItem)) {
        if (e.missing) { c.globalAlpha = 0.9; c.drawImage(G.itemSprite(e.missing), -8, -8, 16, 16); c.globalAlpha = 1; }
        else { c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('…', 0, -1); }
      } else { c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('…', 0, -1); }
    }
    else if (sym === 'x') { c.beginPath(); c.moveTo(-5, -5); c.lineTo(5, 5); c.moveTo(5, -5); c.lineTo(-5, 5); c.stroke(); }
    else if (sym === '?') { c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 0, 1); }
    else if (sym === 'ok') { c.beginPath(); c.moveTo(-5, 0); c.lineTo(-1, 4); c.lineTo(6, -4); c.stroke(); }
    c.restore();
  }

  // ============================================================
  //  Image principale
  // ============================================================
  let lastT = 0;
  G.render = function (now) {
    const S = G.S, cam = G.cam;
    const t = now / 1000;
    const dt = Math.min(0.05, t - lastT || 0.016); lastT = t;
    const vt = S.time; // temps de jeu (animations liées à la simulation)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#07070b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    let shx = 0, shy = 0;
    if (G.shake > 0) { G.shake -= dt * 0.4; shx = (Math.random() - 0.5) * 8 * G.shake; shy = (Math.random() - 0.5) * 8 * G.shake; }
    const z = cam.z * dpr;
    ctx.setTransform(z, 0, 0, z, G.vw * dpr / 2 - cam.x * z + shx, G.vh * dpr / 2 - cam.y * z + shy);
    const tl = G.screenToWorld(0, 0), br = G.screenToWorld(G.vw, G.vh);
    const x0 = Math.floor(tl.x / T) - 1, y0 = Math.floor(tl.y / T) - 1, x1 = Math.ceil(br.x / T) + 1, y1 = Math.ceil(br.y / T) + 1;
    drawTerrain(ctx, x0, y0, x1, y1);

    // grille légère en mode construction
    if (G.input && G.input.tool && cam.z > 0.5) {
      ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1 / cam.z;
      ctx.beginPath();
      for (let x = Math.max(0, x0); x <= Math.min(W, x1); x++) { ctx.moveTo(x * T, Math.max(0, y0) * T); ctx.lineTo(x * T, Math.min(H, y1) * T); }
      for (let y = Math.max(0, y0); y <= Math.min(H, y1); y++) { ctx.moveTo(Math.max(0, x0) * T, y * T); ctx.lineTo(Math.min(W, x1) * T, y * T); }
      ctx.stroke();
    }

    const vis = [];
    for (const e of S.ents.values()) {
      if (e.x + e.w < x0 || e.y + e.h < y0 || e.x > x1 || e.y > y1) continue;
      vis.push(e);
    }
    // ombres
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (const e of vis) if (e.kind !== 'belt' && e.kind !== 'pole' && e.kind !== 'base') ctx.fillRect(e.x * T + 4, e.y * T + 5, e.w * T - 2, e.h * T - 2);
    for (const e of vis) if (e.kind === 'belt') drawBeltBase(ctx, e, vt);
    for (const e of vis) if (e.kind === 'belt') drawBeltItems(ctx, e);
    for (const e of vis) if (e.kind !== 'belt' && e.kind !== 'pole') G.drawEntity(ctx, e, vt);
    // câbles électriques
    if (G.wires) {
      ctx.strokeStyle = 'rgba(150,170,190,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const [a, b] of G.wires) {
        const ax = a.x * T + a.w * T / 2, ay = a.y * T + (a.kind === 'pole' ? T / 2 - 3 : a.h * T / 2);
        const bx = b.x * T + b.w * T / 2, by = b.y * T + (b.kind === 'pole' ? T / 2 - 3 : b.h * T / 2);
        if (Math.max(ax, bx) < x0 * T || Math.min(ax, bx) > x1 * T || Math.max(ay, by) < y0 * T || Math.min(ay, by) > y1 * T) continue;
        ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 10, bx, by);
      }
      ctx.stroke();
    }
    for (const e of vis) if (e.kind === 'pole') drawPole(ctx, e, vt);
    drawParticles(ctx, dt * (G.speed || 0));

    // nuit
    const light0 = G.daylight();
    const night = 1 - light0;
    if (night > 0.01) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(8,14,40,${night * 0.58})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.globalCompositeOperation = 'lighter';
      for (const e of vis) {
        const cx = e.x * T + e.w * T / 2, cy = e.y * T + e.h * T / 2;
        if (e.kind === 'furnace' && e.glow > 0.05) light(ctx, cx, cy, 70, 'rgba(255,140,40,0.9)', night * e.glow * 0.8);
        else if (e.kind === 'base') light(ctx, cx, cy, 120, 'rgba(140,200,255,0.7)', night * 0.6);
        else if (e.kind === 'pole' && e.net) light(ctx, cx, cy - 3, 26, 'rgba(120,220,255,0.9)', night * 0.5);
        else if ((e.kind === 'assembler' || e.kind === 'drill') && e.status === 'working') light(ctx, cx, cy, 50, 'rgba(255,220,150,0.6)', night * 0.45);
        else if (e.kind === 'pad') light(ctx, cx, cy, 140, 'rgba(255,200,120,0.6)', night * 0.5);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // icônes d'état
    const isz = Math.max(16, Math.min(44, 16 / cam.z));
    for (const e of vis) if (e.kind !== 'belt') statusIcon(ctx, e, t, e.kind === 'splitter' || e.kind === 'junction' ? 0 : isz);

    G.drawOverlay && G.drawOverlay(ctx, t, { x0, y0, x1, y1 });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  // utilitaires d'overlay utilisés par input.js
  G.drawGhost = function (c, type, x, y, rot, ok, t, extra) {
    const d = G.BUILDINGS[type];
    const e = Object.assign({ type, kind: d.kind, def: d, x, y, w: d.w, h: d.h, rot, anim: 0, items: [], curve: -1, charge: 0, have: { hull: 0, thruster: 0, navmod: 0 }, launchT: -1, eff: 1, ghost: true }, extra || {});
    c.globalAlpha = 0.6;
    G.drawEntity(c, e, t, true);
    if (d.kind === 'belt') {
      // flèche bien visible
      c.save(); c.translate(x * T + T / 2, y * T + T / 2); c.rotate(rot * PI / 2);
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(9, 0); c.lineTo(-4, -8); c.lineTo(-4, 8); c.closePath(); c.fill(); c.restore();
    } else if (d.rot) {
      outArrow(c, e, '#fff');
    }
    c.globalAlpha = 1;
    c.fillStyle = ok ? 'rgba(80,220,140,0.22)' : 'rgba(240,70,60,0.32)';
    c.fillRect(x * T, y * T, d.w * T, d.h * T);
    c.strokeStyle = ok ? 'rgba(110,240,160,0.9)' : 'rgba(255,90,80,0.95)';
    c.lineWidth = 2;
    c.strokeRect(x * T + 1, y * T + 1, d.w * T - 2, d.h * T - 2);
  };
  G.statusIcon = statusIcon;
})();
