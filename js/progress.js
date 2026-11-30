'use strict';
// ============================================================
//  Progression : recherche, objectifs, tutoriel, événements
// ============================================================
(function () {
  const T = G.T, W = G.W;
  const $ = (s) => document.querySelector(s);
  const count = (pred) => { let n = 0; for (const e of G.S.ents.values()) if (pred(e)) n++; return n; };
  const del = (k) => G.S.delivered[k] || 0;

  // ---------- Recherche ----------
  G.research = function (id) {
    const S = G.S, t = G.TECHS[id];
    if (S.techs[id]) return;
    if (!t.pre.every((p) => S.techs[p])) { G.toast('Prérequis manquants', 'bad'); return; }
    if (!G.canAfford(t.cost)) { G.toast('Ressources insuffisantes dans la base', 'bad'); return; }
    G.pay(t.cost);
    S.techs[id] = 1;
    G.toast('Technologie débloquée : ' + t.name, 'good');
    G.audio && G.audio('tech');
    G.ui.renderResearch();
    G.ui.refresh();
  };

  // ---------- Objectifs ----------
  G.OBJECTIVES = [
    { title: 'Automatiser le fer', desc: 'Livrez 50 plaques de fer à la base grâce à une chaîne foreuse → four → base.',
      hint: 'Un four fond 30 plaques/min, autant qu\'une foreuse en extrait.', prog: () => [del('iron_plate'), 50], reward: { gear: 10 } },
    { title: 'Automatiser le cuivre', desc: 'Livrez 40 plaques de cuivre à la base.',
      hint: 'Le cuivre est le minerai orange. Même chaîne que pour le fer.', prog: () => [del('copper_plate'), 40], reward: { cable: 20 } },
    { title: 'Énergie solaire', desc: 'Raccordez 4 panneaux solaires au réseau électrique.',
      hint: 'Placez un pylône près des panneaux : il se relie automatiquement aux pylônes et à la base à moins de 8 cases.',
      prog: () => [count((e) => e.kind === 'solar' && e.net), 4], reward: { iron_plate: 30 } },
    { title: 'Recherche : Assemblage', desc: 'Ouvrez 🔬 Recherche et débloquez l\'Assemblage.',
      hint: 'Les ressources sont prélevées dans le stock de la base.', prog: () => [G.S.techs.assembly ? 1 : 0, 1] },
    { title: 'Engrenages automatiques', desc: 'Livrez 40 engrenages fabriqués par un assembleur.',
      hint: 'Posez un assembleur, choisissez la recette Engrenage, amenez-lui des plaques de fer et reliez sa sortie à la base.',
      prog: () => [del('gear'), 40], reward: { circuit: 5 } },
    { title: 'Alimenter plusieurs assembleurs', desc: 'Faites fonctionner 4 assembleurs en même temps.',
      hint: 'Débloquez la Logistique : les répartiteurs distribuent un tapis vers plusieurs machines. Pensez à l\'électricité !',
      prog: () => [G.S.maxWorking || 0, 4] },
    { title: 'Premiers circuits', desc: 'Recherchez l\'Électronique puis livrez 30 circuits à la base.',
      hint: 'Circuit = 1 plaque de fer + 3 câbles. Un assembleur à câbles alimente 1,5 assembleur à circuits.',
      prog: () => [del('circuit'), 30], reward: { circuit: 10 } },
    { title: 'Exploration', desc: 'Étendez votre réseau vers l\'extérieur pour découvrir un gisement de lithium.',
      hint: 'Chaque construction révèle ses environs. Les tapis et pylônes sont parfaits pour avancer.',
      prog: () => [G.S.discovered[4] ? 1 : 0, 1] },
    { title: 'Stockage d\'énergie', desc: 'Débloquez le stockage d\'énergie et construisez 3 accumulateurs pour tenir la nuit.',
      hint: 'Lithium (four) + cuivre + fer → batterie. 5 batteries par accumulateur.',
      prog: () => [count((e) => e.kind === 'accumulator'), 3] },
    { title: 'Semi-conducteurs', desc: 'Livrez 10 processeurs à la base.',
      hint: 'Recherchez les Semi-conducteurs. Le four transforme 2 silicates en 1 silicium.',
      prog: () => [del('processor'), 10] },
    { title: 'Métallurgie du titane', desc: 'Trouvez un gisement de titane loin de la base et livrez 30 plaques de titane.',
      hint: 'Le titane se trouve dans les zones reculées, souvent derrière des crevasses.',
      prog: () => [del('titanium_plate'), 30] },
    { title: 'Plateforme de lancement', desc: 'Recherchez l\'Astronautique et construisez la plateforme de lancement.',
      hint: 'Prévoyez de la place : elle occupe 5×5 cases.',
      prog: () => [count((e) => e.kind === 'pad'), 1] },
    { title: 'Assembler le vaisseau', desc: 'Acheminez 40 plaques de coque, 12 propulseurs et 6 modules de navigation vers la plateforme.',
      hint: 'Amenez les composants par tapis, ou utilisez « Transférer depuis la base » dans le panneau de la plateforme.',
      prog: () => {
        let v = 0, m = 0;
        for (const e of G.S.ents.values()) if (e.kind === 'pad') { let s = 0; for (const k in G.SHIP_REQ) s += Math.min(e.have[k], G.SHIP_REQ[k]); v = Math.max(v, s); }
        for (const k in G.SHIP_REQ) m += G.SHIP_REQ[k];
        if (G.S.ships > 0) v = m;
        return [v, m];
      } },
    { title: 'Décollage !', desc: 'Touchez la plateforme puis 🚀 LANCER.', prog: () => [G.S.ships > 0 ? 1 : 0, 1] },
  ];
  const FREE = { title: 'Mode libre', desc: '', hint: 'Agrandissez votre usine, optimisez vos chaînes et lancez d\'autres vaisseaux !', prog: () => [G.S.ships, G.S.ships + 1] };

  G.currentObjective = function () {
    const S = G.S;
    if (S.objIndex >= G.OBJECTIVES.length) { FREE.desc = 'Vaisseaux lancés : ' + S.ships + '. Continuez librement !'; return FREE; }
    return G.OBJECTIVES[S.objIndex];
  };

  function checkObjectives() {
    const S = G.S;
    S.maxWorking = Math.max(S.maxWorking || 0, G.workingAssemblers || 0);
    for (let guard = 0; guard < 3 && S.objIndex < G.OBJECTIVES.length; guard++) {
      const o = G.OBJECTIVES[S.objIndex];
      const [v, m] = o.prog();
      if (v < m) break;
      S.objIndex++;
      let msg = 'Objectif accompli : ' + o.title;
      if (o.reward) { G.refund(o.reward); msg += ' (bonus : ' + Object.keys(o.reward).map((k) => o.reward[k] + ' ' + G.ITEMS[k].short.toLowerCase()).join(', ') + ')'; }
      G.toast(msg, 'good');
      G.audio && G.audio('goal');
      const box = $('#obj'); box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
    }
  }

  // ---------- Tutoriel ----------
  function findOreSpot(type) {
    const S = G.S, c = W / 2;
    let best = null, bd = 1e9;
    for (let y = 2; y < G.H - 3; y++) for (let x = 2; x < W - 3; x++) {
      const k = y * W + x;
      if (!S.fog[k] || S.world.ore[k] !== type) continue;
      let ok = true;
      for (let j = 0; j < 2 && ok; j++) for (let i = 0; i < 2; i++) {
        const kk = (y + j) * W + x + i;
        if (S.world.ore[kk] !== type || S.occ[kk] || S.world.amt[kk] <= 0) { ok = false; break; }
      }
      if (!ok) continue;
      const d = Math.hypot(x - c, y - c);
      if (d < bd) { bd = d; best = { x, y, w: 2, h: 2 }; }
    }
    return best;
  }
  const baseRect = () => { for (const e of G.S.ents.values()) if (e.kind === 'base') return { x: e.x, y: e.y, w: 3, h: 3 }; return null; };
  const has = (k) => count((e) => e.kind === k) > 0;

  G.TUTORIAL = [
    { text: 'Bienvenue sur <b>Kepler-7b</b> ! Votre vaisseau s\'est posé ici avec une petite base. Exploitez la planète, bâtissez une usine automatisée et construisez un nouveau vaisseau pour repartir.<br><br>👆 <b>Deux doigts</b> pour déplacer la carte, <b>pincez</b> pour zoomer.', btn: 'C\'est parti !' },
    { text: 'Choisissez la <b>Foreuse</b> dans la barre du bas.', ui: '[data-tool="drill"]', done: () => G.input.tool === 'drill' || has('drill') },
    { text: 'Touchez le <b>gisement de fer</b> (bleu-gris) indiqué pour poser l\'aperçu, glissez pour l\'ajuster, puis validez avec <b>✓</b>. La flèche orange montre la sortie : ⟳ pour pivoter.', target: () => findOreSpot(1), done: () => count((e) => e.kind === 'drill' && e.tiles.some((k) => G.S.world.ore[k] === 1)) > 0 },
    { text: 'Construisez un <b>Four</b> près de la foreuse. Il fondra le minerai en plaques.', ui: '[data-tool="furnace"]', done: () => has('furnace') },
    { text: 'Choisissez le <b>Tapis roulant</b> et <b>glissez le doigt</b> depuis la sortie de la foreuse jusqu\'au four. (Une foreuse peut aussi sortir directement dans un four collé à sa flèche.)', ui: '[data-tool="belt"]', done: () => count((e) => e.kind === 'furnace' && (e.inCount > 0 || e.crafting || e.outCount > 0)) > 0 },
    { text: 'Le four produit des plaques de fer. Tracez un tapis de la <b>sortie du four</b> jusqu\'à la <b>base</b> : tout ce qui y arrive rejoint votre stock.', target: baseRect, done: () => del('iron_plate') > 0 },
    { text: 'Vos machines consomment de l\'électricité ⚡. Le générateur de la base ne suffira pas longtemps. Construisez un <b>Panneau solaire</b> et reliez-le avec un <b>Pylône</b> (zone bleue).', ui: '[data-tool="solar"]', done: () => count((e) => e.kind === 'solar' && e.net) > 0 },
    { text: 'Excellent ! Suivez maintenant les <b>objectifs</b> 🎯 en haut à gauche.<br>Touchez un bâtiment pour voir son état et ses cadences. Utilisez ⏸ ▶ ▶▶ pour régler la vitesse. La partie est sauvegardée automatiquement.', btn: 'Compris' },
  ];

  let lastStep = -1;
  G.refreshTutorial = function (force) {
    const S = G.S, box = $('#tuto');
    document.querySelectorAll('.tuto-hl').forEach((el) => el.classList.remove('tuto-hl'));
    if (S.tutoDone || S.tuto >= G.TUTORIAL.length) { box.classList.remove('show'); G.tutoTarget = null; return; }
    const st = G.TUTORIAL[S.tuto];
    if (st.done && st.done()) { S.tuto++; G.audio && G.audio('goal'); G.refreshTutorial(true); return; }
    if (st.ui) { const el = document.querySelector(st.ui); if (el) el.classList.add('tuto-hl'); }
    G.tutoTarget = st.target ? st.target() : null;
    if (lastStep !== S.tuto || force) {
      lastStep = S.tuto;
      box.innerHTML = `<div class="ttext">${st.text}</div><div class="tbtns"><button class="link" id="tSkip">Passer le tutoriel</button>${st.btn ? `<button class="btn" id="tNext">${st.btn}</button>` : `<small>Étape ${S.tuto}/${G.TUTORIAL.length - 2}</small>`}</div>`;
      box.classList.add('show');
      if (st.btn) $('#tNext').onclick = () => { S.tuto++; if (S.tuto >= G.TUTORIAL.length) S.tutoDone = true; G.refreshTutorial(true); };
      $('#tSkip').onclick = () => { S.tutoDone = true; G.refreshTutorial(true); };
    }
  };

  G.drawTutorialMarker = function (c, t) {
    const r = G.tutoTarget;
    if (!r) return;
    const x = r.x * T, y = r.y * T, w = r.w * T, h = r.h * T;
    const p = 0.5 + 0.5 * Math.sin(t * 4);
    c.strokeStyle = `rgba(255,220,90,${0.5 + 0.5 * p})`; c.lineWidth = 3;
    c.setLineDash([8, 6]); c.lineDashOffset = -t * 20;
    c.strokeRect(x - 4 - p * 4, y - 4 - p * 4, w + 8 + p * 8, h + 8 + p * 8);
    c.setLineDash([]);
    const ay = y - 18 - p * 10;
    c.fillStyle = '#ffd95a';
    c.beginPath(); c.moveTo(x + w / 2, ay + 14); c.lineTo(x + w / 2 - 11, ay); c.lineTo(x + w / 2 - 4, ay); c.lineTo(x + w / 2 - 4, ay - 14); c.lineTo(x + w / 2 + 4, ay - 14); c.lineTo(x + w / 2 + 4, ay); c.lineTo(x + w / 2 + 11, ay); c.closePath(); c.fill();
  };

  // ---------- Événements ----------
  let lastDeplete = 0;
  G.onDepleted = function (e) {
    const now = performance.now();
    if (now - lastDeplete < 8000) return;
    lastDeplete = now;
    G.toast('Une foreuse a épuisé son gisement : cherchez de nouveaux filons', 'bad');
  };
  G.onLaunched = function () {
    G.audio && G.audio('goal');
    G.ui.openVictory();
  };
  G.onBuilt = function () { G.refreshTutorial(); };

  let acc = 0;
  G.progressTick = function (dt) {
    acc += dt;
    if (acc < 0.5) return;
    acc = 0;
    checkObjectives();
    G.refreshTutorial();
  };
})();
