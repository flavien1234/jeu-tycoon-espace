'use strict';
// ============================================================
//  Simulation : entités, tapis, machines, électricité, stats
// ============================================================
(function () {
  const W = G.W, H = G.H, DX = G.DX, DY = G.DY, SP = G.BELT_SPACING;
  const POWERED = { drill: 1, furnace: 1, assembler: 1, solar: 1, accumulator: 1 };

  // ---------- Nouvel état ----------
  G.newState = function (seed) {
    const world = G.generateWorld(seed);
    const S = {
      seed, world,
      fog: new Uint8Array(W * H),
      discovered: {},
      ents: new Map(), nextId: 1,
      occ: new Int32Array(W * H),
      inv: Object.assign({}, G.START_INV),
      delivered: {}, produced: {},
      techs: {},
      time: G.DAY_LENGTH * 0.04,
      ring: [], statCur: { p: {}, d: {} }, statAcc: 0,
      craft: [],
      objIndex: 0, tuto: 0, tutoDone: false,
      ships: 0,
      maxWorking: 0,
      started: false,
    };
    return S;
  };

  G.initNewGame = function (seed) {
    G.S = G.newState(seed);
    G.lists = null;
    const S = G.S;
    const c = Math.floor(W / 2) - 1;
    G.reveal(W / 2, H / 2, 17);
    G.place('base', c, c, 0, { free: true });
    G.rebuildPower();
    S.started = true;
  };

  // ---------- Accès grille ----------
  G.entAt = function (x, y) {
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    const id = G.S.occ[y * W + x];
    return id ? G.S.ents.get(id) : null;
  };

  G.outTiles = function (e) {
    const s = e.w, r = e.rot, out = [];
    for (let i = 0; i < s; i++) {
      if (r === 0) out.push([e.x + s, e.y + i]);
      else if (r === 1) out.push([e.x + i, e.y + s]);
      else if (r === 2) out.push([e.x - 1, e.y + i]);
      else out.push([e.x + i, e.y - 1]);
    }
    return out;
  };

  // ---------- Placement ----------
  G.canAfford = function (cost, mult) {
    mult = mult || 1;
    for (const k in cost) if ((G.S.inv[k] || 0) < cost[k] * mult) return false;
    return true;
  };
  G.pay = function (cost, mult) {
    mult = mult || 1;
    for (const k in cost) G.S.inv[k] = (G.S.inv[k] || 0) - cost[k] * mult;
  };
  G.refund = function (cost) {
    for (const k in cost) G.S.inv[k] = (G.S.inv[k] || 0) + cost[k];
  };
  G.isUnlocked = function (type) {
    const d = G.BUILDINGS[type];
    return !d.tech || !!G.S.techs[d.tech];
  };

  // Renvoie { ok, reason, replace }
  G.canPlace = function (type, x, y, rot) {
    const d = G.BUILDINGS[type], S = G.S;
    if (!d) return { ok: false, reason: 'Inconnu' };
    let replace = null, oreCount = 0, dust = 0;
    for (let j = 0; j < d.h; j++)
      for (let i = 0; i < d.w; i++) {
        const tx = x + i, ty = y + j;
        if (!G.inBounds(tx, ty)) return { ok: false, reason: 'Hors de la carte' };
        const k = ty * W + tx;
        if (!S.fog[k]) return { ok: false, reason: 'Zone inexplorée' };
        const t = S.world.terrain[k];
        if (t === 1) return { ok: false, reason: 'Terrain rocheux' };
        if (t === 2) return { ok: false, reason: 'Crevasse' };
        if (t === 3) dust++;
        if (S.world.ore[k] && S.world.amt[k] > 0) oreCount++;
        const id = S.occ[k];
        if (id) {
          const o = S.ents.get(id);
          if (d.kind === 'belt' && o.kind === 'belt') {
            if (o.type === type && o.rot === rot) return { ok: false, reason: 'Déjà construit', same: true };
            replace = o;
          } else return { ok: false, reason: 'Emplacement occupé' };
        }
      }
    if (d.kind === 'drill' && oreCount === 0) return { ok: false, reason: 'Aucun minerai ici' };
    return { ok: true, replace, dust, ore: oreCount };
  };

  G.place = function (type, x, y, rot, opts) {
    opts = opts || {};
    const S = G.S, d = G.BUILDINGS[type];
    const chk = opts.force ? { ok: true } : G.canPlace(type, x, y, rot);
    if (!chk.ok) return null;
    if (chk.replace) {
      const o = chk.replace;
      if (o.type === type) { // simple rotation
        o.rot = rot; G.topologyChanged(); return o;
      }
      if (!opts.free) {
        if (!G.canAfford(d.cost)) return null;
        G.pay(d.cost);
        G.refund(G.BUILDINGS[o.type].cost);
      }
      o.type = type; o.rot = rot; o.def = d;
      G.topologyChanged();
      return o;
    }
    if (!opts.free) {
      if (!G.canAfford(d.cost)) return null;
      G.pay(d.cost);
    }
    const e = { id: S.nextId++, type, kind: d.kind, def: d, x, y, w: d.w, h: d.h, rot: rot || 0, status: 'idle', net: null, anim: Math.random() * 10 };
    initEntity(e, opts);
    S.ents.set(e.id, e);
    for (let j = 0; j < d.h; j++)
      for (let i = 0; i < d.w; i++) S.occ[(y + j) * W + x + i] = e.id;
    const rr = d.kind === 'belt' ? 5 : d.kind === 'pole' ? 8 : 7;
    G.reveal(x + d.w / 2, y + d.h / 2, rr + d.w / 2);
    G.topologyChanged();
    if (POWERED[d.kind] || d.kind === 'pole' || d.kind === 'base') G.powerDirty = true;
    return e;
  };

  function initEntity(e, opts) {
    switch (e.kind) {
      case 'belt': e.items = []; e.curve = -1; e.back = false; e.jam = false; break;
      case 'splitter': e.buf = []; e.rr = 0; break;
      case 'junction': e.buf = [null, null, null, null]; break;
      case 'drill': {
        e.progress = 0; e.out = []; e.oi = 0; e.tiles = [];
        for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) {
          const k = (e.y + j) * W + e.x + i;
          if (G.S.world.ore[k]) e.tiles.push(k);
        }
        break;
      }
      case 'furnace': e.inItem = null; e.inCount = 0; e.outItem = null; e.outCount = 0; e.progress = 0; e.crafting = null; e.oi = 0; break;
      case 'assembler': e.recipe = opts.recipe || null; e.inputs = {}; e.outCount = 0; e.progress = 0; e.crafting = false; e.oi = 0; break;
      case 'accumulator': e.charge = 0; break;
      case 'pad': e.have = { hull: 0, thruster: 0, navmod: 0 }; e.launchT = -1; break;
    }
  }

  G.remove = function (e, refund) {
    const S = G.S;
    if (e.kind === 'base') return false;
    if (e.kind === 'pad' && e.launchT >= 0) return false;
    for (let j = 0; j < e.h; j++)
      for (let i = 0; i < e.w; i++) S.occ[(e.y + j) * W + e.x + i] = 0;
    S.ents.delete(e.id);
    if (refund !== false) {
      G.refund(e.def.cost);
      const add = (k, n) => { if (k && n > 0) S.inv[k] = (S.inv[k] || 0) + n; };
      if (e.items) for (const it of e.items) add(it.t, 1);
      if (e.kind === 'splitter') for (const b of e.buf) add(b.t, 1);
      if (e.kind === 'junction') for (const b of e.buf) if (b) add(b.t, 1);
      if (e.out) for (const t of e.out) add(t, 1);
      if (e.kind === 'furnace') { add(e.inItem, e.inCount); add(e.outItem, e.outCount); if (e.crafting) add(e.crafting, G.FURNACE[e.crafting].n); }
      if (e.kind === 'assembler') {
        for (const k in e.inputs) add(k, e.inputs[k]);
        if (e.recipe) {
          const r = G.RECIPES[e.recipe];
          add(Object.keys(r.out)[0], e.outCount);
          if (e.crafting) for (const k in r.in) add(k, r.in[k]);
        }
      }
      if (e.kind === 'pad') for (const k in e.have) add(k, e.have[k]);
    }
    G.topologyChanged();
    if (POWERED[e.kind] || e.kind === 'pole') G.powerDirty = true;
    return true;
  };

  // ---------- Topologie des tapis ----------
  G.topologyChanged = function () { G.lists = null; };

  function feedsInto(e, b, fromDir) {
    // e envoie-t-il des objets vers la case b, en se déplaçant dans la direction fromDir ?
    if (!e) return false;
    if (e.kind === 'belt') return e.rot === fromDir && e.x + DX[e.rot] === b.x && e.y + DY[e.rot] === b.y;
    return false;
  }

  function rebuildLists() {
    const S = G.S;
    const belts = [], others = [];
    for (const e of S.ents.values()) {
      if (e.kind === 'belt') belts.push(e); else others.push(e);
    }
    // forme des tapis (virages)
    for (const b of belts) {
      const bx = b.x - DX[b.rot], by = b.y - DY[b.rot];
      b.back = feedsInto(G.entAt(bx, by), b, b.rot);
      b.curve = -1;
      if (!b.back) {
        let side = -1, n = 0;
        for (const s of [(b.rot + 1) % 4, (b.rot + 3) % 4]) {
          // un tapis venant de la direction opposée à s, se déplaçant dans s
          const sx = b.x - DX[s], sy = b.y - DY[s];
          if (feedsInto(G.entAt(sx, sy), b, s)) { side = s; n++; }
        }
        if (n === 1) b.curve = side;
      }
    }
    // ordre de mise à jour : de l'aval vers l'amont
    const depth = new Map();
    for (const b of belts) {
      if (depth.has(b.id)) continue;
      const chain = [];
      const seen = new Set();
      let cur = b, base = 0;
      while (cur && cur.kind === 'belt' && !depth.has(cur.id) && !seen.has(cur.id)) {
        seen.add(cur.id); chain.push(cur);
        cur = G.entAt(cur.x + DX[cur.rot], cur.y + DY[cur.rot]);
      }
      if (cur && cur.kind === 'belt' && depth.has(cur.id)) base = depth.get(cur.id) + 1;
      for (let i = chain.length - 1; i >= 0; i--) depth.set(chain[i].id, base++);
    }
    belts.sort((a, b) => depth.get(a.id) - depth.get(b.id));
    G.lists = { belts, others };
  }

  // ---------- Livraison d'un objet vers une case ----------
  G.deliver = function (item, tx, ty, dir) {
    const e = G.entAt(tx, ty);
    if (!e) return false;
    switch (e.kind) {
      case 'belt': return beltInsert(e, item, dir);
      case 'splitter': if (e.buf.length >= 2) return false; e.buf.push({ t: item, d: dir, a: 0 }); return true;
      case 'junction': if (e.buf[dir]) return false; e.buf[dir] = { t: item, a: 0 }; return true;
      case 'furnace': return furnaceAccept(e, item);
      case 'assembler': return assemblerAccept(e, item);
      case 'base': {
        const S = G.S;
        S.inv[item] = (S.inv[item] || 0) + 1;
        S.delivered[item] = (S.delivered[item] || 0) + 1;
        S.statCur.d[item] = (S.statCur.d[item] || 0) + 1;
        e.flash = 0.3;
        return true;
      }
      case 'pad': {
        if (!(item in G.SHIP_REQ) || e.launchT >= 0) return false;
        if (e.have[item] >= G.SHIP_REQ[item]) return false;
        e.have[item]++; return true;
      }
    }
    return false;
  };

  function beltInsert(b, item, dir) {
    if (dir === (b.rot + 2) % 4) return false; // de face
    const items = b.items;
    let p0;
    if (dir === b.rot || dir === b.curve) {
      if (items.length && items[0].p < SP) return false;
      items.unshift({ t: item, p: 0 });
      return true;
    }
    p0 = 0.5;
    let idx = 0;
    for (; idx < items.length; idx++) {
      if (Math.abs(items[idx].p - p0) < SP) return false;
      if (items[idx].p > p0) break;
    }
    items.splice(idx, 0, { t: item, p: p0 });
    return true;
  }

  // ---------- Mise à jour des tapis ----------
  function updateBelt(b, dt) {
    const items = b.items;
    const n = items.length;
    b.jam = false;
    if (!n) return;
    const spd = b.def.speed * dt;
    for (let i = n - 1; i >= 0; i--) {
      const it = items[i];
      const limit = i === items.length - 1 ? 1 : items[i + 1].p - SP;
      let np = Math.min(it.p + spd, limit);
      if (i === items.length - 1 && np >= 1) {
        if (G.deliver(it.t, b.x + DX[b.rot], b.y + DY[b.rot], b.rot)) {
          items.splice(i, 1);
          continue;
        }
        np = 1;
        if (items.length >= 4) b.jam = true;
      }
      if (np > it.p) it.p = np;
    }
  }

  // ---------- Répartiteur & croisement ----------
  function updateSplitter(e, dt) {
    for (const b of e.buf) b.a += dt;
    if (!e.buf.length) { e.status = 'idle'; return; }
    const it = e.buf[0];
    if (it.a < 0.1) return;
    for (let k = 0; k < 4; k++) {
      const o = (e.rr + k) % 4;
      if (o === (it.d + 2) % 4) continue;
      if (G.deliver(it.t, e.x + DX[o], e.y + DY[o], o)) {
        e.buf.shift(); e.rr = (o + 1) % 4; e.status = 'working';
        return;
      }
    }
    e.status = 'output_full';
  }
  function updateJunction(e, dt) {
    let any = false;
    for (let d = 0; d < 4; d++) {
      const b = e.buf[d];
      if (!b) continue;
      any = true;
      b.a += dt;
      if (b.a < 0.12) continue;
      if (G.deliver(b.t, e.x + DX[d], e.y + DY[d], d)) e.buf[d] = null;
    }
    e.status = any ? 'working' : 'idle';
  }

  // ---------- Sorties des machines ----------
  function pushOut(e, item) {
    const tiles = G.outTiles(e);
    for (let k = 0; k < tiles.length; k++) {
      const idx = (e.oi + k) % tiles.length;
      const [tx, ty] = tiles[idx];
      if (G.deliver(item, tx, ty, e.rot)) { e.oi = (idx + 1) % tiles.length; return true; }
    }
    return false;
  }

  function stat(item, n) {
    const S = G.S;
    S.statCur.p[item] = (S.statCur.p[item] || 0) + n;
    S.produced[item] = (S.produced[item] || 0) + n;
  }
  G.stat = stat;

  // ---------- Foreuse ----------
  function updateDrill(e, dt) {
    const S = G.S, amt = S.world.amt;
    if (e.out.length && pushOut(e, e.out[0])) e.out.shift();
    let has = false;
    for (const k of e.tiles) if (amt[k] > 0) { has = true; break; }
    if (!has) { e.status = e.tiles.length ? 'depleted' : 'no_ore'; if (!e.warned) { e.warned = true; G.onDepleted && G.onDepleted(e); } return; }
    if (e.out.length >= 2) { e.status = 'output_full'; return; }
    if (!e.net) { e.status = 'no_power'; return; }
    const sat = e.net.sat;
    e.net.demandAcc += e.def.power;
    e.progress += dt * sat / e.def.time;
    e.status = sat < 0.98 ? 'low_power' : 'working';
    e.anim += dt * sat * 6;
    if (e.progress >= 1) {
      e.progress -= 1;
      for (let k = 0; k < e.tiles.length; k++) {
        const ti = e.tiles[(e.oiTile = ((e.oiTile || 0) + 1) % e.tiles.length)];
        if (amt[ti] > 0) {
          const before = amt[ti];
          amt[ti]--;
          const item = G.ORES[S.world.ore[ti]];
          e.out.push(item); stat(item, 1);
          if ((before >> 5) !== (amt[ti] >> 5) || amt[ti] === 0) G.markChunkDirty(ti % W, (ti / W) | 0);
          if (Math.random() < 0.3) G.addParticle && G.addParticle('dust', e.x + e.w / 2, e.y + e.h / 2);
          break;
        }
      }
    }
  }

  // ---------- Four ----------
  function furnaceAccept(e, item) {
    const r = G.FURNACE[item];
    if (!r || (r.tech && !G.S.techs[r.tech])) return false;
    if (e.inCount > 0 && e.inItem !== item) return false;
    if (e.inCount >= Math.max(4, r.n * 3)) return false;
    e.inItem = item; e.inCount++;
    return true;
  }
  function updateFurnace(e, dt) {
    if (e.outCount > 0 && pushOut(e, e.outItem)) { e.outCount--; }
    if (!e.crafting) {
      const r = e.inItem && G.FURNACE[e.inItem];
      if (!r || e.inCount < r.n) { e.status = 'no_input'; e.missing = null; return; }
      if (e.outCount > 0 && (e.outItem !== r.out || e.outCount >= 10)) { e.status = 'output_full'; return; }
      if (!e.net) { e.status = 'no_power'; return; }
      e.inCount -= r.n; e.crafting = e.inItem; e.progress = 0;
      if (e.inCount === 0) e.inItem = e.inItem; // garde le type pour l'affichage
    }
    if (!e.net) { e.status = 'no_power'; return; }
    const r = G.FURNACE[e.crafting];
    const sat = e.net.sat;
    e.net.demandAcc += e.def.power;
    e.progress += dt * sat * e.def.speed / r.time;
    e.status = sat < 0.98 ? 'low_power' : 'working';
    e.heat = Math.min(1, (e.heat || 0) + dt * 2);
    if (e.progress >= 1) {
      e.progress = 0;
      e.outItem = r.out; e.outCount++;
      stat(r.out, 1);
      e.crafting = null;
      if (Math.random() < 0.5) G.addParticle && G.addParticle('smoke', e.x + e.w / 2, e.y + 0.4);
    }
  }

  // ---------- Assembleur ----------
  function assemblerAccept(e, item) {
    if (!e.recipe) return false;
    const r = G.RECIPES[e.recipe];
    const need = r.in[item];
    if (!need) return false;
    const have = e.inputs[item] || 0;
    if (have >= Math.max(need * 2, need + 2)) return false;
    e.inputs[item] = have + 1;
    return true;
  }
  G.setRecipe = function (e, rid) {
    const S = G.S;
    if (e.recipe === rid) return;
    for (const k in e.inputs) S.inv[k] = (S.inv[k] || 0) + e.inputs[k];
    if (e.recipe) {
      const r = G.RECIPES[e.recipe];
      const o = Object.keys(r.out)[0];
      S.inv[o] = (S.inv[o] || 0) + e.outCount;
      if (e.crafting) for (const k in r.in) S.inv[k] = (S.inv[k] || 0) + r.in[k];
    }
    e.inputs = {}; e.outCount = 0; e.crafting = false; e.progress = 0;
    e.recipe = rid;
  };
  function updateAssembler(e, dt) {
    if (!e.recipe) { e.status = 'no_recipe'; return; }
    const r = G.RECIPES[e.recipe];
    const outItem = Object.keys(r.out)[0], outN = r.out[outItem];
    if (e.outCount > 0 && pushOut(e, outItem)) e.outCount--;
    if (!e.crafting) {
      e.missing = null;
      for (const k in r.in) if ((e.inputs[k] || 0) < r.in[k]) { e.missing = k; break; }
      if (e.missing) { e.status = 'no_input'; return; }
      if (e.outCount + outN > Math.max(outN * 3, 8)) { e.status = 'output_full'; return; }
      if (!e.net) { e.status = 'no_power'; return; }
      for (const k in r.in) e.inputs[k] -= r.in[k];
      e.crafting = true; e.progress = 0;
    }
    if (!e.net) { e.status = 'no_power'; return; }
    const sat = e.net.sat;
    e.net.demandAcc += e.def.power;
    e.progress += dt * sat * e.def.speed / r.time;
    e.anim += dt * sat * 3 * e.def.speed;
    e.status = sat < 0.98 ? 'low_power' : 'working';
    if (e.progress >= 1) {
      e.progress = 0; e.crafting = false;
      e.outCount += outN; stat(outItem, outN);
    }
  }

  function updatePad(e, dt) {
    if (e.launchT >= 0) {
      e.launchT += dt;
      if (e.launchT > 2.5 && e.launchT - dt <= 2.5) G.shake = 1;
      if (e.launchT >= 9) {
        e.launchT = -1;
        e.have = { hull: 0, thruster: 0, navmod: 0 };
        G.S.ships++;
        G.onLaunched && G.onLaunched();
      }
      e.status = 'working';
      return;
    }
    let done = true;
    for (const k in G.SHIP_REQ) if (e.have[k] < G.SHIP_REQ[k]) done = false;
    e.status = done ? 'ready' : 'no_input';
  }
  G.padComplete = function (e) {
    for (const k in G.SHIP_REQ) if (e.have[k] < G.SHIP_REQ[k]) return false;
    return true;
  };
  G.launch = function (e) {
    if (!G.padComplete(e) || e.launchT >= 0) return false;
    e.launchT = 0;
    return true;
  };

  // ---------- Électricité ----------
  G.powerDirty = true;
  G.rebuildPower = function () {
    const S = G.S;
    G.powerDirty = false;
    const poles = [], all = [];
    for (const e of S.ents.values()) {
      e.net = null;
      if (e.kind === 'pole' || e.kind === 'base') poles.push(e);
      if (POWERED[e.kind]) all.push(e);
    }
    const parent = poles.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const wires = [], pairs = [];
    for (let i = 0; i < poles.length; i++) {
      const a = poles[i], ax = a.x + a.w / 2, ay = a.y + a.h / 2;
      for (let j = i + 1; j < poles.length; j++) {
        const b = poles[j];
        const dist = Math.hypot(b.x + b.w / 2 - ax, b.y + b.h / 2 - ay);
        if (dist <= Math.min(a.def.reach, b.def.reach) + 0.01) pairs.push([dist, i, j]);
      }
    }
    // arbre couvrant : on ne dessine que les câbles utiles
    pairs.sort((p, q) => p[0] - q[0]);
    for (const [, i, j] of pairs) {
      const ri = find(i), rj = find(j);
      if (ri !== rj) { parent[ri] = rj; wires.push([poles[i], poles[j]]); }
    }
    const nets = new Map();
    poles.forEach((p, i) => {
      const r = find(i);
      if (!nets.has(r)) nets.set(r, { id: r, solars: [], accs: [], consumers: 0, baseGen: 0, demandAcc: 0, demand: 0, gen: 0, sat: 1, stored: 0, cap: 0, genMax: 0 });
      p.net = nets.get(r);
      if (p.kind === 'base') p.net.baseGen += p.def.gen;
    });
    for (const p of poles) {
      const r = p.def.supply;
      for (let y = p.y - r; y < p.y + p.h + r; y++)
        for (let x = p.x - r; x < p.x + p.w + r; x++) {
          const e = G.entAt(x, y);
          if (e && POWERED[e.kind] && !e.net) {
            e.net = p.net;
            if (e.kind === 'solar') {
              let dust = 0;
              for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (S.world.terrain[(e.y + j) * W + e.x + i] === 3) dust++;
              e.eff = dust >= 2 ? 0.5 : 1;
              p.net.solars.push(e);
            } else if (e.kind === 'accumulator') p.net.accs.push(e);
            else p.net.consumers++;
          }
        }
    }
    G.nets = Array.from(nets.values());
    G.wires = wires;
  };

  G.daylight = function (t) {
    const f = ((t === undefined ? G.S.time : t) % G.DAY_LENGTH) / G.DAY_LENGTH;
    if (f < 0.55) return 1;
    if (f < 0.65) return 1 - (f - 0.55) / 0.1;
    if (f < 0.88) return 0;
    if (f < 0.98) return (f - 0.88) / 0.1;
    return 1;
  };

  function updatePower(dt) {
    const light = G.daylight();
    let tot = { gen: 0, demand: 0, stored: 0, cap: 0, genMax: 0, sat: 1 };
    for (const n of G.nets) {
      let gen = n.baseGen, genMax = n.baseGen;
      for (const s of n.solars) { gen += s.def.gen * light * s.eff; genMax += s.def.gen * s.eff; }
      const demand = n.demandAcc;
      n.demandAcc = 0;
      let stored = 0, cap = 0, rate = 0;
      for (const a of n.accs) { stored += a.charge; cap += a.def.cap; rate += a.def.rate; }
      let sat = 1, used = 0, flow = 0;
      if (gen >= demand) {
        const sur = gen - demand;
        const space = cap - stored;
        const c = Math.min(sur * dt, space, rate * dt);
        if (c > 0 && space > 0) for (const a of n.accs) a.charge += c * (a.def.cap - a.charge) / space;
        flow = c / dt; used = demand;
      } else {
        const def = demand - gen;
        const give = Math.min(def * dt, stored, rate * dt);
        if (give > 0 && stored > 0) for (const a of n.accs) a.charge -= give * a.charge / stored;
        flow = -give / dt;
        sat = (gen + give / dt) / demand;
        used = gen;
      }
      n.sat = Math.max(0, Math.min(1, sat));
      n.demand = demand; n.gen = gen; n.genMax = genMax; n.flow = flow;
      n.stored = stored + flow * dt; n.cap = cap;
      tot.gen += gen; tot.demand += demand; tot.stored += n.stored; tot.cap += cap; tot.genMax += genMax;
      if (n.consumers > 0 || demand > 0) tot.sat = Math.min(tot.sat, n.sat);
    }
    G.powerTotals = tot;
  }

  // ---------- Fabrication manuelle (base) ----------
  G.handCraft = function (rid, count) {
    const r = G.RECIPES[rid];
    let made = 0;
    for (let i = 0; i < count; i++) {
      if (!G.canAfford(r.in)) break;
      G.pay(r.in);
      G.S.craft.push({ r: rid, p: 0 });
      made++;
    }
    return made;
  };
  function updateCraft(dt) {
    const q = G.S.craft;
    if (!q.length) return;
    const c = q[0], r = G.RECIPES[c.r];
    c.p += dt * 0.5 / r.time;
    if (c.p >= 1) {
      q.shift();
      for (const k in r.out) { G.S.inv[k] = (G.S.inv[k] || 0) + r.out[k]; stat(k, r.out[k]); }
    }
  }

  // ---------- Pas de simulation ----------
  G.step = function (dt) {
    const S = G.S;
    if (!G.lists) rebuildLists();
    if (G.powerDirty) G.rebuildPower();
    S.time += dt;
    const L = G.lists;
    for (let i = 0; i < L.belts.length; i++) updateBelt(L.belts[i], dt);
    let working = 0;
    for (let i = 0; i < L.others.length; i++) {
      const e = L.others[i];
      switch (e.kind) {
        case 'drill': updateDrill(e, dt); break;
        case 'furnace': updateFurnace(e, dt); break;
        case 'assembler': updateAssembler(e, dt); if (e.status === 'working' || e.status === 'low_power') working++; break;
        case 'splitter': updateSplitter(e, dt); break;
        case 'junction': updateJunction(e, dt); break;
        case 'pad': updatePad(e, dt); break;
        case 'base': if (e.flash > 0) e.flash -= dt; break;
      }
    }
    G.workingAssemblers = working;
    updatePower(dt);
    updateCraft(dt);
    // stats par seconde
    S.statAcc += dt;
    if (S.statAcc >= 1) {
      S.statAcc -= 1;
      S.ring.push(S.statCur);
      if (S.ring.length > 60) S.ring.shift();
      S.statCur = { p: {}, d: {} };
    }
  };

  // taux par minute (moyenne glissante sur 60 s)
  G.rate = function (kind, item) {
    const ring = G.S.ring;
    if (!ring.length) return 0;
    let s = 0;
    for (const r of ring) s += r[kind][item] || 0;
    return s * 60 / ring.length;
  };

  // cadence théorique d'une machine (objets / minute)
  G.machineRate = function (e) {
    if (e.kind === 'drill') return 60 / e.def.time;
    if (e.kind === 'furnace') {
      const k = e.crafting || e.inItem;
      if (!k) return 0;
      const r = G.FURNACE[k];
      return 60 * e.def.speed / r.time;
    }
    if (e.kind === 'assembler' && e.recipe) {
      const r = G.RECIPES[e.recipe];
      return 60 * e.def.speed / r.time * Object.values(r.out)[0];
    }
    return 0;
  };
})();
