'use strict';
// ============================================================
//  Données du jeu : objets, bâtiments, recettes, technologies
// ============================================================
const G = (window.G = {});

G.T = 32;                       // taille d'une case en pixels "monde"
G.W = 160; G.H = 160;           // taille de la carte en cases
G.DX = [1, 0, -1, 0];           // 0=Est 1=Sud 2=Ouest 3=Nord
G.DY = [0, 1, 0, -1];
G.SIM_HZ = 60;
G.DAY_LENGTH = 300;             // secondes de jeu pour un cycle jour/nuit complet
G.BELT_SPACING = 0.25;          // 4 objets maximum par case de tapis

// ---------- Objets ----------
G.ITEMS = {
  iron_ore:      { name: 'Minerai de fer',      short: 'Min. fer',   color: '#8fa1b6' },
  copper_ore:    { name: 'Minerai de cuivre',   short: 'Min. cuivre',color: '#d0814a' },
  stone:         { name: 'Silicate',            short: 'Silicate',   color: '#bfae8c' },
  lithium_ore:   { name: 'Minerai de lithium',  short: 'Min. lithium',color: '#cf9fe0' },
  titanium_ore:  { name: 'Minerai de titane',   short: 'Min. titane',color: '#79d3cc' },
  iron_plate:    { name: 'Plaque de fer',       short: 'Fer',        color: '#b9c4d0' },
  copper_plate:  { name: 'Plaque de cuivre',    short: 'Cuivre',     color: '#e08a4f' },
  silicon:       { name: 'Silicium',            short: 'Silicium',   color: '#5d6a8a' },
  lithium:       { name: 'Lithium',             short: 'Lithium',    color: '#e3c4ee' },
  titanium_plate:{ name: 'Plaque de titane',    short: 'Titane',     color: '#a8ece6' },
  gear:          { name: 'Engrenage',           short: 'Engrenage',  color: '#9aa3ad' },
  cable:         { name: 'Câble',               short: 'Câble',      color: '#e0954f' },
  circuit:       { name: 'Circuit électronique',short: 'Circuit',    color: '#4caf62' },
  battery:       { name: 'Batterie',            short: 'Batterie',   color: '#68d17c' },
  processor:     { name: 'Processeur',          short: 'Processeur', color: '#4b8fe0' },
  hull:          { name: 'Plaque de coque',     short: 'Coque',      color: '#c8d3de' },
  thruster:      { name: 'Propulseur',          short: 'Propulseur', color: '#f08a3c' },
  navmod:        { name: 'Module de navigation',short: 'Navigation', color: '#b07cf0' },
};
G.ITEM_ORDER = Object.keys(G.ITEMS);

// index de minerai dans la carte -> objet
G.ORES = [null, 'iron_ore', 'copper_ore', 'stone', 'lithium_ore', 'titanium_ore'];
G.ORE_NAMES = [null, 'Fer', 'Cuivre', 'Silicate', 'Lithium', 'Titane'];

// ---------- Recettes du four ----------
G.FURNACE = {
  iron_ore:     { out: 'iron_plate',     n: 1, time: 2,   tech: null },
  copper_ore:   { out: 'copper_plate',   n: 1, time: 2,   tech: null },
  stone:        { out: 'silicon',        n: 2, time: 3,   tech: 'semiconductors' },
  lithium_ore:  { out: 'lithium',        n: 1, time: 2.5, tech: 'energy_storage' },
  titanium_ore: { out: 'titanium_plate', n: 2, time: 4,   tech: 'titanium' },
};

// ---------- Recettes de l'assembleur ----------
G.RECIPES = {
  gear:      { name: 'Engrenage',   in: { iron_plate: 2 },                        out: { gear: 1 },      time: 1,   tech: null, hand: true },
  cable:     { name: 'Câble',       in: { copper_plate: 1 },                      out: { cable: 2 },     time: 1,   tech: null, hand: true },
  circuit:   { name: 'Circuit',     in: { iron_plate: 1, cable: 3 },              out: { circuit: 1 },   time: 2,   tech: 'electronics', hand: true },
  battery:   { name: 'Batterie',    in: { lithium: 1, copper_plate: 1, iron_plate: 1 }, out: { battery: 1 }, time: 3, tech: 'energy_storage' },
  processor: { name: 'Processeur',  in: { circuit: 2, silicon: 2, cable: 2 },     out: { processor: 1 }, time: 6,   tech: 'semiconductors' },
  hull:      { name: 'Plaque de coque', in: { titanium_plate: 2, iron_plate: 2 }, out: { hull: 1 },      time: 4,   tech: 'titanium' },
  thruster:  { name: 'Propulseur',  in: { gear: 3, titanium_plate: 2, circuit: 1 }, out: { thruster: 1 }, time: 6,  tech: 'astronautics' },
  navmod:    { name: 'Module de navigation', in: { processor: 2, battery: 2 },   out: { navmod: 1 },    time: 8,   tech: 'astronautics' },
};
G.RECIPE_ORDER = Object.keys(G.RECIPES);

// ---------- Bâtiments ----------
// kind : belt | splitter | junction | drill | furnace | assembler | solar | accumulator | pole | base | pad
G.BUILDINGS = {
  belt:        { name: 'Tapis roulant', kind: 'belt', w: 1, h: 1, cost: { iron_plate: 1 }, speed: 1.25, rot: true,
                 desc: 'Transporte les objets dans la direction de la flèche. Glissez le doigt pour tracer une ligne.' },
  fast_belt:   { name: 'Tapis rapide', kind: 'belt', w: 1, h: 1, cost: { iron_plate: 1, gear: 1 }, speed: 2.5, rot: true, tech: 'fast_belts',
                 desc: 'Deux fois plus rapide. Peut remplacer un tapis existant.' },
  splitter:    { name: 'Répartiteur', kind: 'splitter', w: 1, h: 1, cost: { iron_plate: 4, gear: 2 }, tech: 'logistics',
                 desc: 'Répartit les objets reçus alternativement vers les autres côtés.' },
  junction:    { name: 'Croisement', kind: 'junction', w: 1, h: 1, cost: { iron_plate: 3, gear: 2 }, tech: 'logistics',
                 desc: 'Permet à deux tapis de se croiser sans se mélanger.' },
  drill:       { name: 'Foreuse', kind: 'drill', w: 2, h: 2, cost: { iron_plate: 8, gear: 4 }, power: 50, time: 2, rot: true,
                 desc: 'Extrait le minerai sous elle (0,5/s). Sortie du côté de la flèche.' },
  adv_drill:   { name: 'Foreuse lourde', kind: 'drill', w: 2, h: 2, cost: { iron_plate: 10, gear: 6, circuit: 4 }, power: 120, time: 0.8, rot: true, tech: 'adv_drilling',
                 desc: 'Extrait 2,5× plus vite qu\'une foreuse classique.' },
  furnace:     { name: 'Four', kind: 'furnace', w: 2, h: 2, cost: { stone: 12, iron_plate: 2 }, power: 60, speed: 1, rot: true,
                 desc: 'Fond les minerais en plaques. Sortie du côté de la flèche.' },
  assembler:   { name: 'Assembleur', kind: 'assembler', w: 3, h: 3, cost: { iron_plate: 8, gear: 5, cable: 4 }, power: 75, speed: 1, rot: true, tech: 'assembly',
                 desc: 'Fabrique des composants selon la recette choisie.' },
  adv_assembler:{ name: 'Assembleur avancé', kind: 'assembler', w: 3, h: 3, cost: { iron_plate: 10, gear: 6, processor: 4 }, power: 150, speed: 2, rot: true, tech: 'adv_assembly',
                 desc: 'Fabrique deux fois plus vite.' },
  solar:       { name: 'Panneau solaire', kind: 'solar', w: 2, h: 2, cost: { iron_plate: 5, copper_plate: 5, cable: 4 }, gen: 60,
                 desc: 'Produit 60 kW en plein jour, rien la nuit.' },
  accumulator: { name: 'Accumulateur', kind: 'accumulator', w: 2, h: 2, cost: { iron_plate: 4, battery: 5 }, cap: 6000, rate: 300, tech: 'energy_storage',
                 desc: 'Stocke le surplus solaire (6 MJ) et le restitue la nuit.' },
  pole:        { name: 'Pylône', kind: 'pole', w: 1, h: 1, cost: { iron_plate: 1, cable: 2 }, supply: 3, reach: 8,
                 desc: 'Alimente les bâtiments proches (zone 7×7) et se relie aux pylônes à moins de 8 cases.' },
  pad:         { name: 'Plateforme de lancement', kind: 'pad', w: 5, h: 5, cost: { iron_plate: 80, gear: 40, circuit: 30, stone: 60 }, tech: 'astronautics',
                 desc: 'Reçoit les composants du vaisseau par tapis et l\'assemble.' },
  base:        { name: 'Base', kind: 'base', w: 3, h: 3, cost: {}, gen: 150, supply: 4, reach: 8, nobuild: true,
                 desc: 'Votre base. Tout ce qui y est livré rejoint le stock. Générateur de secours : 150 kW.' },
};
G.TOOL_ORDER = ['belt', 'fast_belt', 'splitter', 'junction', 'drill', 'adv_drill', 'furnace', 'assembler', 'adv_assembler', 'pole', 'solar', 'accumulator', 'pad'];

G.SHIP_REQ = { hull: 40, thruster: 12, navmod: 6 };

// ---------- Technologies ----------
G.TECHS = {
  logistics:      { name: 'Logistique', cost: { iron_plate: 30, gear: 15 }, pre: [],
                    unlocks: 'Répartiteur, Croisement' },
  assembly:       { name: 'Assemblage', cost: { iron_plate: 40, copper_plate: 30, gear: 10 }, pre: [],
                    unlocks: 'Assembleur (engrenages, câbles)' },
  electronics:    { name: 'Électronique', cost: { gear: 40, cable: 60 }, pre: ['assembly'],
                    unlocks: 'Recette : circuit électronique' },
  fast_belts:     { name: 'Tapis rapides', cost: { gear: 40, circuit: 20 }, pre: ['logistics', 'electronics'],
                    unlocks: 'Tapis rapide' },
  adv_drilling:   { name: 'Forage lourd', cost: { gear: 40, circuit: 30 }, pre: ['electronics'],
                    unlocks: 'Foreuse lourde' },
  energy_storage: { name: 'Stockage d\'énergie', cost: { circuit: 40, copper_plate: 40 }, pre: ['electronics'],
                    unlocks: 'Fonte du lithium, batteries, accumulateur' },
  semiconductors: { name: 'Semi-conducteurs', cost: { circuit: 40, stone: 40 }, pre: ['electronics'],
                    unlocks: 'Fonte du silicium, processeurs' },
  titanium:       { name: 'Métallurgie du titane', cost: { circuit: 40, battery: 20 }, pre: ['energy_storage'],
                    unlocks: 'Fonte du titane, plaques de coque' },
  adv_assembly:   { name: 'Assemblage avancé', cost: { processor: 15, gear: 40 }, pre: ['semiconductors'],
                    unlocks: 'Assembleur avancé (×2)' },
  astronautics:   { name: 'Astronautique', cost: { processor: 20, titanium_plate: 30, battery: 20 }, pre: ['titanium', 'semiconductors'],
                    unlocks: 'Plateforme de lancement, propulseurs, modules de navigation' },
};
G.TECH_ORDER = Object.keys(G.TECHS);

G.START_INV = { iron_plate: 90, copper_plate: 40, stone: 60, gear: 24, cable: 24 };

// ---------- Textes d'état des machines ----------
G.STATUS_TEXT = {
  working: 'En fonctionnement',
  low_power: 'Électricité insuffisante (ralenti)',
  no_power: 'Pas d\'électricité – placez un pylône à proximité',
  no_input: 'En attente de matières premières',
  output_full: 'Sortie bloquée – le tapis de sortie est saturé',
  depleted: 'Gisement épuisé – déplacez la foreuse',
  no_recipe: 'Aucune recette choisie',
  no_ore: 'Aucun minerai sous la foreuse',
  idle: 'Inactif',
};

G.fmt = function (n) {
  if (n >= 10000) return (n / 1000).toFixed(0) + 'k';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(Math.floor(n));
};
G.fmtPower = function (kw) {
  if (Math.abs(kw) >= 1000) return (kw / 1000).toFixed(2) + ' MW';
  return Math.round(kw) + ' kW';
};
G.fmtEnergy = function (kj) {
  if (kj >= 1000) return (kj / 1000).toFixed(1) + ' MJ';
  return Math.round(kj) + ' kJ';
};
