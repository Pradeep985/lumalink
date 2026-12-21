const fs = require('fs');
const path = require('path');

function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function keyOf(r, c) {
  return `${r},${c}`;
}

function verifyBoard(b) {
  const n = b.size;
  const walls = new Set(b.walls.map(([r, c]) => keyOf(r, c)));
  const bridges = new Set(b.bridges.map(([r, c]) => keyOf(r, c)));
  const uses = new Map();
  const endpoints = new Set();

  if (b.pairs.length < 2 || b.pairs.length > 10) return `bad pair count ${b.pairs.length}`;

  for (const p of b.pairs) {
    const sol = p.solution;
    if (!Array.isArray(sol) || sol.length < 3) return `pair ${p.color} too short (${sol && sol.length})`;
    const sk = keyOf(p.start[0], p.start[1]);
    const ek = keyOf(p.end[0], p.end[1]);
    if (keyOf(sol[0][0], sol[0][1]) !== sk || keyOf(sol[sol.length - 1][0], sol[sol.length - 1][1]) !== ek) {
      return `pair ${p.color} endpoint mismatch`;
    }
    if (endpoints.has(sk) || endpoints.has(ek)) return `duplicate endpoint`;
    endpoints.add(sk);
    endpoints.add(ek);
    if (walls.has(sk) || walls.has(ek)) return `endpoint on wall`;
    if (bridges.has(sk) || bridges.has(ek)) return `endpoint on bridge`;

    const seen = new Set();
    for (let i = 0; i < sol.length; i++) {
      const [r, c] = sol[i];
      const k = keyOf(r, c);
      if (r < 0 || r >= n || c < 0 || c >= n) return `out of bounds ${k}`;
      if (walls.has(k)) return `crosses wall ${k}`;
      if (seen.has(k)) return `self-intersect ${k}`;
      seen.add(k);
      if (i > 0) {
        const [pr, pc] = sol[i - 1];
        if (Math.abs(r - pr) + Math.abs(c - pc) !== 1) return `non-adjacent ${pr},${pc}->${k}`;
      }
      let orient = null;
      if (bridges.has(k)) {
        if (i === 0 || i === sol.length - 1) return `endpoint on bridge ${k}`;
        const [ar, ac] = sol[i - 1];
        const [cr, cc] = sol[i + 1];
        if (!((ar === r && r === cr) || (ac === c && c === cc))) return `turns on bridge ${k}`;
        orient = ar === cr ? 'H' : 'V';
      }
      if (!uses.has(k)) uses.set(k, []);
      uses.get(k).push({ color: p.color, orient });
    }
  }

  for (const [k, list] of uses.entries()) {
    if (list.length > 1) {
      if (!bridges.has(k)) return `illegal overlap ${k}`;
      if (list.length !== 2) return `bridge >2 paths ${k}`;
      if (!list[0].orient || !list[1].orient || list[0].orient === list[1].orient) return `bad bridge crossing ${k}`;
    }
  }

  for (const br of bridges) {
    if (!uses.has(br) || uses.get(br).length !== 2) return `unused bridge ${br}`;
  }

  const playable = n * n - walls.size;
  if (uses.size !== playable) return `incomplete fill ${uses.size}/${playable}`;
  return null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Exact partition of remaining free cells into simple orthogonal paths of length >= 3 (max count = maxPairs)
function tileRemainingCells(n, blockedSet, maxPairs, rng, minLen = 3) {
  const free = [];
  const freeSet = new Set();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const k = keyOf(r, c);
      if (!blockedSet.has(k)) {
        free.push([r, c]);
        freeSet.add(k);
      }
    }
  }
  if (free.length === 0) return [];
  if (free.length < minLen || maxPairs <= 0) return null;

  for (let attempt = 0; attempt < 220; attempt++) {
    const used = new Set();
    const paths = [];
    let failed = false;

    while (used.size < free.length) {
      if (paths.length >= maxPairs) { failed = true; break; }
      const remaining = free.length - used.size;
      const slotsLeft = maxPairs - paths.length;
      if (remaining < minLen) { failed = true; break; }

      // Prefer starting from a low-degree unvisited cell (avoids dead pockets!)
      let candidates = [];
      let minDeg = 99;
      for (const [r, c] of free) {
        const k = keyOf(r, c);
        if (used.has(k)) continue;
        let deg = 0;
        for (const [dr, dc] of DIRS) {
          const nk = keyOf(r + dr, c + dc);
          if (freeSet.has(nk) && !used.has(nk)) deg++;
        }
        if (deg < minDeg) { minDeg = deg; candidates = [[r, c]]; }
        else if (deg === minDeg) candidates.push([r, c]);
      }
      if (candidates.length === 0) { failed = true; break; }
      const start = candidates[Math.floor(rng() * candidates.length)];
      const path = [start];
      used.add(keyOf(start[0], start[1]));

      // Target segment length balanced so remaining cells fit remaining slots
      let targetLen;
      if (slotsLeft === 1) {
        targetLen = remaining;
      } else {
        const avg = remaining / slotsLeft;
        const maxPossible = remaining - (slotsLeft - 1) * minLen;
        const minTarget = minLen;
        targetLen = Math.max(minTarget, Math.min(maxPossible, Math.round(avg * (0.75 + rng() * 0.55))));
      }

      while (path.length < targetLen) {
        const [r, c] = path[path.length - 1];
        const nbrs = [];
        for (const [dr, dc] of DIRS) {
          const nr = r + dr, nc = c + dc;
          const nk = keyOf(nr, nc);
          if (!freeSet.has(nk) || used.has(nk)) continue;
          // Warnsdorff degree heuristic
          let deg = 0;
          for (const [dr2, dc2] of DIRS) {
            const nk2 = keyOf(nr + dr2, nc + dc2);
            if (freeSet.has(nk2) && !used.has(nk2)) deg++;
          }
          nbrs.push({ r: nr, c: nc, deg, jitter: rng() * 0.9 });
        }
        if (nbrs.length === 0) break;
        nbrs.sort((a, b) => (a.deg + a.jitter) - (b.deg + b.jitter));
        const pick = nbrs[0];
        path.push([pick.r, pick.c]);
        used.add(keyOf(pick.r, pick.c));
      }

      // If stuck short, try reversing and extending from start
      if (path.length < minLen) {
        path.reverse();
        while (path.length < minLen) {
          const [r, c] = path[path.length - 1];
          const nbrs = [];
          for (const [dr, dc] of DIRS) {
            const nr = r + dr, nc = c + dc;
            const nk = keyOf(nr, nc);
            if (freeSet.has(nk) && !used.has(nk)) nbrs.push([nr, nc]);
          }
          if (nbrs.length === 0) break;
          const pick = nbrs[Math.floor(rng() * nbrs.length)];
          path.push(pick);
          used.add(keyOf(pick[0], pick[1]));
        }
      }

      if (path.length < minLen) { failed = true; break; }
      paths.push(path);
    }

    if (!failed && used.size === free.length) {
      return paths;
    }
  }
  return null;
}

// Grow a straight crossing segment into adjacent free space on both ends for richer twisting paths
function extendSegment(seg, n, blockedSet, targetExtra, rng) {
  let out = seg.slice();
  const inSeg = new Set(out.map(([r, c]) => keyOf(r, c)));
  let extra = 0;

  const tryGrowEnd = () => {
    const [r, c] = out[out.length - 1];
    const nbrs = [];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr, nc = c + dc;
      const nk = keyOf(nr, nc);
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      if (blockedSet.has(nk) || inSeg.has(nk)) continue;
      nbrs.push([nr, nc]);
    }
    if (nbrs.length === 0) return false;
    const [nr, nc] = nbrs[Math.floor(rng() * nbrs.length)];
    out.push([nr, nc]);
    inSeg.add(keyOf(nr, nc));
    return true;
  };

  while (extra < targetExtra) {
    if (rng() < 0.5) out.reverse();
    if (!tryGrowEnd()) {
      out.reverse();
      if (!tryGrowEnd()) break;
    }
    extra++;
  }
  return out;
}

function buildTwistBoard(spec) {
  const { id, title, difficulty, tag, size, walls, bridges, maxPairs, seed } = spec;
  const wallSet = new Set(walls.map(([r, c]) => keyOf(r, c)));
  const bridgeSet = new Set(bridges.map(([r, c]) => keyOf(r, c)));

  // Try multiple deterministic seeds until a clean, full-coverage, verified board emerges
  for (let sOff = 0; sOff < 400; sOff++) {
    const rng = mulberry32(seed + sOff * 7919);
    const occupied = new Set([...wallSet]);
    const crossingPairs = [];
    let ok = true;

    // Group horizontal/vertical lines through bridge cells cleanly:
    // Each bridge cell gets a straight 3-cell H spine [r,c-1]->[r,c]->[r,c+1] and V spine [r-1,c]->[r,c]->[r+1,c]
    // Merge collinear adjacent spines sharing same row/col when safe!
    const usedBridgeH = new Set();
    const usedBridgeV = new Set();
    const hSpines = [];
    const vSpines = [];

    for (const [br, bc] of bridges) {
      if (br - 1 < 0 || br + 1 >= size || bc - 1 < 0 || bc + 1 >= size) { ok = false; break; }
      const l = keyOf(br, bc - 1), ri = keyOf(br, bc + 1);
      const u = keyOf(br - 1, bc), d = keyOf(br + 1, bc);
      if (wallSet.has(l) || wallSet.has(ri) || wallSet.has(u) || wallSet.has(d)) { ok = false; break; }
      if (bridgeSet.has(l) || bridgeSet.has(ri) || bridgeSet.has(u) || bridgeSet.has(d)) { ok = false; break; }

      if (!usedBridgeH.has(keyOf(br, bc))) {
        hSpines.push([[br, bc - 1], [br, bc], [br, bc + 1]]);
        usedBridgeH.add(keyOf(br, bc));
      }
      if (!usedBridgeV.has(keyOf(br, bc))) {
        vSpines.push([[br - 1, bc], [br, bc], [br + 1, bc]]);
        usedBridgeV.add(keyOf(br, bc));
      }
    }
    if (!ok) continue;

    const allSpines = [...hSpines, ...vSpines];
    // Mark bridge spines as occupied (bridge cells themselves remain excluded from tiling)
    for (const sp of allSpines) {
      for (const [r, c] of sp) {
        const k = keyOf(r, c);
        if (!bridgeSet.has(k) && occupied.has(k)) { ok = false; break; }
        occupied.add(k);
      }
      if (!ok) break;
    }
    if (!ok) continue;

    // Optionally merge a pair of collinear spines sharing a row/col if all cells between them are free
    const mergedSpines = [];
    const consumed = new Set();
    const tryMerge = (list, horiz) => {
      for (let i = 0; i < list.length; i++) {
        if (consumed.has(`${horiz}:${i}`)) continue;
        let cur = list[i].slice();
        if (rng() < 0.92) {
          for (let j = i + 1; j < list.length; j++) {
            if (consumed.has(`${horiz}:${j}`)) continue;
            const other = list[j];
            if (horiz && cur[0][0] === other[0][0]) {
              const a = cur[cur.length - 1][1], b = other[0][1];
              const lo = Math.min(a, b), hi = Math.max(a, b);
              let clear = true;
              const mid = [];
              for (let c = lo + 1; c < hi; c++) {
                const mk = keyOf(cur[0][0], c);
                if (occupied.has(mk) || bridgeSet.has(mk)) { clear = false; break; }
                mid.push([cur[0][0], c]);
              }
              if (clear && mid.length <= 4) {
                cur = a < b ? [...cur, ...mid, ...other] : [...other, ...mid, ...cur];
                mid.forEach(([r, c]) => occupied.add(keyOf(r, c)));
                consumed.add(`${horiz}:${j}`);
                break;
              }
            } else if (!horiz && cur[0][1] === other[0][1]) {
              const a = cur[cur.length - 1][0], b = other[0][0];
              const lo = Math.min(a, b), hi = Math.max(a, b);
              let clear = true;
              const mid = [];
              for (let r = lo + 1; r < hi; r++) {
                const mk = keyOf(r, cur[0][1]);
                if (occupied.has(mk) || bridgeSet.has(mk)) { clear = false; break; }
                mid.push([r, cur[0][1]]);
              }
              if (clear && mid.length <= 4) {
                cur = a < b ? [...cur, ...mid, ...other] : [...other, ...mid, ...cur];
                mid.forEach(([r, c]) => occupied.add(keyOf(r, c)));
                consumed.add(`${horiz}:${j}`);
                break;
              }
            }
          }
        }
        consumed.add(`${horiz}:${i}`);
        mergedSpines.push(cur);
      }
    };
    tryMerge(hSpines, true);
    tryMerge(vSpines, false);

    if (mergedSpines.length > maxPairs) continue;

    // Gently extend spines into neighboring free tiles so crossing paths feel lush & organic
    for (const sp of mergedSpines) {
      const targetExtra = Math.floor(rng() * (size >= 7 ? 3 : 2));
      // Temporarily remove sp's non-bridge cells from occupied while extending
      const tempBlocked = new Set(occupied);
      const ext = extendSegment(sp, size, tempBlocked, targetExtra, rng);
      for (const [r, c] of ext) occupied.add(keyOf(r, c));
      crossingPairs.push(ext);
    }

    const remMax = maxPairs - crossingPairs.length;
    const remPaths = tileRemainingCells(size, occupied, remMax, rng, 3);
    if (!remPaths) continue;

    const allPaths = [...crossingPairs, ...remPaths];
    const board = {
      id,
      title,
      difficulty,
      tag,
      size,
      walls,
      bridges,
      waypoints: [],
      pairs: allPaths.map((sol, idx) => ({
        color: idx,
        start: sol[0],
        end: sol[sol.length - 1],
        solution: sol
      }))
    };

    const err = verifyBoard(board);
    if (!err) return board;
  }

  throw new Error(`Failed to generate valid board for ${spec.id} (${spec.title})`);
}

// Preserve original 8 handcrafted Twist Boards exactly as tw-1..tw-8
const existing = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'twist_boards.json'), 'utf8')).slice(0, 8);

// Generate 32 brand-new verified boards => 40 total!
// Totals target: 10 WALLS, 12 BRIDGES, 14 HYBRID, 4 EXPERT (8x8 / 9x9)
// Existing 8 have: 2 WALLS (tw-1, tw-3), 1 BRIDGE (tw-2), 5 HYBRID (tw-4..tw-8)
// So we add: 8 WALLS, 11 BRIDGES, 9 HYBRID, 4 EXPERT = 32 new boards!
const SPECS = [
  // +8 WALLS (total 10)
  { id: 'tw-9', title: 'Garden Arch', difficulty: 'Easy', tag: 'WALLS', size: 5, walls: [[0, 4], [4, 0]], bridges: [], maxPairs: 5, seed: 9101 },
  { id: 'tw-10', title: 'Stone Gate', difficulty: 'Easy', tag: 'WALLS', size: 5, walls: [[2, 2]], bridges: [], maxPairs: 5, seed: 9102 },
  { id: 'tw-11', title: 'Corner Bastion', difficulty: 'Medium', tag: 'WALLS', size: 6, walls: [[1, 1], [4, 4]], bridges: [], maxPairs: 6, seed: 9103 },
  { id: 'tw-12', title: 'Split Hall', difficulty: 'Medium', tag: 'WALLS', size: 6, walls: [[2, 2], [3, 3]], bridges: [], maxPairs: 6, seed: 9104 },
  { id: 'tw-13', title: 'Terrace Steps', difficulty: 'Medium', tag: 'WALLS', size: 6, walls: [[0, 0], [0, 1], [5, 4], [5, 5]], bridges: [], maxPairs: 6, seed: 9105 },
  { id: 'tw-14', title: 'Quarry Vault', difficulty: 'Hard', tag: 'WALLS', size: 7, walls: [[1, 1], [1, 5], [5, 1], [5, 5]], bridges: [], maxPairs: 7, seed: 9106 },
  { id: 'tw-15', title: 'Monolith Row', difficulty: 'Hard', tag: 'WALLS', size: 7, walls: [[3, 1], [3, 3], [3, 5]], bridges: [], maxPairs: 7, seed: 9107 },
  { id: 'tw-16', title: 'Cloister Maze', difficulty: 'Hard', tag: 'WALLS', size: 7, walls: [[0, 0], [0, 6], [6, 0], [6, 6], [2, 3], [4, 3]], bridges: [], maxPairs: 7, seed: 9108 },

  // +11 BRIDGES (total 12)
  { id: 'tw-17', title: 'River Crossing', difficulty: 'Easy', tag: 'BRIDGE', size: 5, walls: [], bridges: [[2, 1]], maxPairs: 5, seed: 9201 },
  { id: 'tw-18', title: 'North Overpass', difficulty: 'Easy', tag: 'BRIDGE', size: 5, walls: [], bridges: [[1, 2]], maxPairs: 5, seed: 9202 },
  { id: 'tw-19', title: 'South Viaduct', difficulty: 'Medium', tag: 'BRIDGE', size: 5, walls: [], bridges: [[3, 2]], maxPairs: 5, seed: 9203 },
  { id: 'tw-20', title: 'Canvas Cross', difficulty: 'Medium', tag: 'BRIDGE', size: 6, walls: [], bridges: [[2, 2]], maxPairs: 6, seed: 9204 },
  { id: 'tw-21', title: 'Parallel Span', difficulty: 'Medium', tag: 'BRIDGE', size: 6, walls: [], bridges: [[1, 2], [4, 3]], maxPairs: 8, seed: 9205 },
  { id: 'tw-22', title: 'Diagonal Twin', difficulty: 'Medium', tag: 'BRIDGE', size: 6, walls: [], bridges: [[1, 1], [4, 4]], maxPairs: 8, seed: 9206 },
  { id: 'tw-23', title: 'Harbor Arches', difficulty: 'Hard', tag: 'BRIDGE', size: 6, walls: [], bridges: [[2, 1], [3, 4]], maxPairs: 8, seed: 9207 },
  { id: 'tw-24', title: 'Trident Span', difficulty: 'Hard', tag: 'BRIDGE', size: 7, walls: [], bridges: [[1, 3], [3, 1], [5, 3]], maxPairs: 9, seed: 9208 },
  { id: 'tw-25', title: 'Skyline Clover', difficulty: 'Hard', tag: 'BRIDGE', size: 7, walls: [], bridges: [[1, 1], [1, 5], [5, 1]], maxPairs: 9, seed: 9209 },
  { id: 'tw-26', title: 'Quad Crossing', difficulty: 'Hard', tag: 'BRIDGE', size: 7, walls: [], bridges: [[1, 1], [1, 5], [5, 1], [5, 5]], maxPairs: 10, seed: 9210 },
  { id: 'tw-27', title: 'Centerweave', difficulty: 'Hard', tag: 'BRIDGE', size: 7, walls: [], bridges: [[2, 1], [3, 3], [4, 5]], maxPairs: 9, seed: 9211 },

  // +9 HYBRID (total 14)
  { id: 'tw-28', title: 'Keep Drawbridge', difficulty: 'Medium', tag: 'HYBRID', size: 5, walls: [[0, 0], [4, 4]], bridges: [[2, 2]], maxPairs: 6, seed: 9301 },
  { id: 'tw-29', title: 'Sunken Arch', difficulty: 'Medium', tag: 'HYBRID', size: 6, walls: [[0, 5], [5, 5]], bridges: [[2, 2]], maxPairs: 7, seed: 9302 },
  { id: 'tw-30', title: 'Canal Locks', difficulty: 'Hard', tag: 'HYBRID', size: 6, walls: [[0, 0], [5, 0]], bridges: [[1, 3], [4, 3]], maxPairs: 8, seed: 9303 },
  { id: 'tw-31', title: 'Iron Gate', difficulty: 'Hard', tag: 'HYBRID', size: 6, walls: [[0, 2], [5, 3]], bridges: [[2, 1], [3, 4]], maxPairs: 8, seed: 9304 },
  { id: 'tw-32', title: 'Abbey Bridge', difficulty: 'Hard', tag: 'HYBRID', size: 7, walls: [[0, 0], [0, 6], [6, 0], [6, 6]], bridges: [[2, 2], [4, 4]], maxPairs: 8, seed: 9305 },
  { id: 'tw-33', title: 'Sunlit Aqueduct', difficulty: 'Hard', tag: 'HYBRID', size: 7, walls: [[0, 3], [6, 3]], bridges: [[2, 1], [2, 5], [4, 3]], maxPairs: 9, seed: 9306 },
  { id: 'tw-34', title: 'Masonry Overpass', difficulty: 'Hard', tag: 'HYBRID', size: 7, walls: [[0, 0], [0, 6], [6, 0], [6, 6]], bridges: [[1, 3], [3, 2], [5, 4]], maxPairs: 9, seed: 9307 },
  { id: 'tw-35', title: 'Watchtower Span', difficulty: 'Master', tag: 'HYBRID', size: 7, walls: [[0, 0], [0, 1], [6, 5], [6, 6]], bridges: [[1, 4], [3, 2], [5, 4]], maxPairs: 10, seed: 9308 },
  { id: 'tw-36', title: 'Royal Viaduct', difficulty: 'Master', tag: 'HYBRID', size: 7, walls: [[0, 6], [6, 0], [3, 0], [3, 6]], bridges: [[2, 2], [4, 5]], maxPairs: 9, seed: 9309 },

  // +4 EXPERT (8x8 / 9x9)
  { id: 'tw-37', title: 'Grand Bastion', difficulty: 'Master', tag: 'EXPERT', size: 8, walls: [[0, 0], [0, 7], [7, 0], [7, 7]], bridges: [[2, 2], [5, 5]], maxPairs: 10, seed: 9401 },
  { id: 'tw-38', title: 'Imperial Exchange', difficulty: 'Master', tag: 'EXPERT', size: 8, walls: [[0, 0], [0, 7], [7, 0], [7, 7]], bridges: [[2, 2], [2, 5], [5, 2], [5, 5]], maxPairs: 10, seed: 9402 },
  { id: 'tw-39', title: 'Sovereign Grid', difficulty: 'Master', tag: 'EXPERT', size: 9, walls: [[0, 0], [0, 8], [8, 0], [8, 8], [4, 0], [4, 8]], bridges: [[2, 4], [6, 4]], maxPairs: 10, seed: 9403 },
  { id: 'tw-40', title: 'Luma Citadel', difficulty: 'Master', tag: 'EXPERT', size: 9, walls: [[0, 0], [0, 8], [8, 0], [8, 8]], bridges: [[2, 2], [2, 6], [6, 2], [6, 6]], maxPairs: 10, seed: 9404 }
];

const generated = SPECS.map(buildTwistBoard);
const all = [...existing, ...generated];

const outPath = path.join(__dirname, '..', 'data', 'twist_boards.json');
fs.writeFileSync(outPath, JSON.stringify(all), 'utf8');

const counts = all.reduce((acc, b) => { acc[b.tag] = (acc[b.tag] || 0) + 1; return acc; }, {});
console.log(`Generated and verified ${all.length} Twist Boards -> data/twist_boards.json`);
console.log('Tag breakdown:', counts);
console.log('Max pairs used:', Math.max(...all.map(b => b.pairs.length)));
