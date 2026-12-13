// Bellwardens of the Ninth Sky — pure tactics logic: unit factory, Dijkstra
// movement ranges, combat forecasts, threat zones and the AI planner.
// No DOM access: the Node test-suite imports this file directly, and the same
// planner drives both the enemy AI and the automated playthrough.

import { CLASSES, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let seq = 0;
export function createUnit(clsId, x, y, level = 1, mods = null) {
  const c = CLASSES[clsId];
  const hpBonus = (level - 1) * 4 + (mods && c.side === 'hero' ? mods.hp : 0);
  return {
    id: `u${++seq}-${clsId}`, cls: clsId, side: c.side,
    name: c.heroName || c.name, x, y, level, xp: 0,
    maxHp: c.hp + hpBonus, hp: c.hp + hpBonus,
    mp: 6, maxMp: 8,
    atk: c.atk + (level - 1), def: c.def, acc: c.acc, eva: c.eva,
    move: c.move, speed: c.speed, range: [...c.range],
    cd: 0, shield: 0, status: { burn: 0, stun: 0 },
    alive: true, acted: false, dmgDealt: 0, kills: 0, heals: 0, movedTiles: 0,
  };
}

export function inBounds(state, x, y) {
  return y >= 0 && y < state.map.grid.length && x >= 0 && x < state.map.grid[0].length;
}
export function terrainAt(state, x, y) {
  if (!inBounds(state, x, y)) return null;
  return TERRAIN[state.map.grid[y][x]];
}
export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}
function shrineAt(state, x, y) {
  return state.shrine && state.shrine.alive && state.shrine.x === x && state.shrine.y === y;
}

// Dijkstra over terrain costs. Allies can be passed through but not stopped on;
// opponents, the shrine and blocked terrain stop movement entirely.
// Returns Map "x,y" -> {x, y, cost, path:[[x,y],...]} including the start tile.
export function reachable(state, unit) {
  const movePoints = unit.move + (unit.side === 'hero' && state.mods ? state.mods.move : 0);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const t = terrainAt(state, nx, ny);
      if (!t || t.blocked || shrineAt(state, nx, ny)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > movePoints) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const cell = { x: nx, y: ny, cost, path: [...cur.path, [nx, ny]] };
        best.set(key(nx, ny), cell);
        frontier.push(cell);
      }
    }
  }
  // Cannot end a move on an ally's tile.
  for (const [k, cell] of [...best]) {
    const occupant = unitAt(state, cell.x, cell.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// All tiles whose Manhattan distance from `from` is within [min, max].
export function rangeTiles(state, from, min, max) {
  const tiles = [];
  for (let y = 0; y < state.map.grid.length; y++) {
    for (let x = 0; x < state.map.grid[0].length; x++) {
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d >= min && d <= max) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function aoeTiles(state, center, r = 1) {
  const tiles = [];
  for (let y = center.y - r; y <= center.y + r; y++) {
    for (let x = center.x - r; x <= center.x + r; x++) {
      if (inBounds(state, x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

const KIND_BONUS = { basic: 0, push: 3, pierce: 2, aoe: 1, toll: 0, slam: -1, venom: -2 };

// Full combat forecast: hit chance, damage range, crit, modifier list and the
// defender's counterattack (if any). opts: {kind, counter, from} where `from`
// overrides the attacker's tile (the AI evaluates hypothetical positions).
export function forecast(state, att, def, opts = {}) {
  const kind = opts.kind || 'basic';
  const from = opts.from || att;
  const mods = [];
  const attTerrain = terrainAt(state, from.x, from.y);
  const defTerrain = terrainAt(state, def.x, def.y);
  const d = dist(from, def);
  let hit = att.acc - def.eva;
  if (att.side === 'hero' && state.mods && state.mods.hit) { hit += state.mods.hit; mods.push(`Relic +${state.mods.hit} hit`); }
  if (attTerrain && attTerrain.height && !(defTerrain && defTerrain.height)) { hit += 10; mods.push('High ground +10 hit'); }
  if (defTerrain && defTerrain.height && !(attTerrain && attTerrain.height)) { hit -= 5; mods.push('Target on high ground −5'); }
  if (defTerrain && defTerrain.cover && kind !== 'pierce') {
    const cover = d > 1 ? defTerrain.cover : Math.floor(defTerrain.cover / 2);
    if (cover) { hit -= cover; mods.push(`${defTerrain.name} cover −${cover}`); }
  }
  if (kind === 'pierce') mods.push('Piercing: ignores cover');
  let dmgBonus = KIND_BONUS[kind] ?? 0;
  // Flanking: an ally of the attacker already stands beside the defender.
  const flanked = ['basic', 'push', 'pierce'].includes(kind) && state.units.some(
    (u) => u.alive && u.side === att.side && u.id !== att.id && dist(u, def) === 1);
  if (flanked) { hit += 10; dmgBonus += 2; mods.push('Flanking +10 hit, +2 dmg'); }
  hit = Math.max(35, Math.min(98, Math.round(hit)));
  let base = att.atk + dmgBonus - def.def;
  if (att.side === 'hero' && state.mods) base += state.mods.dmg;
  if (opts.counter) { base = Math.floor(base * 0.7); mods.push('Counterattack at 70%'); }
  const dmgMin = Math.max(1, base - 2);
  const dmgMax = Math.max(dmgMin, base + 2);
  let crit = 10 + (kind === 'pierce' ? 25 : 0);
  if (att.side === 'hero' && state.mods) crit += state.mods.crit;
  let counter = null;
  if (!opts.counter && !def.isShrine && def.alive && def.status.stun === 0 &&
      ['basic', 'push', 'pierce', 'venom'].includes(kind)) {
    const maxR = def.range[1] + (def.range[1] > 1 && defTerrain && defTerrain.height ? 1 : 0);
    if (d >= def.range[0] && d <= maxR) {
      counter = forecast(state, def, att, { kind: 'basic', counter: true });
    }
  }
  return { hit, dmgMin, dmgMax, avg: (dmgMin + dmgMax) / 2, crit, mods, counter, flanked };
}

export function expectedDamage(f) {
  return (f.hit / 100) * f.avg * (1 + f.crit / 200);
}

// Every tile the given side could attack next turn (move range + attack range).
export function threatTiles(state, side) {
  const set = new Set();
  for (const u of state.units) {
    if (!u.alive || u.side !== side) continue;
    for (const cell of reachable(state, u).values()) {
      const maxR = u.range[1] + (u.range[1] > 1 && terrainAt(state, cell.x, cell.y).height ? 1 : 0);
      for (const t of rangeTiles(state, cell, u.range[0], maxR)) set.add(key(t.x, t.y));
    }
  }
  return set;
}

// ------------------------------------------------------------------ AI brain
// Scores every (destination, action) pair: expected damage, kill bonuses,
// target priority (wounded, fragile, the shrine, the boss), ability value,
// terrain, and how much danger the destination invites. Ranged units keep
// their distance and retreat when badly hurt. Used for enemies in play and
// for the wardens in the automated playthrough.
export function choosePlan(state, unit) {
  const c = CLASSES[unit.cls];
  const ab = c.ability;
  const abilityReady = ab.kind !== 'none' && unit.cd <= 0 && unit.mp >= ab.cost;
  const opponents = state.units.filter((u) => u.alive && u.side !== unit.side);
  const targets = [...opponents];
  if (unit.side === 'enemy' && state.shrine && state.shrine.alive) targets.push(state.shrine);
  const allies = state.units.filter((u) => u.alive && u.side === unit.side);
  const hpFrac = unit.hp / unit.maxHp;
  const ranged = unit.range[0] > 1;
  let best = { score: -Infinity, dest: { x: unit.x, y: unit.y }, path: [[unit.x, unit.y]], action: null, reason: 'wait' };

  const targetValue = (t, f) => {
    let v = expectedDamage(f) * 2.2;
    if (f.dmgMin >= t.hp) v += 42;                       // guaranteed kill
    else if (f.avg >= t.hp) v += 26;                      // likely kill
    v += (1 - t.hp / t.maxHp) * 12;                       // finish the wounded
    if (t.isShrine) v += 16;                              // break the objective
    if (t.cls === 'mender' || t.cls === 'pyre') v += 7;   // fragile key pieces
    if (t.cls === 'cantor') v += 12;                      // focus the boss
    if (f.counter) v -= expectedDamage(f.counter) * 1.1;  // respect counters
    return v;
  };

  for (const cell of reachable(state, unit).values()) {
    const t = terrainAt(state, cell.x, cell.y);
    let position = (t.cover ? 3.5 : 0) + (t.height ? 3 : 0) - cell.cost * 0.12;
    // Danger: how many opponents could reach and hit this tile next turn.
    let danger = 0;
    let nearest = 99;
    for (const o of opponents) {
      const d = dist(cell, o);
      nearest = Math.min(nearest, d);
      if (d <= o.move + o.range[1]) danger += o.atk * 0.30;
      if (d === 1) danger += 4;
    }
    danger *= ranged ? (1.7 - hpFrac) : (1.25 - hpFrac * 0.5);
    if (ranged) position += Math.min(nearest, 4) * 1.6 - (nearest <= 1 ? 14 : 0);
    if (hpFrac < 0.35 && ranged) position += nearest * 2.2;   // retreat
    const base = position - danger;

    const consider = (score, action, reason) => {
      if (score > best.score) best = { score, dest: { x: cell.x, y: cell.y }, path: cell.path, action, reason };
    };

    // Move-only: close on the nearest target (or the shrine, for Husks).
    let goalDist = nearest;
    if (unit.side === 'enemy' && state.shrine && state.shrine.alive) {
      goalDist = Math.min(goalDist, dist(cell, state.shrine) + 1);
    }
    consider(base - goalDist * 3.2, null, 'advance');

    const maxBasic = unit.range[1] + (unit.range[1] > 1 && t.height ? 1 : 0);
    for (const target of targets) {
      const d = dist(cell, target);
      if (d >= unit.range[0] && d <= maxBasic) {
        const f = forecast(state, unit, target, { kind: 'basic', from: cell });
        consider(base + targetValue(target, f), { type: 'attack', kind: 'basic', targetId: target.id }, 'attack');
      }
      if (!abilityReady) continue;
      if (['push', 'pierce', 'venom'].includes(ab.kind) && d >= ab.range[0] && d <= ab.range[1]) {
        const f = forecast(state, unit, target, { kind: ab.kind, from: cell });
        let v = targetValue(target, f) + 3;
        if (ab.kind === 'push') {
          const nx = target.x + Math.sign(target.x - cell.x), ny = target.y + Math.sign(target.y - cell.y);
          const behind = terrainAt(state, nx, ny);
          if (!behind || behind.blocked || unitAt(state, nx, ny)) v += 9;  // slam setup
          if (state.shrine && dist(target, state.shrine) === 1) v += 6;    // shove off the shrine
        }
        if (ab.kind === 'pierce' && terrainAt(state, target.x, target.y).cover) v += 6;
        if (ab.kind === 'venom' && target.status && target.status.burn === 0) v += 7;
        consider(base + v, { type: 'ability', kind: ab.kind, targetId: target.id }, 'ability');
      }
    }

    if (abilityReady && ab.kind === 'heal') {
      for (const ally of allies) {
        if (dist(cell, ally) > ab.range[1] || ally.hp >= ally.maxHp * 0.78) continue;
        const healed = Math.min(14 + unit.level * 2, ally.maxHp - ally.hp);
        const v = healed * 1.7 + (ally.hp < ally.maxHp * 0.4 ? 22 : 0) + 8;
        consider(base + v, { type: 'ability', kind: 'heal', targetId: ally.id }, 'heal');
      }
    }
    if (abilityReady && (ab.kind === 'aoe' || ab.kind === 'toll')) {
      for (const center of rangeTiles(state, cell, ab.range[0], ab.range[1])) {
        const victims = aoeTiles(state, center, 1)
          .map((tile) => unitAt(state, tile.x, tile.y))
          .filter((v) => v && v.side !== unit.side);
        const shrineHit = state.shrine && state.shrine.alive && unit.side === 'enemy' &&
          Math.abs(state.shrine.x - center.x) <= 1 && Math.abs(state.shrine.y - center.y) <= 1;
        if (!victims.length && !shrineHit) continue;
        let v = victims.length * 5;
        for (const victim of victims) v += targetValue(victim, forecast(state, unit, victim, { kind: ab.kind, from: cell }));
        if (shrineHit) v += 18;
        consider(base + v, { type: 'ability', kind: ab.kind, targetTile: center }, 'aoe');
      }
    }
    if (abilityReady && ab.kind === 'slam') {
      const victims = opponents.filter((o) => dist(cell, o) === 1);
      if (victims.length) {
        let v = victims.length * 6;
        for (const victim of victims) v += targetValue(victim, forecast(state, unit, victim, { kind: 'slam', from: cell }));
        consider(base + v, { type: 'ability', kind: 'slam', targetTile: { x: cell.x, y: cell.y } }, 'slam');
      }
    }
  }
  return best;
}
