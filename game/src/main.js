// Bellwardens of the Ninth Sky — a turn-based tactics campaign.
// Four bell-wardens defend the sky-shrines from the Rust Husks across three maps:
// rout, shrine-hold, and a boss fight. Initiative turn order, terrain cover and
// height, flanking, hit-chance forecasts with counterattacks, status effects,
// an enemy AI that scores every reachable tile, XP, levels and a relic draft
// between battles. Plain canvas + WebAudio, no libraries, no network, offline.
//
// Modules: data.js (classes/maps/relics), logic.js (BFS, forecasts, AI planner),
// render.js (all canvas art), audio.js (synth SFX/music), rng.js (seeded RNG).
// This file owns game state, the activation flow, input, HUD and screens.

import { CLASSES, MAPS, RELICS, TERRAIN } from './data.js';
import { aoeTiles, choosePlan, createUnit, dist, forecast, key, rangeTiles, reachable, terrainAt, threatTiles, unitAt } from './logic.js';
import { bar, drawIcon, drawPortrait, drawTerrainTile, drawUnit, panel, rr, wrap } from './render.js';
import { Sfx } from './audio.js';
import { hashSeed, makeRng, pick, shuffle } from './rng.js';

const W = 1280, H = 800;
const BOARD = { x: 24, y: 132, tile: 66 };           // 11 x 8 grid -> 726 x 528
const RIGHT = { x: 770, w: 486 };
const SAVE_KEY = 'bellwardens-save-v1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const autotest = params.get('autotest') === '1';
const seedParam = params.get('seed');

const sfx = new Sfx();

const G = {
  screen: 'title',            // title | battle | draft | victory | defeat
  phase: 'idle',              // intro | hero | enemy | over
  mapIdx: 0, map: null, units: [], shrine: null,
  order: [], orderIdx: 0, round: 1, activeId: null,
  cursor: { x: 1, y: 3 }, hover: null, mouse: { x: 0, y: 0 },
  mode: 'move',               // move | attack | ability
  moved: false, threat: false, help: false, paused: false,
  log: [], floaters: [], particles: [], projectiles: [], buttons: [],
  banner: null, shake: 0, time: 0, busyUntil: 0, queue: [],
  seed: 7, rng: makeRng(7),
  relics: [], mods: freshMods(), stats: freshStats(),
  draftChoices: [], snapshot: null, frozen: false, instant: false,
  reinforceIdx: 0, result: null, startedAt: 0,
};

function freshMods() { return { dmg: 0, hit: 0, crit: 0, move: 0, hp: 0, heal: 0, shield: 0, xp: 0 }; }
function freshStats() { return { rounds: 0, kills: 0, deaths: 0, damage: 0, healing: 0, mapsWon: 0 }; }

// ---------------------------------------------------------------- state utils
const alive = (u) => u && u.alive;
const heroes = () => G.units.filter((u) => u.side === 'hero' && u.alive);
const enemies = () => G.units.filter((u) => u.side === 'enemy' && u.alive);
const byId = (id) => (id === 'shrine' ? G.shrine : G.units.find((u) => u.id === id));
const active = () => byId(G.activeId);
const cls = (u) => CLASSES[u.cls];
const tileCenter = (x, y) => ({ x: BOARD.x + x * BOARD.tile + BOARD.tile / 2, y: BOARD.y + y * BOARD.tile + BOARD.tile / 2 });
const stateView = () => ({ map: G.map, units: G.units, shrine: G.shrine, mods: G.mods });

function announce(text) { if (statusEl) statusEl.textContent = text; }
function log(text, color = '#cfd6e4') {
  G.log.push({ text, color });
  if (G.log.length > 40) G.log.shift();
}
function banner(text, sub = '', color = '#ffd98a', dur = 1.7) {
  G.banner = { text, sub, color, t: 0, dur };
}
function schedule(delay, fn) { G.queue.push({ at: G.time + delay, fn }); }
function busy(sec) { G.busyUntil = Math.max(G.busyUntil, G.time + sec); }
const isBusy = () => !G.instant && G.time < G.busyUntil;

function floater(x, y, text, color = '#fff', size = 22) {
  const c = tileCenter(x, y);
  G.floaters.push({ x: c.x + (G.rng() * 24 - 12), y: c.y - 34, text, color, size, t: 0, dur: 1.25 });
}
function burst(x, y, color, n = 16, speed = 130) {
  const c = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    const a = G.rng() * Math.PI * 2, v = speed * (0.35 + G.rng() * 0.85);
    G.particles.push({ x: c.x, y: c.y - 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, dur: 0.55 + G.rng() * 0.5, color, size: 2 + G.rng() * 4, grav: 260 });
  }
}

// ------------------------------------------------------------ campaign setup
function newCampaign(seed) {
  G.seed = seed;
  G.rng = makeRng(seed);
  G.relics = []; G.mods = freshMods(); G.stats = freshStats();
  G.mapIdx = 0;
  const roster = ['warden', 'archer', 'pyre', 'mender'].map((c) => ({ cls: c, level: 1, xp: 0 }));
  startMap(0, roster);
  log('The Ninth Bell tolls. The Husks are coming.', '#ffd98a');
}

function startMap(idx, roster) {
  const map = MAPS[idx];
  G.mapIdx = idx; G.map = map;
  G.units = [];
  roster.forEach((r, i) => {
    const [x, y] = map.heroes[i];
    const u = createUnit(r.cls, x, y, r.level, G.mods);
    u.xp = r.xp || 0;
    if (r.hp != null) u.hp = Math.max(1, Math.min(u.maxHp, r.hp));
    u.shield = G.mods.shield;
    G.units.push(u);
  });
  for (const e of map.enemies) G.units.push(createUnit(e.cls, e.x, e.y, e.lv || 1));
  G.shrine = map.shrine ? { id: 'shrine', isShrine: true, name: 'Ninth Bell Shrine', x: map.shrine.x, y: map.shrine.y, hp: map.shrine.hp, maxHp: map.shrine.hp, def: 1, eva: 0, alive: true, side: 'hero', cls: 'shrine', shield: 0, status: { burn: 0, stun: 0 } } : null;
  G.round = 1; G.order = []; G.orderIdx = 0; G.activeId = null;
  G.mode = 'move'; G.moved = false; G.phase = 'intro'; G.screen = 'battle';
  G.floaters = []; G.particles = []; G.projectiles = []; G.queue = [];
  G.reinforceIdx = 0; G.result = null; G.paused = false; G.help = false;
  G.cursor = { x: G.units[0].x, y: G.units[0].y };
  G.snapshot = {
    roster: roster.map((r) => ({ ...r })),
    relics: [...G.relics], mods: { ...G.mods }, stats: { ...G.stats },
  };
  saveGame(roster);
  banner(map.name.toUpperCase(), map.objective.text, '#ffd98a', 2.2);
  log(`— ${map.name}: ${map.objective.text}`, '#ffd98a');
  announce(`${map.name}. ${map.objective.text}`);
  if (G.instant) beginRound();
  else schedule(1.5, beginRound);
}

function saveGame(roster) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ seed: G.seed, mapIdx: G.mapIdx, roster, relics: G.relics, mods: G.mods, stats: G.stats }));
  } catch { /* storage unavailable (file://) — Continue simply stays disabled */ }
}
function loadSave() {
  try { const s = localStorage.getItem(SAVE_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}

// ------------------------------------------------------------- turn engine
function beginRound() {
  if (G.screen !== 'battle') return;
  // Reinforcements arrive at the start of their round.
  const waves = G.map.reinforcements || [];
  while (G.reinforceIdx < waves.length && waves[G.reinforceIdx].round <= G.round) {
    for (const e of waves[G.reinforceIdx].enemies) {
      // Spawn on the marked tile, or the nearest free tile if it is occupied.
      let spot = { x: e.x, y: e.y };
      if (unitAt(stateView(), spot.x, spot.y)) {
        outer: for (let r = 1; r <= 3; r++) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            const nx = e.x + dx, ny = e.y + dy;
            const t = terrainAt(stateView(), nx, ny);
            if (t && !t.blocked && !unitAt(stateView(), nx, ny)) { spot = { x: nx, y: ny }; break outer; }
          }
        }
      }
      const u = createUnit(e.cls, spot.x, spot.y, e.lv || 1);
      G.units.push(u);
      burst(spot.x, spot.y, '#ff9a5c', 18);
    }
    banner('REINFORCEMENTS', 'More Husks claw onto the island', '#ff9a5c', 1.5);
    log('Enemy reinforcements arrive!', '#ff9a5c');
    sfx.play('bell');
    G.reinforceIdx++;
  }
  if (checkEnd()) return;
  G.order = G.units.filter((u) => u.alive)
    .sort((a, b) => (b.speed + G.rng() * 0.01) - (a.speed + G.rng() * 0.01))
    .map((u) => u.id);
  for (const u of G.units) u.acted = false;
  G.orderIdx = 0;
  G.stats.rounds++;
  if (G.round > 1) banner(`ROUND ${G.round}`, objectiveLine(), '#a8c8ff', 1.2);
  nextActivation();
}

function objectiveLine() {
  const o = G.map.objective;
  if (o.type === 'hold') return `Hold the shrine — round ${Math.min(G.round, o.holdRounds)} of ${o.holdRounds} · Shrine ${G.shrine.hp}/${G.shrine.maxHp} HP`;
  if (o.type === 'boss') { const b = enemies().find((u) => u.cls === 'cantor'); return b ? `Break the Rust Cantor — ${b.hp}/${b.maxHp} HP` : o.text; }
  return `Rout the Husks — ${enemies().length} remain`;
}

function nextActivation() {
  if (G.screen !== 'battle' || G.phase === 'over') return;
  if (checkEnd()) return;
  while (G.orderIdx < G.order.length) {
    const u = byId(G.order[G.orderIdx]);
    if (alive(u)) { startActivation(u); return; }
    G.orderIdx++;
  }
  G.round++;
  beginRound();
}

function startActivation(u) {
  G.activeId = u.id;
  G.mode = 'move'; G.moved = false;
  u.acted = false;
  if (u.cd > 0) u.cd--;
  u.mp = Math.min(u.maxMp, u.mp + 1);
  G.cursor = { x: u.x, y: u.y };
  announce(`${u.name}'s turn. ${u.side === 'hero' ? 'Move with click or arrows, then attack, use an ability, or wait.' : ''}`);
  // Burn ticks at the start of the victim's activation.
  if (u.status.burn > 0) {
    u.status.burn--;
    applyDamage(null, u, 4, { burn: true });
    floater(u.x, u.y, 'BURN 4', '#ff9a5c', 18);
    log(`${u.name} burns for 4.`, '#ff9a5c');
    if (!u.alive) { schedule(G.instant ? 0 : 0.7, endActivation); return; }
  }
  if (u.status.stun > 0) {
    u.status.stun--;
    floater(u.x, u.y, 'STUNNED', '#ffe066', 18);
    log(`${u.name} is stunned and loses the turn.`, '#ffe066');
    schedule(G.instant ? 0 : 0.8, endActivation);
    return;
  }
  if (u.side === 'hero') {
    G.phase = 'hero';
    sfx.play('select');
  } else {
    G.phase = 'enemy';
    schedule(G.instant ? 0 : 0.55, () => enemyAct(u));
  }
}

function endActivation() {
  const u = active();
  if (u) u.acted = true;
  G.activeId = null; G.mode = 'move';
  G.orderIdx++;
  if (checkEnd()) return;
  nextActivation();
}

function enemyAct(u) {
  if (!alive(u) || G.screen !== 'battle') { endActivation(); return; }
  const plan = choosePlan(stateView(), u);
  moveAlong(u, plan.path, () => {
    if (plan.action) performAction(u, plan.action, endActivation);
    else { floater(u.x, u.y, 'GUARD', '#9fb4d8', 15); u.shield += 4; endActivation(); }
  });
}

// Move a unit along a BFS path (animated unless instant), then call done().
function moveAlong(u, path, done) {
  const steps = (path || []).filter(([x, y]) => !(x === u.x && y === u.y));
  if (!steps.length) { done(); return; }
  if (G.instant) {
    const [x, y] = steps[steps.length - 1];
    u.x = x; u.y = y; u.movedTiles = (u.movedTiles || 0) + steps.length;
    done(); return;
  }
  u.animPath = steps; u.animT = 0; u.animFrom = { x: u.x, y: u.y };
  busy(steps.length * 0.16 + 0.1);
  sfx.play('step');
  schedule(steps.length * 0.16 + 0.05, () => {
    const [x, y] = steps[steps.length - 1];
    u.x = x; u.y = y; u.animPath = null; u.movedTiles = (u.movedTiles || 0) + steps.length;
    done();
  });
}

// --------------------------------------------------------------- combat
// action: {type:'attack'|'ability', kind, targetId?, targetTile?}
function performAction(u, action, done) {
  const kind = action.type === 'attack' ? 'basic' : action.kind;
  if (action.type === 'ability') {
    const ab = cls(u).ability;
    u.mp -= ab.cost; u.cd = ab.cd;
    banner(ab.name.toUpperCase(), u.name, cls(u).accent, 0.9);
  }
  const target = action.targetId ? byId(action.targetId) : null;
  const tile = action.targetTile || (target ? { x: target.x, y: target.y } : { x: u.x, y: u.y });
  const ranged = dist(u, tile) > 1 || kind === 'aoe' || kind === 'toll' || kind === 'heal';
  const impact = () => {
    resolveAction(u, kind, target, tile);
    schedule(G.instant ? 0 : 0.55, done);
  };
  if (G.instant) { impact(); return; }
  busy(0.75);
  if (ranged) {
    const a = tileCenter(u.x, u.y), b = tileCenter(tile.x, tile.y);
    G.projectiles.push({ x0: a.x, y0: a.y - 26, x1: b.x, y1: b.y - 20, t: 0, dur: 0.38, kind, color: cls(u).accent, onHit: impact });
    sfx.play(kind === 'aoe' || kind === 'toll' ? 'fire' : kind === 'heal' ? 'heal' : 'shoot');
  } else {
    u.lunge = { dx: Math.sign(tile.x - u.x), dy: Math.sign(tile.y - u.y), t: 0 };
    sfx.play('swing');
    schedule(0.22, impact);
  }
}

function resolveAction(u, kind, target, tile) {
  if (kind === 'heal') {
    const amount = 14 + u.level * 2 + (u.side === 'hero' ? G.mods.heal : 0);
    const healed = Math.min(amount, target.maxHp - target.hp);
    target.hp += healed; target.shield += 8;
    u.heals += healed; if (u.side === 'hero') G.stats.healing += healed;
    floater(target.x, target.y, `+${healed} HP`, '#7be495', 22);
    floater(target.x, target.y, 'SHIELD +8', '#a8c8ff', 15);
    burst(target.x, target.y, '#7be495', 18, 90);
    log(`${u.name} mends ${target.name} for ${healed} and raises a shield.`, '#7be495');
    gainXp(u, 15);
    return;
  }
  if (kind === 'aoe' || kind === 'toll' || kind === 'slam') {
    const center = kind === 'slam' ? { x: u.x, y: u.y } : tile;
    const victims = aoeTiles(stateView(), center, 1)
      .map((t) => unitAt(stateView(), t.x, t.y))
      .filter((v) => v && v.alive && v.side !== u.side);
    burst(center.x, center.y, kind === 'slam' ? '#c9a06a' : '#ff7a45', 42, 220);
    G.shake = Math.max(G.shake, kind === 'slam' ? 7 : 9);
    sfx.play('boom');
    log(`${u.name} unleashes ${cls(u).ability.name} — ${victims.length} caught!`, cls(u).accent);
    for (const v of victims) {
      strike(u, v, kind, { noCounter: true });
      if (v.alive && kind === 'aoe' && G.rng() < 0.7) { v.status.burn = Math.max(v.status.burn, 2); floater(v.x, v.y, 'BURNING', '#ff9a5c', 14); }
      if (v.alive && kind !== 'aoe' && G.rng() < 0.45) { v.status.stun = Math.max(v.status.stun, 1); floater(v.x, v.y, 'STUNNED', '#ffe066', 14); }
    }
    // Blasts and slams also batter the shrine if it stands in the area.
    if (u.side === 'enemy' && G.shrine && G.shrine.alive &&
        Math.abs(G.shrine.x - center.x) <= 1 && Math.abs(G.shrine.y - center.y) <= 1) {
      strike(u, G.shrine, kind, { noCounter: true });
      log('The blast cracks against the shrine!', '#ff8a7a');
    }
    return;
  }
  // Single-target: basic, push, pierce, venom.
  const result = strike(u, target, kind, {});
  if (result && target.alive && kind === 'venom') { target.status.burn = Math.max(target.status.burn, 2); floater(target.x, target.y, 'VENOMED', '#b6e36a', 14); }
  if (result && target.alive && kind === 'push') pushUnit(u, target);
  if (kind === 'push') { u.shield += 6; floater(u.x, u.y, 'SHIELD +6', '#a8c8ff', 14); }
  // Counterattack: defender still standing and attacker inside its range.
  if (target && target.alive && !target.isShrine && target.status.stun === 0 && result) {
    const [mn, mx] = target.range;
    const d = dist(target, u);
    const maxR = mx + (mx > 1 && terrainAt(stateView(), target.x, target.y).height ? 1 : 0);
    if (d >= mn && d <= maxR) {
      schedule(G.instant ? 0 : 0.45, () => {
        if (!target.alive || !u.alive) return;
        floater(target.x, target.y, 'COUNTER!', '#ffd98a', 16);
        strike(target, u, 'basic', { counter: true, noCounter: true });
      });
    }
  }
}

// One hit roll. Returns true if it connected.
function strike(att, def, kind, opts) {
  const f = forecast(stateView(), att, def, { kind, counter: opts.counter });
  const roll = G.rng() * 100;
  if (roll > f.hit) {
    floater(def.x, def.y, 'MISS', '#dfe6f2', 20);
    log(`${att.name} attacks ${def.name} — miss (${f.hit}% to hit).`);
    sfx.play('miss');
    return false;
  }
  const crit = G.rng() * 100 < f.crit;
  let dmg = f.dmgMin + Math.floor(G.rng() * (f.dmgMax - f.dmgMin + 1));
  if (crit) dmg = Math.round(dmg * 1.5);
  applyDamage(att, def, dmg, { crit });
  floater(def.x, def.y, crit ? `CRIT ${dmg}` : `${dmg}`, crit ? '#ffe066' : def.side === 'hero' ? '#ff8a7a' : '#ffffff', crit ? 28 : 23);
  burst(def.x, def.y, crit ? '#ffe066' : '#ffb199', crit ? 26 : 14, crit ? 200 : 130);
  if (crit) { G.shake = Math.max(G.shake, 6); sfx.play('crit'); } else sfx.play('hit');
  log(`${att.name} ${opts.counter ? 'counters' : 'hits'} ${def.name} for ${dmg}${crit ? ' (critical!)' : ''}.`, crit ? '#ffe066' : '#cfd6e4');
  gainXp(att, 10);
  return true;
}

function applyDamage(att, def, dmg, opts = {}) {
  let left = dmg;
  if (def.shield > 0) {
    const absorbed = Math.min(def.shield, left);
    def.shield -= absorbed; left -= absorbed;
    if (absorbed > 0) floater(def.x, def.y, `-${absorbed} shield`, '#a8c8ff', 14);
  }
  def.hp -= left;
  if (att) {
    att.dmgDealt += dmg;
    if (att.side === 'hero') G.stats.damage += dmg;
  }
  if (def.hp <= 0 && def.alive) killUnit(att, def);
}

function killUnit(att, def) {
  def.hp = 0; def.alive = false; def.dying = 0.0001;
  burst(def.x, def.y, def.side === 'hero' ? '#a8c8ff' : '#ff7a45', 34, 190);
  sfx.play('death');
  if (def.isShrine) { log('The Ninth Bell cracks and falls silent…', '#ff8a7a'); G.shake = 12; return; }
  log(`${def.name} falls!`, def.side === 'hero' ? '#ff8a7a' : '#7be495');
  if (att) { att.kills++; gainXp(att, 30); }
  if (def.side === 'enemy') G.stats.kills++; else G.stats.deaths++;
}

function pushUnit(att, def) {
  const dx = Math.sign(def.x - att.x), dy = Math.sign(def.y - att.y);
  const nx = def.x + dx, ny = def.y + dy;
  const t = terrainAt(stateView(), nx, ny);
  const occupant = unitAt(stateView(), nx, ny);
  if (!t || t.blocked || occupant || (G.shrine && G.shrine.alive && G.shrine.x === nx && G.shrine.y === ny)) {
    applyDamage(att, def, 4, {});
    floater(def.x, def.y, 'SLAMMED +4', '#ffd98a', 16);
    log(`${def.name} is slammed into an obstacle (+4).`, '#ffd98a');
  } else {
    def.x = nx; def.y = ny;
    floater(def.x, def.y, 'PUSHED', '#ffd98a', 15);
    log(`${att.name} shoves ${def.name} back.`, '#ffd98a');
  }
}

function gainXp(u, amount) {
  if (!u || u.side !== 'hero' || !u.alive) return;
  u.xp += amount + G.mods.xp;
  while (u.xp >= 100) {
    u.xp -= 100; u.level++;
    u.maxHp += 4; u.atk += 1; u.hp = Math.min(u.maxHp, u.hp + 12);
    floater(u.x, u.y, `LEVEL ${u.level}!`, '#ffe066', 24);
    burst(u.x, u.y, '#ffe066', 30, 160);
    log(`${u.name} reaches level ${u.level}!`, '#ffe066');
    sfx.play('level');
  }
}

// ------------------------------------------------------------- win / lose
function checkEnd() {
  if (G.screen !== 'battle' || G.phase === 'over') return G.phase === 'over';
  const o = G.map.objective;
  const wavesLeft = (G.map.reinforcements || []).length - G.reinforceIdx;
  let won = false, lost = false, why = '';
  if (!heroes().length) { lost = true; why = 'The wardens have fallen.'; }
  else if (G.shrine && !G.shrine.alive) { lost = true; why = 'The shrine was destroyed.'; }
  else if (o.type === 'rout' && !enemies().length && wavesLeft === 0) won = true;
  else if (o.type === 'boss' && !enemies().some((u) => u.cls === 'cantor')) won = true;
  else if (o.type === 'hold' && G.round > o.holdRounds) won = true;
  if (!won && !lost) return false;
  G.phase = 'over';
  if (lost) {
    banner('DEFEAT', why, '#ff8a7a', 2.4);
    log(`Defeat — ${why}`, '#ff8a7a');
    sfx.play('defeat');
    schedule(G.instant ? 0 : 1.6, () => { G.screen = 'defeat'; G.result = why; });
  } else {
    G.stats.mapsWon++;
    banner('VICTORY', `${G.map.name} is safe — for now`, '#7be495', 2.4);
    log(`Victory on ${G.map.name}!`, '#7be495');
    sfx.play('victory');
    schedule(G.instant ? 0 : 1.8, advanceCampaign);
  }
  return true;
}

function rosterNow(healFrac = 0.5) {
  return G.units.filter((u) => u.side === 'hero').map((u) => ({
    cls: u.cls, level: u.level, xp: u.xp,
    hp: u.alive ? Math.min(u.maxHp, u.hp + Math.round(u.maxHp * healFrac)) : Math.round(u.maxHp * 0.4),
  }));
}

function advanceCampaign() {
  if (G.mapIdx >= MAPS.length - 1) {
    G.screen = 'victory';
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    return;
  }
  // Relic draft: choose 1 of 3 not already owned.
  const pool = RELICS.filter((r) => !G.relics.includes(r.id));
  G.draftChoices = shuffle(G.rng, [...pool]).slice(0, 3);
  G.screen = 'draft';
  announce('Victory. Choose one relic to carry onward.');
}

function pickRelic(relic) {
  G.relics.push(relic.id);
  G.mods[relic.mod] += relic.amt;
  log(`Relic claimed: ${relic.name} — ${relic.desc}`, '#ffe066');
  sfx.play('level');
  startMap(G.mapIdx + 1, rosterNow(0.5));
}

// ------------------------------------------------------------ player input
function heroTargets(u, kind) {
  const ab = cls(u).ability;
  const range = kind === 'basic' ? u.range : ab.range;
  const maxR = range[1] + (range[1] > 1 && terrainAt(stateView(), u.x, u.y).height ? 1 : 0);
  return G.units.filter((v) => v.alive && v.side !== u.side && dist(u, v) >= range[0] && dist(u, v) <= maxR);
}

function tryTileAction(x, y) {
  if (G.screen !== 'battle' || G.phase !== 'hero' || isBusy() || G.paused || G.help) return;
  const u = active();
  if (!u) return;
  const clicked = unitAt(stateView(), x, y);
  if (G.mode === 'ability') {
    const ab = cls(u).ability;
    if (ab.kind === 'aoe' || ab.kind === 'toll') {
      const d = dist(u, { x, y });
      if (d >= ab.range[0] && d <= ab.range[1]) { performAction(u, { type: 'ability', kind: ab.kind, targetTile: { x, y } }, endActivation); return; }
    } else if (ab.kind === 'slam') {
      performAction(u, { type: 'ability', kind: 'slam', targetTile: { x: u.x, y: u.y } }, endActivation); return;
    } else if (ab.kind === 'heal') {
      if (clicked && clicked.side === 'hero' && dist(u, clicked) <= ab.range[1]) { performAction(u, { type: 'ability', kind: 'heal', targetId: clicked.id }, endActivation); return; }
    } else if (clicked && clicked.side === 'enemy' && heroTargets(u, 'ability').includes(clicked)) {
      performAction(u, { type: 'ability', kind: ab.kind, targetId: clicked.id }, endActivation); return;
    }
    sfx.play('deny');
    return;
  }
  // Attack mode, or move mode clicking an enemy in range: strike.
  if (clicked && clicked.side === 'enemy' && heroTargets(u, 'basic').includes(clicked)) {
    performAction(u, { type: 'attack', kind: 'basic', targetId: clicked.id }, endActivation);
    return;
  }
  if (G.mode === 'attack') { sfx.play('deny'); return; }
  // Move.
  if (!G.moved) {
    const reach = reachable(stateView(), u);
    const cell = reach.get(key(x, y));
    if (cell && cell.cost > 0) {
      G.moved = true;
      moveAlong(u, cell.path, () => { G.cursor = { x: u.x, y: u.y }; announce(`${u.name} moved. Attack, use an ability, or wait.`); });
      return;
    }
  }
  if (clicked) { G.cursor = { x, y }; sfx.play('click'); }
}

function waitAction() {
  if (G.phase !== 'hero' || isBusy()) return;
  const u = active();
  u.shield += 5; u.mp = Math.min(u.maxMp, u.mp + 2);
  floater(u.x, u.y, 'GUARD +5', '#a8c8ff', 16);
  log(`${u.name} waits behind a raised guard.`);
  sfx.play('click');
  endActivation();
}

function abilityButton() {
  const u = active();
  if (!u || G.phase !== 'hero' || isBusy()) return;
  const ab = cls(u).ability;
  if (u.cd > 0 || u.mp < ab.cost) { sfx.play('deny'); log(`${ab.name} is not ready (${u.cd > 0 ? `cooldown ${u.cd}` : `needs ${ab.cost} MP`}).`, '#ff8a7a'); return; }
  if (ab.kind === 'slam') { performAction(u, { type: 'ability', kind: 'slam', targetTile: { x: u.x, y: u.y } }, endActivation); return; }
  G.mode = G.mode === 'ability' ? 'move' : 'ability';
  sfx.play('click');
}

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  G.mouse = { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  const t = mouseTile();
  G.hover = t;
  if (t && G.screen === 'battle') G.cursor = t;
});
canvas.addEventListener('pointerdown', (e) => {
  sfx.ensure();
  const r = canvas.getBoundingClientRect();
  G.mouse = { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h) {
      if (!b.disabled) { sfx.play('click'); b.action(); }
      else sfx.play('deny');
      return;
    }
  }
  const t = mouseTile();
  if (t) tryTileAction(t.x, t.y);
});
function mouseTile() {
  const x = Math.floor((G.mouse.x - BOARD.x) / BOARD.tile);
  const y = Math.floor((G.mouse.y - BOARD.y) / BOARD.tile);
  return x >= 0 && x < 11 && y >= 0 && y < 8 ? { x, y } : null;
}

window.addEventListener('keydown', (e) => {
  sfx.ensure();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'm') { toggleMute(); return; }
  if (k === 'h') { G.help = !G.help; return; }
  if (G.screen === 'title') {
    if (k === 'enter') newCampaign(seedParam ? hashSeed(seedParam) : (Date.now() % 100000));
    return;
  }
  if (G.screen === 'draft') {
    const n = ['1', '2', '3'].indexOf(k);
    if (n >= 0 && G.draftChoices[n]) pickRelic(G.draftChoices[n]);
    return;
  }
  if (G.screen !== 'battle') return;
  if (k === 'escape') {
    if (G.help) G.help = false;
    else if (G.mode !== 'move') G.mode = 'move';
    else G.paused = !G.paused;
    return;
  }
  if (k === 'p') { G.paused = !G.paused; return; }
  if (G.paused || G.help) return;
  if (k === 't') { G.threat = !G.threat; return; }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    G.cursor = { x: Math.max(0, Math.min(10, G.cursor.x + dirs[k][0])), y: Math.max(0, Math.min(7, G.cursor.y + dirs[k][1])) };
    G.hover = G.cursor;
    return;
  }
  if (k === 'tab') {
    e.preventDefault();
    const list = G.units.filter((u) => u.alive);
    const cur = list.findIndex((u) => u.x === G.cursor.x && u.y === G.cursor.y);
    const next = list[(cur + 1) % list.length];
    if (next) { G.cursor = { x: next.x, y: next.y }; G.hover = G.cursor; }
    return;
  }
  if (G.phase !== 'hero' || isBusy()) return;
  if (k === 'enter') tryTileAction(G.cursor.x, G.cursor.y);
  else if (k === ' ') waitAction();
  else if (k === 'q') abilityButton();
  else if (k === 'e') { G.mode = G.mode === 'attack' ? 'move' : 'attack'; }
});

function toggleMute() {
  sfx.muted = !sfx.muted;
  if (sfx.muted) sfx.stopMusic(); else { sfx.ensure(); sfx.startMusic(); }
  log(sfx.muted ? 'Sound off.' : 'Sound on.');
}

// ------------------------------------------------------------------- update
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (!G.frozen && !G.paused) update(dt);
  draw();
}
function update(dt) {
  G.time += dt;
  // Scheduled callbacks (enemy turns, impacts, banners of state).
  for (let i = G.queue.length - 1; i >= 0; i--) {
    if (G.queue[i].at <= G.time) { const { fn } = G.queue[i]; G.queue.splice(i, 1); fn(); }
  }
  for (const p of G.projectiles) {
    p.t += dt;
    if (p.t >= p.dur && !p.done) { p.done = true; p.onHit(); }
  }
  G.projectiles = G.projectiles.filter((p) => !p.done);
  for (const f of G.floaters) { f.t += dt; f.y -= 34 * dt; }
  G.floaters = G.floaters.filter((f) => f.t < f.dur);
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; }
  G.particles = G.particles.filter((p) => p.t < p.dur);
  for (const u of G.units) {
    if (u.lunge) { u.lunge.t += dt * 3.2; if (u.lunge.t >= 1) u.lunge = null; }
    if (u.animPath) u.animT += dt / 0.16;
    if (u.dying) u.dying += dt;
  }
  if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
  G.shake = Math.max(0, G.shake - dt * 26);
}

// --------------------------------------------------------------------- draw
function button(x, y, w, h, label, action, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.save();
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = opts.disabled ? 'rgba(52,60,78,0.85)' : opts.active ? '#8a5a1e' : hover ? '#3d4c6e' : 'rgba(35,44,64,0.92)';
  ctx.fill();
  ctx.strokeStyle = opts.active ? '#ffd98a' : 'rgba(255,217,138,0.45)';
  ctx.lineWidth = opts.active ? 2 : 1;
  ctx.stroke();
  ctx.fillStyle = opts.disabled ? '#7d879c' : '#f2e9d8';
  ctx.font = `600 ${opts.size || 15}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
  G.buttons.push({ x, y, w, h, action, disabled: opts.disabled });
}

function draw() {
  G.buttons = [];
  ctx.save();
  if (G.shake > 0.2) ctx.translate((G.rng() - 0.5) * G.shake, (G.rng() - 0.5) * G.shake);
  drawBackdrop();
  if (G.map) drawBoard();
  if (G.screen === 'battle' || G.screen === 'draft' || G.screen === 'victory' || G.screen === 'defeat') {
    drawTopBar(); drawTurnOrder(); drawRightPanel(); drawBottomBar();
  }
  if (G.screen === 'title') drawTitle();
  if (G.screen === 'draft') drawDraft();
  if (G.screen === 'victory') drawVictory();
  if (G.screen === 'defeat') drawDefeat();
  if (G.banner && G.screen === 'battle') drawBanner();
  if (G.help) drawHelp();
  if (G.paused && G.screen === 'battle') drawPause();
  ctx.restore();
}

function drawBackdrop() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1b2440'); g.addColorStop(0.55, '#2c3358'); g.addColorStop(1, '#4a3a5e');
  ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
  // Stars and drifting sky-islands with cloud sea below.
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 70; i++) {
    const sx = (i * 173) % W, sy = (i * 97) % 300;
    ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 16;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 6; i++) {
    const ix = ((i * 263 + G.time * (4 + i)) % (W + 260)) - 130;
    const iy = 40 + (i * 61) % 150;
    ctx.fillStyle = 'rgba(24,30,52,0.85)';
    ctx.beginPath();
    ctx.ellipse(ix, iy, 62, 13, 0, 0, Math.PI * 2);
    ctx.moveTo(ix - 44, iy + 6); ctx.lineTo(ix, iy + 44); ctx.lineTo(ix + 44, iy + 6); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,217,138,0.8)';
    ctx.fillRect(ix - 3, iy - 16, 6, 12);
  }
  ctx.fillStyle = 'rgba(214,222,245,0.16)';
  for (let i = 0; i < 8; i++) {
    const cx = ((i * 211 + G.time * 9) % (W + 320)) - 160;
    ctx.beginPath(); ctx.ellipse(cx, 742 + (i % 3) * 22, 150, 30, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Moon.
  const mg = ctx.createRadialGradient(1170, 66, 6, 1170, 66, 70);
  mg.addColorStop(0, 'rgba(255,240,200,0.95)'); mg.addColorStop(0.35, 'rgba(255,240,200,0.35)'); mg.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(1170, 66, 70, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7ead0'; ctx.beginPath(); ctx.arc(1170, 66, 24, 0, Math.PI * 2); ctx.fill();
}

function drawBoard() {
  const { x: bx, y: by, tile } = BOARD;
  // Island slab under the grid.
  ctx.save();
  ctx.fillStyle = 'rgba(10,13,24,0.55)';
  rr(ctx, bx - 12, by - 8, tile * 11 + 24, tile * 8 + 34, 16); ctx.fill();
  ctx.fillStyle = '#3a2f28';
  ctx.beginPath();
  ctx.moveTo(bx - 8, by + tile * 8 + 16); ctx.lineTo(bx + tile * 5.5, by + tile * 8 + 74); ctx.lineTo(bx + tile * 11 + 8, by + tile * 8 + 16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)'; ctx.lineWidth = 2;
  rr(ctx, bx - 12, by - 8, tile * 11 + 24, tile * 8 + 24, 14); ctx.stroke();
  ctx.restore();

  const u = G.phase === 'hero' ? active() : null;
  const reach = u && !G.moved && G.mode === 'move' ? reachable(stateView(), u) : null;
  const attackSet = new Set();
  if (u && G.mode !== 'ability') for (const t of rangeTiles(stateView(), u, u.range[0], u.range[1] + (u.range[1] > 1 && terrainAt(stateView(), u.x, u.y).height ? 1 : 0))) attackSet.add(key(t.x, t.y));
  const abilitySet = new Set();
  if (u && G.mode === 'ability') {
    const ab = cls(u).ability;
    for (const t of rangeTiles(stateView(), u, ab.range[0], ab.range[1])) abilitySet.add(key(t.x, t.y));
  }
  const threatSet = G.threat && G.screen === 'battle' ? threatTiles(stateView(), 'enemy') : null;

  for (let y = 0; y < 8; y++) for (let x = 0; x < 11; x++) {
    const ch = G.map.grid[y][x];
    drawTerrainTile(ctx, ch, bx + x * tile, by + y * tile, tile, x, y, G.time);
    const px = bx + x * tile, py = by + y * tile;
    if (threatSet && threatSet.has(key(x, y))) { ctx.fillStyle = 'rgba(190,60,220,0.20)'; ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2); }
    if (reach && reach.has(key(x, y)) && reach.get(key(x, y)).cost > 0) {
      ctx.fillStyle = 'rgba(64,150,255,0.24)'; ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
      ctx.strokeStyle = 'rgba(140,200,255,0.85)'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
    }
    if (attackSet.has(key(x, y))) {
      const foe = unitAt(stateView(), x, y);
      ctx.fillStyle = foe && foe.side === 'enemy' ? 'rgba(255,70,50,0.40)' : 'rgba(255,70,50,0.20)';
      ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
      ctx.strokeStyle = foe && foe.side === 'enemy' ? '#ff6a55' : 'rgba(255,106,85,0.55)';
      ctx.lineWidth = foe && foe.side === 'enemy' ? 2.5 : 1.4;
      ctx.strokeRect(px + 3, py + 3, tile - 6, tile - 6);
    }
    if (abilitySet.has(key(x, y))) {
      ctx.fillStyle = 'rgba(255,150,50,0.22)'; ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
      ctx.strokeStyle = 'rgba(255,180,90,0.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
    }
  }

  // Path preview: dotted route + cost pips to the hovered destination.
  if (reach && G.hover) {
    const cell = reach.get(key(G.hover.x, G.hover.y));
    if (cell && cell.cost > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,233,176,0.95)';
      ctx.lineWidth = 3.5; ctx.setLineDash([2, 9]); ctx.lineCap = 'round';
      ctx.beginPath();
      cell.path.forEach(([px, py], i) => {
        const c = tileCenter(px, py);
        if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [px, py] of cell.path.slice(1)) {
        const c = tileCenter(px, py);
        ctx.fillStyle = '#ffe9b0';
        ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.fill();
      }
      const dest = tileCenter(G.hover.x, G.hover.y);
      rr(ctx, dest.x - 27, dest.y - 46, 54, 20, 10);
      ctx.fillStyle = 'rgba(13,17,32,0.92)'; ctx.fill();
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#ffe9b0'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(`MOVE ${cell.cost}`, dest.x, dest.y - 32);
      ctx.restore();
    }
  }

  // AoE blast preview around the cursor while targeting an area ability.
  if (u && G.mode === 'ability' && (cls(u).ability.kind === 'aoe' || cls(u).ability.kind === 'toll')) {
    for (const t of aoeTiles(stateView(), G.cursor, 1)) {
      const px = bx + t.x * tile, py = by + t.y * tile;
      ctx.fillStyle = 'rgba(255,90,30,0.45)'; ctx.fillRect(px + 1, py + 1, tile - 2, tile - 2);
      ctx.strokeStyle = '#ffb199'; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, tile - 6, tile - 6);
      const victim = unitAt(stateView(), t.x, t.y);
      if (victim && victim.side === 'enemy') {
        ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('✕', px + tile / 2, py + 16);
      }
    }
  }

  // Shrine.
  if (G.shrine && G.shrine.alive) {
    const c = tileCenter(G.shrine.x, G.shrine.y);
    ctx.save();
    ctx.shadowColor = '#ffd98a'; ctx.shadowBlur = 18 + Math.sin(G.time * 2.4) * 6;
    drawIcon(ctx, 'bell', c.x, c.y - 8, 44, '#ffd98a');
    ctx.restore();
    bar(ctx, c.x - 26, c.y + 20, 52, 7, G.shrine.hp / G.shrine.maxHp, '#ffd98a', '#3a2f1a');
    ctx.fillStyle = '#fff2d8'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(`SHRINE ${G.shrine.hp}`, c.x, c.y + 38);
  }

  // Cursor brackets.
  if (G.screen === 'battle') {
    const px = bx + G.cursor.x * tile, py = by + G.cursor.y * tile, L = 15;
    ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + tile - 3, py + 3, -1, 1], [px + 3, py + tile - 3, 1, -1], [px + tile - 3, py + tile - 3, -1, -1]]) {
      ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
    }
    ctx.stroke();
  }

  // Units, back row first.
  const sorted = [...G.units].sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    if (!unit.alive && (!unit.dying || unit.dying > 0.8)) continue;
    let cx, cy;
    if (unit.animPath && unit.animPath.length) {
      const idx = Math.min(unit.animPath.length - 1, Math.floor(unit.animT));
      const frac = Math.min(1, unit.animT - idx);
      const from = idx === 0 ? unit.animFrom : { x: unit.animPath[idx - 1][0], y: unit.animPath[idx - 1][1] };
      const to = { x: unit.animPath[idx][0], y: unit.animPath[idx][1] };
      const a = tileCenter(from.x, from.y), b = tileCenter(to.x, to.y);
      cx = a.x + (b.x - a.x) * frac; cy = a.y + (b.y - a.y) * frac - Math.sin(frac * Math.PI) * 7;
    } else {
      const c = tileCenter(unit.x, unit.y); cx = c.x; cy = c.y;
    }
    if (unit.lunge) {
      const s = Math.sin(Math.min(1, unit.lunge.t) * Math.PI) * 17;
      cx += unit.lunge.dx * s; cy += unit.lunge.dy * s;
    }
    ctx.save();
    if (!unit.alive) ctx.globalAlpha = Math.max(0, 1 - unit.dying / 0.8);
    if (unit.id === G.activeId) {
      ctx.strokeStyle = unit.side === 'hero' ? '#ffd98a' : '#ff6a55';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 22, 27 + Math.sin(G.time * 5) * 2.5, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawUnit(ctx, unit, cx, cy, tile, G.time, { dim: unit.acted && unit.id !== G.activeId });
    ctx.restore();
    if (unit.alive) {
      // HP bar + status pips.
      bar(ctx, cx - 24, cy + 25, 48, 7, unit.hp / unit.maxHp, unit.side === 'hero' ? '#57d977' : '#ff6a55', '#141824');
      if (unit.shield > 0) bar(ctx, cx - 24, cy + 33, 48 * Math.min(1, unit.shield / 16), 4, 1, '#7ab8ff', '#141824');
      ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 3;
      ctx.fillText(`${unit.hp}`, cx, cy + 24);
      ctx.shadowBlur = 0;
      let pipX = cx - 22;
      if (unit.status.burn > 0) { drawIcon(ctx, 'flame', pipX, cy - 30, 15, '#ff9a5c'); pipX += 16; }
      if (unit.status.stun > 0) { drawIcon(ctx, 'star', pipX, cy - 30, 15, '#ffe066'); pipX += 16; }
      if (unit.side === 'hero' && unit.level > 1) {
        ctx.fillStyle = '#ffe066'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'right';
        ctx.fillText(`Lv${unit.level}`, cx + 26, cy - 24);
      }
    }
  }

  // Projectiles, particles, floaters.
  for (const p of G.projectiles) {
    const f = Math.min(1, p.t / p.dur);
    const x = p.x0 + (p.x1 - p.x0) * f;
    const y = p.y0 + (p.y1 - p.y0) * f - Math.sin(f * Math.PI) * (p.kind === 'aoe' || p.kind === 'toll' ? 90 : 34);
    ctx.save();
    ctx.shadowColor = p.color; ctx.shadowBlur = 14;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, p.kind === 'aoe' || p.kind === 'toll' ? 9 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (G.rng() < 0.8) G.particles.push({ x, y, vx: (G.rng() - 0.5) * 30, vy: 20, t: 0, dur: 0.35, color: p.color, size: 2.5, grav: 0 });
  }
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.dur);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    ctx.globalAlpha = Math.min(1, 2.2 * (1 - f.t / f.dur));
    ctx.font = `800 ${f.size}px system-ui, sans-serif`;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,12,20,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawTopBar() {
  panel(ctx, 12, 10, W - 24, 48, { fill: 'rgba(16,20,36,0.88)' });
  drawIcon(ctx, 'bell', 42, 34, 30, '#ffd98a');
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '700 19px Georgia, serif';
  ctx.fillText('BELLWARDENS', 64, 27);
  ctx.fillStyle = '#9fb4d8'; ctx.font = '12px system-ui';
  ctx.fillText(`Map ${G.mapIdx + 1}/3 · ${G.map ? G.map.name : ''}`, 64, 46);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2e9d8'; ctx.font = '600 17px system-ui';
  ctx.fillText(G.map ? objectiveLine() : '', W / 2 + 40, 27);
  ctx.fillStyle = '#9fb4d8'; ctx.font = '12.5px system-ui';
  const phaseText = G.phase === 'hero' ? `▶ ${active()?.name || ''} to act` : G.phase === 'enemy' ? `▶ Enemy: ${active()?.name || ''}` : '';
  ctx.fillText(`Round ${G.round}   ${phaseText}   Seed ${G.seed}`, W / 2 + 40, 46);
  button(W - 252, 18, 72, 32, G.threat ? 'Threat ✓' : 'Threat', () => { G.threat = !G.threat; }, { active: G.threat, size: 13 });
  button(W - 172, 18, 72, 32, 'Help', () => { G.help = !G.help; }, { size: 13 });
  button(W - 92, 18, 72, 32, sfx.muted ? 'Unmute' : 'Mute', toggleMute, { size: 13 });
}

function drawTurnOrder() {
  const y = 64, h = 56;
  panel(ctx, 12, y, W - 24, h, { fill: 'rgba(16,20,36,0.82)' });
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9fb4d8'; ctx.font = '700 11px system-ui';
  ctx.fillText('TURN', 24, y + 19);
  ctx.fillText('ORDER', 24, y + 36);
  const ids = G.order.length ? G.order : G.units.filter((u) => u.alive).sort((a, b) => b.speed - a.speed).map((u) => u.id);
  const chipW = Math.min(104, (W - 130) / Math.max(1, ids.length));
  ids.forEach((id, i) => {
    const u = byId(id);
    if (!u) return;
    const x = 86 + i * chipW;
    const isActive = id === G.activeId;
    ctx.save();
    if (!u.alive || (u.acted && !isActive)) ctx.globalAlpha = 0.42;
    rr(ctx, x + 2, y + 5, chipW - 5, h - 10, 9);
    ctx.fillStyle = isActive ? 'rgba(138,90,30,0.95)' : u.side === 'hero' ? 'rgba(38,64,86,0.95)' : 'rgba(86,40,38,0.95)';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#ffe066' : u.side === 'hero' ? '#57b8d9' : '#ff8a6a';
    ctx.lineWidth = isActive ? 2.5 : 1.2;
    ctx.stroke();
    drawPortrait(ctx, u, x + 24, y + h / 2, 17);
    ctx.fillStyle = '#fff'; ctx.font = '700 11.5px system-ui'; ctx.textAlign = 'left';
    const label = u.side === 'hero' ? u.name
      : u.name.replace('Rust ', '').replace('Venom ', '').replace('Sky ', '').replace('The Rust ', '');
    ctx.fillText(label, x + 45, y + 20);
    bar(ctx, x + 45, y + 30, chipW - 54, 6, u.hp / u.maxHp, u.side === 'hero' ? '#57d977' : '#ff6a55', '#141824');
    ctx.fillStyle = '#cfd6e4'; ctx.font = '10px system-ui';
    ctx.fillText(`${u.hp}/${u.maxHp}`, x + 45, y + 45);
    if (u.acted && u.alive && !isActive) { ctx.fillStyle = '#7be495'; ctx.font = 'bold 13px system-ui'; ctx.fillText('✓', x + chipW - 18, y + 16); }
    ctx.restore();
  });
}

function focusUnit() {
  const hovered = unitAt(stateView(), G.cursor.x, G.cursor.y);
  if (hovered && hovered.alive) return hovered;
  if (G.shrine && G.cursor.x === G.shrine.x && G.cursor.y === G.shrine.y) return G.shrine;
  return active() || heroes()[0] || enemies()[0];
}

function currentForecast() {
  const u = G.phase === 'hero' ? active() : null;
  if (!u) return null;
  const target = unitAt(stateView(), G.cursor.x, G.cursor.y);
  if (G.mode === 'ability') {
    const ab = cls(u).ability;
    if (ab.kind === 'aoe' || ab.kind === 'toll') {
      const d = dist(u, G.cursor);
      if (d < ab.range[0] || d > ab.range[1]) return null;
      const victims = aoeTiles(stateView(), G.cursor, 1).map((t) => unitAt(stateView(), t.x, t.y)).filter((v) => v && v.alive && v.side === 'enemy');
      return { kind: ab.kind, aoe: victims.map((v) => ({ unit: v, f: forecast(stateView(), u, v, { kind: ab.kind }) })) };
    }
    if (ab.kind === 'heal' && target && target.side === 'hero' && dist(u, target) <= ab.range[1]) {
      return { kind: 'heal', unit: target, heal: 14 + u.level * 2 + G.mods.heal };
    }
    if (target && target.side === 'enemy' && heroTargets(u, 'ability').includes(target)) {
      return { kind: ab.kind, unit: target, f: forecast(stateView(), u, target, { kind: ab.kind }) };
    }
    return null;
  }
  if (target && target.side === 'enemy' && heroTargets(u, 'basic').includes(target)) {
    return { kind: 'basic', unit: target, f: forecast(stateView(), u, target, { kind: 'basic' }) };
  }
  return null;
}

function drawRightPanel() {
  const x = RIGHT.x, w = RIGHT.w, y = BOARD.y;
  panel(ctx, x, y, w, 528, { fill: 'rgba(16,20,36,0.90)' });
  const u = focusUnit();
  if (!u) return;
  const c = cls(u) || { name: 'Shrine', title: 'Objective', accent: '#ffd98a', desc: 'If the bell falls, the island falls.', ability: null };
  // Unit card.
  drawPortrait(ctx, u, x + 58, y + 58, 44);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = u.side === 'hero' ? '#aee6ff' : '#ffb199';
  ctx.font = '800 24px Georgia, serif';
  ctx.fillText(u.name, x + 116, y + 42);
  ctx.fillStyle = '#9fb4d8'; ctx.font = '13.5px system-ui';
  ctx.fillText(`${c.name} · ${c.title || ''}${u.level ? ` · Level ${u.level}` : ''}`, x + 116, y + 62);
  ctx.fillStyle = '#cfd6e4'; ctx.font = '13px system-ui';
  wrap(ctx, c.desc || '', x + 116, y + 80, w - 132, 16, 2);
  // HP / MP bars.
  bar(ctx, x + 20, y + 116, w - 40, 17, u.hp / u.maxHp, u.side === 'hero' ? '#57d977' : '#ff6a55', '#232a3e');
  ctx.fillStyle = '#fff'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(`HP ${u.hp} / ${u.maxHp}${u.shield ? `   ·   Shield ${u.shield}` : ''}`, x + w / 2, y + 129);
  if (u.maxMp) {
    bar(ctx, x + 20, y + 138, w - 40, 12, u.mp / u.maxMp, '#5aa2ff', '#232a3e');
    ctx.fillStyle = '#dceaff'; ctx.font = '700 11px system-ui';
    ctx.fillText(`MP ${u.mp} / ${u.maxMp}`, x + w / 2, y + 148);
  }
  if (u.atk != null) {
    const stats = [
      ['ATK', u.atk], ['DEF', u.def], ['MOVE', u.move + (u.side === 'hero' ? G.mods.move : 0)],
      ['RANGE', u.range[0] === u.range[1] ? `${u.range[0]}` : `${u.range[0]}–${u.range[1]}`],
      ['SPEED', u.speed], ['HIT', `${u.acc}`], ['EVADE', `${u.eva}`],
      ['XP', u.side === 'hero' ? `${u.xp}/100` : '—'],
    ];
    stats.forEach(([label, val], i) => {
      const sx = x + 20 + (i % 4) * ((w - 40) / 4), sy = y + 166 + Math.floor(i / 4) * 40;
      rr(ctx, sx + 2, sy, (w - 40) / 4 - 5, 34, 7);
      ctx.fillStyle = 'rgba(42,52,78,0.9)'; ctx.fill();
      ctx.fillStyle = '#8fa3c4'; ctx.font = '700 10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(label, sx + (w - 40) / 8, sy + 13);
      ctx.fillStyle = '#fff'; ctx.font = '800 16px system-ui';
      ctx.fillText(`${val}`, sx + (w - 40) / 8, sy + 29);
    });
    // Ability line (or the class trait for ability-less Husks/Wraiths).
    const ab = c.ability;
    if (ab && ab.kind !== 'none') {
      const ay = y + 252;
      rr(ctx, x + 20, ay, w - 40, 46, 9);
      ctx.fillStyle = 'rgba(74,52,24,0.85)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,217,138,0.55)'; ctx.stroke();
      drawIcon(ctx, ab.icon, x + 44, ay + 23, 30, c.accent);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffe9b0'; ctx.font = '800 15.5px system-ui';
      ctx.fillText(`${ab.name}  ·  ${ab.cost} MP${u.cd > 0 ? `  ·  cooldown ${u.cd}` : ''}`, x + 66, ay + 20);
      ctx.fillStyle = '#e8dcc2'; ctx.font = '12.5px system-ui';
      ctx.fillText(ab.desc, x + 66, ay + 38);
    } else if (ab) {
      const ay = y + 252;
      rr(ctx, x + 20, ay, w - 40, 46, 9);
      ctx.fillStyle = 'rgba(52,40,34,0.85)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,110,0.45)'; ctx.stroke();
      drawIcon(ctx, c.icon, x + 44, ay + 23, 30, c.accent);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffb199'; ctx.font = '800 15.5px system-ui';
      ctx.fillText(u.cls === 'wraith' ? 'Trait — Sky-Darter' : 'Trait — Rust Swarm', x + 66, ay + 20);
      ctx.fillStyle = '#e8dcc2'; ctx.font = '12.5px system-ui';
      ctx.fillText(u.cls === 'wraith'
        ? 'Move 6, evade 18: it strikes the wounded, then is gone.'
        : 'No special ability — it wins by surrounding you. Break the ring.', x + 66, ay + 38);
    }
    const statusBits = [];
    if (u.status.burn > 0) statusBits.push(`🔥 Burning (${u.status.burn})`);
    if (u.status.stun > 0) statusBits.push('✦ Stunned');
    if (u.shield > 0) statusBits.push(`🛡 Shield ${u.shield}`);
    if (statusBits.length) {
      ctx.fillStyle = '#ffd98a'; ctx.font = '600 13px system-ui'; ctx.textAlign = 'left';
      ctx.fillText(statusBits.join('    '), x + 20, y + 316);
    }
  }
  // Forecast / terrain box.
  const fy = y + 328;
  rr(ctx, x + 20, fy, w - 40, 104, 10);
  ctx.fillStyle = 'rgba(30,38,60,0.95)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.stroke();
  const fc = currentForecast();
  ctx.textAlign = 'left';
  if (fc && fc.aoe) {
    ctx.fillStyle = '#ffb199'; ctx.font = '800 15px system-ui';
    ctx.fillText(`${cls(active()).ability.name} — blast forecast`, x + 36, fy + 24);
    ctx.font = '13.5px system-ui'; ctx.fillStyle = '#f2e9d8';
    if (!fc.aoe.length) ctx.fillText('No enemies in the blast. Aim for a cluster!', x + 36, fy + 48);
    fc.aoe.slice(0, 3).forEach((v, i) => {
      ctx.fillText(`✕ ${v.unit.name} (${v.unit.hp} HP): ${v.f.hit}% hit · ${v.f.dmgMin}–${v.f.dmgMax} dmg${v.f.dmgMin >= v.unit.hp ? ' · LETHAL' : ''}`, x + 36, fy + 48 + i * 20);
    });
  } else if (fc && fc.kind === 'heal') {
    ctx.fillStyle = '#7be495'; ctx.font = '800 15px system-ui';
    ctx.fillText(`Mend ${fc.unit.name}`, x + 36, fy + 24);
    ctx.fillStyle = '#f2e9d8'; ctx.font = '13.5px system-ui';
    ctx.fillText(`Restores ${fc.heal} HP and grants Shield 8. No counterattack.`, x + 36, fy + 50);
  } else if (fc) {
    const f = fc.f;
    ctx.fillStyle = '#ffb199'; ctx.font = '800 15px system-ui';
    ctx.fillText(`${active().name} → ${fc.unit.name} (${fc.unit.hp} HP)`, x + 36, fy + 24);
    ctx.fillStyle = '#fff'; ctx.font = '800 17px system-ui';
    ctx.fillText(`${f.hit}% hit · ${f.dmgMin}–${f.dmgMax} damage · ${f.crit}% crit`, x + 36, fy + 50);
    ctx.fillStyle = '#9fb4d8'; ctx.font = '12.5px system-ui';
    ctx.fillText(f.mods.length ? f.mods.join(' · ') : 'No terrain or flanking modifiers', x + 36, fy + 70);
    if (f.dmgMin >= fc.unit.hp) {
      ctx.fillStyle = '#7be495'; ctx.font = '800 13.5px system-ui';
      ctx.fillText('Guaranteed kill — no counterattack.', x + 36, fy + 92);
    } else if (f.counter) {
      ctx.fillStyle = '#ff9a7a'; ctx.font = '700 13px system-ui';
      ctx.fillText(`⚠ Counterattack: ${f.counter.hit}% hit · ${f.counter.dmgMin}–${f.counter.dmgMax} damage back`, x + 36, fy + 92);
    } else {
      ctx.fillStyle = '#7be495'; ctx.font = '700 13px system-ui';
      ctx.fillText('No counterattack — they cannot reach you.', x + 36, fy + 92);
    }
  } else {
    const t = terrainAt(stateView(), G.cursor.x, G.cursor.y);
    ctx.fillStyle = '#ffe9b0'; ctx.font = '800 15px system-ui';
    ctx.fillText(t ? `${t.name}  (${G.cursor.x + 1}, ${G.cursor.y + 1})` : '—', x + 36, fy + 24);
    ctx.fillStyle = '#cfd6e4'; ctx.font = '13.5px system-ui';
    wrap(ctx, t ? t.desc : '', x + 36, fy + 48, w - 72, 18, 3);
  }
  // Combat log.
  const ly = fy + 116;
  ctx.fillStyle = '#8fa3c4'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('COMBAT LOG', x + 20, ly);
  ctx.font = '12.5px system-ui';
  G.log.slice(-4).forEach((entry, i) => {
    ctx.fillStyle = entry.color;
    const text = entry.text.length > 62 ? entry.text.slice(0, 61) + '…' : entry.text;
    ctx.fillText(text, x + 20, ly + 18 + i * 17);
  });
}

function drawBottomBar() {
  const y = 672;
  panel(ctx, 12, y, 742, 116, { fill: 'rgba(16,20,36,0.90)' });
  const u = G.phase === 'hero' ? active() : null;
  const ab = u ? cls(u).ability : null;
  button(28, y + 16, 150, 44, '⚔ Attack (E)', () => { G.mode = G.mode === 'attack' ? 'move' : 'attack'; },
    { disabled: !u, active: G.mode === 'attack' });
  button(190, y + 16, 196, 44, ab ? `✦ ${ab.name} (Q)` : '✦ Ability (Q)', abilityButton,
    { disabled: !u || u.cd > 0 || u.mp < (ab?.cost ?? 99), active: G.mode === 'ability' });
  button(398, y + 16, 150, 44, '🛡 Wait (Space)', waitAction, { disabled: !u });
  button(560, y + 16, 176, 44, G.threat ? 'Threat zone ✓ (T)' : 'Threat zone (T)', () => { G.threat = !G.threat; }, { active: G.threat, size: 14 });
  ctx.textAlign = 'left'; ctx.fillStyle = '#9fb4d8'; ctx.font = '13px system-ui';
  const hint = G.phase === 'hero'
    ? (G.mode === 'ability' ? `Choose a target for ${ab.name}. Esc cancels.`
      : G.mode === 'attack' ? 'Click a red-outlined enemy to strike. Esc cancels.'
      : `${u.name}: click a blue tile to move, a red enemy to attack. Arrows + Enter work too.`)
    : G.phase === 'enemy' ? 'Enemy turn — watch their plan unfold…' : 'The bell watches over the island.';
  ctx.fillText(hint, 28, y + 84);
  ctx.fillStyle = '#7286a8'; ctx.font = '12px system-ui';
  ctx.fillText('Tab cycle units · H help · P pause · M mute · Blue = move range · Red = attack range', 28, y + 104);
  // Relics owned, bottom-right.
  panel(ctx, RIGHT.x, y, RIGHT.w, 116, { fill: 'rgba(16,20,36,0.90)' });
  ctx.fillStyle = '#8fa3c4'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('RELICS CARRIED', RIGHT.x + 20, y + 24);
  if (!G.relics.length) {
    ctx.fillStyle = '#7286a8'; ctx.font = '13px system-ui';
    ctx.fillText('None yet — win a map', RIGHT.x + 20, y + 50);
    ctx.fillText('to draft one of three.', RIGHT.x + 20, y + 70);
  } else {
    G.relics.forEach((id, i) => {
      const r = RELICS.find((x) => x.id === id);
      const rx = RIGHT.x + 20 + i * 104;
      drawIcon(ctx, r.icon, rx + 15, y + 46, 30, '#ffe066');
      ctx.fillStyle = '#ffe9b0'; ctx.font = '700 11.5px system-ui';
      ctx.fillText(r.name, rx, y + 76);
      ctx.fillStyle = '#9fb4d8'; ctx.font = '10.5px system-ui';
      wrap(ctx, r.desc, rx, y + 91, 98, 12, 2);
    });
  }
  drawMinimap(RIGHT.x + RIGHT.w - 142, y + 14, 122, 88);
}

// Miniature island map: terrain tint, hero/enemy/shrine dots, cursor frame.
function drawMinimap(x, y, w, h) {
  if (!G.map) return;
  ctx.save();
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(10,13,24,0.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  const tw = w / 11, th = h / 8;
  const tint = { '.': '#3d5c3a', '=': '#7a6f58', 'F': '#2c4a30', 'H': '#6e6e66', 'R': '#5c584e', 'S': '#8a7a52', '#': '#4c4842', '~': '#4a74a8' };
  for (let ty = 0; ty < 8; ty++) for (let tx = 0; tx < 11; tx++) {
    ctx.fillStyle = tint[G.map.grid[ty][tx]] || '#3d5c3a';
    ctx.fillRect(x + tx * tw + 0.5, y + ty * th + 0.5, tw - 1, th - 1);
  }
  if (G.shrine && G.shrine.alive) {
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(x + (G.shrine.x + 0.5) * tw, y + (G.shrine.y + 0.5) * th, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const u of G.units) {
    if (!u.alive) continue;
    ctx.fillStyle = u.id === G.activeId ? '#ffe066' : u.side === 'hero' ? '#57b8d9' : '#ff6a55';
    ctx.beginPath();
    ctx.arc(x + (u.x + 0.5) * tw, y + (u.y + 0.5) * th, u.id === G.activeId ? 4.2 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  }
  ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 1.6;
  ctx.strokeRect(x + G.cursor.x * tw + 1, y + G.cursor.y * th + 1, tw - 2, th - 2);
  ctx.restore();
}

function drawBanner() {
  const b = G.banner;
  const f = Math.min(1, b.t / 0.25) * Math.min(1, Math.max(0, (b.dur - b.t) / 0.35));
  ctx.save();
  ctx.globalAlpha = f;
  const bw = 540, bx = (W - bw) / 2, by = 252;
  const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  g.addColorStop(0, 'rgba(12,15,28,0)'); g.addColorStop(0.18, 'rgba(12,15,28,0.88)');
  g.addColorStop(0.82, 'rgba(12,15,28,0.88)'); g.addColorStop(1, 'rgba(12,15,28,0)');
  ctx.fillStyle = g; ctx.fillRect(bx, by, bw, 104);
  ctx.fillStyle = b.color; ctx.textAlign = 'center';
  ctx.font = '800 44px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 8;
  ctx.fillText(b.text, W / 2, by + 52);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#e8dcc2'; ctx.font = '15px system-ui';
  ctx.fillText(b.sub, W / 2, by + 80);
  ctx.restore();
}

// ------------------------------------------------------------------ screens
function drawTitle() {
  drawTopBarTitle();
  // Menu panel over the posed battlefield.
  panel(ctx, 36, 150, 470, 512, { fill: 'rgba(13,17,32,0.90)' });
  drawIcon(ctx, 'bell', 271, 222, 74, '#ffd98a');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '800 45px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 10;
  ctx.fillText('BELLWARDENS', 271, 316);
  ctx.font = '600 21px Georgia, serif'; ctx.fillStyle = '#a8c8ff';
  ctx.fillText('of the Ninth Sky', 271, 346);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#cfd6e4'; ctx.font = '14.5px system-ui';
  wrap(ctx, 'Four wardens. Three sky-shrines. One rusting horde. Out-plan the Husks with terrain, flanking and the tolling bell.', 271, 380, 400, 20, 3);
  const save = loadSave();
  button(121, 448, 300, 52, '⚔  New Campaign', () => newCampaign(seedParam ? hashSeed(seedParam) : (Date.now() % 100000)), { size: 18 });
  button(121, 512, 300, 52, save ? `Continue — Map ${save.mapIdx + 1}` : 'Continue (no save)', () => {
    G.seed = save.seed; G.rng = makeRng(save.seed);
    G.relics = save.relics; G.mods = save.mods; G.stats = save.stats;
    startMap(save.mapIdx, save.roster);
  }, { disabled: !save, size: 17 });
  button(121, 576, 300, 52, 'How to Play', () => { G.help = true; }, { size: 17 });
  ctx.fillStyle = '#7286a8'; ctx.font = '12.5px system-ui';
  ctx.fillText(`Seed ${G.seed} · add ?seed=yourword for a fixed campaign`, 271, 642);
  drawTitleRoster();
}

// Right-hand title panel: the four wardens, the Rust, and the campaign arc.
function drawTitleRoster() {
  const x = RIGHT.x, w = RIGHT.w, y = BOARD.y;
  panel(ctx, x, y, w, 528, { fill: 'rgba(16,20,36,0.92)' });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '800 17px Georgia, serif';
  ctx.fillText('THE WARDENS', x + 24, y + 36);
  ['warden', 'archer', 'pyre', 'mender'].forEach((id, i) => {
    const c = CLASSES[id];
    const ry = y + 58 + i * 74;
    drawPortrait(ctx, { cls: id }, x + 44, ry + 26, 27);
    ctx.fillStyle = '#fff'; ctx.font = '800 16.5px system-ui';
    ctx.fillText(`${c.heroName} — ${c.name}`, x + 84, ry + 18);
    ctx.fillStyle = '#9fb4d8'; ctx.font = '12.5px system-ui';
    ctx.fillText(`HP ${c.hp} · ATK ${c.atk} · Move ${c.move} · Range ${c.range[0] === c.range[1] ? c.range[0] : c.range[0] + '–' + c.range[1]}`, x + 84, ry + 37);
    drawIcon(ctx, c.ability.icon, x + 92, ry + 56, 17, c.accent);
    ctx.font = '700 12.5px system-ui';
    let abilityLine = `${c.ability.name} — ${c.ability.desc}`;
    while (ctx.measureText(abilityLine).width > w - 140 && abilityLine.length > 10) {
      abilityLine = abilityLine.slice(0, -2).trimEnd() + '…';
    }
    ctx.fillStyle = c.accent;
    ctx.fillText(abilityLine, x + 106, ry + 60);
  });
  const ey = y + 370;
  ctx.fillStyle = '#ffb199'; ctx.font = '800 17px Georgia, serif';
  ctx.fillText('THE RUST', x + 24, ey);
  ['husk', 'spitter', 'brute', 'wraith', 'cantor'].forEach((id, i) => {
    const c = CLASSES[id];
    const ex = x + 52 + i * 88;
    drawPortrait(ctx, { cls: id }, ex, ey + 42, 26);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e9d8'; ctx.font = '700 11.5px system-ui';
    ctx.fillText(c.name.replace('Rust ', '').replace('Venom ', '').replace('Sky ', '').replace('The Rust ', ''), ex, ey + 84);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#9fb4d8'; ctx.font = '13.5px system-ui';
  wrap(ctx, 'Campaign: rout the landing → hold the shrine 5 rounds → break the Rust Cantor. Draft 1 of 3 relics after every victory.', x + 24, ey + 116, w - 48, 19, 3);
}

function drawTopBarTitle() {
  panel(ctx, 12, 10, W - 24, 48, { fill: 'rgba(16,20,36,0.88)' });
  drawIcon(ctx, 'bell', 42, 34, 30, '#ffd98a');
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '700 19px Georgia, serif';
  ctx.fillText('BELLWARDENS OF THE NINTH SKY', 64, 34);
  ctx.textAlign = 'right'; ctx.fillStyle = '#9fb4d8'; ctx.font = '13px system-ui';
  ctx.fillText('A turn-based tactics campaign · 3 maps · relic draft', W - 32, 34);
  ctx.textAlign = 'left';
}

function drawDraft() {
  ctx.fillStyle = 'rgba(8,10,20,0.62)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '800 40px Georgia, serif';
  ctx.fillText('THE BELL TOLLS — CHOOSE A RELIC', W / 2, 196);
  ctx.fillStyle = '#cfd6e4'; ctx.font = '16px system-ui';
  ctx.fillText(`${G.map.name} is safe. The wardens rest, mend, and claim one relic before the next island. (Keys 1–3)`, W / 2, 228);
  G.draftChoices.forEach((r, i) => {
    const x = 190 + i * 310, y = 262, w = 280, h = 250;
    const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
    panel(ctx, x, y, w, h, { fill: hover ? 'rgba(64,48,20,0.97)' : 'rgba(20,25,44,0.97)' });
    ctx.strokeStyle = hover ? '#ffe066' : 'rgba(255,217,138,0.5)'; ctx.lineWidth = hover ? 3 : 1.5;
    rr(ctx, x, y, w, h, 14); ctx.stroke();
    drawIcon(ctx, r.icon, x + w / 2, y + 66, 72, '#ffe066');
    ctx.fillStyle = '#ffe9b0'; ctx.font = '800 22px Georgia, serif';
    ctx.fillText(r.name, x + w / 2, y + 138);
    ctx.fillStyle = '#cfd6e4'; ctx.font = '14.5px system-ui';
    wrap(ctx, r.desc, x + w / 2, y + 168, w - 56, 20, 3);
    ctx.fillStyle = '#7286a8'; ctx.font = '700 13px system-ui';
    ctx.fillText(`Press ${i + 1}`, x + w / 2, y + h - 18);
    G.buttons.push({ x, y, w, h, action: () => pickRelic(r) });
  });
  // Roster strip.
  const roster = rosterNow(0.5);
  roster.forEach((r, i) => {
    const x = 250 + i * 205, y = 556;
    panel(ctx, x, y, 190, 96, { fill: 'rgba(16,20,36,0.92)' });
    const fake = { cls: r.cls, side: 'hero', name: CLASSES[r.cls].heroName };
    drawPortrait(ctx, fake, x + 38, y + 40, 30);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff'; ctx.font = '800 16px system-ui';
    ctx.fillText(CLASSES[r.cls].heroName, x + 76, y + 34);
    ctx.fillStyle = '#9fb4d8'; ctx.font = '12.5px system-ui';
    ctx.fillText(`${CLASSES[r.cls].name} · Lv${r.level}`, x + 76, y + 54);
    ctx.fillStyle = '#7be495'; ctx.font = '700 13px system-ui';
    ctx.fillText(`HP ${r.hp} after rest`, x + 76, y + 74);
  });
}

function grade() {
  const score = 100 - G.stats.rounds * 1.1 - G.stats.deaths * 9 + G.stats.kills;
  return score >= 92 ? 'S' : score >= 74 ? 'A' : score >= 54 ? 'B' : 'C';
}
function mvp() {
  return [...G.units.filter((u) => u.side === 'hero')].sort((a, b) => b.dmgDealt + b.heals - (a.dmgDealt + a.heals))[0];
}

function drawVictory() {
  ctx.fillStyle = 'rgba(8,10,20,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 270, 120, 740, 560, { fill: 'rgba(14,20,34,0.96)' });
  drawIcon(ctx, 'bell', W / 2, 196, 76, '#ffd98a');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7be495'; ctx.font = '800 41px Georgia, serif';
  ctx.fillText('THE NINTH BELL RINGS CLEAR', W / 2, 282);
  ctx.fillStyle = '#cfd6e4'; ctx.font = '16px system-ui';
  ctx.fillText('The Rust Cantor is broken and the sky-shrines stand. Campaign complete!', W / 2, 312);
  // Grade medallion.
  ctx.save();
  ctx.beginPath(); ctx.arc(W / 2, 392, 46, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a1e'; ctx.fill();
  ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#fff2d8'; ctx.font = '800 52px Georgia, serif';
  ctx.fillText(grade(), W / 2, 412);
  ctx.restore();
  ctx.fillStyle = '#9fb4d8'; ctx.font = '700 12px system-ui';
  ctx.fillText('CAMPAIGN GRADE', W / 2, 456);
  const m = mvp();
  const rows = [
    ['Rounds fought', G.stats.rounds], ['Husks shattered', G.stats.kills],
    ['Damage dealt', G.stats.damage], ['Healing done', G.stats.healing],
    ['Wardens fallen', G.stats.deaths], ['Relics claimed', G.relics.length],
  ];
  rows.forEach(([label, val], i) => {
    const x = 380 + (i % 3) * 190, y = 492 + Math.floor(i / 3) * 56;
    ctx.fillStyle = '#8fa3c4'; ctx.font = '700 11.5px system-ui';
    ctx.fillText(label.toUpperCase(), x + 60, y);
    ctx.fillStyle = '#fff'; ctx.font = '800 26px system-ui';
    ctx.fillText(`${val}`, x + 60, y + 30);
  });
  if (m) {
    ctx.fillStyle = '#ffe9b0'; ctx.font = '700 16px system-ui';
    ctx.fillText(`MVP — ${m.name} the ${cls(m).name}: ${m.dmgDealt} damage, ${m.kills} kills${m.heals ? `, ${m.heals} healing` : ''}`, W / 2, 622);
  }
  button(W / 2 - 250, 640, 230, 50, 'New Campaign', () => newCampaign((Date.now() % 100000)), { size: 17 });
  button(W / 2 + 20, 640, 230, 50, 'Title Screen', () => setupTitle(), { size: 17 });
}

function drawDefeat() {
  ctx.fillStyle = 'rgba(20,6,6,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 340, 210, 600, 380, { fill: 'rgba(26,14,18,0.96)' });
  ctx.textAlign = 'center';
  drawIcon(ctx, 'bell', W / 2, 292, 64, '#8a6a5a');
  ctx.fillStyle = '#ff8a7a'; ctx.font = '800 46px Georgia, serif';
  ctx.fillText('THE BELL FALLS SILENT', W / 2, 372);
  ctx.fillStyle = '#e8dcc2'; ctx.font = '16.5px system-ui';
  ctx.fillText(G.result || 'The wardens have fallen.', W / 2, 406);
  ctx.fillStyle = '#9fb4d8'; ctx.font = '14.5px system-ui';
  ctx.fillText(`Reached round ${G.round} of ${G.map.name}. The island remembers your plan — try another.`, W / 2, 436);
  button(W / 2 - 250, 486, 230, 52, 'Retry This Map', () => {
    G.relics = [...G.snapshot.relics]; G.mods = { ...G.snapshot.mods }; G.stats = { ...G.snapshot.stats };
    startMap(G.mapIdx, G.snapshot.roster.map((r) => ({ ...r })));
  }, { size: 17 });
  button(W / 2 + 20, 486, 230, 52, 'Title Screen', () => setupTitle(), { size: 17 });
}

function drawHelp() {
  ctx.fillStyle = 'rgba(6,8,16,0.78)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 190, 70, 900, 660, { fill: 'rgba(14,19,34,0.98)' });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '800 32px Georgia, serif';
  ctx.fillText('How to Play — Bellwardens of the Ninth Sky', 240, 124);
  const lines = [
    ['Goal', 'Win all 3 maps: rout the Husks, hold the shrine for 5 rounds, then break the Rust Cantor. Draft a relic after each victory.'],
    ['Turn order', 'Units act in SPEED order (bar at top). On a warden\'s turn: move once (blue tiles), then attack, use an ability, or Wait for Guard +5.'],
    ['Combat', 'Hover an enemy for the forecast: hit %, damage range, crit, modifiers, counterattack. Forest = cover (−20 to be hit). Hills = +10 hit and +1 range. Flanking (ally beside the target) = +10 hit, +2 damage.'],
    ['Classes', 'Bram the Warden shoves foes into hazards. Sella the Archer shoots 2–4 tiles (never adjacent). Ivo the Pyre Mage burns clusters. Mira the Mender heals and shields.'],
    ['Enemies', 'Husks swarm, Spitters venom from range, Brutes slam-stun everyone adjacent, Wraiths dart in fast. The Cantor tolls area stuns. They focus wounded, exposed wardens — and the shrine.'],
    ['Controls', 'Mouse: click tiles/enemies/buttons. Keys: Arrows/WASD cursor, Enter confirm, E attack mode, Q ability, Space wait, Tab cycle units, T threat zone, H help, P pause, M mute, Esc cancel/pause.'],
    ['Tips', 'Toggle the purple threat zone before ending a turn. Push Husks into the void. Keep Mira behind Bram. A guaranteed kill never draws a counterattack.'],
  ];
  let y = 166;
  for (const [head, body] of lines) {
    ctx.fillStyle = '#ffd98a'; ctx.font = '800 16px system-ui';
    ctx.fillText(head, 240, y);
    ctx.fillStyle = '#e6ecf7'; ctx.font = '14.5px system-ui';
    y += 22 + wrap(ctx, body, 240, y + 22, 800, 20, 3) + 14;
  }
  button(W / 2 - 110, 664, 220, 44, 'Close (H)', () => { G.help = false; }, { size: 16 });
}

function drawPause() {
  ctx.fillStyle = 'rgba(6,8,16,0.66)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 440, 230, 400, 340, { fill: 'rgba(14,19,34,0.98)' });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0'; ctx.font = '800 36px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, 300);
  ctx.fillStyle = '#9fb4d8'; ctx.font = '14px system-ui';
  ctx.fillText(`${G.map.name} · Round ${G.round} · Seed ${G.seed}`, W / 2, 330);
  button(W / 2 - 140, 356, 280, 48, 'Resume (P)', () => { G.paused = false; }, { size: 16 });
  button(W / 2 - 140, 416, 280, 48, 'Restart Map', () => {
    G.paused = false;
    G.relics = [...G.snapshot.relics]; G.mods = { ...G.snapshot.mods }; G.stats = { ...G.snapshot.stats };
    startMap(G.mapIdx, G.snapshot.roster.map((r) => ({ ...r })));
  }, { size: 16 });
  button(W / 2 - 140, 476, 280, 48, 'Abandon to Title', () => { G.paused = false; setupTitle(); }, { size: 16 });
}

// ------------------------------------------------------- staged shot scenes
function setupTitle() {
  G.screen = 'title'; G.phase = 'idle'; G.activeId = null; G.banner = null;
  G.mapIdx = 0; G.map = MAPS[0];
  G.units = [];
  const roster = ['warden', 'archer', 'pyre', 'mender'];
  roster.forEach((c, i) => { const [x, y] = MAPS[0].heroes[i]; G.units.push(createUnit(c, x, y, 2, G.mods)); });
  for (const e of MAPS[0].enemies) G.units.push(createUnit(e.cls, e.x, e.y, e.lv || 1));
  G.shrine = null;
  G.order = [...G.units].sort((a, b) => b.speed - a.speed).map((u) => u.id);
  announce('Bellwardens of the Ninth Sky. New Campaign, Continue, or How to Play.');
}

function stageShot(name) {
  G.seed = seedParam ? hashSeed(seedParam) : 7;
  G.rng = makeRng(G.seed);
  G.frozen = true;
  G.time = 1.35;
  if (name === 'cover') {
    setupTitle();
    // Pose a richer tableau: shrine map behind the menu, heroes advanced.
    G.map = MAPS[1]; G.mapIdx = 1;
    G.units = [];
    const pose = [['warden', 8, 4, 3], ['archer', 8, 1, 3], ['pyre', 8, 6, 3], ['mender', 9, 5, 3]];
    for (const [c, x, y, lv] of pose) G.units.push(createUnit(c, x, y, lv, G.mods));
    const foes = [['wraith', 9, 1], ['husk', 10, 2], ['brute', 10, 4], ['husk', 9, 6], ['spitter', 10, 6]];
    for (const [c, x, y] of foes) { const u = createUnit(c, x, y, 2); u.hp = Math.round(u.maxHp * 0.75); G.units.push(u); }
    G.shrine = { id: 'shrine', isShrine: true, name: 'Ninth Bell Shrine', x: 9, y: 3, hp: 42, maxHp: 50, def: 1, eva: 0, alive: true, side: 'hero', cls: 'shrine', shield: 0, status: { burn: 0, stun: 0 } };
    G.order = [...G.units].sort((a, b) => b.speed - a.speed).map((u) => u.id);
    G.relics = ['ember-heart'];
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ seed: G.seed, mapIdx: 1, roster: [], relics: [], mods: freshMods(), stats: freshStats() })); } catch { /* ignore */ }
    return;
  }
  if (name === 'battle' || name === 'attack') {
    G.relics = ['ember-heart', 'swift-boots'];
    G.mods = { ...freshMods(), dmg: 2, move: 1 };
    G.stats = { rounds: 7, kills: 9, deaths: 0, damage: 214, healing: 46, mapsWon: 1 };
    startMap(1, [
      { cls: 'warden', level: 3, xp: 40 }, { cls: 'archer', level: 3, xp: 65 },
      { cls: 'pyre', level: 2, xp: 80 }, { cls: 'mender', level: 3, xp: 20 },
    ]);
    G.queue = []; G.banner = null; G.round = 3; G.phase = 'hero';
    // Mid-battle tableau: advanced heroes, wounded enemies, statuses, shields.
    const place = (clsId, x, y, hpFrac) => { const u = G.units.find((v) => v.cls === clsId); u.x = x; u.y = y; u.hp = Math.round(u.maxHp * hpFrac); return u; };
    const bram = place('warden', 4, 4, 0.72); bram.shield = 6;
    const sella = place('archer', 3, 2, 0.9);
    const ivo = place('pyre', 3, 5, 0.64);
    const mira = place('mender', 2, 4, 1); mira.shield = 8;
    const foes = G.units.filter((u) => u.side === 'enemy');
    const foePose = [[6, 2, 0.55], [7, 4, 0.8], [8, 2, 0.45], [7, 5, 0.9], [9, 4, 1], [6, 6, 0.35]];
    foes.forEach((u, i) => { const p = foePose[i % foePose.length]; u.x = p[0]; u.y = p[1]; u.hp = Math.round(u.maxHp * p[2]); });
    if (foes[0]) foes[0].status.burn = 2;
    if (foes[3]) foes[3].status.stun = 1;
    if (G.shrine) { G.shrine.hp = 38; }
    G.order = [...G.units].filter((u) => u.alive).sort((a, b) => b.speed - a.speed).map((u) => u.id);
    G.log = [
      { text: 'Sella hits Rust Husk for 11 (critical!).', color: '#ffe066' },
      { text: 'Bram shoves Rust Husk back. SHIELD +6', color: '#ffd98a' },
      { text: 'Mira mends Bram for 20 and raises a shield.', color: '#7be495' },
      { text: 'Enemy reinforcements arrive!', color: '#ff9a5c' },
    ];
    if (name === 'battle') {
      // Archer selected: blue move range + red attack range + forecast on a foe.
      G.activeId = sella.id; G.moved = false; G.mode = 'move';
      const target = foes[0];
      G.cursor = { x: target.x, y: target.y }; G.hover = { x: 5, y: 2 };
      G.threat = false;
      floater(foes[1].x, foes[1].y, '11', '#ffffff', 23);
      burst(foes[1].x, foes[1].y, '#ffb199', 12, 120);
      for (const p of G.particles) p.t = 0.2;
      for (const f of G.floaters) f.t = 0.25;
    } else {
      // Pyre mage mid-cast: AoE blast preview over a cluster + damage numbers.
      ivo.x = 4; ivo.y = 5;
      if (foes[1]) { foes[1].x = 6; foes[1].y = 4; }
      if (foes[3]) { foes[3].x = 6; foes[3].y = 5; }
      if (foes[5]) { foes[5].x = 7; foes[5].y = 5; }
      G.activeId = ivo.id; G.moved = true; G.mode = 'ability';
      G.cursor = { x: 6, y: 5 }; G.hover = G.cursor;
      banner('PYRE BLOOM', 'Ivo the Pyre Mage', '#ff9a5c', 99);
      G.banner.t = 0.4;
      floater(6, 4, 'CRIT 16', '#ffe066', 27);
      floater(6, 5, '12', '#ffffff', 23);
      floater(7, 5, 'BURNING', '#ff9a5c', 15);
      burst(6, 5, '#ff7a45', 40, 220);
      burst(6, 4, '#ffe066', 18, 170);
      for (const p of G.particles) p.t = 0.22;
      for (const f of G.floaters) f.t = 0.3;
      const a = tileCenter(ivo.x, ivo.y), b = tileCenter(6, 5);
      G.projectiles = [{ x0: a.x, y0: a.y - 26, x1: b.x, y1: b.y - 20, t: 0.3, dur: 0.38, kind: 'aoe', color: '#ff9a5c', onHit: () => {} }];
    }
    return;
  }
  if (name === 'victory') {
    G.relics = ['ember-heart', 'swift-boots', 'bell-charm'];
    G.mods = { ...freshMods(), dmg: 2, move: 1, hit: 8 };
    G.stats = { rounds: 14, kills: 21, deaths: 1, damage: 486, healing: 118, mapsWon: 3 };
    startMap(2, [
      { cls: 'warden', level: 5, xp: 30 }, { cls: 'archer', level: 5, xp: 55 },
      { cls: 'pyre', level: 4, xp: 70 }, { cls: 'mender', level: 5, xp: 15 },
    ]);
    G.queue = []; G.banner = null; G.round = 5;
    const heroesPos = [[5, 3], [4, 1], [4, 5], [3, 3]];
    G.units.filter((u) => u.side === 'hero').forEach((u, i) => {
      u.x = heroesPos[i][0]; u.y = heroesPos[i][1];
      u.hp = Math.round(u.maxHp * [0.62, 0.85, 0.48, 0.9][i]);
      u.dmgDealt = [132, 158, 141, 55][i]; u.kills = [6, 7, 6, 2][i]; u.heals = i === 3 ? 118 : 0;
    });
    G.units.filter((u) => u.side === 'enemy').forEach((u, i) => { u.hp = Math.round(u.maxHp * 0.3); if (i > 2) { u.alive = false; u.hp = 0; } });
    G.order = G.units.filter((u) => u.alive).sort((a, b) => b.speed - a.speed).map((u) => u.id);
    G.screen = 'victory'; G.phase = 'over';
    return;
  }
  if (name === 'draft') {
    G.stats = { rounds: 4, kills: 7, deaths: 0, damage: 190, healing: 32, mapsWon: 1 };
    startMap(0, [
      { cls: 'warden', level: 2, xp: 40, hp: 38 }, { cls: 'archer', level: 2, xp: 65, hp: 30 },
      { cls: 'pyre', level: 2, xp: 80, hp: 22 }, { cls: 'mender', level: 2, xp: 20, hp: 36 },
    ]);
    G.queue = []; G.banner = null;
    G.draftChoices = [RELICS[0], RELICS[1], RELICS[4]];
    G.screen = 'draft';
    return;
  }
  setupTitle();
}

// ------------------------------------------------------------------ autotest
function runAutotest() {
  G.instant = true;
  newCampaign(7);
  // Buffed wardens so the scripted run exercises the full campaign arc quickly;
  // every move/attack still goes through the real planner, BFS and combat code.
  const buff = () => {
    for (const u of heroes()) { u.maxHp += 220; u.hp = u.maxHp; u.atk += 9; }
    if (G.shrine) { G.shrine.maxHp += 500; G.shrine.hp = G.shrine.maxHp; }
  };
  buff();
  let steps = 0, heroActions = 0, enemyActions = 0, sawDraft = 0, mapsSeen = new Set([0]);
  while (steps++ < 4000) {
    if (G.screen === 'victory') break;
    if (G.screen === 'defeat') break;
    if (G.screen === 'draft') { sawDraft++; pickRelic(G.draftChoices[0]); buff(); mapsSeen.add(G.mapIdx); continue; }
    if (G.queue.length) { const { fn } = G.queue.shift(); fn(); continue; }
    if (G.screen === 'battle' && G.phase === 'hero') {
      const u = active();
      const plan = choosePlan(stateView(), u);
      heroActions++;
      moveAlong(u, plan.path, () => {
        if (plan.action) performAction(u, plan.action, endActivation);
        else waitAction();
      });
      continue;
    }
    if (G.screen === 'battle' && G.phase === 'enemy') { enemyActions++; G.queue.push({ at: 0, fn: () => enemyAct(active()) }); continue; }
    break;
  }
  const pass = G.screen === 'victory' && sawDraft === 2 && G.stats.kills >= 15;
  const msg = `AUTOTEST ${pass ? 'PASS' : 'FAIL'} screen=${G.screen} maps=${[...mapsSeen].join(',')} drafts=${sawDraft} heroActions=${heroActions} kills=${G.stats.kills} rounds=${G.stats.rounds} grade=${grade()}`;
  console.log(msg);
  document.title = msg;
  announce(msg);
  window.__autotest = msg;
  G.instant = false;
}

// ---------------------------------------------------------------------- boot
G.seed = seedParam ? hashSeed(seedParam) : 7;
G.rng = makeRng(G.seed);
if (shotMode) stageShot(shotMode);
else if (autotest) runAutotest();
else setupTitle();

window.__game = { G, newCampaign, choosePlan, stateView, heroes, enemies, active, MAPS, CLASSES };
requestAnimationFrame(frame);
