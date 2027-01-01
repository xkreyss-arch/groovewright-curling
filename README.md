# GROOVEWRIGHT — 8 ends, 16 stones/end, 3 modes, 3 CPU skips: sweep-carve gold grooves (3 charges/end) that bend later stones

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/xkreyss-arch/groovewright-curling/rank.svg)](https://make.fun/c/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/xkreyss-arch/groovewright-curling/reward.svg)](https://make.fun/c/best-curling-game-20261228-2125)

A complete curling game for desktop Chrome, presented as a LIVE TV
broadcast of the final: a side-on TV camera with the gold groove
as one thick channel across the frame, the stone riding it toward
the house, sweepers bent over their brooms either side of it, the
skip shouting from the foreground, end-by-end
scoreboard, LIVE tag, lower-third, a FROM ABOVE inset, and two
outcome labels (LEAVE IT / SWEEP IT) priced by simulating both
branches of the stone in flight. Press V for the full top-down
sheet — both cameras draw the identical simulation state. 8 ends, 8 stones
per team per end (16 stones an end), hammer throws last, stones at realistic
proportion to the house and players, per-end score strip, stones-left and
carving-charge pips always on the scoreboard.

The twist, and its price: sweeping does more than keep a stone's speed.
While you sweep ahead of your sliding stone, the brush **carves a glowing
groove** into the ice along its path — gold for red, ice-blue for the
CPU, so both teams' grooves are readable on the same sheet. Every later stone that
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

Menu (keys 1/2/3, Q/W/E, then START): **MATCH** 8 ends, **QUICK**
3 ends, **TOURNAMENT** — 4-end matches up a ladder of all three CPU
skips; beat one to face the next, lose and you are out. The skips call
different games: **Vera Vane** the takeout artist smashes shot stone,
**Milo Moss** the draw master draws around guards, **Ada Frost** the
guard wall walls the house.

## Play

Serve `game/` with any static server and open `index.html` (no network,
no build step). Mouse aims, hold mouse/SPACE to charge power, release
to throw. While your stone slides, hold mouse/SPACE and scrub the brush
ahead of it to sweep and carve. `A`/`D` sets the handle turn, arrow keys
fine-aim, `M` menu, `R` restart. Stones stopping short of the hog line
are removed; only the closest team's stones to the button score each
end, ringed gold on the end banner (which never covers the house).

Tests: `node --test game/src/groove.test.js` — proves charges run out
and refill, a groove bends the carving team's own next stone (and the
opponent's) against a no-groove control throw, take-out weight drives
shot stone out, and the three skips call measurably different games.

Screenshot states (`?shot=cover|topdown|price|takeout|end|menu`) come from one
recorded match simulated through the real physics (`game/src/sim.js`):
a tight score into end 8, blue lying shot, and the last red stone frozen
on its gold groove. The cover's decision panel prices both choices —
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
