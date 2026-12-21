// LumaLink 2.0 Audio Engine — 3 Unlockable Sound Packs + Harmonic Combo Scaling
(() => {
  let audioCtx = null;
  let lastLinkTime = 0;
  let comboTier = 0;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      const res = audioCtx.resume();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    }
  }

  function packConfig(packId) {
    if (packId === 'synth') {
      return { wave: 'sawtooth', gain: 0.04, scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0], release: 0.14 };
    }
    if (packId === 'wood') {
      return { wave: 'square', gain: 0.032, scale: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5, 1174.66], release: 0.06 };
    }
    // kalimba (default)
    return { wave: 'triangle', gain: 0.065, scale: [329.63, 392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66], release: 0.11 };
  }

  function playTone(freq, duration = 0.08, type = 'sine', gainVal = 0.08, slideTo = null, muted = false) {
    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function buzz(pattern, enabled) {
    if (enabled && navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) {}
    }
  }

  window.LumaAudio = {
    ensureAudio,
    buzz,
    resetCombo() { comboTier = 0; lastLinkTime = 0; },
    step(len, save) {
      const cfg = packConfig(save.soundPack);
      const freq = cfg.scale[Math.min(len, cfg.scale.length - 1)];
      playTone(freq, cfg.release, cfg.wave, cfg.gain * 0.85, null, save.muted);
    },
    connect(save) {
      const now = performance.now();
      if (now - lastLinkTime < 3500) comboTier = Math.min(5, comboTier + 1);
      else comboTier = 0;
      lastLinkTime = now;
      const mult = Math.pow(1.059463, comboTier); // +1 semitone per rapid combo link
      const cfg = packConfig(save.soundPack);
      playTone(523.25 * mult, 0.14, 'sine', 0.085, 659.25 * mult, save.muted);
      setTimeout(() => playTone(783.99 * mult, 0.18, cfg.wave === 'square' ? 'triangle' : 'sine', 0.068, null, save.muted), 55);
      buzz(18, save.haptics);
      return comboTier;
    },
    bump(save) {
      playTone(135, 0.08, 'sawtooth', 0.055, 78, save.muted);
      buzz([12, 18, 12], save.haptics);
    },
    undo(save) {
      playTone(270, 0.07, 'triangle', 0.055, 190, save.muted);
    },
    pop(save) {
      playTone(440, 0.08, 'sine', 0.065, 220, save.muted);
      buzz(10, save.haptics);
    },
    win(stars, isBoss, save) {
      const notes = stars >= 3
        ? [523.25, 659.25, 783.99, 1046.5, ...(isBoss ? [1318.5] : [])]
        : [440, 554.37, 659.25];
      notes.forEach((f, i) => {
        setTimeout(() => playTone(f, 0.28, 'sine', 0.088, null, save.muted), i * 75);
      });
      buzz(isBoss ? [35, 25, 55] : 40, save.haptics);
    },
    chest(save) {
      [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => {
        setTimeout(() => playTone(f, 0.24, 'triangle', 0.08, null, save.muted), i * 65);
      });
      buzz([20, 20, 40], save.haptics);
    },
    quest(save) {
      playTone(659.25, 0.12, 'sine', 0.075, null, save.muted);
      setTimeout(() => playTone(880, 0.2, 'sine', 0.075, null, save.muted), 70);
      buzz(16, save.haptics);
    }
  };
})();
