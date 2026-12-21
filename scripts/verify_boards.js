const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.resolve(__dirname, '..');

// Helper: load browser classic scripts into an isolated Node VM sandbox
function createSandbox() {
  const ctx = {
    window: {},
    document: { hidden: false, getElementById: () => null },
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: {},
    console,
    Math, Date, Set, Map, Array, Object, Number, String, JSON, isNaN, parseInt, parseFloat, performance: { now: () => 0 }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const rel of ['www/js/data.js', 'www/js/audio.js', 'www/js/engine.js', 'www/js/render.js']) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return ctx;
}

const sb = createSandbox();
const DATA = sb.LUMA_DATA;
const ENGINE = sb.LumaEngine;

// Syntax check app.js as well
new vm.Script(fs.readFileSync(path.join(root, 'www/js/app.js'), 'utf8'), { filename: 'www/js/app.js' });

// 1. Verify data/twist_boards.json matches www/js/data.js
const twJson = JSON.parse(fs.readFileSync(path.join(root, 'data/twist_boards.json'), 'utf8'));
assert.strictEqual(JSON.stringify(twJson), JSON.stringify(DATA.TWIST_BOARDS), 'data/twist_boards.json out of sync with www/js/data.js!');
assert.strictEqual(twJson.length, 40, `Expected 40 twist boards, got ${twJson.length}`);

// 2. Verify every theme has >= 10 colors & SYMBOLS has >= 10 icons
assert(DATA.SYMBOLS.length >= 10, 'Need at least 10 colorblind symbols');
for (const [k, t] of Object.entries(DATA.THEMES)) {
  assert(t.pipes.length >= 10, `Theme ${k} has fewer than 10 colors (${t.pipes.length})`);
}

function verifyBoardMath(b, label) {
  const n = b.size;
  const walls = new Set((b.walls || []).map(([r, c]) => `${r},${c}`));
  const bridges = new Set((b.bridges || []).map(([r, c]) => `${r},${c}`));
  const uses = new Map();
  const endpoints = new Set();

  assert(b.pairs.length >= 2 && b.pairs.length <= 10, `${label}: bad pair count ${b.pairs.length}`);

  for (const p of b.pairs) {
    const sol = p.solution;
    const sk = `${p.start[0]},${p.start[1]}`, ek = `${p.end[0]},${p.end[1]}`;
    assert.strictEqual(`${sol[0][0]},${sol[0][1]}`, sk, `${label} pair ${p.color} start mismatch`);
    assert.strictEqual(`${sol[sol.length - 1][0]},${sol[sol.length - 1][1]}`, ek, `${label} pair ${p.color} end mismatch`);
    assert(!endpoints.has(sk) && !endpoints.has(ek), `${label} duplicate endpoint`);
    endpoints.add(sk); endpoints.add(ek);
    assert(!walls.has(sk) && !walls.has(ek), `${label} endpoint on wall`);
    assert(!bridges.has(sk) && !bridges.has(ek), `${label} endpoint on bridge`);

    const seen = new Set();
    for (let i = 0; i < sol.length; i++) {
      const [r, c] = sol[i];
      const k = `${r},${c}`;
      assert(r >= 0 && r < n && c >= 0 && c < n, `${label} OOB ${k}`);
      assert(!walls.has(k), `${label} crosses wall ${k}`);
      assert(!seen.has(k), `${label} self-intersects ${k}`);
      seen.add(k);
      if (i > 0) {
        const [pr, pc] = sol[i - 1];
        assert.strictEqual(Math.abs(r - pr) + Math.abs(c - pc), 1, `${label} non-adjacent ${pr},${pc}->${k}`);
      }
      let orient = null;
      if (bridges.has(k)) {
        assert(i > 0 && i < sol.length - 1, `${label} endpoint on bridge ${k}`);
        const [ar, ac] = sol[i - 1], [cr, cc] = sol[i + 1];
        assert((ar === r && r === cr) || (ac === c && c === cc), `${label} turns on bridge ${k}`);
        orient = ar === cr ? 'H' : 'V';
      }
      if (!uses.has(k)) uses.set(k, []);
      uses.get(k).push({ color: p.color, orient });
    }
  }

  for (const [k, list] of uses.entries()) {
    if (list.length > 1) {
      assert(bridges.has(k), `${label} overlap non-bridge ${k}`);
      assert.strictEqual(list.length, 2, `${label} >2 paths on bridge ${k}`);
      assert(list[0].orient && list[1].orient && list[0].orient !== list[1].orient, `${label} bad crossing ${k}`);
    }
  }
  const playable = n * n - walls.size;
  assert.strictEqual(uses.size, playable, `${label} incomplete fill ${uses.size}/${playable}`);

  // Waypoint vs StepGate overlap check
  const wpSet = new Set((b.waypoints || []).map(w => `${w.r},${w.c}`));
  for (const sg of (b.stepGates || [])) {
    assert(!wpSet.has(`${sg.r},${sg.c}`), `${label} waypoint/stepGate overlap at ${sg.r},${sg.c}`);
    const pair = b.pairs[sg.color];
    assert(sg.step >= 2 && sg.step <= pair.solution.length - 1, `${label} stepGate out of range`);
  }
}

// 3. Verify all 40 Twist Boards
for (const b of twJson) verifyBoardMath(b, b.id);

// 4. Verify Campaign Stages 1..120 (including 8x8 & 9x9 Expert Bosses!)
for (let s = 1; s <= 120; s++) {
  const { puzzle } = ENGINE.buildStagePuzzle(s);
  verifyBoardMath(puzzle, `stage-${s}`);
}

// 5. Verify Archive (7) + 365 Daily Boards
for (const sp of DATA.ARCHIVE_SPECS) {
  verifyBoardMath(ENGINE.generatePurePuzzle(sp.size, sp.pairs, sp.seed, { mathEnforced: sp.size >= 7, withStepGates: sp.size >= 7 }), sp.id);
}
for (let d = 1; d <= 365; d++) {
  const size = d % 5 === 0 ? 6 : 5;
  const pairs = size === 6 ? 5 : (d % 2 === 0 ? 5 : 4);
  verifyBoardMath(ENGINE.generatePurePuzzle(size, pairs, 20260000 + d * 31), `daily-${d}`);
}

// 6. Unit tests for retention & engine logic
const migrated = ENGINE.sanitizeSave({ stars: 20, streak: 5, theme: 'nonexistent', unlockedThemes: ['midnight'], completed: { 'arc-1': 3 } }, DATA.THEMES, DATA.PIPE_STYLES, DATA.SOUND_PACKS, '2026-12-21');
assert.strictEqual(migrated.version, 3);
assert.strictEqual(migrated.theme, 'ceramic');
assert(migrated.unlockedThemes.includes('ceramic') && migrated.unlockedThemes.includes('midnight'));
assert.strictEqual(migrated.streakFreezes, 1);

// Streak Freeze saves missed single day (diff=2)
const streakSave = ENGINE.defaultSave('2026-12-21');
streakSave.streak = 7; streakSave.streakFreezes = 1; streakSave.lastDailyDate = '2026-12-19';
const sr1 = ENGINE.applyDailyStreak(streakSave, '2026-12-21');
assert.strictEqual(sr1.status, 'frozen');
assert.strictEqual(streakSave.streak, 8);
assert.strictEqual(streakSave.streakFreezes, 0);
// Replaying older day never resets streak
const sr2 = ENGINE.applyDailyStreak(streakSave, '2026-12-20');
assert.strictEqual(sr2.status, 'unchanged');
assert.strictEqual(streakSave.streak, 8);
// Missing 2 days with 0 shields resets to 1
const sr3 = ENGINE.applyDailyStreak(streakSave, '2026-12-24');
assert.strictEqual(sr3.status, 'reset');
assert.strictEqual(streakSave.streak, 1);

// Daily Quests deterministic & always 3 unique quests
const q1 = ENGINE.getTodaysQuests(DATA.QUEST_POOL, '2026-12-21');
const q2 = ENGINE.getTodaysQuests(DATA.QUEST_POOL, '2026-12-21');
assert.strictEqual(q1.length, 3);
assert.strictEqual(new Set(q1.map(q => q.id)).size, 3);
assert.deepStrictEqual(q1.map(q => q.id), q2.map(q => q.id));

// Isolated dead-end BFS test: trap [0,0] with a connected pipe sealing it off
const isoPuzzle = { size: 4, walls: [], pairs: [{ color: 0, start: [1, 0], end: [0, 1] }, { color: 1, start: [3, 0], end: [3, 3] }] };
const isoPaths = [[[1, 0], [1, 1], [0, 1]], [[3, 0], [3, 1], [3, 2], [3, 3]]];
const iso = ENGINE.findIsolatedCells(isoPuzzle, isoPaths);
assert(iso.has('0,0'), 'Expected cell 0,0 to be flagged as isolated dead-end');

// 7. Static HTML/CSS/JS ID check
const html = fs.readFileSync(path.join(root, 'www/index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'www/js/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'www/css/app.css'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const dupIds = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
assert.strictEqual(dupIds.length, 0, 'Duplicate HTML IDs: ' + dupIds.join(', '));
const idSet = new Set(ids);
const dynPrefixes = ['lvlPanel-', 'shopPanel-'];
const refs = [...appJs.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]).filter(r => !dynPrefixes.some(p => r.startsWith(p)));
const missing = [...new Set(refs.filter(r => !idSet.has(r)))];
assert.strictEqual(missing.length, 0, 'Missing DOM IDs referenced in app.js: ' + missing.join(', '));
const defVars = new Set([...css.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map(m => m[1]));
const usedVars = new Set([...css.matchAll(/var\((--[a-zA-Z0-9-]+)\)/g)].map(m => m[1]));
const undefVars = [...usedVars].filter(v => !defVars.has(v));
assert.strictEqual(undefVars.length, 0, 'Undefined CSS vars: ' + undefVars.join(', '));

console.log('ALL LUMA 2.0 CHECKS PASSED!');
console.log('- 40 Twist Boards verified (in sync with www/js/data.js)');
console.log('- 120 Campaign Stages (Chapters 1-5 + Bosses + 9x9 Experts) verified');
console.log('- 7 Archive + 365 Daily Boards verified');
console.log('- 10-color palettes & 10 colorblind symbols verified');
console.log('- Save v2->v3 migration, Streak Freeze, Daily Quests & dead-end BFS passed');
console.log(`- HTML/CSS/JS audit OK (${ids.length} IDs, ${usedVars.size} CSS vars, 0 errors)`);
