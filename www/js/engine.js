// LumaLink 2.0 Core Engine — 5-Chapter Campaign Generator, Save Migration, Dead-End Detector & Retention Logic
(() => {
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const keyOf = (r, c) => `${r},${c}`;

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Date Helpers ----------
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function toIsoDate(year, monthIdx, day) {
    return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function dayOfYear(year, monthIdx, day) {
    return Math.round((new Date(year, monthIdx, day) - new Date(year, 0, 0)) / 86400000);
  }

  function isoDayDiff(isoA, isoB) {
    if (!isoA || !isoB) return NaN;
    const [ya, ma, da] = isoA.split('-').map(Number);
    const [yb, mb, db] = isoB.split('-').map(Number);
    if (!ya || !ma || !da || !yb || !mb || !db) return NaN;
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
  }

  function getTodayInfo(now = new Date()) {
    const year = now.getFullYear();
    const month = now.getMonth();
    const day = now.getDate();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstWeekday = new Date(year, month, 1).getDay();
    const key = toIsoDate(year, month, day);
    const doy = dayOfYear(year, month, day);
    return {
      year, month, day, daysInMonth, firstWeekday, key, doy,
      label: `Daily #${doy} · ${MONTH_SHORT[month]} ${day}, ${year}`,
      monthTitle: `${MONTH_NAMES[month]} ${year}`
    };
  }

  // ---------- Pure Hamiltonian Flow Generator (for Chapters 1, 4, Dailies, Archive, Blitz) ----------
  function makeSnake(size) {
    const p = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) p.push([r, r % 2 === 0 ? c : size - 1 - c]);
    }
    return p;
  }

  function backbite(path, size, steps, rng) {
    const p = path.slice();
    for (let s = 0; s < steps; s++) {
      if (rng() < 0.5) p.reverse();
      const [r, c] = p[0];
      const nbrs = [];
      for (const [dr, dc] of DIRS) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) nbrs.push([nr, nc]);
      }
      const [cr, cc] = nbrs[Math.floor(rng() * nbrs.length)];
      let idx = -1;
      for (let i = 0; i < p.length; i++) {
        if (p[i][0] === cr && p[i][1] === cc) { idx = i; break; }
      }
      if (idx <= 1) continue;
      let l = 0, h = idx - 1;
      while (l < h) {
        const tmp = p[l]; p[l] = p[h]; p[h] = tmp; l++; h--;
      }
    }
    return p;
  }

  function trySplit(path, numPairs, minLen, rng) {
    const total = path.length;
    if (total < numPairs * minLen) return null;
    for (let attempt = 0; attempt < 260; attempt++) {
      const cuts = [];
      const span = total - minLen * 2 + 1;
      if (span <= 0) return null;
      while (cuts.length < numPairs - 1) {
        const v = minLen + Math.floor(rng() * span);
        if (!cuts.includes(v)) cuts.push(v);
      }
      cuts.sort((a, b) => a - b);
      const pts = [0, ...cuts, total];
      let ok = true;
      for (let i = 0; i < pts.length - 1; i++) {
        if (pts[i + 1] - pts[i] < minLen) { ok = false; break; }
      }
      if (ok) {
        const segs = [];
        for (let i = 0; i < pts.length - 1; i++) segs.push(path.slice(pts[i], pts[i + 1]));
        return segs;
      }
    }
    return null;
  }

  function generatePurePuzzle(size, numPairs, seed, opts = {}) {
    const rng = mulberry32(seed);
    let best = null;
    let bestDistinct = -1;
    const tries = opts.preferUniqueLengths ? 65 : 35;
    for (let attempt = 0; attempt < tries; attempt++) {
      const h = backbite(makeSnake(size), size, size * size * (size >= 8 ? 10 : 16), rng);
      const segs = trySplit(h, numPairs, 3, rng);
      if (!segs) continue;
      let minDist = 999;
      for (const seg of segs) {
        const d = Math.abs(seg[0][0] - seg[seg.length - 1][0]) + Math.abs(seg[0][1] - seg[seg.length - 1][1]);
        if (d < minDist) minDist = d;
      }
      const distinct = new Set(segs.map(s => s.length)).size;
      if (minDist >= 2) {
        if (!opts.preferUniqueLengths) { best = segs; break; }
        if (distinct > bestDistinct) {
          best = segs;
          bestDistinct = distinct;
          if (distinct >= numPairs - 1) break;
        }
      } else if (!best) {
        best = segs;
      }
    }

    if (!best) {
      const fallback = makeSnake(size);
      const base = Math.floor(fallback.length / numPairs);
      let rem = fallback.length % numPairs;
      let cur = 0;
      best = [];
      for (let i = 0; i < numPairs; i++) {
        const len = base + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
        best.push(fallback.slice(cur, cur + len));
        cur += len;
      }
    }

    const waypoints = [];
    const wpCells = new Set();
    const sortedIdx = best.map((s, i) => ({ i, len: s.length })).sort((a, b) => b.len - a.len);
    const wpCount = opts.withWaypoints === false ? 0 : (size >= 6 ? 2 : (numPairs >= 5 ? 1 : 0));
    for (let k = 0; k < Math.min(wpCount, sortedIdx.length); k++) {
      const seg = best[sortedIdx[k].i];
      if (seg.length >= 4) {
        const mid = seg[Math.floor(seg.length / 2)];
        waypoints.push({ r: mid[0], c: mid[1], color: sortedIdx[k].i });
        wpCells.add(keyOf(mid[0], mid[1]));
      }
    }

    const stepGates = [];
    const gateCount = opts.withStepGates ? Math.min(size >= 8 ? 3 : 2, sortedIdx.length) : 0;
    for (let k = 0; k < gateCount; k++) {
      const seg = best[sortedIdx[k].i];
      if (seg.length >= 5) {
        const candidates = [Math.floor(seg.length / 2) - 1, Math.floor(seg.length / 2) + 1, 1, seg.length - 2];
        for (const idx of candidates) {
          if (idx >= 1 && idx <= seg.length - 2) {
            const cell = seg[idx];
            if (!wpCells.has(keyOf(cell[0], cell[1]))) {
              stepGates.push({ r: cell[0], c: cell[1], color: sortedIdx[k].i, step: idx + 1 });
              break;
            }
          }
        }
      }
    }

    return {
      size,
      isTwist: false,
      mathEnforced: !!opts.mathEnforced,
      walls: [],
      bridges: [],
      waypoints,
      stepGates,
      pairs: best.map((seg, idx) => ({
        color: idx,
        start: seg[0],
        end: seg[seg.length - 1],
        targetLen: seg.length,
        solution: seg
      }))
    };
  }

  // ---------- Parametric Wall / Bridge / Hybrid Solver (for Chapters 2, 3, 5) ----------
  function tileRemaining(n, blockedSet, maxPairs, rng, minLen = 3) {
    const free = [];
    const freeSet = new Set();
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const k = keyOf(r, c);
        if (!blockedSet.has(k)) { free.push([r, c]); freeSet.add(k); }
      }
    }
    if (free.length === 0) return [];
    if (free.length < minLen || maxPairs <= 0) return null;

    for (let attempt = 0; attempt < 180; attempt++) {
      const used = new Set();
      const paths = [];
      let failed = false;

      while (used.size < free.length) {
        if (paths.length >= maxPairs) { failed = true; break; }
        const rem = free.length - used.size;
        const slots = maxPairs - paths.length;
        if (rem < minLen) { failed = true; break; }

        let cands = [];
        let minDeg = 99;
        for (const [r, c] of free) {
          const k = keyOf(r, c);
          if (used.has(k)) continue;
          let deg = 0;
          for (const [dr, dc] of DIRS) {
            const nk = keyOf(r + dr, c + dc);
            if (freeSet.has(nk) && !used.has(nk)) deg++;
          }
          if (deg < minDeg) { minDeg = deg; cands = [[r, c]]; }
          else if (deg === minDeg) cands.push([r, c]);
        }
        if (!cands.length) { failed = true; break; }
        const start = cands[Math.floor(rng() * cands.length)];
        const path = [start];
        used.add(keyOf(start[0], start[1]));

        const targetLen = slots === 1
          ? rem
          : Math.max(minLen, Math.min(rem - (slots - 1) * minLen, Math.round((rem / slots) * (0.75 + rng() * 0.55))));

        while (path.length < targetLen) {
          const [r, c] = path[path.length - 1];
          const nbrs = [];
          for (const [dr, dc] of DIRS) {
            const nr = r + dr, nc = c + dc;
            const nk = keyOf(nr, nc);
            if (!freeSet.has(nk) || used.has(nk)) continue;
            let deg = 0;
            for (const [dr2, dc2] of DIRS) {
              const nk2 = keyOf(nr + dr2, nc + dc2);
              if (freeSet.has(nk2) && !used.has(nk2)) deg++;
            }
            nbrs.push({ r: nr, c: nc, deg, j: rng() * 0.9 });
          }
          if (!nbrs.length) break;
          nbrs.sort((a, b) => (a.deg + a.j) - (b.deg + b.j));
          path.push([nbrs[0].r, nbrs[0].c]);
          used.add(keyOf(nbrs[0].r, nbrs[0].c));
        }

        if (path.length < minLen) {
          path.reverse();
          while (path.length < minLen) {
            const [r, c] = path[path.length - 1];
            const nbrs = DIRS.map(([dr, dc]) => [r + dr, c + dc])
              .filter(([nr, nc]) => freeSet.has(keyOf(nr, nc)) && !used.has(keyOf(nr, nc)));
            if (!nbrs.length) break;
            const pick = nbrs[Math.floor(rng() * nbrs.length)];
            path.push(pick);
            used.add(keyOf(pick[0], pick[1]));
          }
        }
        if (path.length < minLen) { failed = true; break; }
        paths.push(path);
      }

      if (!failed && used.size === free.length) return paths;
    }
    return null;
  }

  function generateStructuralPuzzle(size, walls, bridges, maxPairs, seed, opts = {}) {
    const wallSet = new Set(walls.map(([r, c]) => keyOf(r, c)));
    const bridgeSet = new Set(bridges.map(([r, c]) => keyOf(r, c)));

    for (let sOff = 0; sOff < 180; sOff++) {
      const rng = mulberry32(seed + sOff * 7919);
      const occupied = new Set(wallSet);
      const hSpines = [];
      const vSpines = [];
      let ok = true;

      for (const [br, bc] of bridges) {
        if (br < 1 || br >= size - 1 || bc < 1 || bc >= size - 1) { ok = false; break; }
        const adj = [keyOf(br, bc - 1), keyOf(br, bc + 1), keyOf(br - 1, bc), keyOf(br + 1, bc)];
        if (adj.some(k => wallSet.has(k) || bridgeSet.has(k))) { ok = false; break; }
        hSpines.push([[br, bc - 1], [br, bc], [br, bc + 1]]);
        vSpines.push([[br - 1, bc], [br, bc], [br + 1, bc]]);
      }
      if (!ok) continue;

      const allSpines = [...hSpines, ...vSpines];
      for (const sp of allSpines) {
        for (const [r, c] of sp) {
          const k = keyOf(r, c);
          if (!bridgeSet.has(k) && occupied.has(k)) { ok = false; break; }
          occupied.add(k);
        }
        if (!ok) break;
      }
      if (!ok) continue;

      // Merge collinear spines cleanly when clear
      const merged = [];
      const used = new Set();
      const mergeList = (list, horiz) => {
        for (let i = 0; i < list.length; i++) {
          if (used.has(`${horiz}:${i}`)) continue;
          let cur = list[i].slice();
          for (let j = i + 1; j < list.length; j++) {
            if (used.has(`${horiz}:${j}`)) continue;
            const other = list[j];
            if (horiz && cur[0][0] === other[0][0]) {
              const a = cur[cur.length - 1][1], b = other[0][1];
              const lo = Math.min(a, b), hi = Math.max(a, b);
              const mid = [];
              let clear = true;
              for (let c = lo + 1; c < hi; c++) {
                const mk = keyOf(cur[0][0], c);
                if (occupied.has(mk) || bridgeSet.has(mk)) { clear = false; break; }
                mid.push([cur[0][0], c]);
              }
              if (clear && mid.length <= 4) {
                cur = a < b ? [...cur, ...mid, ...other] : [...other, ...mid, ...cur];
                mid.forEach(([r, c]) => occupied.add(keyOf(r, c)));
                used.add(`${horiz}:${j}`);
                break;
              }
            } else if (!horiz && cur[0][1] === other[0][1]) {
              const a = cur[cur.length - 1][0], b = other[0][0];
              const lo = Math.min(a, b), hi = Math.max(a, b);
              const mid = [];
              let clear = true;
              for (let r = lo + 1; r < hi; r++) {
                const mk = keyOf(r, cur[0][1]);
                if (occupied.has(mk) || bridgeSet.has(mk)) { clear = false; break; }
                mid.push([r, cur[0][1]]);
              }
              if (clear && mid.length <= 4) {
                cur = a < b ? [...cur, ...mid, ...other] : [...other, ...mid, ...cur];
                mid.forEach(([r, c]) => occupied.add(keyOf(r, c)));
                used.add(`${horiz}:${j}`);
                break;
              }
            }
          }
          used.add(`${horiz}:${i}`);
          merged.push(cur);
        }
      };
      mergeList(hSpines, true);
      mergeList(vSpines, false);
      if (merged.length > maxPairs) continue;

      // Slightly extend spines
      const crossingPairs = merged.map(sp => {
        let out = sp.slice();
        const extra = Math.floor(rng() * (size >= 7 ? 3 : 2));
        for (let e = 0; e < extra; e++) {
          if (rng() < 0.5) out.reverse();
          const [r, c] = out[out.length - 1];
          const nbrs = DIRS.map(([dr, dc]) => [r + dr, c + dc])
            .filter(([nr, nc]) => nr >= 0 && nr < size && nc >= 0 && nc < size && !occupied.has(keyOf(nr, nc)) && !bridgeSet.has(keyOf(nr, nc)));
          if (!nbrs.length) continue;
          const pick = nbrs[Math.floor(rng() * nbrs.length)];
          out.push(pick);
          occupied.add(keyOf(pick[0], pick[1]));
        }
        return out;
      });

      const rem = tileRemaining(size, occupied, maxPairs - crossingPairs.length, rng, 3);
      if (!rem) continue;
      const allPaths = [...crossingPairs, ...rem];
      const stepGates = [];
      if (opts.withStepGates) {
        const longIdx = allPaths.map((s, i) => ({ i, len: s.length })).sort((a, b) => b.len - a.len);
        for (let k = 0; k < Math.min(2, longIdx.length); k++) {
          const seg = allPaths[longIdx[k].i];
          if (seg.length >= 5) {
            for (let idx = 1; idx < seg.length - 1; idx++) {
              const cell = seg[idx];
              if (!bridgeSet.has(keyOf(cell[0], cell[1]))) {
                stepGates.push({ r: cell[0], c: cell[1], color: longIdx[k].i, step: idx + 1 });
                break;
              }
            }
          }
        }
      }

      return {
        size,
        isTwist: !!(walls.length || bridges.length),
        mathEnforced: !!opts.mathEnforced,
        walls: walls.map(w => [w[0], w[1]]),
        bridges: bridges.map(b => [b[0], b[1]]),
        waypoints: [],
        stepGates,
        pairs: allPaths.map((sol, idx) => ({
          color: idx,
          start: sol[0],
          end: sol[sol.length - 1],
          targetLen: sol.length,
          solution: sol
        }))
      };
    }

    // Guaranteed pure fallback if structural template fails
    return generatePurePuzzle(size, Math.min(maxPairs, 8), seed, opts);
  }

  // ---------- 5-Chapter Campaign Stage Specs (1–100 + Endless 101+) ----------
  const WALL_TEMPLATES_5 = [
    [[0, 4], [4, 0]],
    [[2, 2]],
    [[1, 2], [3, 2]],
    [[0, 0], [4, 4]]
  ];
  const WALL_TEMPLATES_6 = [
    [[0, 0], [5, 5]],
    [[0, 0], [0, 5], [5, 0], [5, 5]],
    [[1, 1], [4, 4]],
    [[2, 2], [3, 3]]
  ];
  const WALL_TEMPLATES_7 = [
    [[0, 0], [0, 6], [6, 0], [6, 6]],
    [[1, 1], [1, 5], [5, 1], [5, 5]],
    [[3, 0], [3, 6], [0, 3], [6, 3]]
  ];
  const WALL_TEMPLATES_8 = [
    [[0, 0], [0, 7], [7, 0], [7, 7]],
    [[0, 0], [0, 7], [7, 0], [7, 7], [3, 3], [4, 4]]
  ];
  const WALL_TEMPLATES_9 = [
    [[0, 0], [0, 8], [8, 0], [8, 8]],
    [[0, 0], [0, 8], [8, 0], [8, 8], [4, 0], [4, 8]]
  ];

  function getStageSpec(stageNum) {
    const s = Math.max(1, Math.floor(stageNum));
    const isBoss = s % 10 === 0;
    const seed = 700000 + s * 97;

    if (s <= 15) {
      return {
        stage: s, chapter: 1, isBoss, kind: 'pure',
        size: isBoss ? 6 : 5,
        pairs: isBoss ? 5 : (s <= 5 ? 4 : 5),
        walls: [], bridges: [], mathEnforced: false, withStepGates: false, withWaypoints: s >= 8,
        seed, tag: isBoss ? 'BOSS' : 'FLOW'
      };
    }
    if (s <= 30) {
      const size = (s >= 22 || isBoss) ? 6 : 5;
      const wList = size === 5 ? WALL_TEMPLATES_5 : WALL_TEMPLATES_6;
      return {
        stage: s, chapter: 2, isBoss, kind: 'struct',
        size, pairs: size === 5 ? 5 : (isBoss ? 7 : 6),
        walls: wList[s % wList.length], bridges: [],
        mathEnforced: false, withStepGates: false, withWaypoints: false,
        seed, tag: isBoss ? 'BOSS' : 'WALLS'
      };
    }
    if (s <= 50) {
      const size = (s >= 42 || isBoss) ? 7 : 6;
      const bridges = size === 6
        ? (s % 2 === 0 ? [[2, 2]] : [[1, 2], [4, 3]])
        : (isBoss ? [[2, 2], [4, 4]] : [[1, 3], [4, 3]]);
      return {
        stage: s, chapter: 3, isBoss, kind: 'struct',
        size, pairs: size === 6 ? 8 : 9,
        walls: isBoss && size === 7 ? [[0, 0], [0, 6], [6, 0], [6, 6]] : [],
        bridges, mathEnforced: false, withStepGates: false, withWaypoints: false,
        seed, tag: isBoss ? 'BOSS' : 'BRIDGE'
      };
    }
    if (s <= 75) {
      const size = (s >= 60 || isBoss) ? 7 : 6;
      return {
        stage: s, chapter: 4, isBoss, kind: 'pure',
        size, pairs: size === 6 ? (isBoss ? 6 : 5 + (s % 2)) : (isBoss ? 8 : 6 + (s % 2)),
        walls: [], bridges: [],
        mathEnforced: true, withStepGates: size >= 7 && (s % 3 === 0 || isBoss),
        withWaypoints: true, preferUniqueLengths: true,
        seed, tag: isBoss ? 'BOSS' : 'MATH'
      };
    }

    // Chapter 5 (76-100) + Endless Master (101+)
    const expert9 = isBoss && (s === 90 || s === 100 || (s > 100 && s % 20 === 0));
    const size = expert9 ? 9 : ((s >= 84 || isBoss) ? 8 : 7);
    const walls = size === 9
      ? WALL_TEMPLATES_9[s % WALL_TEMPLATES_9.length]
      : (size === 8 ? WALL_TEMPLATES_8[s % WALL_TEMPLATES_8.length] : WALL_TEMPLATES_7[s % WALL_TEMPLATES_7.length]);
    const bridges = size === 9
      ? [[2, 4], [6, 4]]
      : (size === 8 ? [[2, 2], [5, 5]] : [[2, 2], [4, 4]]);
    return {
      stage: s, chapter: 5, isBoss, kind: 'struct',
      size, pairs: size === 9 ? 10 : (size === 8 ? 9 : 8),
      walls, bridges,
      mathEnforced: false, withStepGates: isBoss || s % 4 === 0,
      withWaypoints: false,
      seed, tag: expert9 ? '9×9 BOSS' : (isBoss ? 'BOSS' : 'HYBRID')
    };
  }

  function buildStagePuzzle(stageNum) {
    const sp = getStageSpec(stageNum);
    if (sp.kind === 'struct') {
      return {
        spec: sp,
        puzzle: generateStructuralPuzzle(sp.size, sp.walls, sp.bridges, sp.pairs, sp.seed, {
          withStepGates: sp.withStepGates,
          mathEnforced: sp.mathEnforced
        })
      };
    }
    return {
      spec: sp,
      puzzle: generatePurePuzzle(sp.size, sp.pairs, sp.seed, {
        withStepGates: sp.withStepGates,
        withWaypoints: sp.withWaypoints,
        mathEnforced: sp.mathEnforced,
        preferUniqueLengths: sp.preferUniqueLengths
      })
    };
  }

  // ---------- Isolated Dead-End Cell Detector (real-time amber pulse!) ----------
  function findIsolatedCells(puzzle, paths) {
    const n = puzzle.size;
    const blocked = new Set();
    for (const [wr, wc] of (puzzle.walls || [])) blocked.add(keyOf(wr, wc));

    // Active pipe heads & endpoints are still "exits" that can enter adjacent empty cells
    const exits = new Set();
    const occupied = new Set();
    for (const pair of puzzle.pairs) {
      occupied.add(keyOf(pair.start[0], pair.start[1]));
      occupied.add(keyOf(pair.end[0], pair.end[1]));
    }
    for (let c = 0; c < paths.length; c++) {
      const p = paths[c];
      for (const [pr, pc] of p) occupied.add(keyOf(pr, pc));
      if (!p || p.length === 0) {
        const pair = puzzle.pairs[c];
        exits.add(keyOf(pair.start[0], pair.start[1]));
        exits.add(keyOf(pair.end[0], pair.end[1]));
      } else {
        const head = p[p.length - 1];
        // If pair isn't connected yet, its head & opposite endpoint are valid exits
        const pair = puzzle.pairs[c];
        const first = p[0], last = head;
        const connected = (first[0] === pair.start[0] && first[1] === pair.start[1] && last[0] === pair.end[0] && last[1] === pair.end[1]) ||
          (first[0] === pair.end[0] && first[1] === pair.end[1] && last[0] === pair.start[0] && last[1] === pair.start[1]);
        if (!connected) {
          exits.add(keyOf(head[0], head[1]));
          const startedAtStart = first[0] === pair.start[0] && first[1] === pair.start[1];
          const target = startedAtStart ? pair.end : pair.start;
          exits.add(keyOf(target[0], target[1]));
        }
      }
    }

    const isolated = new Set();
    const visited = new Set();

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const k = keyOf(r, c);
        if (blocked.has(k) || occupied.has(k) || visited.has(k)) continue;
        // Flood-fill empty pocket
        const queue = [[r, c]];
        const pocket = [];
        visited.add(k);
        let touchesExit = false;

        while (queue.length) {
          const [cr, cc] = queue.pop();
          pocket.push([cr, cc]);
          for (const [dr, dc] of DIRS) {
            const nr = cr + dr, nc = cc + dc;
            if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
            const nk = keyOf(nr, nc);
            if (exits.has(nk)) touchesExit = true;
            if (!blocked.has(nk) && !occupied.has(nk) && !visited.has(nk)) {
              visited.add(nk);
              queue.push([nr, nc]);
            }
          }
        }

        // Flag empty pockets unreachable by ANY unconnected endpoint/head
        if (!touchesExit && pocket.length > 0 && occupied.size > puzzle.pairs.length * 2) {
          for (const [pr, pc] of pocket) isolated.add(keyOf(pr, pc));
        }
      }
    }
    return isolated;
  }

  // ---------- Save Schema v3 (auto-migrates v2!) ----------
  const STORAGE_KEY_V3 = 'lumalink_save_v3';
  const STORAGE_KEY_V2 = 'lumalink_save_v2';

  function defaultSave(todayKey) {
    return {
      version: 3,
      stars: 0,
      streak: 0,
      streakFreezes: 1,
      hints: 3,
      muted: false,
      haptics: true,
      colorblind: false,
      pipeCut: true,
      mathMode: true,
      showAds: true,
      lastDailyDate: '',
      currentStage: 1,
      highestStage: 1,
      activeBoard: null,
      theme: 'ceramic',
      unlockedThemes: ['ceramic'],
      pipeStyle: 'glass',
      unlockedPipes: ['glass'],
      soundPack: 'kalimba',
      unlockedSounds: ['kalimba'],
      completed: {},
      crowns: {},
      bests: {},
      chestsClaimed: 0,
      timeAttackBest: 0,
      dailyQuests: { date: todayKey || '', metrics: {}, claimed: [] },
      winsSinceAd: 0
    };
  }

  function sanitizeSave(rawObj, themes, pipeStyles, soundPacks, todayKey) {
    const s = { ...defaultSave(todayKey), ...(rawObj || {}) };
    s.version = 3;
    s.stars = Math.max(0, Math.floor(Number(s.stars) || 0));
    s.streak = Math.max(0, Math.floor(Number(s.streak) || 0));
    s.streakFreezes = Math.max(0, Math.min(2, Number.isFinite(Number(s.streakFreezes)) ? Math.floor(Number(s.streakFreezes)) : 1));
    s.hints = Math.max(0, Math.floor(Number(s.hints) || 0));
    s.currentStage = Math.max(1, Math.floor(Number(s.currentStage) || 1));
    s.highestStage = Math.max(s.currentStage, Math.floor(Number(s.highestStage) || 1));
    s.chestsClaimed = Math.max(0, Math.floor(Number(s.chestsClaimed) || 0));
    s.timeAttackBest = Math.max(0, Math.floor(Number(s.timeAttackBest) || 0));
    s.winsSinceAd = Math.max(0, Math.floor(Number(s.winsSinceAd) || 0));

    if (!Array.isArray(s.unlockedThemes)) s.unlockedThemes = ['ceramic'];
    if (!s.unlockedThemes.includes('ceramic')) s.unlockedThemes.unshift('ceramic');
    if (!themes[s.theme]) s.theme = 'ceramic';

    if (!Array.isArray(s.unlockedPipes)) s.unlockedPipes = ['glass'];
    if (!s.unlockedPipes.includes('glass')) s.unlockedPipes.unshift('glass');
    if (!pipeStyles.some(p => p.id === s.pipeStyle)) s.pipeStyle = 'glass';

    if (!Array.isArray(s.unlockedSounds)) s.unlockedSounds = ['kalimba'];
    if (!s.unlockedSounds.includes('kalimba')) s.unlockedSounds.unshift('kalimba');
    if (!soundPacks.some(p => p.id === s.soundPack)) s.soundPack = 'kalimba';

    if (!s.completed || typeof s.completed !== 'object') s.completed = {};
    if (!s.crowns || typeof s.crowns !== 'object') s.crowns = {};
    if (!s.bests || typeof s.bests !== 'object') s.bests = {};
    if (s.activeBoard && (typeof s.activeBoard !== 'object' || !Array.isArray(s.activeBoard.paths))) s.activeBoard = null;
    if (!s.dailyQuests || s.dailyQuests.date !== todayKey) {
      s.dailyQuests = { date: todayKey, metrics: {}, claimed: [] };
    }
    if (!s.dailyQuests.metrics || typeof s.dailyQuests.metrics !== 'object') s.dailyQuests.metrics = {};
    if (!Array.isArray(s.dailyQuests.claimed)) s.dailyQuests.claimed = [];
    return s;
  }

  function loadSave(data, todayKey) {
    try {
      const v3 = localStorage.getItem(STORAGE_KEY_V3);
      if (v3) return sanitizeSave(JSON.parse(v3), data.THEMES, data.PIPE_STYLES, data.SOUND_PACKS, todayKey);
      const v2 = localStorage.getItem(STORAGE_KEY_V2);
      if (v2) return sanitizeSave(JSON.parse(v2), data.THEMES, data.PIPE_STYLES, data.SOUND_PACKS, todayKey);
    } catch (e) {}
    return defaultSave(todayKey);
  }

  function persistSave(save) {
    try { localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(save)); } catch (e) {}
  }

  // ---------- Streak Logic with Streak Freeze Shield ----------
  function applyDailyStreak(save, isoKey) {
    if (!save.lastDailyDate) {
      save.streak = 1;
      save.lastDailyDate = isoKey;
      return { status: 'started' };
    }
    const diff = isoDayDiff(save.lastDailyDate, isoKey);
    if (isNaN(diff) || diff <= 0) return { status: 'unchanged' };
    if (diff === 1) {
      save.streak += 1;
      save.lastDailyDate = isoKey;
      return { status: 'incremented' };
    }
    if (diff === 2 && save.streakFreezes > 0) {
      save.streakFreezes -= 1;
      save.streak += 1;
      save.lastDailyDate = isoKey;
      return { status: 'frozen' };
    }
    save.streak = 1;
    save.lastDailyDate = isoKey;
    return { status: 'reset' };
  }

  // ---------- Daily Quests (3 deterministic quests per day) ----------
  function getTodaysQuests(questPool, todayKey) {
    const seed = todayKey.split('-').reduce((acc, p) => acc * 31 + Number(p), 7);
    const rng = mulberry32(seed);
    const copy = questPool.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy.slice(0, 3);
  }

  window.LumaEngine = {
    mulberry32,
    keyOf,
    toIsoDate,
    dayOfYear,
    isoDayDiff,
    getTodayInfo,
    generatePurePuzzle,
    generateStructuralPuzzle,
    getStageSpec,
    buildStagePuzzle,
    findIsolatedCells,
    defaultSave,
    sanitizeSave,
    loadSave,
    persistSave,
    applyDailyStreak,
    getTodaysQuests
  };
})();
