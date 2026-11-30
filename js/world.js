'use strict';
// ============================================================
//  Génération de la carte : terrain, gisements, brouillard
// ============================================================
(function () {
  const W = G.W, H = G.H;
  // terrain : 0 sol, 1 roche, 2 crevasse, 3 poussière
  G.TERRAIN = { GROUND: 0, ROCK: 1, CHASM: 2, DUST: 3 };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  G.mulberry32 = mulberry32;

  function hash2(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  G.hash2 = hash2;

  function valueNoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s);
    const c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < 4; o++) {
      sum += valueNoise(x * f, y * f, s + o * 17) * amp;
      norm += amp; amp *= 0.5; f *= 2;
    }
    return sum / norm;
  }

  G.generateWorld = function (seed) {
    const rng = mulberry32(seed);
    const terrain = new Uint8Array(W * H);
    const ore = new Uint8Array(W * H);
    const amt = new Uint16Array(W * H);
    const cx = W / 2, cy = H / 2;

    // --- roches et poussière
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot(x - cx, y - cy);
        const n = fbm(x * 0.09, y * 0.09, seed);
        const k = Math.min(1, Math.max(0, (d - 15) / 55));
        const thr = d < 15 ? 2 : 0.74 - 0.12 * k;
        let t = 0;
        if (n > thr) t = 1;
        else {
          const n2 = fbm(x * 0.045 + 50, y * 0.045 + 50, seed + 3);
          if (n2 > 0.63 && d > 18) t = 3;
        }
        // bords de carte : falaises
        if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) t = 1;
        terrain[y * W + x] = t;
      }
    }

    // --- crevasses : marches aléatoires avec passages
    for (let k = 0; k < 6; k++) {
      const ang = rng() * Math.PI * 2;
      const dist = 30 + rng() * 32;
      let x = cx + Math.cos(ang) * dist, y = cy + Math.sin(ang) * dist;
      let dir = ang + Math.PI / 2 + (rng() - 0.5);
      const len = 30 + rng() * 45;
      for (let i = 0; i < len; i++) {
        dir += (rng() - 0.5) * 0.5;
        x += Math.cos(dir); y += Math.sin(dir);
        if (i % 14 >= 11) continue; // passage praticable
        const wdt = rng() < 0.4 ? 1 : 0;
        for (let oy = -wdt; oy <= wdt; oy++)
          for (let ox = -wdt; ox <= wdt; ox++) {
            const tx = Math.round(x + ox), ty = Math.round(y + oy);
            if (tx < 2 || ty < 2 || tx >= W - 2 || ty >= H - 2) continue;
            if (Math.hypot(tx - cx, ty - cy) < 22) continue;
            terrain[ty * W + tx] = 2;
          }
      }
    }

    // --- gisements
    const patches = [];
    function place(type, dmin, dmax, r, rich, angle) {
      for (let tries = 0; tries < 200; tries++) {
        const a = angle !== undefined && tries < 20 ? angle + (rng() - 0.5) * 0.4 : rng() * Math.PI * 2;
        const d = dmin + rng() * (dmax - dmin);
        const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
        if (px < r + 4 || py < r + 4 || px > W - r - 4 || py > H - r - 4) continue;
        let ok = true;
        for (const p of patches) if (Math.hypot(p.x - px, p.y - py) < p.r + r + 4) { ok = false; break; }
        if (!ok) continue;
        patches.push({ type, x: px, y: py, r, rich });
        return;
      }
    }
    const a0 = rng() * Math.PI * 2;
    place(1, 9, 11, 5.5, 230, a0);
    place(2, 10, 12, 5, 210, a0 + 2.3);
    place(3, 9, 11, 4, 190, a0 + 4.2);
    place(1, 24, 34, 6, 360);
    place(1, 26, 38, 6, 360);
    place(2, 24, 34, 5.5, 340);
    place(2, 26, 38, 5.5, 340);
    place(3, 24, 36, 5, 300);
    place(4, 42, 54, 4.5, 480);
    place(4, 44, 58, 4.5, 480);
    place(5, 56, 68, 5, 520);
    place(5, 56, 70, 4.5, 520);
    place(1, 40, 60, 6, 450);
    place(2, 40, 60, 6, 450);

    for (const p of patches) {
      const R = Math.ceil(p.r + 2);
      for (let y = Math.floor(p.y - R); y <= p.y + R; y++)
        for (let x = Math.floor(p.x - R); x <= p.x + R; x++) {
          if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
          const d = Math.hypot(x - p.x, y - p.y);
          const wob = (fbm(x * 0.3, y * 0.3, seed + 99) - 0.5) * 2.5;
          const i = y * W + x;
          if (d < p.r + 1.5 + wob * 0.5) terrain[i] = 0; // dégage les roches
          if (d < p.r + wob) {
            ore[i] = p.type;
            const f = 0.45 + 0.55 * (1 - d / (p.r + 1));
            amt[i] = Math.max(25, Math.round(p.rich * f * (0.8 + rng() * 0.4)));
          }
        }
    }
    // dégage autour de la base
    for (let y = cy - 9; y <= cy + 9; y++)
      for (let x = cx - 9; x <= cx + 9; x++)
        if (Math.hypot(x - cx + 0.5, y - cy + 0.5) < 8.5) {
          terrain[y * W + x] = 0; ore[y * W + x] = 0; amt[y * W + x] = 0;
        }

    // valeur de nuance par case
    const shade = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        shade[y * W + x] = Math.floor(fbm(x * 0.15 + 9, y * 0.15 + 9, seed + 7) * 255);

    return { terrain, ore, amt, shade, patches };
  };

  // ---------- Brouillard ----------
  G.reveal = function (cx, cy, r) {
    const S = G.S, fog = S.fog;
    let changed = false;
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      if (y < 0 || y >= H) continue;
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 0 || x >= W) continue;
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy > r2) continue;
        const i = y * W + x;
        if (!fog[i]) {
          fog[i] = 1; changed = true;
          G.markChunkDirty(x, y);
          const o = S.world.ore[i];
          if (o && !S.discovered[o]) {
            S.discovered[o] = 1;
            if (S.started && o >= 4) G.toast('Nouveau gisement découvert : ' + G.ORE_NAMES[o] + ' !', 'good');
          }
        }
      }
    }
    return changed;
  };

  G.inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
})();
