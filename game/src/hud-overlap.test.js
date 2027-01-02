// GROOVEWRIGHT HUD overlap test —
// run: node --test game/src/hud-overlap.test.js
//
// Regression guard for the cover bug where the groove
// headline rendered behind the bottom bar. For each of the four dossier screenshots this
// loads the real shot (?shot=cover|topdown|groove|delivery) in headless
// Chromium at the screenshot size, reads the on-screen box of every
// visible HUD element through the ?hudrects=1 hook in main.js, and
// proves no label or HUD box overlaps another, no HUD box overlaps
// any stone or player (screen boxes projected by the renderer
// itself: stone columns and posed-skeleton capsules), and every
// HUD box lies inside the 1280x720 frame. The cover groove label must also be
// present and large enough to read when the shot is shown at
// 768x432. Skips (loudly) only when no Chromium binary exists.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const gameDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = ['cover', 'topdown', 'groove', 'delivery'];
const FRAME = { width: 1280, height: 720 };

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  ].filter(Boolean);
  const pw = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(pw)) {
    for (const dir of readdirSync(pw).sort().reverse()) {
      candidates.push(join(pw, dir, 'chrome-linux', 'chrome'));
      candidates.push(join(pw, dir, 'chrome-linux', 'headless_shell'));
    }
  }
  return candidates.find((c) => existsSync(c)) || null;
}

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

function serveGame() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const rel = normalize(decodeURIComponent(url.pathname))
        .replace(/^(\.\.[/\\])+/, '');
      const file = join(gameDir, rel === '/' ? 'index.html' : rel);
      if (!file.startsWith(gameDir)) throw new Error('outside game dir');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

// Intersection of two boxes; touching edges do not count as overlap.
function overlap(a, b) {
  const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return w > 0.5 && h > 0.5 ? { w, h } : null;
}

function overlappingPairs(boxes) {
  const bad = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const hit = overlap(boxes[i], boxes[j]);
      if (hit) bad.push(`${boxes[i].id} x ${boxes[j].id} (${hit.w.toFixed(1)}x${hit.h.toFixed(1)}px)`);
    }
  }
  return bad;
}

// HUD boxes against stone/player screen boxes from the renderer.
function hudEntityOverlaps(boxes, entities) {
  const bad = [];
  for (const b of boxes) {
    for (const e of entities) {
      const hit = overlap(b, e);
      if (hit) bad.push(`${b.id} x ${e.id} (${hit.w.toFixed(1)}x${hit.h.toFixed(1)}px)`);
    }
  }
  return bad;
}

// Headless builds disagree on whether --window-size is the viewport
// or the window around it, so calibrate: measure the real viewport
// and resize until it is exactly the 1280x720 screenshot frame.
let windowSize = { w: 1280, h: 810 };

async function hudBoxes(chrome, port, shot) {
  const url = `http://127.0.0.1:${port}/index.html?shot=${shot}&hudrects=1`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { stdout } = await run(chrome, [
      '--headless', '--no-sandbox', '--enable-unsafe-swiftshader',
      '--hide-scrollbars', '--force-device-scale-factor=1',
      `--window-size=${windowSize.w},${windowSize.h}`,
      '--virtual-time-budget=20000', '--dump-dom', url,
    ], { timeout: 90000, maxBuffer: 32 * 1024 * 1024 });
    const match = stdout.match(/<pre id="hud-rects">([\s\S]*?)<\/pre>/);
    assert.ok(match, `${shot}: hud-rects hook did not publish boxes`);
    const json = match[1]
      .replaceAll('&quot;', '"').replaceAll('&amp;', '&')
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>');
    const data = JSON.parse(json);
    if (data.innerWidth === FRAME.width && data.innerHeight === FRAME.height) {
      return data;
    }
    windowSize = {
      w: windowSize.w + (FRAME.width - data.innerWidth),
      h: windowSize.h + (FRAME.height - data.innerHeight),
    };
  }
  assert.fail(`${shot}: could not calibrate viewport to ${FRAME.width}x${FRAME.height}`);
}

test('overlap detector catches a real overlap (negative control)', () => {
  const a = { id: 'a', left: 0, top: 0, right: 100, bottom: 50 };
  const behind = { id: 'bar', left: 40, top: 30, right: 300, bottom: 90 };
  const clear = { id: 'c', left: 0, top: 60, right: 100, bottom: 110 };
  assert.deepEqual(overlappingPairs([a, behind]), ['a x bar (60.0x20.0px)']);
  assert.deepEqual(overlappingPairs([a, clear]), []);
  // Same detector across HUD vs stone/player boxes: a decision
  // panel over the hero stone must be caught, a clear panel not.
  const stone = { id: 'stone-15-red', left: 80, top: 20, right: 180, bottom: 90 };
  assert.deepEqual(hudEntityOverlaps([a], [stone]),
    ['a x stone-15-red (20.0x30.0px)']);
  const farStone = { id: 'stone-0-blue', left: 300, top: 20, right: 400, bottom: 90 };
  assert.deepEqual(hudEntityOverlaps([clear], [farStone]), []);
});

for (const shot of SHOTS) {
  test(`${shot}: no HUD box overlaps another, a stone, or a player`, async (t) => {
    const chrome = findChrome();
    if (!chrome) { t.skip('no Chromium binary found (set CHROME_BIN)'); return; }
    const server = await serveGame();
    try {
      const { innerWidth, innerHeight, boxes, entities } =
        await hudBoxes(chrome, server.address().port, shot);
      assert.equal(innerWidth, FRAME.width, `${shot}: viewport width`);
      assert.equal(innerHeight, FRAME.height, `${shot}: viewport height`);
      // Delivery carries exactly two compact HUD boxes (score/end/
      // hammer + inventory); the other shots carry three or more.
      assert.ok(boxes.length >= (shot === 'delivery' || shot === 'groove' ? 2 : 3),
        `${shot}: expected HUD boxes, got ${boxes.length}`);
      for (const b of boxes) {
        assert.ok(b.left >= -0.5 && b.top >= -0.5 &&
          b.right <= FRAME.width + 0.5 && b.bottom <= FRAME.height + 0.5,
          `${shot}: ${b.id} escapes the frame ` +
          `[${b.left.toFixed(1)},${b.top.toFixed(1)}..${b.right.toFixed(1)},${b.bottom.toFixed(1)}]`);
      }
      assert.deepEqual(overlappingPairs(boxes), [],
        `${shot}: overlapping HUD boxes`);
      // No HUD box covers a stone or a player in any shot. The
      // entity boxes come from the renderer (scene3d screenBoxes):
      // every visible stone and player body in the real state.
      // Delivery: exactly the thrower and his stone are in front of
      // the low front camera; everyone else is behind it.
      assert.ok(Array.isArray(entities) &&
        entities.length >= (shot === 'delivery' || shot === 'groove' ? 2 : 3),
        `${shot}: expected stone/player boxes, got ${entities?.length}`);
      assert.ok(entities.some((e) => e.kind === 'stone'),
        `${shot}: stone boxes present`);
      if (shot !== 'groove') {
        assert.ok(entities.some((e) => e.kind === 'player'),
          `${shot}: player boxes present`);
      }
      assert.deepEqual(hudEntityOverlaps(boxes, entities), [],
        `${shot}: HUD box overlaps a stone or player`);
      if (shot === 'cover') {
        const tag = boxes.find((b) => b.id === 'hud-groove-tag');
        assert.ok(tag, 'cover: groove headline is visible');
        assert.equal(tag.text, 'SWEEP A NEON GROOVE.\nLATER STONES RIDE IT.',
          'cover: headline is exactly two lines');
        // The headline is the biggest text in the frame and sits
        // above the bottom inventory strip.
        const biggest = Math.max(...boxes.map((b) => b.fontSize || 0));
        assert.equal(tag.fontSize, biggest,
          'cover: headline is the biggest text on the image');
        const strip = boxes.find((b) => b.id === 'hud-inventory');
        assert.ok(strip && tag.bottom <= strip.top,
          'cover: headline sits above the inventory strip');
        assert.ok(strip.left <= 1 && strip.right >= FRAME.width - 1,
          'cover: inventory strip spans the whole bottom');
      }
      if (shot === 'groove') {
        // HIT AND STAY: exactly two labels, plus the scoreboard
        // top-left, minimap top-right and bottom inventory strip
        // the other shots carry — five HUD boxes, no more.
        const notes = boxes.filter((b) => b.id.startsWith('hud-note-'));
        assert.equal(notes.length, 2, 'groove: exactly two labels');
        assert.deepEqual(notes.map((b) => b.text).sort(),
          ['KNOCKED OUT', 'OUR STONE HOLDS THE CENTER'],
          'groove: exact label texts');
        assert.equal(boxes.length, 5, 'groove: labels + score/minimap/strip');
        const score = boxes.find((b) => b.id === 'hud-score');
        assert.ok(score && score.left < 40 && score.top < 40,
          'groove: scoreboard top-left');
        for (const word of ['EMBER', 'FJORD'])
          assert.ok(score.text.includes(word), `groove: score has ${word}`);
        const mm = boxes.find((b) => b.id === 'hud-minimap');
        assert.ok(mm && mm.left > FRAME.width / 2 && mm.top < 40,
          'groove: minimap top-right');
        const strip = boxes.find((b) => b.id === 'hud-inventory');
        assert.ok(strip && strip.left <= 1 && strip.right >= FRAME.width - 1 &&
          strip.bottom >= FRAME.height - 1,
          'groove: inventory strip spans the whole bottom');
        for (const note of notes)
          assert.ok(note.bottom <= strip.top,
            'groove: labels sit above the inventory strip');
      }
      if (shot === 'cover') {
        // Final round density: minimap top-right, OPTIONS BEFORE THE THROW
        // with 3 simulated options and LEAVE/SWEEP merged once,
        // compact shot bar above the inventory strip.
        const mm = boxes.find((b) => b.id === 'hud-minimap');
        assert.ok(mm && mm.left > FRAME.width / 2 && mm.top < 40,
          'cover: minimap top-right');
        const plan = boxes.find((b) => b.id === 'hud-decision');
        assert.ok(plan, 'cover: plan panel present');
        for (const word of ['OPTIONS BEFORE THE THROW', 'DRAW', 'TAP', 'TAKEOUT'])
          assert.ok(plan.text.includes(word), `cover: plan has ${word}`);
        assert.equal(plan.text.split('LEAVE IT').length - 1, 1,
          'cover: LEAVE IT exactly once (merged, no duplicate)');
        assert.equal(plan.text.split('SWEEP IT').length - 1, 1,
          'cover: SWEEP IT exactly once (merged, no duplicate)');
        const bar = boxes.find((b) => b.id === 'hud-controls');
        const strip = boxes.find((b) => b.id === 'hud-inventory');
        assert.ok(bar && strip && bar.bottom <= strip.top,
          'cover: compact bar above inventory strip');
        for (const word of ['SHOT', 'POWER', 'CURL', 'STONES LEFT'])
          assert.ok(bar.text.includes(word), `cover: bar has ${word}`);
      }
      if (shot === 'delivery') {
        // Compact score/end/hammer only, clear of face and stone
        // (the entity overlap check above proves the clearance).
        const score = boxes.find((b) => b.id === 'hud-score');
        assert.ok(score, 'delivery: scoreboard present');
        for (const word of ['END 8 OF 8', 'HAMMER', 'EMBER', 'FJORD'])
          assert.ok(score.text.includes(word), `delivery: score has ${word}`);
        assert.ok(boxes.find((b) => b.id === 'hud-inventory'),
          'delivery: inventory pill present');
        assert.ok(entities.some((e) => e.id === 'delivery-stone-red'),
          'delivery: delivery stone box present');
        assert.ok(entities.some((e) => e.id === 'red-thrower'),
          'delivery: thrower box present');
      }
      if (shot === 'topdown') {
        // Exactly four labels, and no smaller duplicate of the
        // cover headline or the no-groove tag.
        const notes = boxes.filter((b) => b.id.startsWith('hud-note-'));
        assert.equal(notes.length, 4, 'topdown: exactly four labels');
        assert.ok(!boxes.find((b) => b.id === 'hud-groove-tag'),
          'topdown: no duplicate groove label');
        assert.ok(!boxes.find((b) => b.id === 'hud-ghost-tag'),
          'topdown: no ghost label');
      }
    } finally {
      server.close();
    }
  });
}
