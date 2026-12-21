// LumaLink 2.0 App Controller — Campaign Map, 40 Twists, Juice FX, Quests, Chests, Streak Freeze & Time Attack
(() => {
  const DATA = window.LUMA_DATA;
  const ENGINE = window.LumaEngine;
  const AUDIO = window.LumaAudio;
  const RENDER = window.LumaRender;

  const TODAY = ENGINE.getTodayInfo();
  let save = ENGINE.loadSave(DATA, TODAY.key);

  // Runtime state
  let currentTab = 'home';
  let navStack = ['home'];
  let twistFilter = 'ALL';
  let currentPuzzleMeta = { key: 'stage-1', label: 'Stage 1 · 5×5', stageNum: 1, chapter: 1, isBoss: false, isDaily: false, archiveIndex: -1, twistIndex: -1 };
  let puzzle = null;
  let paths = [];
  let history = [];
  let redoStack = [];
  let draggingColor = -1;
  let activePointerId = null;
  let lastTapInfo = { color: -1, time: 0 };
  let lastBridgePickIdx = -1;
  let hoverCell = null;
  let pointerPos = null;
  let moves = 0;
  let undosUsed = 0;
  let hintsUsed = 0;
  let hintPreview = null; // { color, pts } for 2-step staged hint
  let isolatedCells = new Set();
  let ripples = [];
  let bumpFlash = null;
  let particles = [];
  let floatingTexts = [];
  let winPulseProgress = -1;
  let elapsedSec = 0;
  let timerHandle = null;
  let winModalTimeoutId = null;
  let paused = false;
  let won = false;
  let adPlaying = false;
  let pendingAd = { kind: 'hints', amount: 1 };
  let animFrameId = null;
  let lastPulseTime = 0;

  // Time Attack Blitz state
  let blitzActive = false;
  let blitzTimeLeft = 60;
  let blitzSolved = 0;
  let blitzCombo = 1;
  let blitzStarsEarned = 0;

  // Event log
  const eventLog = [];
  function logEvent(name, detail = '') {
    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    eventLog.unshift({ ts, name, detail });
    if (eventLog.length > 50) eventLog.pop();
  }

  // DOM refs
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const boardCard = document.getElementById('boardCard');
  const backBtn = document.getElementById('backBtn');
  const brandMark = document.getElementById('brandMark');
  const headerTitle = document.getElementById('headerTitle');
  const headerSubtitle = document.getElementById('headerSubtitle');
  const starCount = document.getElementById('starCount');
  const streakCount = document.getElementById('streakCount');
  const freezeMini = document.getElementById('freezeMini');
  const hudLinks = document.getElementById('hudLinks');
  const hudFill = document.getElementById('hudFill');
  const hudMoves = document.getElementById('hudMoves');
  const hudTime = document.getElementById('hudTime');
  const hudTimeLabel = document.getElementById('hudTimeLabel');
  const hudTimeCard = document.getElementById('hudTimeCard');
  const fillBar = document.getElementById('fillBar');
  const hintCount = document.getElementById('hintCount');
  const microTip = document.getElementById('microTip');
  const undoBtn = document.getElementById('undoBtn');
  const redoBtn = document.getElementById('redoBtn');
  const adBannerSlot = document.getElementById('adBannerSlot');
  const blitzBanner = document.getElementById('blitzBanner');
  const blitzScore = document.getElementById('blitzScore');
  const toastEl = document.getElementById('toast');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function getTheme() { return DATA.THEMES[save.theme] || DATA.THEMES.ceramic; }
  function clonePaths(src) { return src.map(p => p.map(pt => [pt[0], pt[1]])); }

  function applyTheme(themeId) {
    const t = DATA.THEMES[themeId] || DATA.THEMES.ceramic;
    for (const [k, v] of Object.entries(t.vars)) document.documentElement.style.setProperty(k, v);
    const metaTheme = document.getElementById('themeColorMeta');
    if (metaTheme && t.vars['--bg']) metaTheme.setAttribute('content', t.vars['--bg']);
    save.theme = t.id;
    ENGINE.persistSave(save);
    renderShop();
    draw();
  }

  // ---------- Grid Rules ----------
  function isWall(r, c) { return !!(puzzle && puzzle.walls && puzzle.walls.some(([wr, wc]) => wr === r && wc === c)); }
  function isBridge(r, c) { return !!(puzzle && puzzle.bridges && puzzle.bridges.some(([br, bc]) => br === r && bc === c)); }
  function isMathActive() {
    if (!puzzle || !save.mathMode) return false;
    return !!(puzzle.mathEnforced || (puzzle.stepGates && puzzle.stepGates.length > 0));
  }
  function playableCellCount() { return puzzle.size * puzzle.size - (puzzle.walls ? puzzle.walls.length : 0); }

  function isEndpoint(r, c) {
    for (const pair of puzzle.pairs) {
      if ((pair.start[0] === r && pair.start[1] === c) || (pair.end[0] === r && pair.end[1] === c)) return pair.color;
    }
    return -1;
  }

  function cellOwners(r, c, ignoreColor = -1) {
    const out = [];
    for (let color = 0; color < paths.length; color++) {
      if (color === ignoreColor) continue;
      if (paths[color].some(([pr, pc]) => pr === r && pc === c)) out.push(color);
    }
    return out;
  }
  function cellOwner(r, c, ignoreColor = -1) { const o = cellOwners(r, c, ignoreColor); return o.length ? o[0] : -1; }

  function bridgeOrientationAt(color, r, c) {
    const p = paths[color];
    if (!p) return null;
    const idx = p.findIndex(([pr, pc]) => pr === r && pc === c);
    if (idx === -1) return null;
    if (idx > 0) return p[idx - 1][0] === r ? 'H' : 'V';
    if (idx + 1 < p.length) return p[idx + 1][0] === r ? 'H' : 'V';
    return null;
  }

  function isPairConnected(color) {
    const p = paths[color];
    if (!p || p.length < 2) return false;
    const pair = puzzle.pairs[color];
    const f = p[0], l = p[p.length - 1];
    return (
      (f[0] === pair.start[0] && f[1] === pair.start[1] && l[0] === pair.end[0] && l[1] === pair.end[1]) ||
      (f[0] === pair.end[0] && f[1] === pair.end[1] && l[0] === pair.start[0] && l[1] === pair.start[1])
    );
  }

  function countFilledCells() {
    const set = new Set();
    for (const pair of puzzle.pairs) {
      set.add(`${pair.start[0]},${pair.start[1]}`);
      set.add(`${pair.end[0]},${pair.end[1]}`);
    }
    for (const p of paths) for (const [r, c] of p) set.add(`${r},${c}`);
    return set.size;
  }

  function checkMathConstraints() {
    if (!isMathActive()) return { ok: true, lenMismatch: [], gateMismatch: [] };
    const lenMismatch = [];
    if (puzzle.mathEnforced) {
      for (const pair of puzzle.pairs) {
        if (typeof pair.targetLen === 'number' && (paths[pair.color] || []).length !== pair.targetLen) {
          lenMismatch.push(pair.color);
        }
      }
    }
    const gateMismatch = [];
    if (puzzle.stepGates && puzzle.stepGates.length) {
      for (const sg of puzzle.stepGates) {
        const pArr = paths[sg.color] || [];
        const idx = pArr.findIndex(([pr, pc]) => pr === sg.r && pc === sg.c);
        const rev = idx !== -1 ? pArr.length - 1 - idx : -1;
        if (!(idx !== -1 && (idx + 1 === sg.step || rev + 1 === sg.step))) gateMismatch.push(sg);
      }
    }
    return { ok: lenMismatch.length === 0 && gateMismatch.length === 0, lenMismatch, gateMismatch };
  }

  // ---------- History (Undo + Redo, monotonic hintsUsed) ----------
  function pushHistory() {
    history.push({ paths: clonePaths(paths), moves });
    if (history.length > 40) history.shift();
    redoStack = [];
  }

  function recalcIsolated() {
    isolatedCells = puzzle && !won ? ENGINE.findIsolatedCells(puzzle, paths) : new Set();
    if (isolatedCells.size > 0) startAnimLoop();
  }

  // ---------- FX Helpers ----------
  function addRipple(r, c, colorHex) {
    ripples.push({ r, c, color: colorHex, life: 1 });
    startAnimLoop();
  }

  function triggerBump(r, c) {
    bumpFlash = { r, c, until: performance.now() + 260 };
    AUDIO.bump(save);
    boardCard.classList.remove('bump-shake');
    void boardCard.offsetWidth;
    boardCard.classList.add('bump-shake');
    startAnimLoop();
  }

  function spawnBurst(cx = null, cy = null, color = null, countOverride = null) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const t = getTheme();
    const ox = cx !== null ? cx : w / 2;
    const oy = cy !== null ? cy : h / 2;
    const count = countOverride || (cx !== null ? 14 : 46);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = (cx !== null ? 1.5 : 2.6) + Math.random() * 3.8;
      particles.push({ x: ox, y: oy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1, size: 3 + Math.random() * 3.2, color: color || t.pipes[i % t.pipes.length] });
    }
    startAnimLoop();
  }

  function spawnFloatingText(text, color = '#FFFDF8', size = 20, offsetY = 0) {
    floatingTexts.push({
      text, color, size,
      x: canvas.clientWidth / 2,
      y: canvas.clientHeight / 2 + offsetY,
      vy: -0.95,
      life: 1.15
    });
    startAnimLoop();
  }

  function needsAnimFrame() {
    if (particles.length || ripples.length || floatingTexts.length) return true;
    if (bumpFlash && performance.now() < bumpFlash.until) return true;
    if (winPulseProgress >= 0 && winPulseProgress <= 1.2) return true;
    if (puzzle && !won && currentTab === 'play') {
      if (draggingColor !== -1 || hintPreview || isolatedCells.size > 0) return true;
      let all = true;
      for (let i = 0; i < puzzle.pairs.length; i++) if (!isPairConnected(i)) { all = false; break; }
      if (all && countFilledCells() < playableCellCount()) return true;
    }
    return false;
  }

  function startAnimLoop() {
    if (animFrameId) return;
    const step = (ts) => {
      const fast = particles.length > 0 || ripples.length > 0 || floatingTexts.length > 0 ||
        (winPulseProgress >= 0 && winPulseProgress <= 1.2) || draggingColor !== -1 ||
        (bumpFlash && performance.now() < bumpFlash.until);
      if (!fast && ts - lastPulseTime < 34) {
        animFrameId = requestAnimationFrame(step);
        return;
      }
      lastPulseTime = ts;
      particles = particles.filter(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.07; p.life -= 0.025; return p.life > 0.02; });
      ripples = ripples.filter(rp => { rp.life -= 0.06; return rp.life > 0.02; });
      floatingTexts = floatingTexts.filter(ft => { ft.y += ft.vy; ft.life -= 0.018; return ft.life > 0.02; });
      if (winPulseProgress >= 0) winPulseProgress += 0.024;
      draw();
      if (needsAnimFrame()) animFrameId = requestAnimationFrame(step);
      else { animFrameId = null; if (winPulseProgress > 1.2) winPulseProgress = -1; }
    };
    animFrameId = requestAnimationFrame(step);
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!puzzle) return;
    RENDER.drawBoard(ctx, {
      w: canvas.clientWidth, h: canvas.clientHeight,
      puzzle, paths, theme: getTheme(), save, symbols: DATA.SYMBOLS,
      draggingColor, hoverCell, pointerPos,
      hintPreview, isolatedCells, ripples, bumpFlash,
      particles, winPulseProgress, floatingTexts, won,
      isWall, isBridge, isPairConnected, isMathActive, cellOwner
    });
  }

  // ---------- UI Sync & Retention Widgets ----------
  function getChestsReady() {
    return Math.max(0, Math.floor(save.stars / 15) - save.chestsClaimed);
  }

  function renderChests() {
    const ready = getChestsReady();
    const card = document.getElementById('chestCard');
    const title = document.getElementById('chestTitle');
    const sub = document.getElementById('chestSub');
    const fill = document.getElementById('chestFill');
    const btn = document.getElementById('claimChestBtn');
    const prog = save.stars % 15;
    if (ready > 0) {
      card.classList.add('ready');
      title.textContent = ready > 1 ? `${ready} Chests Ready!` : 'Chest Ready!';
      sub.textContent = '+2 Hints & bonus';
      fill.style.width = '100%';
      btn.classList.remove('hidden');
    } else {
      card.classList.remove('ready');
      title.textContent = `Star Chest #${save.chestsClaimed + 1}`;
      sub.textContent = `${prog} / 15 ⭐`;
      fill.style.width = `${Math.round((prog / 15) * 100)}%`;
      btn.classList.add('hidden');
    }
  }

  function renderQuestContainer(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = '';
    const quests = ENGINE.getTodaysQuests(DATA.QUEST_POOL, TODAY.key);
    const metrics = save.dailyQuests.metrics || {};
    const claimed = save.dailyQuests.claimed || [];

    quests.forEach(q => {
      const cur = Math.min(q.target, Number(metrics[q.metric]) || 0);
      const isDone = cur >= q.target;
      const isClaimed = claimed.includes(q.id);
      const rewardLabel = q.rewardType === 'hints' ? `+${q.rewardAmt} Hint` : (q.rewardType === 'stars' ? `+${q.rewardAmt}⭐` : `+${q.rewardAmt} Shield`);

      const row = document.createElement('div');
      row.className = 'quest-row' + (isDone ? ' done' : '');
      row.innerHTML = `
        <div class="quest-info">
          <div class="quest-label">${q.label}</div>
          <div class="quest-reward">${cur}/${q.target} · Reward: ${rewardLabel}</div>
          <div class="progress-track" style="height:5px; margin-top:4px;"><div class="progress-fill" style="width:${Math.round((cur / q.target) * 100)}%;"></div></div>
        </div>
      `;
      const btn = document.createElement('button');
      if (isClaimed) {
        btn.className = 'chip-btn secondary'; btn.textContent = '✓'; btn.disabled = true;
      } else if (isDone) {
        btn.className = 'chip-btn gold'; btn.textContent = 'Claim';
        btn.addEventListener('click', () => {
          save.dailyQuests.claimed.push(q.id);
          if (q.rewardType === 'hints') save.hints += q.rewardAmt;
          else if (q.rewardType === 'stars') save.stars += q.rewardAmt;
          else if (q.rewardType === 'freeze') save.streakFreezes = Math.min(2, save.streakFreezes + q.rewardAmt);
          AUDIO.quest(save);
          logEvent('quest_claimed', q.id);
          ENGINE.persistSave(save);
          syncAllUI();
          showToast(`Quest reward: ${rewardLabel}!`);
        });
      } else {
        btn.className = 'chip-btn secondary'; btn.textContent = `${cur}/${q.target}`; btn.disabled = true;
      }
      row.appendChild(btn);
      el.appendChild(row);
    });
  }

  function getAchievements() {
    const solved = Object.keys(save.completed).length;
    const crownCount = Object.keys(save.crowns).length;
    const has7 = Object.keys(save.completed).some(k =>
      k === 'arc-6' || k === 'arc-7' || k === 'tw-7' || k === 'tw-8' ||
      (k.startsWith('stage-') && Number(k.slice(6)) >= 42)
    );
    const has9 = Object.keys(save.completed).some(k =>
      k === 'tw-39' || k === 'tw-40' || k === 'stage-90' || k === 'stage-100'
    );
    return [
      { icon: '✨', title: 'First Solve', unlocked: solved >= 1 },
      { icon: '🔥', title: 'Streak On', unlocked: save.streak >= 1 },
      { icon: '👑', title: 'Crown Hunter', unlocked: crownCount >= 3 },
      { icon: '⭐', title: 'Star Seeker', unlocked: save.stars >= 15 },
      { icon: '🎨', title: 'Stylist', unlocked: (save.unlockedThemes.length + save.unlockedPipes.length + save.unlockedSounds.length) >= 5 },
      { icon: '⚡', title: 'Blitz Runner', unlocked: save.timeAttackBest >= 3 },
      { icon: '🏛', title: '7×7 Master', unlocked: has7 },
      { icon: '🐉', title: '9×9 Legend', unlocked: has9 }
    ];
  }

  function renderAchievements() {
    const list = getAchievements();
    const u = list.filter(a => a.unlocked).length;
    document.getElementById('achSummary').textContent = `${u}/${list.length} unlocked`;
    const homeAch = document.getElementById('homeAchCount');
    if (homeAch) homeAch.textContent = `${u}/${list.length}`;
    const row = document.getElementById('achievementRow');
    row.innerHTML = '';
    list.forEach(a => {
      const el = document.createElement('div');
      el.className = 'ach-chip' + (a.unlocked ? ' unlocked' : '');
      el.innerHTML = `<div class="ai">${a.icon}</div><div class="at">${a.title}</div>`;
      row.appendChild(el);
    });
  }

  function syncAllUI() {
    starCount.textContent = String(save.stars);
    streakCount.textContent = String(save.streak);
    freezeMini.textContent = save.streakFreezes > 0 ? ` 🛡${save.streakFreezes}` : '';
    hintCount.textContent = String(save.hints);
    const solvedTotal = Object.keys(save.completed).length;
    const crownsTotal = Object.keys(save.crowns).length;
    document.getElementById('homeSolvedCount').textContent = String(solvedTotal);
    const statSolved = document.getElementById('statSolved');
    const statCrowns = document.getElementById('statCrowns');
    const statBestStage = document.getElementById('statBestStage');
    const statBlitzBest = document.getElementById('statBlitzBest');
    if (statSolved) statSolved.textContent = String(solvedTotal);
    if (statCrowns) statCrowns.textContent = String(crownsTotal);
    if (statBestStage) statBestStage.textContent = String(save.highestStage);
    if (statBlitzBest) statBlitzBest.textContent = String(save.timeAttackBest);
    document.getElementById('homeHintCount').textContent = String(save.hints);
    document.getElementById('homeFreezeCount').textContent = String(save.streakFreezes);
    document.getElementById('heroDailyBadge').textContent = `✦ ${TODAY.label}`;
    document.getElementById('dailyFreezeStatus').textContent = `🛡 ${save.streakFreezes} Shield${save.streakFreezes === 1 ? '' : 's'}`;
    document.getElementById('blitzSub').textContent = save.timeAttackBest > 0 ? `Best: ${save.timeAttackBest} · 60s Blitz` : '60s Blitz (+10s / solve)';

    const stageNum = Math.max(1, save.currentStage || 1);
    const sp = ENGINE.getStageSpec(stageNum);
    const heroStageTag = document.getElementById('heroStageTag');
    if (heroStageTag) heroStageTag.textContent = `Ch ${sp.chapter} · ${sp.size}×${sp.size} ${sp.tag}`;
    document.getElementById('resumeCardTitle').textContent = `Stage ${stageNum}${sp.isBoss ? ' ★ Boss' : ''}`;
    document.getElementById('resumeCardSub').textContent = `Best Stage #${save.highestStage} · Connect & fill 100%`;

    // Update quest pill counters & pulsing notification dots
    const quests = ENGINE.getTodaysQuests(DATA.QUEST_POOL, TODAY.key);
    const qMetrics = save.dailyQuests.metrics || {};
    const qClaimed = save.dailyQuests.claimed || [];
    const qDoneCount = quests.filter(q => (Number(qMetrics[q.metric]) || 0) >= q.target).length;
    const qHasClaimable = quests.some(q => (Number(qMetrics[q.metric]) || 0) >= q.target && !qClaimed.includes(q.id));
    const hqs = document.getElementById('homeQuestSummary');
    const dqs = document.getElementById('dailyQuestSummary');
    if (hqs) hqs.textContent = `${qDoneCount}/3`;
    if (dqs) dqs.textContent = `${qDoneCount}/3`;
    const hDot = document.getElementById('questReadyDot');
    const dDot = document.getElementById('dailyQuestReadyDot');
    if (hDot) hDot.classList.toggle('hidden', !qHasClaimable);
    if (dDot) dDot.classList.toggle('hidden', !qHasClaimable);

    document.getElementById('toggleSound').classList.toggle('on', !save.muted);
    document.getElementById('toggleHaptics').classList.toggle('on', save.haptics);
    document.getElementById('toggleColorblind').classList.toggle('on', save.colorblind);
    document.getElementById('togglePipeCut').classList.toggle('on', save.pipeCut);
    document.getElementById('toggleMathMode').classList.toggle('on', save.mathMode);
    document.getElementById('toggleAds').classList.toggle('on', save.showAds);
    document.getElementById('toggleNoAdsBtn').textContent = save.showAds ? 'Hide Ads' : 'Ads Hidden ✓';
    adBannerSlot.classList.toggle('hidden', !save.showAds);

    renderChests();
    renderQuestContainer('modalQuestList');
    renderAchievements();
  }

  // ---------- Navigation ----------
  function clearWinTimeout() {
    if (winModalTimeoutId !== null) { clearTimeout(winModalTimeoutId); winModalTimeoutId = null; }
  }

  function updateHeaderForTab(tab) {
    const showBack = tab !== 'home';
    backBtn.classList.toggle('hidden', !showBack);
    brandMark.classList.toggle('hidden', showBack);
    if (tab === 'home') { headerTitle.textContent = 'LumaLink'; headerSubtitle.textContent = 'Daily Logic & Circuit Hub'; }
    else if (tab === 'play') {
      headerTitle.textContent = blitzActive ? 'Time Attack' : (currentPuzzleMeta.isBoss ? `Boss Stage ${currentPuzzleMeta.stageNum}` : (currentPuzzleMeta.isDaily ? 'Daily Circuit' : (currentPuzzleMeta.stageNum ? `Stage ${currentPuzzleMeta.stageNum}` : 'Play Board')));
      headerSubtitle.textContent = blitzActive ? '60s Blitz · +10s per solve' : currentPuzzleMeta.label;
    } else if (tab === 'daily') { headerTitle.textContent = 'Daily Calendar'; headerSubtitle.textContent = `${TODAY.monthTitle} & Quests`; }
    else if (tab === 'levels') { headerTitle.textContent = 'Chapters & Packs'; headerSubtitle.textContent = '100+ Stages · 40 Twist Boards'; }
    else if (tab === 'shop') { headerTitle.textContent = 'Style & Shop'; headerSubtitle.textContent = 'Themes, Pipes & Sounds'; }
  }

  function switchTab(tab, pushHistoryFlag = true) {
    clearWinTimeout();
    if (currentTab === 'play' && tab !== 'play' && blitzActive) stopBlitz(false);
    if (pushHistoryFlag && currentTab !== tab) {
      navStack.push(tab);
      if (navStack.length > 12) navStack.shift();
    }
    currentTab = tab;
    paused = false;
    document.getElementById('pauseModal').classList.remove('open');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${tab}`));
    updateHeaderForTab(tab);
    if (tab === 'play') requestAnimationFrame(resizeCanvas);
    if (tab === 'levels') renderChapterMap();
  }

  backBtn.addEventListener('click', () => {
    if (navStack.length > 1) { navStack.pop(); switchTab(navStack[navStack.length - 1], false); }
    else switchTab('home', false);
  });
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  // ---------- Puzzle Loaders ----------
  function saveActiveBoardCheckpoint() {
    if (!puzzle || won || blitzActive) return;
    save.activeBoard = {
      key: currentPuzzleMeta.key,
      stage: currentPuzzleMeta.stageNum || null,
      paths: clonePaths(paths),
      moves, undosUsed, hintsUsed, elapsedSec
    };
    ENGINE.persistSave(save);
  }

  function restoreMidBoard(key) {
    if (blitzActive || !save.activeBoard || save.activeBoard.key !== key || !Array.isArray(save.activeBoard.paths)) return;
    if (save.activeBoard.paths.length !== puzzle.pairs.length) return;
    paths = clonePaths(save.activeBoard.paths);
    moves = Math.max(0, Number(save.activeBoard.moves) || 0);
    undosUsed = Math.max(0, Number(save.activeBoard.undosUsed) || 0);
    hintsUsed = Math.max(0, Number(save.activeBoard.hintsUsed) || 0);
    elapsedSec = Math.max(0, Number(save.activeBoard.elapsedSec) || 0);
  }

  function startLoadedPuzzle(loadedPuzzle, meta, restore = true) {
    clearWinTimeout();
    puzzle = loadedPuzzle;
    currentPuzzleMeta = meta;
    paths = puzzle.pairs.map(() => []);
    history = []; redoStack = [];
    draggingColor = -1; activePointerId = null; hoverCell = null; pointerPos = null;
    moves = 0; undosUsed = 0; hintsUsed = 0; hintPreview = null;
    elapsedSec = 0; paused = false; won = false;
    particles = []; ripples = []; floatingTexts = []; bumpFlash = null; winPulseProgress = -1;
    AUDIO.resetCombo();

    if (restore) restoreMidBoard(meta.key);
    boardCard.classList.toggle('boss-frame', !!meta.isBoss);

    if (blitzActive) {
      microTip.textContent = 'Fast! Every solved board adds +10 seconds';
    } else if (puzzle.bridges && puzzle.bridges.length && puzzle.walls && puzzle.walls.length) {
      microTip.textContent = 'Hybrid: avoid 3D Walls & cross straight over Bridges';
    } else if (puzzle.bridges && puzzle.bridges.length) {
      microTip.textContent = 'Cross straight over Bridge tiles · Fill 100%';
    } else if (puzzle.walls && puzzle.walls.length) {
      microTip.textContent = 'Route around 3D Wall blocks · Fill all open tiles';
    } else if (isMathActive()) {
      microTip.textContent = 'Match exact jewel length numbers & step badges';
    } else {
      microTip.textContent = 'Drag matching jewels · Double-tap linked jewel to clear';
    }

    startTimerLoop();
    recalcIsolated();
    updateHUD();
    updateHeaderForTab(currentTab);
    resizeCanvas();
    draw();
    logEvent('level_start', `${meta.label} (${puzzle.size}x${puzzle.size})`);
  }

  function startTimerLoop() {
    if (timerHandle) clearInterval(timerHandle);
    timerHandle = setInterval(() => {
      if (paused || document.hidden || currentTab !== 'play') return;
      if (blitzActive) {
        blitzTimeLeft -= 1;
        hudTime.textContent = formatTime(blitzTimeLeft);
        hudTimeCard.classList.toggle('urgent', blitzTimeLeft <= 10);
        if (blitzTimeLeft <= 0) finishBlitz();
      } else if (!won) {
        elapsedSec += 1;
        hudTime.textContent = formatTime(elapsedSec);
      }
    }, 1000);
  }

  function loadStage(stageNum, restore = true) {
    blitzActive = false; blitzBanner.classList.add('hidden');
    hudTimeLabel.textContent = 'Time'; hudTimeCard.classList.remove('urgent');
    const s = Math.max(1, stageNum);
    save.currentStage = s;
    save.highestStage = Math.max(save.highestStage || 1, s);
    const { spec, puzzle: p } = ENGINE.buildStagePuzzle(s);
    startLoadedPuzzle(p, {
      key: `stage-${s}`,
      label: `Ch ${spec.chapter} · ${spec.size}×${spec.size} ${spec.tag}`,
      stageNum: s, chapter: spec.chapter, isBoss: spec.isBoss,
      isDaily: false, archiveIndex: -1, twistIndex: -1
    }, restore);
    ENGINE.persistSave(save);
    syncAllUI();
  }

  function loadDaily(day, restore = true) {
    blitzActive = false; blitzBanner.classList.add('hidden');
    hudTimeLabel.textContent = 'Time'; hudTimeCard.classList.remove('urgent');
    const size = day % 5 === 0 ? 6 : 5;
    const pairs = size === 6 ? 5 : (day % 2 === 0 ? 5 : 4);
    const iso = ENGINE.toIsoDate(TODAY.year, TODAY.month, day);
    const doy = ENGINE.dayOfYear(TODAY.year, TODAY.month, day);
    const seed = TODAY.year * 10000 + (TODAY.month + 1) * 100 + day * 31;
    const p = ENGINE.generatePurePuzzle(size, pairs, seed, { mathEnforced: false, withWaypoints: size >= 6 });
    startLoadedPuzzle(p, {
      key: `daily-${iso}`, label: `Daily #${doy} · ${iso}`,
      stageNum: null, isBoss: false, isDaily: true, dateKey: iso, archiveIndex: -1, twistIndex: -1
    }, restore);
  }

  function loadArchive(index, restore = true) {
    blitzActive = false; blitzBanner.classList.add('hidden');
    hudTimeLabel.textContent = 'Time'; hudTimeCard.classList.remove('urgent');
    const sp = DATA.ARCHIVE_SPECS[index];
    const p = ENGINE.generatePurePuzzle(sp.size, sp.pairs, sp.seed, { mathEnforced: sp.size >= 7, withStepGates: sp.size >= 7 });
    startLoadedPuzzle(p, {
      key: sp.id, label: `${sp.title} · ${sp.size}×${sp.size}`,
      stageNum: null, isBoss: false, isDaily: false, archiveIndex: index, twistIndex: -1
    }, restore);
  }

  function loadTwistBoard(index, restore = true) {
    blitzActive = false; blitzBanner.classList.add('hidden');
    hudTimeLabel.textContent = 'Time'; hudTimeCard.classList.remove('urgent');
    const b = DATA.TWIST_BOARDS[index];
    const p = {
      size: b.size, isTwist: true, mathEnforced: false,
      walls: b.walls.map(w => [w[0], w[1]]),
      bridges: b.bridges.map(br => [br[0], br[1]]),
      waypoints: [], stepGates: [],
      pairs: b.pairs.map(pr => ({
        color: pr.color, start: [pr.start[0], pr.start[1]], end: [pr.end[0], pr.end[1]],
        targetLen: pr.solution.length, solution: pr.solution.map(pt => [pt[0], pt[1]])
      }))
    };
    startLoadedPuzzle(p, {
      key: b.id, label: `${b.title} · ${b.tag}`,
      stageNum: null, isBoss: b.tag === 'EXPERT', isDaily: false, archiveIndex: -1, twistIndex: index
    }, restore);
  }

  function loadRandom() {
    blitzActive = false; blitzBanner.classList.add('hidden');
    hudTimeLabel.textContent = 'Time'; hudTimeCard.classList.remove('urgent');
    const size = Math.random() < 0.45 ? 5 : 6;
    const pairs = size === 5 ? 4 + Math.floor(Math.random() * 2) : 5 + Math.floor(Math.random() * 2);
    const seed = Math.floor(Math.random() * 900000) + 10000;
    const p = ENGINE.generatePurePuzzle(size, pairs, seed, { mathEnforced: false });
    startLoadedPuzzle(p, {
      key: `mix-${seed}`, label: `Endless Mix · ${size}×${size}`,
      stageNum: null, isBoss: false, isDaily: false, archiveIndex: -1, twistIndex: -1
    }, false);
  }

  // ---------- Time Attack Blitz Mode (60s start, +10s per solve) ----------
  function startBlitz() {
    blitzActive = true; blitzTimeLeft = 60; blitzSolved = 0; blitzCombo = 1; blitzStarsEarned = 0;
    blitzBanner.classList.remove('hidden');
    hudTimeLabel.textContent = 'Left';
    hudTime.textContent = formatTime(blitzTimeLeft);
    hudTimeCard.classList.remove('urgent');
    updateBlitzBanner();
    loadNextBlitzBoard();
    switchTab('play');
  }

  function updateBlitzBanner() {
    blitzScore.textContent = `Solved: ${blitzSolved} · Combo x${blitzCombo}`;
  }

  function loadNextBlitzBoard() {
    const size = blitzSolved >= 3 ? 6 : 5;
    const pairs = size === 5 ? 4 : 5;
    const seed = Math.floor(Math.random() * 900000) + 50000;
    const p = ENGINE.generatePurePuzzle(size, pairs, seed, { mathEnforced: false, withWaypoints: false });
    startLoadedPuzzle(p, {
      key: `blitz-${seed}`, label: `Blitz #${blitzSolved + 1} · ${size}×${size}`,
      stageNum: null, isBoss: false, isDaily: false, archiveIndex: -1, twistIndex: -1
    }, false);
  }

  function stopBlitz(showModal = false) {
    blitzActive = false;
    blitzBanner.classList.add('hidden');
    hudTimeLabel.textContent = 'Time';
    hudTimeCard.classList.remove('urgent');
    if (showModal) finishBlitz();
  }

  function finishBlitz() {
    blitzActive = false;
    won = true;
    blitzBanner.classList.add('hidden');
    hudTimeLabel.textContent = 'Time';
    hudTimeCard.classList.remove('urgent');
    const isNewBest = blitzSolved > save.timeAttackBest;
    if (isNewBest) save.timeAttackBest = blitzSolved;
    save.stars += blitzStarsEarned;
    logEvent('blitz_finish', `solved=${blitzSolved}`);
    ENGINE.persistSave(save);
    syncAllUI();
    document.getElementById('blitzEndSolved').textContent = String(blitzSolved);
    document.getElementById('blitzEndBest').textContent = String(save.timeAttackBest);
    document.getElementById('blitzEndStars').textContent = `+${blitzStarsEarned}⭐`;
    document.getElementById('blitzEndDesc').textContent = isNewBest && blitzSolved > 0 ? '🏆 New Time Attack High Score!' : 'Chain more solves to boost your combo!';
    document.getElementById('blitzEndModal').classList.add('open');
  }

  // ---------- HUD & Win ----------
  function updateHUD() {
    let linked = 0;
    for (let i = 0; i < puzzle.pairs.length; i++) if (isPairConnected(i)) linked++;
    const total = playableCellCount();
    const filled = countFilledCells();
    const pct = Math.round((filled / total) * 100);
    hudLinks.textContent = `${linked}/${puzzle.pairs.length}`;
    hudFill.textContent = `${pct}%`;
    hudMoves.textContent = String(moves);
    hudTime.textContent = blitzActive ? formatTime(blitzTimeLeft) : formatTime(elapsedSec);
    fillBar.style.width = `${pct}%`;
    undoBtn.disabled = history.length === 0 || won;
    redoBtn.disabled = redoStack.length === 0 || won;

    if (!won && !blitzActive) {
      if (isolatedCells.size > 0) {
        microTip.textContent = '⚠ Trapped empty tile glowing amber — reroute!';
      } else if (linked === puzzle.pairs.length && filled < total) {
        microTip.textContent = 'All linked! Route through glowing empty tiles';
      } else if (linked === puzzle.pairs.length && filled === total) {
        const mc = checkMathConstraints();
        if (!mc.ok) microTip.textContent = mc.lenMismatch.length ? 'Match exact jewel length numbers to win' : 'Hit step-order badges at exact step count';
      }
    }
  }

  function bumpDailyMetric(metric) {
    save.dailyQuests.metrics[metric] = (Number(save.dailyQuests.metrics[metric]) || 0) + 1;
  }

  function checkWin() {
    let linked = 0;
    for (let i = 0; i < puzzle.pairs.length; i++) if (isPairConnected(i)) linked++;
    const mc = checkMathConstraints();
    if (!(linked === puzzle.pairs.length && countFilledCells() === playableCellCount() && mc.ok && !won)) return;

    won = true;
    draggingColor = -1; activePointerId = null; hoverCell = null; pointerPos = null;
    hintPreview = null; isolatedCells = new Set();

    if (blitzActive) {
      blitzSolved += 1;
      blitzCombo = Math.min(5, blitzCombo + 1);
      blitzTimeLeft += 10;
      const bonusStars = 1;
      blitzStarsEarned += bonusStars;
      updateBlitzBanner();
      AUDIO.win(3, false, save);
      spawnBurst();
      spawnFloatingText('+10s!', '#34D399', 26, -12);
      setTimeout(() => { if (blitzActive) loadNextBlitzBoard(); }, 520);
      return;
    }

    const par = Math.max(puzzle.pairs.length * 2 + 2, puzzle.size + puzzle.pairs.length);
    let starsEarned = 1;
    if (moves <= par && hintsUsed === 0) starsEarned = 3;
    else if (moves <= Math.ceil(par * 1.6)) starsEarned = 2;
    const isCrown = hintsUsed === 0 && moves <= par;
    const bossBonus = currentPuzzleMeta.isBoss ? 1 : 0;

    AUDIO.win(starsEarned, currentPuzzleMeta.isBoss, save);
    winPulseProgress = 0;
    spawnBurst();
    spawnFloatingText(isCrown ? '👑 PERFECT!' : (hintsUsed === 0 ? 'NO HINTS!' : 'SOLVED!'), '#FFE082', 24, -18);
    if (currentPuzzleMeta.isBoss) spawnFloatingText('BOSS CLEARED! +1⭐', '#FBBF24', 18, 16);

    const prevBest = save.completed[currentPuzzleMeta.key] || 0;
    const delta = Math.max(0, starsEarned - prevBest) + (prevBest === 0 ? bossBonus : 0);
    save.completed[currentPuzzleMeta.key] = Math.max(prevBest, starsEarned);
    if (isCrown) save.crowns[currentPuzzleMeta.key] = true;
    save.stars += delta;
    if (save.showAds) save.winsSinceAd += 1;

    const b = save.bests[currentPuzzleMeta.key] || { moves: 9999, time: 99999 };
    save.bests[currentPuzzleMeta.key] = { moves: Math.min(b.moves, moves), time: Math.min(b.time, elapsedSec) };

    // Daily Quests tracking
    bumpDailyMetric('wins');
    if (hintsUsed === 0) bumpDailyMetric('winsNoHint');
    if (undosUsed === 0) bumpDailyMetric('noUndoWins');
    if (currentPuzzleMeta.isDaily) bumpDailyMetric('dailies');
    if (typeof currentPuzzleMeta.twistIndex === 'number' && currentPuzzleMeta.twistIndex >= 0) bumpDailyMetric('twists');
    if (puzzle.size >= 6 && moves <= par) bumpDailyMetric('bigParWins');

    let streakMsg = '';
    if (currentPuzzleMeta.isDaily && prevBest === 0) {
      const res = ENGINE.applyDailyStreak(save, currentPuzzleMeta.dateKey);
      if (res.status === 'frozen') streakMsg = ' 🛡 Streak Freeze saved your streak!';
    }

    if (save.activeBoard && save.activeBoard.key === currentPuzzleMeta.key) save.activeBoard = null;
    if (currentPuzzleMeta.stageNum) {
      const nextSt = currentPuzzleMeta.stageNum + 1;
      save.currentStage = nextSt;
      save.highestStage = Math.max(save.highestStage || 1, nextSt);
      if (currentPuzzleMeta.isBoss && prevBest === 0) save.hints += 1;
    }

    boardCard.classList.remove('win-bounce');
    void boardCard.offsetWidth;
    boardCard.classList.add('win-bounce');
    logEvent('level_complete', `${currentPuzzleMeta.label} | ${starsEarned}★ | crown=${isCrown}`);

    ENGINE.persistSave(save);
    syncAllUI();
    renderCalendar();
    renderLevels();
    renderChapterMap();
    renderShop();

    clearWinTimeout();
    winModalTimeoutId = setTimeout(() => {
      winModalTimeoutId = null;
      if (!won || currentTab !== 'play') return;
      document.getElementById('winStars').textContent = '★'.repeat(starsEarned) + '☆'.repeat(3 - starsEarned);
      document.getElementById('winTitle').textContent = currentPuzzleMeta.isBoss ? 'Boss Cleared!' : (currentPuzzleMeta.isDaily ? 'Daily Solved!' : 'Circuit Complete!');
      const badges = [];
      if (isCrown) badges.push('👑 Crown Par');
      if (hintsUsed === 0) badges.push('✨ No Hints');
      if (currentPuzzleMeta.isBoss && prevBest === 0) badges.push('🎁 +1 Boss Hint');
      document.getElementById('winBadges').innerHTML = badges.map(t => `<span class="win-badge">${t}</span>`).join('');
      document.getElementById('winDesc').textContent = (delta > 0 ? `Earned +${delta} star${delta > 1 ? 's' : ''}!` : `Personal best: ${Math.max(prevBest, starsEarned)}★.`) + streakMsg;
      document.getElementById('winMoves').textContent = String(moves);
      document.getElementById('winTime').textContent = formatTime(elapsedSec);
      document.getElementById('winEarned').textContent = delta > 0 ? `+${delta}⭐` : 'Best!';
      document.getElementById('winModal').classList.add('open');
    }, 620);
  }

  // ---------- Pointer Input (with Magnetic Snap, Ripples, Wall Bump & Double-Tap Clear) ----------
  function pointerToCell(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const m = RENDER.getBoardMetrics(rect.width, rect.height, puzzle.size);
    const c = Math.floor((x - m.ox) / m.cellSize);
    const r = Math.floor((y - m.oy) / m.cellSize);
    if (r < 0 || r >= puzzle.size || c < 0 || c >= puzzle.size) return null;
    return { r, c, x, y, cx: m.ox + c * m.cellSize + m.cellSize / 2, cy: m.oy + r * m.cellSize + m.cellSize / 2 };
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (won || paused) return;
    if (activePointerId !== null && activePointerId !== e.pointerId) return;
    AUDIO.ensureAudio();
    const cell = pointerToCell(e);
    if (!cell) return;
    pointerPos = { x: cell.x, y: cell.y };

    const ep = isEndpoint(cell.r, cell.c);
    if (ep !== -1) {
      const now = performance.now();
      // Double-tap a linked jewel to clear just that pipe cleanly
      if (lastTapInfo.color === ep && now - lastTapInfo.time < 340 && paths[ep].length > 1) {
        pushHistory();
        paths[ep] = [];
        hintPreview = null;
        AUDIO.pop(save);
        recalcIsolated();
        updateHUD(); draw(); saveActiveBoardCheckpoint();
        lastTapInfo = { color: -1, time: 0 };
        return;
      }
      lastTapInfo = { color: ep, time: now };

      activePointerId = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      hoverCell = cell;
      pushHistory();
      draggingColor = ep;
      paths[ep] = [[cell.r, cell.c]];
      if (hintPreview && hintPreview.color === ep) hintPreview = null;
      addRipple(cell.r, cell.c, getTheme().pipes[ep % getTheme().pipes.length]);
      AUDIO.step(0, save);
      AUDIO.buzz(8, save.haptics);
      recalcIsolated();
      updateHUD(); draw(); startAnimLoop();
      return;
    }

    if (isWall(cell.r, cell.c)) { triggerBump(cell.r, cell.c); return; }

    const owners = cellOwners(cell.r, cell.c);
    if (owners.length > 0) {
      let owner = owners[0];
      if (owners.length > 1 && isBridge(cell.r, cell.c)) {
        lastBridgePickIdx = (lastBridgePickIdx + 1) % owners.length;
        owner = owners[lastBridgePickIdx];
      }
      const p = paths[owner];
      const idx = p.findIndex(([pr, pc]) => pr === cell.r && pc === cell.c);
      if (idx !== -1) {
        activePointerId = e.pointerId;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        hoverCell = cell;
        pushHistory();
        draggingColor = owner;
        paths[owner] = p.slice(0, idx + 1);
        AUDIO.step(idx, save);
        recalcIsolated();
        updateHUD(); draw(); startAnimLoop();
      }
    }
  });

  function stepToAdjacentCell(tr, tc, cx, cy) {
    const p = paths[draggingColor];
    if (!p || !p.length) return false;
    const last = p[p.length - 1];
    if (last[0] === tr && last[1] === tc) return false;

    const prevIdx = p.findIndex(([pr, pc]) => pr === tr && pc === tc);
    if (prevIdx !== -1) {
      paths[draggingColor] = p.slice(0, prevIdx + 1);
      AUDIO.step(prevIdx, save);
      recalcIsolated();
      return true;
    }

    if (Math.abs(tr - last[0]) + Math.abs(tc - last[1]) !== 1) return false;
    if (isWall(tr, tc)) { triggerBump(tr, tc); return false; }

    if (isBridge(last[0], last[1]) && p.length >= 2) {
      const prev = p[p.length - 2];
      if (tr - last[0] !== last[0] - prev[0] || tc - last[1] !== last[1] - prev[1]) {
        triggerBump(tr, tc);
        return false;
      }
    }

    const enteringBridge = isBridge(tr, tc);
    const stepOrient = tr === last[0] ? 'H' : 'V';
    const blockers = cellOwners(tr, tc, draggingColor);
    if (blockers.length) {
      if (enteringBridge) {
        for (const bl of blockers) {
          const otherOrient = bridgeOrientationAt(bl, tr, tc);
          if (otherOrient === stepOrient || !otherOrient) return false;
        }
      } else {
        if (!save.pipeCut || isEndpoint(tr, tc) !== -1) return false;
        for (const bl of blockers) {
          const bp = paths[bl];
          const cutIdx = bp.findIndex(([br, bc]) => br === tr && bc === tc);
          if (cutIdx !== -1) { paths[bl] = bp.slice(0, cutIdx); AUDIO.buzz(6, save.haptics); }
        }
      }
    }
    if (isPairConnected(draggingColor)) return false;
    const ep = isEndpoint(tr, tc);
    if (ep !== -1 && ep !== draggingColor) return false;

    p.push([tr, tc]);
    addRipple(tr, tc, getTheme().pipes[draggingColor % getTheme().pipes.length]);
    if (isPairConnected(draggingColor)) {
      const combo = AUDIO.connect(save);
      spawnBurst(cx, cy, getTheme().pipes[draggingColor % getTheme().pipes.length]);
      if (combo >= 2 && !blitzActive) spawnFloatingText(`COMBO ×${combo}!`, '#FFE082', 17, -26);
      moves++;
      draggingColor = -1; hoverCell = null; pointerPos = null;
      recalcIsolated();
      updateHUD(); draw(); saveActiveBoardCheckpoint(); checkWin();
      return 'connected';
    }
    AUDIO.step(p.length, save);
    recalcIsolated();
    return true;
  }

  canvas.addEventListener('pointermove', (e) => {
    if (draggingColor === -1 || won || paused) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    const cell = pointerToCell(e);
    if (!cell) return;
    hoverCell = cell;
    pointerPos = { x: cell.x, y: cell.y };
    const p = paths[draggingColor];
    if (!p || !p.length) return;
    const last = p[p.length - 1];
    const dist = Math.abs(cell.r - last[0]) + Math.abs(cell.c - last[1]);
    if (dist === 0) { draw(); return; }

    if (dist === 1) {
      const res = stepToAdjacentCell(cell.r, cell.c, cell.cx, cell.cy);
      if (res === true) { updateHUD(); draw(); }
      return;
    }

    if (dist <= 4) {
      const rect = canvas.getBoundingClientRect();
      const m = RENDER.getBoardMetrics(rect.width, rect.height, puzzle.size);
      let cr = last[0], cc = last[1], changed = false;
      for (let s = 0; s < dist; s++) {
        const dr = cell.r - cr, dc = cell.c - cc;
        if (dr === 0 && dc === 0) break;
        if (Math.abs(dr) >= Math.abs(dc)) cr += Math.sign(dr);
        else cc += Math.sign(dc);
        const res = stepToAdjacentCell(cr, cc, m.ox + cc * m.cellSize + m.cellSize / 2, m.oy + cr * m.cellSize + m.cellSize / 2);
        if (!res) break;
        if (res === 'connected') return;
        changed = true;
      }
      if (changed) { updateHUD(); draw(); }
    }
  });

  function endDrag(e) {
    if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
    activePointerId = null;
    if (draggingColor !== -1) {
      if (paths[draggingColor] && paths[draggingColor].length > 1) moves++;
      draggingColor = -1;
      saveActiveBoardCheckpoint();
    }
    hoverCell = null; pointerPos = null;
    recalcIsolated();
    updateHUD(); draw(); checkWin();
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---------- Undo / Redo / Clear / 2-Step Staged Hints ----------
  undoBtn.addEventListener('click', () => {
    if (!history.length || won) return;
    redoStack.push({ paths: clonePaths(paths), moves });
    const snap = history.pop();
    paths = snap.paths; moves = snap.moves; undosUsed += 1;
    hintPreview = null;
    AUDIO.undo(save);
    recalcIsolated();
    saveActiveBoardCheckpoint();
    updateHUD(); draw();
  });

  redoBtn.addEventListener('click', () => {
    if (!redoStack.length || won) return;
    history.push({ paths: clonePaths(paths), moves });
    const snap = redoStack.pop();
    paths = snap.paths; moves = snap.moves;
    AUDIO.step(2, save);
    recalcIsolated();
    saveActiveBoardCheckpoint();
    updateHUD(); draw();
  });

  document.getElementById('resetBtn').addEventListener('click', () => {
    if (won) return;
    clearWinTimeout();
    pushHistory();
    paths = puzzle.pairs.map(() => []);
    moves = 0; hintPreview = null;
    AUDIO.undo(save);
    recalcIsolated();
    saveActiveBoardCheckpoint();
    updateHUD(); draw();
    showToast('Board cleared');
  });

  function pathsMatchSolution(userPath, solPath) {
    if (!userPath || userPath.length !== solPath.length) return false;
    return userPath.every(([r, c], i) => r === solPath[i][0] && c === solPath[i][1]) ||
      userPath.every(([r, c], i) => { const s = solPath[solPath.length - 1 - i]; return r === s[0] && c === s[1]; });
  }

  function revealFullHint(target) {
    pushHistory();
    const sol = puzzle.pairs[target].solution;
    const solSet = new Set(sol.map(([r, c]) => `${r},${c}`));
    const solBridgeOrient = {};
    for (let i = 0; i < sol.length; i++) {
      const [r, c] = sol[i];
      if (isBridge(r, c)) {
        solBridgeOrient[`${r},${c}`] = i > 0 ? (sol[i - 1][0] === r ? 'H' : 'V') : (sol[i + 1][0] === r ? 'H' : 'V');
      }
    }
    for (let c = 0; c < paths.length; c++) {
      if (c === target) continue;
      const conflict = paths[c].some(([r, col]) => {
        const k = `${r},${col}`;
        if (!solSet.has(k)) return false;
        if (!isBridge(r, col)) return true;
        const oo = bridgeOrientationAt(c, r, col);
        return !oo || oo === solBridgeOrient[k];
      });
      if (conflict) paths[c] = [];
    }
    paths[target] = sol.map(([r, c]) => [r, c]);
    hintPreview = null;
    moves++;
    AUDIO.connect(save);
    recalcIsolated();
    saveActiveBoardCheckpoint();
    updateHUD(); draw(); checkWin();
  }

  function useStagedHint() {
    if (won) return;
    // Stage 2: if preview is already shown, upgrade it to full path FREE (already paid 1 hint!)
    if (hintPreview && !isPairConnected(hintPreview.color)) {
      revealFullHint(hintPreview.color);
      showToast('Full path revealed!');
      return;
    }
    if (save.hints <= 0) { openRewardedAd('hints', 1, 'Get +1 Hint'); return; }

    let target = puzzle.pairs.findIndex(pair => !isPairConnected(pair.color));
    if (target === -1) target = puzzle.pairs.findIndex(pair => !pathsMatchSolution(paths[pair.color], pair.solution));
    if (target === -1) { showToast('Path already matches solution!'); return; }

    save.hints -= 1;
    hintsUsed += 1;
    const sol = puzzle.pairs[target].solution;
    const half = Math.max(2, Math.ceil(sol.length * 0.55));
    hintPreview = { color: target, pts: sol.slice(0, half) };
    AUDIO.step(4, save);
    logEvent('hint_used', `stage1 remaining=${save.hints}`);
    ENGINE.persistSave(save);
    syncAllUI();
    startAnimLoop();
    showToast('Hint 1/2: Corridor preview! Tap again for full path.');
  }

  document.getElementById('hintBtn').addEventListener('click', useStagedHint);

  // ---------- Star Chest ----------
  document.getElementById('claimChestBtn').addEventListener('click', () => {
    if (getChestsReady() <= 0) return;
    save.chestsClaimed += 1;
    const gotFreeze = save.chestsClaimed % 2 === 0 && save.streakFreezes < 2;
    save.hints += 2;
    if (gotFreeze) save.streakFreezes += 1;
    AUDIO.chest(save);
    logEvent('chest_claimed', `#${save.chestsClaimed}`);
    ENGINE.persistSave(save);
    syncAllUI();
    document.getElementById('chestRewardDesc').textContent = gotFreeze
      ? 'You received +2 Hints and +1 Streak Freeze Shield! 🛡'
      : 'You received +2 Free Hints!';
    document.getElementById('chestModal').classList.add('open');
  });
  document.getElementById('closeChestBtn').addEventListener('click', () => document.getElementById('chestModal').classList.remove('open'));

  // ---------- Rewarded Ad Flow ----------
  function openRewardedAd(kind = 'hints', amount = 1, title = 'Earn Free Hints') {
    pendingAd = { kind, amount };
    document.getElementById('adModalTitle').textContent = title;
    document.getElementById('adProgressWrap').style.display = 'none';
    document.getElementById('adActions').style.display = 'flex';
    document.getElementById('adDesc').textContent = kind === 'freeze'
      ? 'Watch a short optional video to earn +1 Streak Freeze Shield.'
      : 'Watch a short optional video to earn extra hints.';
    document.getElementById('adModal').classList.add('open');
  }

  document.getElementById('dailyBonusAdBtn').addEventListener('click', () => openRewardedAd('hints', 1, 'Daily Bonus +1 Hint'));
  document.getElementById('shopWatchHintBtn').addEventListener('click', () => openRewardedAd('hints', 2, 'Hint Refill (+2)'));
  document.getElementById('shopWatchFreezeBtn').addEventListener('click', () => {
    if (save.streakFreezes >= 2) { showToast('You already hold the max (2) shields!'); return; }
    openRewardedAd('freeze', 1, 'Streak Freeze (+1)');
  });
  document.getElementById('winDoubleHintBtn').addEventListener('click', () => {
    document.getElementById('winModal').classList.remove('open');
    openRewardedAd('hints', 1, 'Bonus +1 Hint');
  });
  document.getElementById('adCancelBtn').addEventListener('click', () => { if (!adPlaying) document.getElementById('adModal').classList.remove('open'); });
  document.getElementById('adWatchBtn').addEventListener('click', () => {
    if (pendingAd.kind === 'hints' && window.LumaLinkAds && typeof window.LumaLinkAds.showRewarded === 'function') {
      window.LumaLinkAds.showRewarded(pendingAd.amount);
      document.getElementById('adModal').classList.remove('open');
      return;
    }
    adPlaying = true;
    const wrap = document.getElementById('adProgressWrap'), fill = document.getElementById('adProgressFill'), actions = document.getElementById('adActions');
    wrap.style.display = 'block'; actions.style.display = 'none';
    let pct = 0;
    const iv = setInterval(() => {
      pct += 10; fill.style.width = `${pct}%`;
      if (pct >= 100) {
        clearInterval(iv); adPlaying = false; fill.style.width = '0%';
        if (pendingAd.kind === 'freeze') { save.streakFreezes = Math.min(2, save.streakFreezes + 1); showToast('+1 Streak Freeze Shield earned!'); }
        else { save.hints += pendingAd.amount; showToast(`+${pendingAd.amount} Hint${pendingAd.amount > 1 ? 's' : ''} earned!`); }
        logEvent('rewarded_ad_completed', `${pendingAd.kind}+${pendingAd.amount}`);
        ENGINE.persistSave(save); syncAllUI();
        document.getElementById('adModal').classList.remove('open');
      }
    }, 140);
  });

  // ---------- Secondary Screens ----------
  function renderChapterMap() {
    const host = document.getElementById('lvlPanel-map');
    if (!host) return;
    host.innerHTML = '';
    DATA.CHAPTERS.forEach(ch => {
      const card = document.createElement('div');
      card.className = 'chapter-card';
      let solvedInCh = 0;
      for (let s = ch.start; s <= ch.end; s++) if ((save.completed[`stage-${s}`] || 0) > 0) solvedInCh++;
      card.innerHTML = `
        <div class="chapter-head">
          <div>
            <div class="chapter-title">Ch ${ch.id}: ${ch.title}</div>
            <div class="chapter-sub">${ch.sub} · Stages ${ch.start}–${ch.end}</div>
          </div>
          <span class="chapter-pill">${solvedInCh}/${ch.end - ch.start + 1}</span>
        </div>
      `;
      const grid = document.createElement('div');
      grid.className = 'map-grid';
      for (let s = ch.start; s <= ch.end; s++) {
        const sp = ENGINE.getStageSpec(s);
        const stars = save.completed[`stage-${s}`] || 0;
        const hasCrown = !!save.crowns[`stage-${s}`];
        const unlocked = DATA.UNLOCK_ALL_FOR_TESTING || s <= save.highestStage;
        const isCurrent = s === save.currentStage;
        const btn = document.createElement('button');
        btn.className = 'map-node' + (stars > 0 ? ' solved' : '') + (isCurrent ? ' current' : '') + (sp.isBoss ? ' boss' : '') + (!unlocked ? ' locked' : '');
        btn.disabled = !unlocked;
        btn.innerHTML = `${hasCrown ? '<span class="map-crown">👑</span>' : ''}<span class="map-num">${s}</span>${sp.isBoss ? '<span class="map-boss-tag">BOSS</span>' : ''}<span class="map-stars">${stars > 0 ? '★'.repeat(stars) : ''}</span>`;
        if (unlocked) btn.addEventListener('click', () => { loadStage(s, true); switchTab('play'); });
        grid.appendChild(btn);
      }
      card.appendChild(grid);
      host.appendChild(card);
    });
  }

  function renderCalendar() {
    document.getElementById('dailyMonthTitle').textContent = TODAY.monthTitle;
    const grid = document.getElementById('calendarGrid');
    grid.innerHTML = '';
    for (let i = 0; i < TODAY.firstWeekday; i++) {
      const e = document.createElement('div'); e.className = 'cal-day empty'; grid.appendChild(e);
    }
    for (let d = 1; d <= TODAY.daysInMonth; d++) {
      const iso = ENGINE.toIsoDate(TODAY.year, TODAY.month, d);
      const isFuture = d > TODAY.day, isToday = d === TODAY.day, isSolved = (save.completed[`daily-${iso}`] || 0) > 0;
      const btn = document.createElement('button');
      btn.className = 'cal-day' + (isFuture ? ' future' : '') + (isToday ? ' today' : '') + (isSolved ? ' solved' : '');
      btn.disabled = isFuture;
      btn.innerHTML = `<span>${d}</span>${isSolved ? '<span style="font-size:8px;">★</span>' : ''}`;
      if (!isFuture) btn.addEventListener('click', () => { loadDaily(d); switchTab('play'); });
      grid.appendChild(btn);
    }
  }

  function renderLevels() {
    const list = document.getElementById('levelList');
    list.innerHTML = '';
    DATA.ARCHIVE_SPECS.forEach((sp, idx) => {
      const stars = save.completed[sp.id] || 0;
      const crown = save.crowns[sp.id] ? '👑 ' : '';
      const btn = document.createElement('button');
      btn.className = 'level-row';
      btn.innerHTML = `<div class="level-meta"><div class="level-badge">${sp.size}×${sp.size}</div><div><div class="level-name">${crown}${sp.title}</div><div class="level-detail">${sp.difficulty} · ${sp.pairs} pairs</div></div></div><div class="level-stars">${stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'Play →'}</div>`;
      btn.addEventListener('click', () => { loadArchive(idx); switchTab('play'); });
      list.appendChild(btn);
    });

    const twistList = document.getElementById('twistList');
    twistList.innerHTML = '';
    DATA.TWIST_BOARDS.forEach((b, idx) => {
      if (twistFilter !== 'ALL' && b.tag !== twistFilter) return;
      const stars = save.completed[b.id] || 0;
      const crown = save.crowns[b.id] ? '👑 ' : '';
      const icon = b.tag === 'BRIDGE' ? '┼' : (b.tag === 'WALLS' ? '▦' : (b.tag === 'EXPERT' ? '❖' : '✦'));
      const btn = document.createElement('button');
      btn.className = 'level-row';
      btn.innerHTML = `<div class="level-meta"><div class="level-badge" style="color:${b.tag === 'EXPERT' ? '#B87A00' : 'var(--success)'};">${icon}</div><div><div class="level-name">${crown}${b.title} <span style="font-size:9px; background:var(--accent-soft); color:var(--accent); padding:1px 5px; border-radius:999px;">${b.tag}</span></div><div class="level-detail">${b.difficulty} · ${b.size}×${b.size} · ${b.pairs.length} pairs</div></div></div><div class="level-stars">${stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'Play →'}</div>`;
      btn.addEventListener('click', () => { loadTwistBoard(idx); switchTab('play'); });
      twistList.appendChild(btn);
    });
  }

  function renderShop() {
    // Themes
    const tList = document.getElementById('themeList'); tList.innerHTML = '';
    Object.values(DATA.THEMES).forEach(t => {
      const unlocked = save.unlockedThemes.includes(t.id), equipped = save.theme === t.id;
      const card = document.createElement('div');
      card.className = 'shop-item' + (equipped ? ' equipped' : '');
      card.innerHTML = `<div><div style="font-size:13px; font-weight:800;">${t.name}</div><div style="font-size:10.5px; color:var(--ink-muted); font-weight:600;">${t.desc}</div><div class="swatch-row">${t.pipes.slice(0, 7).map(c => `<span class="swatch" style="background:${c}"></span>`).join('')}</div></div>`;
      const btn = document.createElement('button');
      if (equipped) { btn.className = 'chip-btn secondary'; btn.textContent = 'Equipped'; btn.disabled = true; }
      else if (unlocked) { btn.className = 'chip-btn'; btn.textContent = 'Use'; btn.addEventListener('click', () => { applyTheme(t.id); showToast(`${t.name} applied`); }); }
      else {
        btn.className = 'chip-btn' + (save.stars < t.cost ? ' secondary' : '');
        btn.textContent = save.stars >= t.cost ? 'Unlock Free' : `At ${t.cost}⭐`;
        btn.addEventListener('click', () => {
          if (save.stars >= t.cost) { save.unlockedThemes.push(t.id); applyTheme(t.id); syncAllUI(); showToast(`${t.name} unlocked!`); }
          else showToast(`Reach ${t.cost} total stars (${t.cost - save.stars} more)`);
        });
      }
      card.appendChild(btn); tList.appendChild(card);
    });

    // Pipe Materials
    const pList = document.getElementById('pipeStyleList'); pList.innerHTML = '';
    DATA.PIPE_STYLES.forEach(ps => {
      const unlocked = save.unlockedPipes.includes(ps.id), equipped = save.pipeStyle === ps.id;
      const card = document.createElement('div');
      card.className = 'shop-item' + (equipped ? ' equipped' : '');
      card.innerHTML = `<div><div style="font-size:13px; font-weight:800;">${ps.name}</div><div style="font-size:10.5px; color:var(--ink-muted); font-weight:600;">${ps.desc}</div></div>`;
      const btn = document.createElement('button');
      if (equipped) { btn.className = 'chip-btn secondary'; btn.textContent = 'Equipped'; btn.disabled = true; }
      else if (unlocked) { btn.className = 'chip-btn'; btn.textContent = 'Equip'; btn.addEventListener('click', () => { save.pipeStyle = ps.id; ENGINE.persistSave(save); renderShop(); draw(); showToast(`${ps.name} equipped`); }); }
      else {
        btn.className = 'chip-btn' + (save.stars < ps.cost ? ' secondary' : '');
        btn.textContent = save.stars >= ps.cost ? 'Unlock Free' : `At ${ps.cost}⭐`;
        btn.addEventListener('click', () => {
          if (save.stars >= ps.cost) { save.unlockedPipes.push(ps.id); save.pipeStyle = ps.id; ENGINE.persistSave(save); renderShop(); syncAllUI(); draw(); showToast(`${ps.name} unlocked!`); }
          else showToast(`Reach ${ps.cost} total stars`);
        });
      }
      card.appendChild(btn); pList.appendChild(card);
    });

    // Sound Packs
    const sList = document.getElementById('soundPackList'); sList.innerHTML = '';
    DATA.SOUND_PACKS.forEach(sp => {
      const unlocked = save.unlockedSounds.includes(sp.id), equipped = save.soundPack === sp.id;
      const card = document.createElement('div');
      card.className = 'shop-item' + (equipped ? ' equipped' : '');
      card.innerHTML = `<div><div style="font-size:13px; font-weight:800;">${sp.name}</div><div style="font-size:10.5px; color:var(--ink-muted); font-weight:600;">${sp.desc}</div></div>`;
      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex; gap:5px;';
      const prevBtn = document.createElement('button');
      prevBtn.className = 'chip-btn secondary'; prevBtn.textContent = '▶'; prevBtn.title = 'Preview';
      prevBtn.addEventListener('click', () => { const old = save.soundPack; save.soundPack = sp.id; AUDIO.connect(save); save.soundPack = old; });
      const btn = document.createElement('button');
      if (equipped) { btn.className = 'chip-btn secondary'; btn.textContent = 'Active'; btn.disabled = true; }
      else if (unlocked) { btn.className = 'chip-btn'; btn.textContent = 'Use'; btn.addEventListener('click', () => { save.soundPack = sp.id; ENGINE.persistSave(save); renderShop(); showToast(`${sp.name} active`); }); }
      else {
        btn.className = 'chip-btn' + (save.stars < sp.cost ? ' secondary' : '');
        btn.textContent = save.stars >= sp.cost ? 'Unlock' : `${sp.cost}⭐`;
        btn.addEventListener('click', () => {
          if (save.stars >= sp.cost) { save.unlockedSounds.push(sp.id); save.soundPack = sp.id; ENGINE.persistSave(save); renderShop(); syncAllUI(); AUDIO.connect(save); showToast(`${sp.name} unlocked!`); }
          else showToast(`Reach ${sp.cost} total stars`);
        });
      }
      actions.appendChild(prevBtn); actions.appendChild(btn);
      card.appendChild(actions); sList.appendChild(card);
    });
  }

  // ---------- Event Wiring ----------
  document.getElementById('homeDailyBtn').addEventListener('click', () => { loadDaily(TODAY.day); switchTab('play'); });
  document.getElementById('homeResumeBtn').addEventListener('click', () => { loadStage(save.currentStage || 1, true); switchTab('play'); });
  document.getElementById('homeBlitzBtn').addEventListener('click', startBlitz);
  document.getElementById('homeMapBtn').addEventListener('click', () => {
    switchTab('levels');
    const mapBtn = document.querySelector('[data-lvl-tab="map"]');
    if (mapBtn) mapBtn.click();
  });
  document.getElementById('homeTwistBtn').addEventListener('click', () => {
    switchTab('levels');
    const twBtn = document.querySelector('[data-lvl-tab="twist"]');
    if (twBtn) twBtn.click();
  });
  document.getElementById('homeShopBtn').addEventListener('click', () => switchTab('shop'));
  document.getElementById('homeHowBtn').addEventListener('click', () => document.getElementById('howModal').classList.add('open'));
  document.getElementById('closeHowBtn').addEventListener('click', () => document.getElementById('howModal').classList.remove('open'));
  document.getElementById('randomLevelBtn').addEventListener('click', () => { loadRandom(); switchTab('play'); });

  // Quick-access modals (Quests / Badges / Stats)
  const openQuests = () => { renderQuestContainer('modalQuestList'); document.getElementById('questsModal').classList.add('open'); };
  document.getElementById('openQuestsBtn').addEventListener('click', openQuests);
  document.getElementById('dailyQuestsBtn').addEventListener('click', openQuests);
  document.getElementById('closeQuestsBtn').addEventListener('click', () => document.getElementById('questsModal').classList.remove('open'));
  document.getElementById('openBadgesBtn').addEventListener('click', () => { renderAchievements(); document.getElementById('badgesModal').classList.add('open'); });
  document.getElementById('closeBadgesBtn').addEventListener('click', () => document.getElementById('badgesModal').classList.remove('open'));
  document.getElementById('openStatsBtn').addEventListener('click', () => { syncAllUI(); document.getElementById('statsModal').classList.add('open'); });
  document.getElementById('closeStatsBtn').addEventListener('click', () => document.getElementById('statsModal').classList.remove('open'));

  document.getElementById('blitzQuitBtn').addEventListener('click', () => stopBlitz(true));
  document.getElementById('blitzHomeBtn').addEventListener('click', () => { document.getElementById('blitzEndModal').classList.remove('open'); switchTab('home'); });
  document.getElementById('blitzAgainBtn').addEventListener('click', () => { document.getElementById('blitzEndModal').classList.remove('open'); startBlitz(); });

  // Sub-tabs
  document.querySelectorAll('[data-lvl-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-lvl-tab]').forEach(b => b.classList.toggle('active', b === btn));
      ['map', 'twist', 'archive'].forEach(id => document.getElementById(`lvlPanel-${id}`).classList.toggle('hidden', id !== btn.dataset.lvlTab));
    });
  });
  document.querySelectorAll('[data-twist-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      twistFilter = btn.dataset.twistFilter;
      document.querySelectorAll('[data-twist-filter]').forEach(b => b.classList.toggle('active', b === btn));
      renderLevels();
    });
  });
  document.querySelectorAll('[data-shop-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-shop-tab]').forEach(b => b.classList.toggle('active', b === btn));
      ['themes', 'pipes', 'sounds'].forEach(id => document.getElementById(`shopPanel-${id}`).classList.toggle('hidden', id !== btn.dataset.shopTab));
    });
  });

  // Next button
  document.getElementById('nextBtn').addEventListener('click', () => {
    clearWinTimeout();
    document.getElementById('winModal').classList.remove('open');
    if (typeof currentPuzzleMeta.twistIndex === 'number' && currentPuzzleMeta.twistIndex >= 0) {
      if (currentPuzzleMeta.twistIndex + 1 < DATA.TWIST_BOARDS.length) loadTwistBoard(currentPuzzleMeta.twistIndex + 1, false);
      else { showToast('All 40 Twist Boards completed!'); switchTab('levels'); }
    } else if (currentPuzzleMeta.stageNum) {
      loadStage(save.currentStage || currentPuzzleMeta.stageNum + 1, false);
    } else if (currentPuzzleMeta.archiveIndex >= 0 && currentPuzzleMeta.archiveIndex + 1 < DATA.ARCHIVE_SPECS.length) {
      loadArchive(currentPuzzleMeta.archiveIndex + 1, false);
    } else if (currentPuzzleMeta.isDaily) {
      loadStage(save.currentStage || 1, true);
    } else loadRandom();

    if (save.showAds && save.winsSinceAd >= 3) {
      save.winsSinceAd = 0; ENGINE.persistSave(save);
      if (window.LumaLinkAds && typeof window.LumaLinkAds.showInterstitial === 'function') window.LumaLinkAds.showInterstitial();
    }
  });

  document.getElementById('shareBtn').addEventListener('click', () => {
    const stars = save.completed[currentPuzzleMeta.key] || 3;
    const crown = save.crowns[currentPuzzleMeta.key] ? ' 👑' : '';
    const txt = `LumaLink · ${currentPuzzleMeta.label}${crown}\n${'🟩'.repeat(Math.min(8, puzzle.pairs.length))} 100% Filled\n${'★'.repeat(stars)} · ${moves} moves · ${formatTime(elapsedSec)}`;
    const done = () => showToast('Result copied!');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done).catch(() => done());
    else done();
  });

  // Drawer & Toggles
  const menuDrawer = document.getElementById('menuDrawer');
  document.getElementById('menuBtn').addEventListener('click', () => menuDrawer.classList.add('open'));
  document.getElementById('closeMenuBtn').addEventListener('click', () => menuDrawer.classList.remove('open'));
  menuDrawer.addEventListener('click', e => { if (e.target === menuDrawer) menuDrawer.classList.remove('open'); });
  document.getElementById('menuHomeBtn').addEventListener('click', () => { menuDrawer.classList.remove('open'); switchTab('home'); });
  document.getElementById('menuPauseBtn').addEventListener('click', () => { menuDrawer.classList.remove('open'); if (currentTab !== 'play') switchTab('play'); paused = true; document.getElementById('pauseModal').classList.add('open'); });
  document.getElementById('pauseResumeBtn').addEventListener('click', () => { paused = false; document.getElementById('pauseModal').classList.remove('open'); });
  document.getElementById('pauseHomeBtn').addEventListener('click', () => { paused = false; document.getElementById('pauseModal').classList.remove('open'); switchTab('home'); });
  document.getElementById('menuHowBtn').addEventListener('click', () => { menuDrawer.classList.remove('open'); document.getElementById('howModal').classList.add('open'); });

  const bindToggle = (id, key, msgFn, after) => {
    document.getElementById(id).addEventListener('click', () => {
      save[key] = !save[key];
      ENGINE.persistSave(save); syncAllUI();
      if (after) after();
      showToast(msgFn(save[key]));
    });
  };
  bindToggle('toggleSound', 'muted', v => v ? 'Sound muted' : 'Sound enabled');
  bindToggle('toggleHaptics', 'haptics', v => v ? 'Haptics enabled' : 'Haptics disabled', () => { if (save.haptics) AUDIO.buzz(18, true); });
  bindToggle('toggleColorblind', 'colorblind', v => v ? 'Symbols shown' : 'Symbols hidden', draw);
  bindToggle('togglePipeCut', 'pipeCut', v => v ? 'Pipe cutting enabled' : 'Pipe cutting disabled');
  bindToggle('toggleMathMode', 'mathMode', v => v ? 'Math clues enabled' : 'Math clues hidden', draw);

  function toggleAds() {
    save.showAds = !save.showAds;
    if (!save.showAds) save.winsSinceAd = 0;
    ENGINE.persistSave(save); syncAllUI();
    if (window.LumaLinkAds && typeof window.LumaLinkAds.setBannerVisible === 'function') window.LumaLinkAds.setBannerVisible(save.showAds);
    requestAnimationFrame(resizeCanvas);
    showToast(save.showAds ? 'Banner ads shown' : 'Ads hidden');
  }
  document.getElementById('toggleAds').addEventListener('click', toggleAds);
  document.getElementById('toggleNoAdsBtn').addEventListener('click', toggleAds);
  document.getElementById('bannerRemoveBtn').addEventListener('click', () => switchTab('shop'));

  document.getElementById('analyticsBtn').addEventListener('click', () => {
    menuDrawer.classList.remove('open');
    const el = document.getElementById('analyticsLogList');
    el.innerHTML = '';
    if (!eventLog.length) el.textContent = 'No events yet this session.';
    eventLog.forEach(ev => {
      const r = document.createElement('div');
      r.style.cssText = 'padding:4px 6px; border-radius:6px; background:var(--surface); border:1px solid var(--cell-border);';
      r.textContent = `[${ev.ts}] ${ev.name}${ev.detail ? ' — ' + ev.detail : ''}`;
      el.appendChild(r);
    });
    document.getElementById('analyticsModal').classList.add('open');
  });
  document.getElementById('closeAnalyticsBtn').addEventListener('click', () => document.getElementById('analyticsModal').classList.remove('open'));
  document.getElementById('privacyConsentBtn').addEventListener('click', () => {
    if (window.LumaLinkAds && typeof window.LumaLinkAds.showPrivacyOptions === 'function') window.LumaLinkAds.showPrivacyOptions();
    else showToast('GDPR / UMP Consent hook ready for AdMob SDK');
  });

  const resetModal = document.getElementById('resetConfirmModal');
  document.getElementById('resetDataBtn').addEventListener('click', () => { menuDrawer.classList.remove('open'); resetModal.classList.add('open'); });
  document.getElementById('resetCancelBtn').addEventListener('click', () => resetModal.classList.remove('open'));
  document.getElementById('resetConfirmBtn').addEventListener('click', () => {
    clearWinTimeout();
    save = ENGINE.defaultSave(TODAY.key);
    ENGINE.persistSave(save);
    applyTheme('ceramic'); syncAllUI(); renderCalendar(); renderChapterMap(); renderLevels();
    loadStage(1, false); resetModal.classList.remove('open'); switchTab('home', false);
    showToast('All progress reset');
  });

  // Backdrops, Escape, Visibility & Capacitor Hooks
  function closeTopModalOrDrawer() {
    for (const id of ['resetConfirmModal', 'analyticsModal', 'chestModal', 'blitzEndModal', 'questsModal', 'badgesModal', 'statsModal', 'howModal', 'pauseModal', 'winModal', 'adModal']) {
      const el = document.getElementById(id);
      if (el && el.classList.contains('open')) {
        if (id === 'adModal' && adPlaying) return true;
        if (id === 'pauseModal') paused = false;
        el.classList.remove('open');
        return true;
      }
    }
    if (menuDrawer.classList.contains('open')) { menuDrawer.classList.remove('open'); return true; }
    return false;
  }

  ['pauseModal', 'howModal', 'winModal', 'adModal', 'analyticsModal', 'resetConfirmModal', 'chestModal', 'blitzEndModal', 'questsModal', 'badgesModal', 'statsModal'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', e => {
      if (e.target !== el || (id === 'adModal' && adPlaying)) return;
      if (id === 'pauseModal') paused = false;
      el.classList.remove('open');
    });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTopModalOrDrawer(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveActiveBoardCheckpoint();
  });

  window.LumaLinkGameBridge = {
    grantHints(amount) {
      const add = Math.max(0, Math.floor(Number(amount) || 0));
      if (!add) return;
      save.hints += add; ENGINE.persistSave(save); syncAllUI();
      showToast(`+${add} Hint${add > 1 ? 's' : ''} earned!`);
    },
    setNativeAdsActive(active) {
      document.body.classList.toggle('native-ads-active', !!active);
      if (!active) document.documentElement.style.setProperty('--native-banner-h', '0px');
      requestAnimationFrame(resizeCanvas);
    },
    setNativeBannerHeight(rawHeight) {
      let h = Number(rawHeight) || 0;
      if (h <= 0) {
        document.documentElement.style.setProperty('--native-banner-h', '0px');
        requestAnimationFrame(resizeCanvas);
        return;
      }
      // Some Android WebView/AdMob versions report raw physical pixels instead of dp
      const dpr = window.devicePixelRatio || 1;
      if (h > 110 && dpr > 1) {
        h = h / dpr;
      }
      // Adaptive banner height is strictly 50–96dp on phones; clamp so UI can never collapse
      const clampedDp = Math.max(50, Math.min(96, Math.ceil(h)));
      document.documentElement.style.setProperty('--native-banner-h', `${clampedDp + 4}px`);
      requestAnimationFrame(resizeCanvas);
    },
    getBottomNavHeight() { const nav = document.querySelector('.bottom-nav'); return nav ? Math.ceil(nav.getBoundingClientRect().height + 16) : 76; },
    showToast
  };

  function registerCapacitorHooks() {
    const appPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (!appPlugin || typeof appPlugin.addListener !== 'function') return;
    appPlugin.addListener('backButton', ({ canGoBack }) => {
      if (closeTopModalOrDrawer()) return;
      if (navStack.length > 1) { navStack.pop(); switchTab(navStack[navStack.length - 1], false); }
      else if (currentTab !== 'home') switchTab('home', false);
      else if (typeof appPlugin.exitApp === 'function') appPlugin.exitApp();
      else if (!canGoBack && typeof appPlugin.minimizeApp === 'function') appPlugin.minimizeApp();
    });
    appPlugin.addListener('appStateChange', ({ isActive }) => { if (!isActive) saveActiveBoardCheckpoint(); });
  }

  // Init
  if (typeof ResizeObserver !== 'undefined' && boardCard) {
    new ResizeObserver(() => { if (currentTab === 'play') resizeCanvas(); }).observe(boardCard);
  }
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('load', () => {
    applyTheme(save.theme);
    syncAllUI();
    renderCalendar();
    renderChapterMap();
    renderLevels();
    renderShop();
    loadStage(save.currentStage || 1, true);
    switchTab('home', false);
    registerCapacitorHooks();
  });
})();
