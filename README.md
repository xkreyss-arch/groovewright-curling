# GROOVEWRIGHT CURLING — Every Sweep You Brush Carves a Gold Groove That Bends the Next Stone

A complete top-down curling game for desktop Chrome, 8 ends, 8 stones per
team per end (16 stones an end), hammer throws last, against a CPU skip
who calls draws, guards and take-outs.

The twist: sweeping does more than keep a stone's speed. While you sweep
beside your sliding stone, the brush **carves a glowing gold groove**
into the ice along its path. Every later stone that crosses that groove
is steered along it — so an early sweep can bend your hammer stone
around a guard three throws later. Grooves melt between ends.

## Play

Serve `game/` with any static server and open `index.html` (no network,
no build step). Mouse aims, hold mouse/SPACE to charge power, release to
throw. While your stone slides, hold mouse/SPACE and scrub the brush
beside it to sweep and carve. `A`/`D` sets the handle turn, arrow keys
fine-aim, `R` restarts. Stones stopping short of the hog line are
removed; only the closest team's stones to the button score each end.

## Hand-in

`node main.ts` copies `game/` and `screenshots/` to
`$MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `dossier.json` via
the kit's `buildDossier` from `vendor/makefun-game.ts`.

Built for the make.fun best-curling-game bounty:
https://make.fun/c/best-curling-game-20261228-2125
