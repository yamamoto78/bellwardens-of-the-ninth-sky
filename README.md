# Bellwardens of the Ninth Sky

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yamamoto78/bellwardens-of-the-ninth-sky/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yamamoto78/bellwardens-of-the-ninth-sky/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

**Four wardens. Three sky-shrines. One rusting horde.**

A complete turn-based tactics campaign in a single offline web page. Bram the
Warden, Sella the Archer, Ivo the Pyre Mage and Mira the Mender defend the
floating shrines of the Ninth Sky from the Rust Husks — empty pilgrim armour
that remembers only anger. Rout them at Emberfall Landing, hold the Ninth Bell
Shrine for five rounds while reinforcements claw onto the island, then break
the Rust Cantor, a boss who wears a cracked bell for a crown and sings wardens
to their knees. Between battles, rest, level up, and draft **1 of 3 relics**
that reshape your party for the rest of the campaign.

Every decision is legible: an initiative turn-order bar, blue move ranges and
red attack ranges, a combat forecast with hit %, damage range, crit,
terrain/flanking modifiers and the counterattack you are about to eat, and a
toggleable purple threat zone showing everywhere the enemy can strike next
turn. The Husks are not target dummies — their AI scores every reachable tile,
finishes wounded wardens, avoids counters, shoves you off the shrine, retreats
when hurt, and goes for the bell itself if you leave it unguarded.

## How to play

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` directly — no build step, no libraries, no network.
Add `?seed=yourword` for a fixed, replayable campaign.

- **Mouse:** click a blue tile to move, a red-outlined enemy to attack, hover
  anything for its forecast. Buttons for Attack / Ability / Wait / Threat.
- **Keyboard:** Arrows/WASD move the cursor, Enter confirms, E attack mode,
  Q ability, Space wait (Guard +5), Tab cycles units, T threat zone,
  H help, P pause, M mute, Esc cancels.

On a warden's turn: move once, then attack, use an ability, or wait. Forest is
cover (−20% to be hit), hills give +10% hit and +1 range, flanking an enemy
with an ally beside it gives +10% hit and +2 damage, and a guaranteed kill
never draws a counterattack. Push Husks into pillars — or off the edge of the
sky.

## Features

- **3-map campaign that ends:** rout → shrine-hold with reinforcements → boss
  fight, with defeat/retry, a relic draft (1 of 3 from a pool of 9), XP and
  level-ups, and a final victory screen with campaign grade (S/A/B/C), stats
  and MVP.
- **4 hero classes** with distinct silhouettes, portraits and abilities:
  Shield Slam (knockback + collision), Piercing Shot (range 2–5, ignores
  cover), Pyre Bloom (3×3 AoE + burn), Dawn Mend (heal + shield).
- **5 enemy types:** swarming Husks, venom Spitters, slam-stunning Brutes,
  fast Sky Wraiths, and the Rust Cantor boss with an area stun toll.
- **Deep tactics:** initiative order, Dijkstra movement over terrain costs,
  hit/damage/crit forecasts, counterattacks, flanking, height, cover, status
  effects (burn, stun, shield), knockback, threat-zone overlay, combat log.
- **Real enemy AI:** evaluates every destination × action pair — expected
  damage, kill bonuses, target priority, ability value, terrain, incoming
  danger — and animates its turns step by step.
- **All art is canvas code, all sound is WebAudio synth** (bell partials,
  impacts, a slow shrine arpeggio). Seeded RNG, save/continue, help and pause
  overlays, screen shake, particles, damage numbers and phase banners.
- **Deterministic screenshot modes** (`?shot=cover|battle|attack|victory&seed=7`)
  stage real game states, and `?autotest=1` plays the whole campaign
  headlessly through the real planner and combat code.

## Screenshots

![Title over the shrine battlefield](screenshots/1-cover.jpg)
![Mid-battle: move and attack ranges, turn order, forecast](screenshots/2-battle.jpg)
![Pyre Bloom blast forecast over a Husk cluster](screenshots/3-attack.jpg)
![Campaign victory: grade, stats and MVP](screenshots/4-victory.jpg)

## Layout

- `game/index.html` — the page (static, offline)
- `game/src/main.js` — game state, turn engine, combat, input, HUD, screens
- `game/src/logic.js` — pure tactics: movement, forecasts, threat, AI planner
- `game/src/data.js` — terrain, classes, maps, relics
- `game/src/render.js` — all canvas art: terrain, sprites, portraits, icons
- `game/src/audio.js` — WebAudio synth SFX and music
- `game/src/rng.js` — seeded RNG
- `main.ts` / `serve.ts` — make.fun hand-in and local static server
