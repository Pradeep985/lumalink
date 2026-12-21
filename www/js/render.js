// LumaLink 2.0 Tactile 3D Renderer — 4 Pipe Materials, Ripples, Magnetic Snap, Dead-End Pulse, Energy-Pulse Win
(() => {
  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function shadeColor(hex, percent) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const amt = Math.round(2.55 * percent);
    const R = Math.min(255, Math.max(0, (num >> 16) + amt));
    const G = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + amt));
    const B = Math.min(255, Math.max(0, (num & 0x0000FF) + amt));
    return `rgb(${R},${G},${B})`;
  }

  function getCellCenter(r, c, cellSize) {
    return { x: c * cellSize + cellSize / 2, y: r * cellSize + cellSize / 2 };
  }

  function drawPipePath(ctx, styleId, hex, pts, ox, oy, cellSize, pipeW, depth, connected) {
    if (!pts || pts.length < 2) return;
    const trace = (dy = 0) => {
      ctx.beginPath();
      pts.forEach(([r, c], i) => {
        const pt = getCellCenter(r, c, cellSize);
        const px = ox + pt.x, py = oy + pt.y + dy;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };

    if (styleId === 'beads') {
      // Tactile glossy bead links along the path
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = pipeW * 0.45;
      trace(depth * 0.5);
      ctx.strokeStyle = shadeColor(hex, -20);
      ctx.lineWidth = pipeW * 0.34;
      trace(0);
      for (let i = 0; i < pts.length; i++) {
        const pt = getCellCenter(pts[i][0], pts[i][1], cellSize);
        const px = ox + pt.x, py = oy + pt.y;
        ctx.fillStyle = shadeColor(hex, -18);
        ctx.beginPath(); ctx.arc(px, py + 1.5, pipeW * 0.44, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = hex;
        ctx.beginPath(); ctx.arc(px, py, pipeW * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(px - pipeW * 0.14, py - pipeW * 0.14, pipeW * 0.13, 0, Math.PI * 2); ctx.fill();
        if (i < pts.length - 1) {
          const nxt = getCellCenter(pts[i + 1][0], pts[i + 1][1], cellSize);
          const mx = ox + (pt.x + nxt.x) / 2, my = oy + (pt.y + nxt.y) / 2;
          ctx.fillStyle = shadeColor(hex, 8);
          ctx.beginPath(); ctx.arc(mx, my, pipeW * 0.34, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
      return;
    }

    if (styleId === 'neon') {
      ctx.save();
      ctx.strokeStyle = hex;
      ctx.globalAlpha = connected ? 0.38 : 0.24;
      ctx.lineWidth = pipeW * 1.65;
      trace(0);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = hex;
      ctx.lineWidth = pipeW * 0.88;
      trace(0);
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = Math.max(1.8, pipeW * 0.28);
      trace(0);
      ctx.restore();
      return;
    }

    if (styleId === 'ribbon') {
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = pipeW * 1.06;
      trace(depth * 0.55);
      ctx.strokeStyle = shadeColor(hex, -14);
      ctx.lineWidth = pipeW * 0.96;
      trace(0);
      ctx.strokeStyle = hex;
      ctx.lineWidth = pipeW * 0.78;
      trace(0);
      ctx.strokeStyle = 'rgba(255,255,255,0.58)';
      ctx.lineWidth = Math.max(1.2, pipeW * 0.14);
      ctx.setLineDash([Math.max(3, pipeW * 0.35), Math.max(3, pipeW * 0.35)]);
      trace(0);
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // Default: Liquid Glass 3D conduit
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.20)';
    ctx.lineWidth = pipeW * 1.04;
    trace(depth * 0.72);
    ctx.restore();
    if (connected) {
      ctx.save();
      ctx.strokeStyle = hex;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = pipeW * 1.45;
      trace(0);
      ctx.restore();
    }
    ctx.strokeStyle = shadeColor(hex, -22);
    ctx.lineWidth = pipeW;
    trace(1.5);
    ctx.strokeStyle = hex;
    ctx.lineWidth = pipeW * 0.9;
    trace(0);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.46)';
    ctx.lineWidth = pipeW * 0.22;
    trace(-pipeW * 0.17);
    ctx.restore();
  }

  window.LumaRender = {
    getBoardMetrics(w, h, n) {
      const pad = n >= 8 ? 4 : 6;
      const gap = n >= 9 ? 2 : (n >= 8 ? 3 : Math.max(4, Math.floor(28 / n)));
      const usable = Math.min(w, h) - pad * 2;
      const cellSize = usable / n;
      const ox = (w - usable) / 2;
      const oy = (h - usable) / 2;
      return { pad, gap, usable, cellSize, ox, oy };
    },

    drawBoard(ctx, state) {
      const {
        w, h, puzzle, paths, theme, save, symbols,
        draggingColor, hoverCell, pointerPos,
        hintPreview, isolatedCells, ripples, bumpFlash,
        particles, winPulseProgress, floatingTexts,
        isWall, isBridge, isPairConnected, isMathActive, cellOwner
      } = state;
      if (!puzzle || w <= 0 || h <= 0) return;

      const n = puzzle.size;
      const { gap, cellSize, ox, oy } = this.getBoardMetrics(w, h, n);
      const pulsePhase = (Math.sin(performance.now() * 0.007) + 1) * 0.5;
      const depth = Math.max(2.5, Math.round(cellSize * 0.06));
      const now = performance.now();

      // Tray background
      ctx.save();
      ctx.fillStyle = theme.canvasBg;
      drawRoundedRect(ctx, 0, 0, w, h, 15);
      ctx.fill();
      ctx.clip();
      if (theme.pattern === 'bokeh') {
        ctx.fillStyle = 'rgba(56,189,248,0.06)';
        ctx.beginPath(); ctx.arc(w * 0.2, h * 0.15, w * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(192,132,252,0.06)';
        ctx.beginPath(); ctx.arc(w * 0.85, h * 0.82, w * 0.32, 0, Math.PI * 2); ctx.fill();
      } else if (theme.pattern === 'linen') {
        ctx.strokeStyle = 'rgba(54,36,23,0.035)';
        ctx.lineWidth = 1;
        for (let i = 0; i < w; i += 10) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
        }
      } else if (theme.pattern === 'glass') {
        const sheen = ctx.createLinearGradient(0, 0, w, h);
        sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
        sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
        sheen.addColorStop(1, 'rgba(255,255,255,0.14)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      // Occupied check for empty shimmer
      let allLinked = true;
      for (let i = 0; i < puzzle.pairs.length; i++) if (!isPairConnected(i)) { allLinked = false; break; }
      const occ = new Set();
      for (const pair of puzzle.pairs) {
        occ.add(`${pair.start[0]},${pair.start[1]}`);
        occ.add(`${pair.end[0]},${pair.end[1]}`);
      }
      for (const p of paths) for (const [pr, pc] of p) occ.add(`${pr},${pc}`);
      const playable = n * n - (puzzle.walls ? puzzle.walls.length : 0);
      const showEmptyShimmer = allLinked && !state.won && occ.size < playable;

      // 3D Extruded Tiles
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const x = ox + c * cellSize + gap / 2;
          const y = oy + r * cellSize + gap / 2;
          const s = cellSize - gap;
          const rad = Math.min(11, s * 0.24);
          const pressed = hoverCell && hoverCell.r === r && hoverCell.c === c && draggingColor !== -1;
          const pressOff = pressed ? depth * 0.55 : 0;
          const cellKey = `${r},${c}`;

          if (isWall(r, c)) {
            const wallH = depth * 1.35;
            ctx.fillStyle = shadeColor(theme.cellShadow, -38);
            drawRoundedRect(ctx, x, y + wallH * 0.45, s, s - wallH * 0.2, rad);
            ctx.fill();
            ctx.fillStyle = shadeColor(theme.cellTop, -24);
            drawRoundedRect(ctx, x, y - wallH * 0.3, s, s - wallH * 0.15, rad);
            ctx.fill();

            // Red flash on wall bump!
            if (bumpFlash && bumpFlash.r === r && bumpFlash.c === c && now < bumpFlash.until) {
              ctx.save();
              ctx.fillStyle = `rgba(180,61,44,${0.55 * ((bumpFlash.until - now) / 260)})`;
              drawRoundedRect(ctx, x, y - wallH * 0.3, s, s - wallH * 0.15, rad);
              ctx.fill();
              ctx.restore();
            }

            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 1.1;
            drawRoundedRect(ctx, x + 1, y - wallH * 0.3 + 1, s - 2, s - wallH * 0.15 - 2, rad);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(0,0,0,0.22)';
            ctx.lineWidth = Math.max(1.4, s * 0.05);
            const padX = s * 0.3;
            ctx.beginPath();
            ctx.moveTo(x + padX, y - wallH * 0.3 + padX);
            ctx.lineTo(x + s - padX, y - wallH * 0.3 + s - padX - wallH * 0.15);
            ctx.moveTo(x + s - padX, y - wallH * 0.3 + padX);
            ctx.lineTo(x + padX, y - wallH * 0.3 + s - padX - wallH * 0.15);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.fillStyle = theme.cellShadow;
            drawRoundedRect(ctx, x, y + depth, s, s - depth * 0.2, rad);
            ctx.fill();
            ctx.fillStyle = theme.cellTop;
            drawRoundedRect(ctx, x, y + pressOff, s, s - depth * 0.3, rad);
            ctx.fill();

            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 1;
            drawRoundedRect(ctx, x + 0.5, y + pressOff + 0.5, s - 1, s - depth * 0.3 - 1, rad);
            ctx.stroke();
            ctx.restore();

            if (isBridge(r, c)) {
              const cx = x + s / 2;
              const cy = y + pressOff + (s - depth * 0.3) / 2;
              const bw = s * 0.34;
              ctx.save();
              ctx.strokeStyle = 'rgba(0,0,0,0.22)';
              ctx.lineWidth = 1.6;
              ctx.strokeRect(x + 3, cy - bw / 2, s - 6, bw);
              ctx.strokeRect(cx - bw / 2, y + 3, bw, s - depth * 0.3 - 6);
              ctx.fillStyle = theme.vars['--accent'] || '#C95332';
              ctx.globalAlpha = 0.2;
              drawRoundedRect(ctx, x + 2, y + pressOff + 2, s - 4, s - depth * 0.3 - 4, rad * 0.8);
              ctx.fill();
              ctx.restore();
            } else {
              ctx.fillStyle = theme.cellDot;
              ctx.beginPath();
              ctx.arc(x + s / 2, y + pressOff + (s - depth * 0.3) / 2, Math.max(1.5, s * 0.05), 0, Math.PI * 2);
              ctx.fill();
            }

            // Live isolated dead-end amber pulse!
            if ((showEmptyShimmer && !occ.has(cellKey)) || (isolatedCells && isolatedCells.has(cellKey))) {
              ctx.save();
              ctx.strokeStyle = `rgba(228, 140, 46, ${0.42 + pulsePhase * 0.5})`;
              ctx.lineWidth = Math.max(1.8, cellSize * 0.05);
              drawRoundedRect(ctx, x + 1.5, y + pressOff + 1.5, s - 3, s - depth * 0.3 - 3, rad);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      // Tile Entry Ripples
      if (ripples && ripples.length) {
        for (const rp of ripples) {
          const pt = getCellCenter(rp.r, rp.c, cellSize);
          ctx.save();
          ctx.strokeStyle = rp.color;
          ctx.globalAlpha = Math.max(0, rp.life * 0.65);
          ctx.lineWidth = Math.max(1.8, cellSize * 0.05);
          ctx.beginPath();
          ctx.arc(ox + pt.x, oy + pt.y, cellSize * (0.18 + (1 - rp.life) * 0.42), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Stage-1 Hint Preview (dashed glowing starting corridor)
      if (hintPreview && hintPreview.pts && hintPreview.pts.length >= 2) {
        const hex = theme.pipes[hintPreview.color % theme.pipes.length];
        ctx.save();
        ctx.strokeStyle = hex;
        ctx.globalAlpha = 0.45 + pulsePhase * 0.35;
        ctx.lineWidth = cellSize * 0.24;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([cellSize * 0.22, cellSize * 0.16]);
        ctx.beginPath();
        hintPreview.pts.forEach(([r, c], i) => {
          const pt = getCellCenter(r, c, cellSize);
          if (i === 0) ctx.moveTo(ox + pt.x, oy + pt.y);
          else ctx.lineTo(ox + pt.x, oy + pt.y);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Conduit Pipes (with 4 materials & true bridge overpass/underpass)
      const pipeW = cellSize * (n >= 8 ? 0.32 : 0.35);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const bridgeOverpasses = [];

      for (let color = 0; color < paths.length; color++) {
        const p = paths[color];
        if (!p || p.length < 2) continue;
        const connected = isPairConnected(color);
        const hex = theme.pipes[color % theme.pipes.length];
        drawPipePath(ctx, save.pipeStyle, hex, p, ox, oy, cellSize, pipeW, depth, connected);
        if (puzzle.bridges && puzzle.bridges.length) {
          for (let i = 1; i < p.length - 1; i++) {
            const [r, c] = p[i];
            if (isBridge(r, c) && p[i - 1][1] === c && p[i + 1][1] === c) {
              bridgeOverpasses.push({ color, prev: p[i - 1], cur: p[i], next: p[i + 1], connected });
            }
          }
        }
      }

      // Raised bridge deck + vertical overpass pipe clearly above horizontal under-pipe
      for (const ov of bridgeOverpasses) {
        const pt = getCellCenter(ov.cur[0], ov.cur[1], cellSize);
        const px = ox + pt.x, py = oy + pt.y;
        const deckW = pipeW * 1.48;
        const deckH = cellSize * 0.64;
        ctx.save();
        ctx.fillStyle = theme.cellTop;
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1.5;
        drawRoundedRect(ctx, px - deckW / 2, py - deckH / 2, deckW, deckH, Math.min(8, deckW * 0.25));
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.save();
        drawRoundedRect(ctx, px - cellSize * 0.5, py - cellSize * 0.5, cellSize, cellSize, 2);
        ctx.clip();
        drawPipePath(ctx, save.pipeStyle, theme.pipes[ov.color % theme.pipes.length], [ov.prev, ov.cur, ov.next], ox, oy, cellSize, pipeW, depth, ov.connected);
        ctx.restore();
      }

      // Bridge dashed ring + straight-ahead drag arrow
      if (puzzle.bridges && puzzle.bridges.length) {
        for (const [br, bc] of puzzle.bridges) {
          const pt = getCellCenter(br, bc, cellSize);
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.58)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(ox + pt.x, oy + pt.y, cellSize * 0.43, 0, Math.PI * 2);
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.restore();
        }
        if (draggingColor !== -1 && paths[draggingColor] && paths[draggingColor].length >= 2) {
          const dp = paths[draggingColor];
          const dLast = dp[dp.length - 1], dPrev = dp[dp.length - 2];
          if (isBridge(dLast[0], dLast[1])) {
            const nr = dLast[0] + (dLast[0] - dPrev[0]), nc = dLast[1] + (dLast[1] - dPrev[1]);
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && !isWall(nr, nc)) {
              const npt = getCellCenter(nr, nc, cellSize);
              ctx.save();
              ctx.strokeStyle = `rgba(255,255,255,${0.55 + pulsePhase * 0.4})`;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.arc(ox + npt.x, oy + npt.y, cellSize * 0.22, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      // Magnetic snap preview arc when dragging adjacent to matching twin
      if (draggingColor !== -1 && paths[draggingColor] && paths[draggingColor].length >= 1) {
        const pair = puzzle.pairs[draggingColor];
        const dp = paths[draggingColor];
        const head = dp[dp.length - 1];
        const startedAtStart = dp[0][0] === pair.start[0] && dp[0][1] === pair.start[1];
        const target = startedAtStart ? pair.end : pair.start;
        if (Math.abs(head[0] - target[0]) + Math.abs(head[1] - target[1]) === 1 && !isPairConnected(draggingColor)) {
          const a = getCellCenter(head[0], head[1], cellSize);
          const b = getCellCenter(target[0], target[1], cellSize);
          ctx.save();
          ctx.strokeStyle = theme.pipes[draggingColor % theme.pipes.length];
          ctx.globalAlpha = 0.35 + pulsePhase * 0.35;
          ctx.lineWidth = pipeW * 0.52;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(ox + a.x, oy + a.y);
          ctx.lineTo(ox + b.x, oy + b.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Step-Order Number Gates drawn ABOVE pipes
      if (isMathActive() && puzzle.stepGates && puzzle.stepGates.length) {
        for (const sg of puzzle.stepGates) {
          const pt = getCellCenter(sg.r, sg.c, cellSize);
          const px = ox + pt.x, py = oy + pt.y;
          const pArr = paths[sg.color] || [];
          const matchIdx = pArr.findIndex(([pr, pc]) => pr === sg.r && pc === sg.c);
          const revIdx = matchIdx !== -1 ? pArr.length - 1 - matchIdx : -1;
          const satisfied = matchIdx !== -1 && (matchIdx + 1 === sg.step || revIdx + 1 === sg.step);
          const coveredWrong = matchIdx !== -1 && !satisfied;
          const badgeR = Math.max(8, cellSize * 0.21);
          ctx.save();
          ctx.fillStyle = satisfied ? '#247855' : (coveredWrong ? '#B43D2C' : theme.pipes[sg.color % theme.pipes.length]);
          ctx.beginPath(); ctx.arc(px, py, badgeR, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.8; ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `900 ${Math.round(badgeR * 1.15)}px sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(sg.step), px, py + 0.5);
          ctx.restore();
        }
      }

      // Waypoint Bonus Stars drawn ABOVE pipes
      if (puzzle.waypoints && puzzle.waypoints.length) {
        for (const wp of puzzle.waypoints) {
          const pt = getCellCenter(wp.r, wp.c, cellSize);
          const covered = cellOwner(wp.r, wp.c) !== -1;
          ctx.save();
          ctx.font = `800 ${Math.round(cellSize * (covered ? 0.25 : 0.33))}px sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = covered ? 'rgba(255,255,255,0.95)' : 'rgba(223,155,32,0.92)';
          ctx.fillText('✦', ox + pt.x, oy + pt.y);
          ctx.restore();
        }
      }

      // Sequential Energy-Pulse Orb celebration racing along solved pipes!
      if (winPulseProgress >= 0 && winPulseProgress <= 1.2) {
        for (let c = 0; c < paths.length; c++) {
          const p = paths[c];
          if (!p || p.length < 2) continue;
          const local = (winPulseProgress * (paths.length * 0.35 + 1) - c * 0.12);
          if (local < 0 || local > 1) continue;
          const fIdx = local * (p.length - 1);
          const i0 = Math.floor(fIdx);
          const i1 = Math.min(p.length - 1, i0 + 1);
          const t = fIdx - i0;
          const a = getCellCenter(p[i0][0], p[i0][1], cellSize);
          const b = getCellCenter(p[i1][0], p[i1][1], cellSize);
          const px = ox + a.x + (b.x - a.x) * t;
          const py = oy + a.y + (b.y - a.y) * t;
          ctx.save();
          const g = ctx.createRadialGradient(px, py, 1, px, py, pipeW * 0.9);
          g.addColorStop(0, 'rgba(255,255,255,0.98)');
          g.addColorStop(0.5, theme.pipes[c % theme.pipes.length]);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(px, py, pipeW * 0.9, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      // 3D Spherical Jewel Nodes
      const nodeR = cellSize * (n >= 8 ? 0.3 : 0.32);
      for (const pair of puzzle.pairs) {
        const hex = theme.pipes[pair.color % theme.pipes.length];
        const connected = isPairConnected(pair.color);
        for (const [r, c] of [pair.start, pair.end]) {
          const pt = getCellCenter(r, c, cellSize);
          const px = ox + pt.x, py = oy + pt.y;

          ctx.save();
          ctx.fillStyle = 'rgba(0,0,0,0.24)';
          ctx.beginPath(); ctx.ellipse(px, py + nodeR * 0.36, nodeR * 0.98, nodeR * 0.78, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();

          if (draggingColor === pair.color && !connected) {
            const dp = paths[draggingColor];
            const isStart = dp && dp.length > 0 && dp[0][0] === r && dp[0][1] === c;
            if (!isStart) {
              ctx.save();
              ctx.strokeStyle = hex;
              ctx.globalAlpha = 0.38 + pulsePhase * 0.48;
              ctx.lineWidth = Math.max(2.2, cellSize * 0.055);
              ctx.beginPath(); ctx.arc(px, py, nodeR * (1.2 + pulsePhase * 0.24), 0, Math.PI * 2); ctx.stroke();
              ctx.restore();
            }
          }

          if (connected) {
            ctx.save();
            ctx.fillStyle = hex;
            ctx.globalAlpha = 0.28;
            ctx.beginPath(); ctx.arc(px, py, nodeR * 1.35, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }

          const grad = ctx.createRadialGradient(px - nodeR * 0.3, py - nodeR * 0.32, nodeR * 0.1, px, py, nodeR);
          grad.addColorStop(0, shadeColor(hex, 42));
          grad.addColorStop(0.55, hex);
          grad.addColorStop(1, shadeColor(hex, -30));
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(px, py, nodeR, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = Math.max(1.1, cellSize * 0.024);
          ctx.beginPath(); ctx.arc(px, py, nodeR - 0.7, 0, Math.PI * 2); ctx.stroke();

          const showLen = isMathActive() && typeof pair.targetLen === 'number';
          const curLen = (paths[pair.color] || []).length;
          const exactHit = connected && curLen === pair.targetLen;
          if (showLen && save.colorblind) {
            ctx.fillStyle = 'rgba(255,255,255,0.96)';
            ctx.font = `800 ${Math.round(nodeR * 0.86)}px sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(symbols[pair.color % symbols.length], px, py + 0.5);
            const br = Math.max(6, nodeR * 0.46);
            ctx.save();
            ctx.fillStyle = exactHit ? '#247855' : '#1E1A16';
            ctx.beginPath(); ctx.arc(px + nodeR * 0.72, py - nodeR * 0.72, br, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.3; ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `900 ${Math.round(br * 1.15)}px sans-serif`;
            ctx.fillText(exactHit ? '✓' : String(pair.targetLen), px + nodeR * 0.72, py - nodeR * 0.72 + 0.5);
            ctx.restore();
          } else if (showLen) {
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `900 ${Math.round(nodeR * 0.94)}px sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(exactHit ? '✓' : String(pair.targetLen), px, py + 0.5);
          } else if (save.colorblind) {
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.font = `800 ${Math.round(nodeR * 0.92)}px sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(symbols[pair.color % symbols.length], px, py + 0.5);
          } else {
            ctx.fillStyle = 'rgba(255,255,255,0.88)';
            ctx.beginPath(); ctx.ellipse(px - nodeR * 0.28, py - nodeR * 0.3, nodeR * 0.24, nodeR * 0.14, -0.6, 0, Math.PI * 2); ctx.fill();
          }

          if (connected) {
            const wrongLen = showLen && !exactHit;
            ctx.strokeStyle = wrongLen ? '#B43D2C' : 'rgba(255,255,255,0.92)';
            ctx.lineWidth = Math.max(wrongLen ? 2.4 : 1.7, cellSize * 0.038);
            ctx.beginPath(); ctx.arc(px, py, nodeR * 0.68, 0, Math.PI * 2); ctx.stroke();
          }
        }
      }

      // Soft drag fingertip halo
      if (pointerPos && draggingColor !== -1) {
        ctx.save();
        ctx.fillStyle = theme.pipes[draggingColor % theme.pipes.length];
        ctx.globalAlpha = 0.16;
        ctx.beginPath(); ctx.arc(pointerPos.x, pointerPos.y, cellSize * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Particles
      for (const pt of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Floating celebration badges on canvas
      if (floatingTexts && floatingTexts.length) {
        for (const ft of floatingTexts) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, ft.life);
          ctx.font = `900 ${ft.size || 20}px sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4;
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.strokeText(ft.text, ft.x, ft.y);
          ctx.fillStyle = ft.color || '#FFFDF8';
          ctx.fillText(ft.text, ft.x, ft.y);
          ctx.restore();
        }
      }
    }
  };
})();
