# Groovewright Curling: Sweep to Carve Neon Grooves That Bend Later Stones · 8 Ends · 16 Stones · 3 CPU Skips · 3 Modes · 24 Puzzles

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/xkreyss-arch/groovewright-curling/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/xkreyss-arch/groovewright-curling/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

A complete curling game for desktop Chrome, played in a real-time 3D
arena (Three.js, vendored locally — zero network). Every shot plays
like curling: the camera sits behind the thrower at the hack, the 3D
thrower crouches, pushes off, slides with the stone and releases it
(CPU turns too), then the sweepers start and the camera follows the
stone to a house result view; V gives top-down. Large clickable
buttons call the shot (draw/guard/takeout, power slider, curl
left/right, THROW, hold-to-SWEEP, camera, quality, menu, restart),
mode/CPU-skip/puzzle cards are clickable, and the keyboard still
works. Bright ice, the carved neon groove bending across
the sheet into the house, two skinned 3D sweepers working the moving
stone between them, the skip pointing and shouting from behind the
house, opponents watching from the boards, one scoreboard, and two
outcome labels (LEAVE IT / SWEEP IT) priced by simulating both
branches of the stone in flight. The 3D arena is the only view —
menu, all three modes, all 24 puzzles, match result; the old 2D
broadcast view is deleted. Press V to see the same 3D scene from
directly above, and V again to return. "WINS" labels appear only
on the true last stone of the match; earlier stones show the
end-score outcome of each branch instead. 8 ends, 8 stones per team per end
(16 stones an end), hammer throws last.

The twist, and its price: sweeping does more than keep a stone's speed.
While you sweep ahead of your sliding stone, the brush **carves a glowing
groove** into the ice along its path — a dark navy channel with a
neon violet bed and white-hot spine (brighter for your team, deeper
for the CPU), so both teams' grooves are readable on the same sheet.
The moving stone rides as the head of a violet comet — flare, thin
star rays, one halo ring, faint lens circles and a long tapered
tail back along the groove — and every hard hit bursts at the
contact point: white-hot flash, violet-and-gold star burst,
shockwave ring and ice shards behind the stones. Every later stone that
crosses that groove is steered along it — **your own stones included**,
so a groove cut for your hammer stone can also bend it into trouble.
Carving is rationed to **3 charges per team per end** (shown in the
HUD): sweep with no charges left and you save speed but cut no groove.
Grooves melt and charges refill between ends. While a stone slides, a
dashed "straight throw" ghost shows where it would have gone with no
groove, next to the solid trail of where it actually went. A take-out
leaves the struck stone's recorded motion trail and an OUT tag on it
while it flies, so which stone was knocked out reads at a glance.

## Modes and CPU skips

Menu panel over the live 3D arena (keys 1/2/3, Q/W/E, then ENTER): **MATCH** 8 ends, **QUICK**
3 ends, **TOURNAMENT** — 4-end matches up a ladder of all three CPU
skips; beat one to face the next, lose and you are out. The skips call
different games: **Vera Vane** the takeout artist smashes shot stone,
**Milo Moss** the draw master draws around guards, **Ada Frost** the
guard wall walls the house.

## 24 last-stone puzzles

Press `P` in the menu: 24 last-stone puzzles (8 takeouts, 8 draws,
8 groove rides around a centre guard). Every puzzle is end 8, tied
5-5, blue lying shot, and you throw the final stone with the normal
aim/charge/sweep controls. Each carries a solution throw proven by
`game/src/puzzles.test.js`, which replays all 24 through the real
physics and asserts the goal — the claim stands only while 24/24 pass.

## Play

**Double-click `game/index.html`** — it plays straight from `file://`
in desktop Chrome, no server and no network: the game ships as one
classic script (`game/groovewright.min.js`, bundled from the readable
sources in `game/src/` by `node tools/bundle.mjs`), because ES modules
are blocked by CORS on `file://`. Every puzzle and turn starts with
its own sensible shot type, power and curl; while aiming you see the
predicted path (the real physics, simulated), the target ring and a
large power meter. The delivery takes about 2.5 seconds — crouch,
push, slide, release — for both teams, the moving stone stays centred
with the sweepers beside and ahead of it, and while it slides the
screen keeps only the score, the SWEEP button and the stone info.
After the stone stops the players celebrate or show disappointment
for the real result; a failed shot shows the path taken, the target,
one plain computed reason (too heavy, too light, wrong curl, missed
the stone) and a large RETRY button. Sound — ice slide, sweeping,
stone collisions, crowd — is generated in code with Web Audio, no
audio files, with a SOUND ON/OFF mute button. Every call starts with
its target locked (steady gold ring, white centre dot): travelling
to the THROW button never drags the aim. Click the ice to re-open
aiming — the aim then follows the pointer only over the game canvas
— and click the ice again to lock the new target. Set shot, power
and curl with the buttons, then THROW (or hold SPACE to charge
power, release to throw). Carve charges left for both teams stay
visible, compact, in the live scoreboard. While your stone
slides, hold the SWEEP button (or mouse/SPACE) to sweep and carve.
`A`/`D` sets the handle turn, `V` camera, `F` FPS counter, `G`
quality, `M` menu, `R` restart. Stones stopping short of the hog line
are removed; only the closest team's stones to the button score each
end, ringed gold on the end banner (which never covers the house).

Performance (60 fps target on an ordinary laptop): instanced crowd,
merged static arena geometry, capped pixel ratio (1.5 high / 1.0 low)
with dynamic resolution and hysteresis, a low/high quality toggle
(button or G; low drops shadows and thins the crowd), an FPS counter
on F, and a 1024 shadow map refreshed only while stones move.
Quality/resize changes are applied inside the render task, never
between frames — applying them outside let the compositor present
one cleared WebGL buffer, the blank frames seen in earlier video.

Tests: `node --test game/src/groove.test.js` — proves charges run out
and refill, a groove bends the carving team's own next stone (and the
opponent's) against a no-groove control throw, take-out weight drives
shot stone out, and the three skips call measurably different games.
`node --test game/src/representation.test.js` pins the contract
that the screenshots represent real play (no 2D view, WINS gate,
help-text placement, perf budget).
`node --test game/src/hud-overlap.test.js` loads all four screenshot
states in headless Chromium and proves no label or HUD box overlaps
another, and no HUD box overlaps any stone or player, in any of them.

Screenshot states (`?shot=cover|topdown|groove|end|menu`) come from one
recorded match simulated through the real physics (`game/src/sim.js`),
plus shot 03: a FJORD draw bent off its intended line by EMBER's groove:
a tight score into end 8, blue lying shot, and the last red stone frozen
on its neon groove. The cover's decision panel prices both choices —
sweep it home or leave it — by simulating each branch to rest, so the
printed consequences are computed from the state, never typed in. Every
HUD number is read from that same match state. The arena is a bright broadcast final: full varied crowd, boards and
invented banners (EMBER v FJORD, Harbour Ice, Northlight Cup), two
sweepers bent over their brooms with ice spray, the skip crouched in
the foreground shouting, opponents waiting at the side, and the gold
groove drawn as a thick carved channel whose world width is exactly
the radius the physics steers with.

## Hand-in

`node main.ts` copies `game/` and `screenshots/` to
`$MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `dossier.json` via
the kit's `buildDossier` from `vendor/makefun-game.ts`.

Built for the make.fun best-curling-game bounty:
https://make.fun/c/best-curling-game-20261228-2125
