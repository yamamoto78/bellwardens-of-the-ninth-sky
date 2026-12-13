// Bellwardens of the Ninth Sky — static game data: terrain, classes, maps, relics.
// Pure data, no logic, so the Node test-suite can import it directly.

export const TERRAIN = {
  '.': { name: 'Sky Meadow', cost: 1, cover: 0, height: 0, blocked: false, desc: 'Open grass on a floating island. No cover, no bonus — just honest ground.' },
  '=': { name: 'Pilgrim Road', cost: 1, cover: 0, height: 0, blocked: false, desc: 'Worn white stone. Fast to cross, nothing to hide behind.' },
  'F': { name: 'Bellpine Forest', cost: 2, cover: 20, height: 0, blocked: false, desc: 'Cover: attackers suffer −20% hit against a unit here. Costs 2 move to enter.' },
  'H': { name: 'High Crag', cost: 2, cover: 0, height: 1, blocked: false, desc: 'High ground: +10% hit and +1 attack range for ranged units standing here. Costs 2 move.' },
  'R': { name: 'Old Ruins', cost: 1, cover: 12, height: 0, blocked: false, desc: 'Broken shrine stone. Light cover: attackers suffer −12% hit.' },
  'S': { name: 'Ninth Bell Shrine', cost: 99, cover: 0, height: 0, blocked: true, desc: 'The shrine itself. If its HP reaches 0 the island falls. Enemies will attack it — stand guard!' },
  '#': { name: 'Fallen Pillar', cost: 99, cover: 0, height: 0, blocked: true, desc: 'A toppled bell-tower. Impassable, and a fine thing to shove a Husk against.' },
  '~': { name: 'Open Sky', cost: 99, cover: 0, height: 0, blocked: true, desc: 'Nothing but cloud and a very long fall. Impassable — but perfect for knockback slams.' },
};

const noAbility = { name: '—', kind: 'none', cost: 99, cd: 0, range: [0, 0], icon: 'star', desc: '' };

export const CLASSES = {
  warden: {
    name: 'Warden', heroName: 'Bram', title: 'Shield of the Ninth Bell', side: 'hero',
    hp: 46, atk: 13, def: 5, acc: 88, eva: 6, move: 4, speed: 7, range: [1, 1],
    color: '#3f7fbf', accent: '#ffd98a', skin: '#e8b48c', hair: '#4a3220', icon: 'shield',
    desc: 'A wall with a bell on it. Shoves Husks into pillars, ruins and open sky.',
    ability: { name: 'Shield Slam', kind: 'push', cost: 3, cd: 2, range: [1, 1], icon: 'shield', desc: 'Heavy hit, knockback 1 tile (collision +4), gain Shield 6.' },
  },
  archer: {
    name: 'Archer', heroName: 'Sella', title: 'Eye of the High Crag', side: 'hero',
    hp: 32, atk: 12, def: 2, acc: 92, eva: 12, move: 5, speed: 10, range: [2, 4],
    color: '#3fae6a', accent: '#b6e36a', skin: '#c98a5e', hair: '#1e2a1e', icon: 'bow',
    desc: 'Shoots 2–4 tiles, never adjacent. Deadly from hills, helpless when cornered.',
    ability: { name: 'Piercing Shot', kind: 'pierce', cost: 3, cd: 2, range: [2, 5], icon: 'bow', desc: 'Range 2–5, ignores cover, +25% crit. One clean line through the rust.' },
  },
  pyre: {
    name: 'Pyre Mage', heroName: 'Ivo', title: 'Keeper of the Ember', side: 'hero',
    hp: 30, atk: 14, def: 1, acc: 86, eva: 8, move: 4, speed: 8, range: [2, 3],
    color: '#c6532e', accent: '#ff9a5c', skin: '#8a5a3c', hair: '#20140c', icon: 'flame',
    desc: 'Burns whole clusters at once. Fragile — keep Bram between Ivo and the horde.',
    ability: { name: 'Pyre Bloom', kind: 'aoe', cost: 4, cd: 3, range: [2, 4], icon: 'flame', desc: 'Blast a 3×3 area: full damage to every enemy inside, 70% to set them burning.' },
  },
  mender: {
    name: 'Mender', heroName: 'Mira', title: 'Hand of the Dawn Bell', side: 'hero',
    hp: 34, atk: 9, def: 3, acc: 90, eva: 10, move: 5, speed: 9, range: [1, 2],
    color: '#e8e2d2', accent: '#ffd98a', skin: '#f0c8a0', hair: '#8a5a2e', icon: 'cross',
    desc: 'Heals, shields, and rings a small bell that still hurts. The reason wardens last.',
    ability: { name: 'Dawn Mend', kind: 'heal', cost: 3, cd: 1, range: [0, 3], icon: 'cross', desc: 'Restore an ally\'s HP and grant Shield 8. Range 3, can target herself.' },
  },
  husk: {
    name: 'Rust Husk', title: 'Swarm of the Rust', side: 'enemy',
    hp: 30, atk: 11, def: 2, acc: 82, eva: 5, move: 4, speed: 6, range: [1, 1],
    color: '#8a5a40', accent: '#ff7a45', skin: '#6e4a34', hair: '#3a281c', icon: 'claw',
    desc: 'A pilgrim\'s armour, empty and angry. Weak alone, lethal in a ring around you.',
    ability: noAbility,
  },
  spitter: {
    name: 'Venom Spitter', title: 'Throat of the Rust', side: 'enemy',
    hp: 24, atk: 10, def: 1, acc: 84, eva: 8, move: 4, speed: 7, range: [2, 3],
    color: '#6a8a3a', accent: '#b6e36a', skin: '#7a9a4a', hair: '#2e3a1a', icon: 'drop',
    desc: 'Lobs burning venom from 2–3 tiles and retreats when wounded. Corner it.',
    ability: { name: 'Venom Glob', kind: 'venom', cost: 3, cd: 2, range: [2, 3], icon: 'drop', desc: 'Damage plus Burning for 2 turns.' },
  },
  brute: {
    name: 'Rust Brute', title: 'Fist of the Rust', side: 'enemy',
    hp: 48, atk: 14, def: 4, acc: 78, eva: 2, move: 3, speed: 4, range: [1, 1],
    color: '#7a3a2e', accent: '#ff6a55', skin: '#8a5a44', hair: '#2a1a12', icon: 'fist',
    desc: 'Slow, huge, and its slam stuns everyone standing next to it. Do not cluster.',
    ability: { name: 'Rust Slam', kind: 'slam', cost: 4, cd: 3, range: [0, 0], icon: 'fist', desc: 'Hits every adjacent enemy, 45% chance to stun each.' },
  },
  wraith: {
    name: 'Sky Wraith', title: 'Knife of the Rust', side: 'enemy',
    hp: 24, atk: 12, def: 1, acc: 88, eva: 18, move: 6, speed: 12, range: [1, 1],
    color: '#5a4a8a', accent: '#b49aff', skin: '#c9c2e8', hair: '#241c3e', icon: 'wing',
    desc: 'Fastest thing on the island and hard to hit. It hunts whoever is already bleeding.',
    ability: noAbility,
  },
  cantor: {
    name: 'The Rust Cantor', title: 'Voice of the Rust', side: 'enemy',
    hp: 110, atk: 15, def: 4, acc: 86, eva: 6, move: 3, speed: 6, range: [2, 3],
    color: '#4a2e3e', accent: '#ff5a7a', skin: '#9a7a6a', hair: '#1c1016', icon: 'bell',
    desc: 'It wears a cracked bell for a crown and sings wardens to their knees. Break it.',
    ability: { name: 'Dissonant Toll', kind: 'toll', cost: 4, cd: 3, range: [2, 4], icon: 'bell', desc: '3×3 blast at range 2–4, 45% chance to stun everyone caught.' },
  },
};

export const MAPS = [
  {
    name: 'Emberfall Landing',
    objective: { type: 'rout', text: 'Rout the Rust Husks' },
    grid: [
      '~~F....F~~.',
      '.H..==...H.',
      '....==..F..',
      '..F.==..R..',
      '..F.==..R..',
      '....==..F..',
      '.H..==...H.',
      '~~F....F~~.',
    ],
    heroes: [[1, 3], [0, 2], [0, 5], [1, 4]],
    enemies: [
      { cls: 'husk', x: 8, y: 3 }, { cls: 'husk', x: 8, y: 4 },
      { cls: 'spitter', x: 9, y: 2 }, { cls: 'husk', x: 7, y: 5 },
      { cls: 'wraith', x: 9, y: 5 },
    ],
    reinforcements: [{ round: 4, enemies: [{ cls: 'husk', x: 10, y: 3 }, { cls: 'spitter', x: 10, y: 4 }] }],
    shrine: null,
  },
  {
    name: 'Shrine of the Ninth Bell',
    objective: { type: 'hold', holdRounds: 5, text: 'Hold the shrine for 5 rounds' },
    grid: [
      '~~F...F..~~',
      '.H..F...H..',
      '...==.F....',
      '.F.==.S..F.',
      '.F.==...R..',
      '...==.F....',
      '.H..F...H..',
      '~~F...F..~~',
    ],
    heroes: [[5, 3], [4, 1], [4, 5], [5, 4]],
    enemies: [
      { cls: 'husk', x: 9, y: 2, lv: 2 }, { cls: 'husk', x: 9, y: 5, lv: 2 },
      { cls: 'spitter', x: 10, y: 3, lv: 2 }, { cls: 'brute', x: 8, y: 4, lv: 2 },
      { cls: 'wraith', x: 8, y: 1, lv: 2 }, { cls: 'husk', x: 10, y: 6, lv: 2 },
    ],
    reinforcements: [{ round: 3, enemies: [{ cls: 'husk', x: 10, y: 1, lv: 2 }, { cls: 'wraith', x: 10, y: 6, lv: 2 }] }],
    shrine: { x: 6, y: 3, hp: 50 },
  },
  {
    name: 'The Rust Cantor',
    objective: { type: 'boss', text: 'Break the Rust Cantor' },
    grid: [
      '~~..F.F..~~',
      '.H...#...H.',
      '...F...F...',
      '.R..===..R.',
      '.R..===..R.',
      '...F...F...',
      '.H...#...H.',
      '~~..F.F..~~',
    ],
    heroes: [[1, 3], [0, 2], [0, 5], [1, 4]],
    enemies: [
      { cls: 'cantor', x: 9, y: 3, lv: 3 }, { cls: 'brute', x: 8, y: 4, lv: 3 },
      { cls: 'spitter', x: 9, y: 1, lv: 3 }, { cls: 'spitter', x: 9, y: 6, lv: 3 },
      { cls: 'husk', x: 7, y: 2, lv: 3 }, { cls: 'husk', x: 7, y: 5, lv: 3 },
    ],
    reinforcements: [{ round: 4, enemies: [{ cls: 'husk', x: 10, y: 3, lv: 3 }, { cls: 'wraith', x: 10, y: 4, lv: 3 }] }],
    shrine: null,
  },
];

export const RELICS = [
  { id: 'ember-heart', name: 'Ember Heart', icon: 'flame', mod: 'dmg', amt: 2, desc: 'All wardens deal +2 damage.' },
  { id: 'swift-boots', name: 'Swift Boots', icon: 'wing', mod: 'move', amt: 1, desc: 'All wardens gain +1 move.' },
  { id: 'bell-charm', name: 'Bell Charm', icon: 'bell', mod: 'hit', amt: 8, desc: 'All wardens gain +8% hit chance.' },
  { id: 'iron-plume', name: 'Iron Plume', icon: 'shield', mod: 'hp', amt: 8, desc: 'All wardens gain +8 max HP.' },
  { id: 'crit-lens', name: 'Crit Lens', icon: 'star', mod: 'crit', amt: 10, desc: 'All wardens gain +10% crit chance.' },
  { id: 'mender-thread', name: 'Mender\'s Thread', icon: 'cross', mod: 'heal', amt: 6, desc: 'Dawn Mend restores +6 more HP.' },
  { id: 'aegis-shard', name: 'Aegis Shard', icon: 'shield', mod: 'shield', amt: 8, desc: 'Wardens start each map with Shield 8.' },
  { id: 'scholar-bell', name: 'Scholar\'s Bell', icon: 'book', mod: 'xp', amt: 5, desc: 'Wardens gain +5 bonus XP per deed.' },
  { id: 'dawn-brand', name: 'Dawn Brand', icon: 'sword', mod: 'dmg', amt: 1, desc: 'All wardens deal +1 damage.' },
];
