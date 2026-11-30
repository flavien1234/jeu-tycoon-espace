'use strict';
// ============================================================
//  Interface DOM : barres, panneaux, fenêtres
// ============================================================
(function () {
  const $ = (s) => document.querySelector(s);
  const I = () => G.input;
  const ui = (G.ui = {});
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function icon(item, cls) { return `<img class="ico ${cls || ''}" src="${G.itemIcon(item)}" alt="">`; }
  ui.icon = icon;
  function costHTML(cost, mult, showHave) {
    mult = mult || 1;
    let h = '';
    for (const k in cost) {
      const need = cost[k] * mult, have = G.S.inv[k] || 0;
      h += `<span class="cost ${have < need ? 'short' : ''}">${icon(k)}${G.fmt(need)}${showHave ? `<small>/${G.fmt(have)}</small>` : ''}</span>`;
    }
    return h;
  }
  ui.costHTML = costHTML;

  // ---------- toasts ----------
  G.toast = function (msg, kind) {
    const box = $('#toasts');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'toast ' + (kind || '');
    d.textContent = msg;
    box.appendChild(d);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => d.classList.add('out'), 3200);
    setTimeout(() => d.remove(), 3800);
  };

  // ---------- barre d'outils ----------
  function buildToolbar() {
    const tb = $('#toolbar');
    let h = '';
    for (const t of G.TOOL_ORDER) {
      const d = G.BUILDINGS[t];
      h += `<button class="tool" data-tool="${t}"><img src="${G.buildingIcon(t)}" alt=""><span class="tname">${esc(d.name)}</span><span class="tcost"></span><span class="lock">🔒</span></button>`;
    }
    h += `<button class="tool del" data-tool="delete"><span class="big">⛏</span><span class="tname">Démolir</span><span class="tcost">récupère 100%</span></button>`;
    tb.innerHTML = h;
    tb.querySelectorAll('.tool').forEach((b) => {
      b.addEventListener('click', () => {
        const t = b.dataset.tool;
        if (t !== 'delete' && !G.isUnlocked(t)) {
          const tech = G.TECHS[G.BUILDINGS[t].tech];
          G.toast('Nécessite la recherche « ' + tech.name + ' »', 'bad');
          return;
        }
        I().copyRecipe = null;
        G.setTool(I().tool === t ? null : t);
      });
    });
  }
  function refreshToolbar() {
    document.querySelectorAll('#toolbar .tool').forEach((b) => {
      const t = b.dataset.tool;
      b.classList.toggle('active', I().tool === t);
      if (t === 'delete') return;
      const d = G.BUILDINGS[t];
      const un = G.isUnlocked(t);
      b.classList.toggle('locked', !un);
      b.classList.toggle('poor', un && !G.canAfford(d.cost));
      const tc = b.querySelector('.tcost');
      const html = un ? costHTML(d.cost) : '';
      if (tc._h !== html) { tc.innerHTML = html; tc._h = html; }
    });
  }

  // ---------- barre d'action (aperçu) ----------
  ui.refreshAction = function () {
    const box = $('#action');
    const inp = I();
    if (!inp.tool) { box.classList.remove('show'); return; }
    box.classList.add('show');
    let info = '', canOk = false, hint = '';
    if (inp.tool === 'delete') {
      info = `<b>Démolition</b> · ${inp.marked.size} sélectionné(s)`;
      hint = inp.marked.size ? '' : 'Touchez ou glissez sur les bâtiments à démolir';
      canOk = inp.marked.size > 0;
    } else {
      const d = G.BUILDINGS[inp.tool];
      const pi = G.pendingInfo();
      if (!pi) { info = `<b>${esc(d.name)}</b> ${costHTML(d.cost)}`; hint = d.kind === 'belt' ? 'Glissez le doigt pour tracer · touchez pour une case' : 'Touchez la carte pour placer l\'aperçu'; }
      else {
        info = `<b>${esc(d.name)}</b>${pi.count > 1 ? ' ×' + pi.count : ''} ${costHTML(pi.cost)}`;
        if (!pi.ok) hint = `<span class="bad">${esc(pi.reason || 'Impossible ici')}</span>`;
        else if (!pi.afford) hint = '<span class="bad">Ressources insuffisantes</span>';
        else if (pi.bad) hint = `<span class="warn">${pi.bad} case(s) impossible(s) : ${esc(pi.reason)}</span>`;
        else if (pi.dust && d.kind === 'solar') hint = '<span class="warn">Poussière : rendement solaire réduit de moitié</span>';
        else hint = 'Touchez ✓ ou l\'aperçu pour construire';
        canOk = pi.ok && pi.afford;
      }
    }
    const rot = inp.tool !== 'delete' && (G.BUILDINGS[inp.tool].rot);
    const key = info + hint + canOk + rot;
    if (box._k === key) return;
    box._k = key;
    box.innerHTML = `<div class="ainfo"><div>${info}</div><div class="hint">${hint}</div></div>
      ${rot ? '<button class="abtn" id="aRot" title="Pivoter">⟳</button>' : ''}
      <button class="abtn ok ${canOk ? '' : 'dis'}" id="aOk">✓</button>
      <button class="abtn no" id="aNo">✕</button>`;
    if (rot) $('#aRot').onclick = () => G.rotatePending();
    $('#aOk').onclick = () => G.confirmPending();
    $('#aNo').onclick = () => G.cancelPending();
  };

  // ---------- barre du haut ----------
  const TOP_ITEMS = ['iron_plate', 'copper_plate', 'stone', 'gear', 'cable', 'circuit', 'silicon', 'battery', 'processor', 'titanium_plate', 'lithium', 'hull', 'thruster', 'navmod'];
  function refreshTop() {
    const S = G.S;
    let h = '';
    let n = 0;
    for (const k of TOP_ITEMS) {
      const v = S.inv[k] || 0;
      if (!v && !S.delivered[k] && !G.START_INV[k]) continue;
      if (n++ >= 9) break;
      const r = G.rate('d', k);
      h += `<div class="chip" title="${esc(G.ITEMS[k].name)}">${icon(k)}<span>${G.fmt(v)}</span>${r > 0 ? `<small>+${Math.round(r)}</small>` : ''}</div>`;
    }
    const res = $('#res');
    if (res._h !== h) { res.innerHTML = h; res._h = h; }
    // énergie
    const P = G.powerTotals || { gen: 0, demand: 0, stored: 0, cap: 0, genMax: 0, sat: 1 };
    const light = G.daylight();
    const f = (S.time % G.DAY_LENGTH) / G.DAY_LENGTH;
    const isDay = light > 0.5;
    const pct = P.genMax > 0 ? Math.min(100, (P.demand / Math.max(1, P.gen + Math.max(0, -0))) * 100) : 0;
    const prod = P.gen, cons = P.demand;
    const shortage = P.sat < 0.98;
    $('#pIcon').textContent = isDay ? '☀️' : '🌙';
    $('#pIcon').style.setProperty('--f', f);
    $('#pText').innerHTML = `<span class="${shortage ? 'bad' : ''}">⚡ ${G.fmtPower(cons)} / ${G.fmtPower(prod)}</span>${P.cap > 0 ? ` · 🔋 ${Math.round(P.stored / P.cap * 100)}%` : ''}`;
    const bar = $('#pBar');
    bar.style.width = Math.min(100, prod > 0 ? cons / prod * 100 : (cons > 0 ? 100 : 0)) + '%';
    bar.className = shortage ? 'bad' : cons / Math.max(1, prod) > 0.85 ? 'warn' : '';
    const cb = $('#pCharge');
    cb.style.width = (P.cap > 0 ? P.stored / P.cap * 100 : 0) + '%';
    $('#power').classList.toggle('shortage', shortage);
    // phase du jour
    const next = f < 0.55 ? (0.55 - f) : f < 0.88 ? (0.88 - f) : (1.55 - f);
    $('#pDay').textContent = (f < 0.55 || f > 0.98 ? 'Jour' : f < 0.65 ? 'Crépuscule' : f < 0.88 ? 'Nuit' : 'Aube') + ' · ' + Math.ceil(next * G.DAY_LENGTH) + ' s';
  }

  function refreshSpeed() {
    document.querySelectorAll('#speed button').forEach((b) => b.classList.toggle('active', Number(b.dataset.s) === G.speed));
    $('#pauseBanner').classList.toggle('show', G.speed === 0);
  }
  ui.refreshSpeed = refreshSpeed;

  // ---------- panneau d'information ----------
  let infoFor = null, infoRecipe = null;
  function statusLine(e) {
    const st = e.status;
    const cls = st === 'working' || st === 'ready' ? 'ok' : st === 'low_power' || st === 'output_full' ? 'warn' : st === 'idle' ? '' : 'bad';
    let txt = G.STATUS_TEXT[st] || '';
    if (st === 'no_input' && e.missing) txt = 'Manque : ' + G.ITEMS[e.missing].name;
    if (st === 'no_input' && e.kind === 'furnace') txt = 'En attente de minerai';
    if (e.kind === 'pad') txt = st === 'ready' ? 'Vaisseau prêt au lancement !' : e.launchT >= 0 ? 'Lancement en cours…' : 'Assemblage du vaisseau en cours';
    if (e.kind === 'belt') txt = e.jam ? 'Saturé : la destination n\'accepte plus d\'objets' : e.items.length ? 'En mouvement' : 'Vide';
    if (e.kind === 'solar' || e.kind === 'accumulator' || e.kind === 'pole') txt = e.net ? 'Raccordé au réseau' : 'Non raccordé – placez un pylône à proximité';
    if (e.kind === 'base') txt = 'Reçoit tout ce qui est livré par tapis';
    return `<div class="status ${cls}"><i></i>${esc(txt)}</div>`;
  }
  function netLine(e) {
    const n = e.net;
    if (!n) return '';
    return `<div class="row"><span>Réseau</span><b>${G.fmtPower(n.demand)} / ${G.fmtPower(n.gen)} · ${Math.round(n.sat * 100)}%</b></div>`;
  }
  function bar(f, cls) { return `<div class="pbar ${cls || ''}"><div style="width:${Math.max(0, Math.min(1, f)) * 100}%"></div></div>`; }

  function infoDynamic(e) {
    const S = G.S;
    let h = statusLine(e);
    const sat = e.net ? e.net.sat : 0;
    switch (e.kind) {
      case 'drill': {
        const tot = {};
        for (const k of e.tiles) if (S.world.amt[k] > 0) { const o = G.ORES[S.world.ore[k]]; tot[o] = (tot[o] || 0) + S.world.amt[k]; }
        h += `<div class="row"><span>Cadence</span><b>${(G.machineRate(e) * (e.status === 'working' || e.status === 'low_power' ? sat : 1)).toFixed(0)} / min</b></div>`;
        h += `<div class="row"><span>Gisement restant</span><b>${Object.keys(tot).map((k) => icon(k) + G.fmt(tot[k])).join(' ') || '—'}</b></div>`;
        h += bar(e.progress);
        h += netLine(e);
        break;
      }
      case 'furnace': {
        const k = e.crafting || e.inItem;
        if (k) { const r = G.FURNACE[k]; h += `<div class="recipe">${icon(k)}×${r.n} <span class="arr">→</span> ${icon(r.out)}×1 <small>${r.time} s</small></div>`; }
        else h += '<div class="recipe muted">Fond : fer, cuivre' + (S.techs.semiconductors ? ', silicate' : '') + (S.techs.energy_storage ? ', lithium' : '') + (S.techs.titanium ? ', titane' : '') + '</div>';
        h += `<div class="row"><span>Entrée</span><b>${e.inItem && e.inCount ? icon(e.inItem) + e.inCount : '—'}</b></div>`;
        h += `<div class="row"><span>Sortie</span><b>${e.outItem && e.outCount ? icon(e.outItem) + e.outCount : '—'}</b></div>`;
        h += `<div class="row"><span>Cadence max</span><b>${G.machineRate(e).toFixed(0)} / min</b></div>`;
        h += bar(e.progress, 'hot');
        h += netLine(e);
        break;
      }
      case 'assembler': {
        if (e.recipe) {
          const r = G.RECIPES[e.recipe];
          const out = Object.keys(r.out)[0];
          const per = 60 * e.def.speed / r.time;
          h += `<div class="recipe">${Object.keys(r.in).map((k) => icon(k) + '×' + r.in[k]).join(' + ')} <span class="arr">→</span> ${icon(out)}×${r.out[out]} <small>${r.time / e.def.speed} s</small></div>`;
          h += `<div class="row"><span>Produit</span><b>${(per * r.out[out]).toFixed(0)} ${esc(G.ITEMS[out].short)} / min</b></div>`;
          h += `<div class="row"><span>Consomme</span><b>${Object.keys(r.in).map((k) => icon(k) + (per * r.in[k]).toFixed(0) + '/min').join(' ')}</b></div>`;
          h += `<div class="row"><span>Stock interne</span><b>${Object.keys(r.in).map((k) => icon(k) + (e.inputs[k] || 0)).join(' ')} → ${icon(out)}${e.outCount}</b></div>`;
          h += bar(e.progress);
        }
        h += netLine(e);
        break;
      }
      case 'solar': {
        const l = G.daylight();
        h += `<div class="row"><span>Production</span><b>${G.fmtPower(e.def.gen * l * (e.eff || 1))} (max ${G.fmtPower(e.def.gen * (e.eff || 1))})</b></div>`;
        if (e.eff < 1) h += '<div class="row warn"><span>Poussière</span><b>rendement 50 %</b></div>';
        h += netLine(e);
        break;
      }
      case 'accumulator':
        h += `<div class="row"><span>Charge</span><b>${G.fmtEnergy(e.charge)} / ${G.fmtEnergy(e.def.cap)}</b></div>` + bar(e.charge / e.def.cap, 'green');
        h += `<div class="row"><span>Débit max</span><b>${e.def.rate} kW</b></div>`;
        h += netLine(e);
        break;
      case 'pole': case 'base': {
        const n = e.net;
        if (n) {
          h += `<div class="row"><span>Production</span><b>${G.fmtPower(n.gen)} (max ${G.fmtPower(n.genMax)})</b></div>`;
          h += `<div class="row"><span>Consommation</span><b>${G.fmtPower(n.demand)}</b></div>`;
          h += `<div class="row"><span>Satisfaction</span><b class="${n.sat < 0.98 ? 'bad' : ''}">${Math.round(n.sat * 100)} %</b></div>`;
          if (n.cap) h += `<div class="row"><span>Batteries</span><b>${G.fmtEnergy(n.stored)} / ${G.fmtEnergy(n.cap)}</b></div>`;
          h += `<div class="row"><span>Machines</span><b>${n.consumers} · ${n.solars.length} panneaux · ${n.accs.length} accus</b></div>`;
        }
        break;
      }
      case 'belt':
        h += `<div class="row"><span>Débit max</span><b>${(e.def.speed / G.BELT_SPACING).toFixed(1)} objets / s</b></div>`;
        h += `<div class="row"><span>Contenu</span><b>${e.items.map((i) => icon(i.t)).join('') || '—'}</b></div>`;
        break;
      case 'pad': {
        for (const k in G.SHIP_REQ) {
          h += `<div class="row"><span>${icon(k)} ${esc(G.ITEMS[k].name)}</span><b>${e.have[k]} / ${G.SHIP_REQ[k]}</b></div>` + bar(e.have[k] / G.SHIP_REQ[k], 'green');
        }
        break;
      }
    }
    return h;
  }

  function buildInfo() {
    const e = I().selected;
    const box = $('#info');
    infoFor = e;
    if (!e) { box.classList.remove('show'); return; }
    box.classList.add('show');
    const d = e.def;
    let h = `<div class="ihead"><img src="${G.buildingIcon(e.type)}" alt=""><div><b>${esc(d.name)}</b><small>${esc(d.desc || '')}</small></div><button class="x" id="iClose">✕</button></div>`;
    if (e.kind === 'assembler') {
      infoRecipe = e.recipe;
      h += '<div class="rgrid">';
      for (const rid of G.RECIPE_ORDER) {
        const r = G.RECIPES[rid];
        const un = !r.tech || G.S.techs[r.tech];
        const out = Object.keys(r.out)[0];
        h += `<button class="rbtn ${e.recipe === rid ? 'active' : ''} ${un ? '' : 'locked'}" data-r="${rid}" title="${esc(r.name)}">${icon(out)}<span>${esc(G.ITEMS[out].short)}</span></button>`;
      }
      h += '</div>';
    }
    h += '<div id="iDyn"></div>';
    h += '<div class="ibtns">';
    if (e.kind === 'pad') {
      h += '<button id="iTransfer" class="btn">Transférer depuis la base</button>';
      h += '<button id="iLaunch" class="btn launch">🚀 LANCER</button>';
    }
    if (e.kind === 'base') h += '<button id="iStock" class="btn">📦 Stock & fabrication</button>';
    if (d.rot) h += '<button id="iRot" class="btn">⟳ Pivoter</button>';
    if (!d.nobuild) h += '<button id="iCopy" class="btn">⧉ Copier</button>';
    if (!d.nobuild) h += '<button id="iDel" class="btn danger">⛏ Démolir</button>';
    h += '</div>';
    box.innerHTML = h;
    $('#iClose').onclick = () => { I().selected = null; buildInfo(); };
    box.querySelectorAll('.rbtn').forEach((b) => b.onclick = () => {
      const r = G.RECIPES[b.dataset.r];
      if (r.tech && !G.S.techs[r.tech]) { G.toast('Nécessite « ' + G.TECHS[r.tech].name + ' »', 'bad'); return; }
      G.setRecipe(e, b.dataset.r); buildInfo();
    });
    if ($('#iRot')) $('#iRot').onclick = () => { e.rot = (e.rot + 1) % 4; G.topologyChanged(); };
    if ($('#iCopy')) $('#iCopy').onclick = () => { const r = e.recipe || null; G.setTool(e.type); I().rot = e.rot; I().copyRecipe = r; };
    if ($('#iDel')) $('#iDel').onclick = () => { if (G.remove(e)) { G.audio && G.audio('remove'); I().selected = null; buildInfo(); } };
    if ($('#iStock')) $('#iStock').onclick = () => ui.openStock();
    if ($('#iTransfer')) $('#iTransfer').onclick = () => {
      let n = 0;
      for (const k in G.SHIP_REQ) {
        const want = G.SHIP_REQ[k] - e.have[k], take = Math.min(want, G.S.inv[k] || 0);
        if (take > 0) { e.have[k] += take; G.S.inv[k] -= take; n += take; }
      }
      G.toast(n ? n + ' composant(s) transféré(s)' : 'Aucun composant de vaisseau dans le stock de la base');
    };
    if ($('#iLaunch')) $('#iLaunch').onclick = () => {
      if (G.launch(e)) { G.toast('Séquence de lancement engagée !', 'good'); G.audio && G.audio('launch'); }
      else G.toast('Le vaisseau n\'est pas complet', 'bad');
    };
    refreshInfo();
  }
  function refreshInfo() {
    const e = I().selected;
    if (e !== infoFor || (e && !G.S.ents.has(e.id))) { if (e && !G.S.ents.has(e.id)) I().selected = null; buildInfo(); return; }
    if (!e) return;
    if (e.kind === 'assembler' && e.recipe !== infoRecipe) { buildInfo(); return; }
    const dyn = $('#iDyn');
    const h = infoDynamic(e);
    if (dyn._h !== h) { dyn.innerHTML = h; dyn._h = h; }
    const l = $('#iLaunch');
    if (l) { const ok = G.padComplete(e) && e.launchT < 0; l.classList.toggle('dis', !ok); }
  }

  // ---------- fenêtres ----------
  function openModal(title, html, cls) {
    const m = $('#modal');
    m.className = 'show ' + (cls || '');
    m.innerHTML = `<div class="mbox"><div class="mhead"><b>${title}</b><button class="x" id="mClose">✕</button></div><div class="mbody">${html}</div></div>`;
    $('#mClose').onclick = ui.closeModal;
    m.onclick = (ev) => { if (ev.target === m) ui.closeModal(); };
    ui.modalOpen = cls || 'generic';
  }
  ui.closeModal = function () { $('#modal').className = ''; $('#modal').innerHTML = ''; ui.modalOpen = null; };

  // recherche
  ui.openResearch = function () {
    openModal('🔬 Recherche', '<div id="techList" class="techs"></div>', 'research');
    renderResearch();
  };
  function renderResearch() {
    const S = G.S;
    let h = '';
    for (const id of G.TECH_ORDER) {
      const t = G.TECHS[id];
      const done = !!S.techs[id];
      const pre = t.pre.every((p) => S.techs[p]);
      const afford = G.canAfford(t.cost);
      h += `<div class="tech ${done ? 'done' : pre ? '' : 'locked'}">
        <div class="tname"><b>${esc(t.name)}</b>${done ? '<span class="tag ok">Débloquée</span>' : !pre ? `<span class="tag">Requiert : ${t.pre.filter((p) => !S.techs[p]).map((p) => esc(G.TECHS[p].name)).join(', ')}</span>` : ''}</div>
        <div class="tun">${esc(t.unlocks)}</div>
        ${done ? '' : `<div class="tcost">${costHTML(t.cost, 1, true)}</div><button class="btn ${pre && afford ? '' : 'dis'}" data-t="${id}">Rechercher</button>`}
      </div>`;
    }
    const L = $('#techList');
    if (!L || L._h === h) return;
    L._h = h;
    L.innerHTML = h;
    L.querySelectorAll('button[data-t]').forEach((b) => b.onclick = () => G.research(b.dataset.t));
  }
  ui.renderResearch = renderResearch;

  // stock
  ui.openStock = function () {
    openModal('📦 Stock de la base', '<div id="stockBody"></div>', 'stock');
    renderStock(true);
  };
  function renderStock(full) {
    const S = G.S;
    const body = $('#stockBody');
    if (!body) return;
    let h = '<h4>Inventaire</h4><div class="inv">';
    for (const k of G.ITEM_ORDER) {
      const v = S.inv[k] || 0;
      if (!v && !S.delivered[k] && !S.produced[k]) continue;
      const rd = G.rate('d', k), rp = G.rate('p', k);
      h += `<div class="invc">${icon(k, 'big')}<div><b>${G.fmt(v)}</b><small>${esc(G.ITEMS[k].name)}</small><small class="rates">produit ${Math.round(rp)}/min · livré ${Math.round(rd)}/min</small></div></div>`;
    }
    h += '</div><h4>Fabrication manuelle <small>(lente : ½ vitesse d\'un assembleur)</small></h4><div class="craft">';
    for (const rid of G.RECIPE_ORDER) {
      const r = G.RECIPES[rid];
      if (!r.hand) continue;
      const un = !r.tech || S.techs[r.tech];
      if (!un) continue;
      const out = Object.keys(r.out)[0];
      h += `<div class="crow">${icon(out, 'big')}<div class="cinfo"><b>${esc(r.name)}</b><span>${costHTML(r.in)}</span></div>
        <button class="btn ${G.canAfford(r.in) ? '' : 'dis'}" data-c="${rid}" data-n="1">+1</button>
        <button class="btn ${G.canAfford(r.in, 5) ? '' : 'dis'}" data-c="${rid}" data-n="5">+5</button></div>`;
    }
    h += '</div>';
    if (S.craft.length) {
      const q = {};
      for (const c of S.craft) q[c.r] = (q[c.r] || 0) + 1;
      h += `<div class="queue">En cours : ${Object.keys(q).map((k) => icon(Object.keys(G.RECIPES[k].out)[0]) + '×' + q[k]).join(' ')} ${bar(S.craft[0].p)}</div>`;
    }
    if (body._h === h) return;
    body._h = h;
    body.innerHTML = h;
    body.querySelectorAll('button[data-c]').forEach((b) => b.onclick = () => {
      const n = G.handCraft(b.dataset.c, Number(b.dataset.n));
      if (!n) G.toast('Ressources insuffisantes', 'bad');
      renderStock();
    });
  }

  // menu
  ui.openMenu = function () {
    const inp = I();
    openModal('☰ Menu', `
      <div class="menu">
        <button class="btn" id="mSave">💾 Sauvegarder maintenant</button>
        <label class="toggle"><input type="checkbox" id="mInstant" ${inp.instant ? 'checked' : ''}> Construire sans confirmation (✓)</label>
        <label class="toggle"><input type="checkbox" id="mSound" ${G.muted ? '' : 'checked'}> Sons</label>
        <button class="btn" id="mTuto">🎓 Revoir le tutoriel</button>
        <button class="btn" id="mHelp">❔ Aide & commandes</button>
        <button class="btn danger" id="mNew">🗑 Nouvelle partie</button>
        <p class="muted">Sauvegarde automatique toutes les 20 secondes.${G.lastSave ? ' Dernière : ' + new Date(G.lastSave).toLocaleTimeString() : ''}</p>
      </div>`);
    $('#mSave').onclick = () => { G.save(); G.toast('Partie sauvegardée', 'good'); ui.closeModal(); };
    $('#mInstant').onchange = (ev) => { inp.instant = ev.target.checked; G.saveSettings(); };
    $('#mSound').onchange = (ev) => { G.muted = !ev.target.checked; G.saveSettings(); };
    $('#mTuto').onclick = () => { G.S.tuto = 0; G.S.tutoDone = false; ui.closeModal(); G.refreshTutorial(true); };
    $('#mHelp').onclick = () => ui.openHelp();
    $('#mNew').onclick = () => {
      if (confirm('Effacer la partie en cours et recommencer ?')) { G.newGame(); ui.closeModal(); }
    };
  };
  ui.openHelp = function () {
    openModal('❔ Aide', `
      <div class="help">
      <h4>Commandes</h4>
      <ul>
        <li><b>Deux doigts</b> : déplacer la carte · <b>pincer</b> : zoomer.</li>
        <li><b>Sans outil</b> : touchez un bâtiment pour voir son état ; glissez un doigt pour déplacer la carte.</li>
        <li><b>Construire</b> : choisissez un bâtiment en bas, touchez la carte pour poser l'aperçu, glissez pour l'ajuster, puis ✓ (ou touchez l'aperçu).</li>
        <li><b>Tapis</b> : glissez le doigt pour tracer une ligne ; les virages se font automatiquement.</li>
        <li><b>⟳</b> pivote · <b>✕</b> annule · <b>⛏ Démolir</b> : touchez/glissez puis ✓ (matériaux remboursés).</li>
      </ul>
      <h4>Fonctionnement</h4>
      <ul>
        <li>Les foreuses, fours et assembleurs <b>sortent</b> leurs produits du côté de la <b>flèche</b> (vers un tapis ou directement dans une machine).</li>
        <li>Ils <b>reçoivent</b> les objets de tout tapis qui pointe vers eux.</li>
        <li>Tout ce qui arrive à la <b>base</b> rejoint le stock, utilisé pour construire et rechercher.</li>
        <li>Les machines doivent être dans la zone d'un <b>pylône</b> relié au réseau. Les panneaux solaires ne produisent pas la nuit : stockez l'énergie dans des <b>accumulateurs</b>.</li>
        <li>Les gisements <b>s'épuisent</b> : explorez en étendant votre réseau (chaque construction révèle les environs).</li>
      </ul>
      <h4>Icônes d'état</h4>
      <ul class="legend">
        <li><span class="lg" style="background:#c0392b">⚡</span> Pas d'électricité (clignote) · <span class="lg" style="background:#b7791f">⚡</span> électricité insuffisante</li>
        <li><span class="lg" style="background:#4a5262">…</span> En attente d'un ingrédient (l'icône montre lequel)</li>
        <li><span class="lg" style="background:#c46a1c">⇥</span> Sortie bloquée · <span class="lg" style="background:#6b2f2f">✕</span> Gisement épuisé</li>
        <li>Un tapis aux bords <b style="color:#e07a3c">orange</b> est saturé.</li>
      </ul>
      </div>`);
  };

  ui.openVictory = function () {
    openModal('🚀 Lancement réussi !', `
      <div class="victory">
        <p>Le vaisseau quitte l'atmosphère de la planète. Votre petite base est devenue un vaste complexe automatisé.</p>
        <p><b>Vaisseaux lancés : ${G.S.ships}</b> · Temps de jeu : ${Math.floor(G.S.time / 60)} min</p>
        <p>Vous pouvez continuer à développer librement votre usine et lancer d'autres vaisseaux.</p>
        <button class="btn" id="vOk">Continuer</button>
      </div>`, 'victory');
    $('#vOk').onclick = ui.closeModal;
  };

  // ---------- objectifs ----------
  ui.refreshObjective = function () {
    const box = $('#obj');
    const o = G.currentObjective();
    if (!o) { box.innerHTML = ''; return; }
    const [v, max] = o.prog();
    const f = Math.min(1, v / max);
    const h = `<div class="otitle"><span>🎯 ${esc(o.title)}</span><small>${G.S.objIndex + 1}/${G.OBJECTIVES.length}</small></div>
      <div class="odesc">${esc(o.desc)}</div>
      ${max > 1 ? `<div class="oprog">${bar(f, 'green')}<small>${Math.min(v, max)} / ${max}</small></div>` : ''}
      ${o.hint && !box.classList.contains('min') ? `<div class="ohint">💡 ${esc(o.hint)}</div>` : ''}`;
    const inner = $('#objInner');
    if (inner._h !== h) { inner.innerHTML = h; inner._h = h; }
  };

  // ---------- rafraîchissements ----------
  ui.refresh = function () {
    refreshToolbar();
    ui.refreshAction();
    refreshInfo();
  };
  let acc = 0;
  ui.tick = function (dt) {
    acc += dt;
    if (acc < 0.25) return;
    acc = 0;
    refreshTop();
    refreshToolbar();
    refreshInfo();
    ui.refreshObjective();
    if (ui.modalOpen === 'research') renderResearch();
    if (ui.modalOpen === 'stock') renderStock();
  };

  ui.init = function () {
    buildToolbar();
    $('#bResearch').onclick = () => ui.openResearch();
    $('#bStock').onclick = () => ui.openStock();
    $('#bHelp').onclick = () => ui.openHelp();
    $('#menuBtn').onclick = () => ui.openMenu();
    $('#res').onclick = () => ui.openStock();
    $('#objToggle').onclick = () => { $('#obj').classList.toggle('min'); $('#objInner')._h = null; ui.refreshObjective(); };
    document.querySelectorAll('#speed button').forEach((b) => b.onclick = () => { G.speed = Number(b.dataset.s); if (G.speed > 0) G.lastSpeed = G.speed; refreshSpeed(); });
    $('#bHome').onclick = () => { G.cam.x = G.W / 2 * G.T; G.cam.y = G.H / 2 * G.T; };
    refreshSpeed();
    ui.refresh();
    refreshTop();
    ui.refreshObjective();
  };
})();
