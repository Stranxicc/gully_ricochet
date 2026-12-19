(() => {
      'use strict';

      // --- Canvas & Sizing ---
      const canvas = document.getElementById('gameCanvas');
      const ctx = canvas.getContext('2d');
      const WORLD_W = 900;
      const WORLD_H = 620;
      let viewScale = 1;
      let viewOffsetX = 0;
      let viewOffsetY = 0;

      // --- DOM Elements ---
      const hudLevel = document.getElementById('hud-level');
      const hudScore = document.getElementById('hud-score');
      const hudTargetLabel = document.getElementById('hud-target-label');
      const hudTarget = document.getElementById('hud-target');
      const hudBalls = document.getElementById('hud-balls');
      const hudCombo = document.getElementById('hud-combo');
      const deliveryBadge = document.getElementById('delivery-badge');
      const deliveryDot = document.getElementById('delivery-dot');
      const deliveryName = document.getElementById('delivery-name');
      const ballFeed = document.getElementById('ball-feed');
      const startBest = document.getElementById('start-best');

      const overlayStart = document.getElementById('overlay-start');
      const overlayPause = document.getElementById('overlay-pause');
      const overlayHelp = document.getElementById('overlay-help');
      const overlayEnd = document.getElementById('overlay-end');

      const btnMode = document.getElementById('btn-mode');
      const btnSound = document.getElementById('btn-sound');
      const btnHelp = document.getElementById('btn-help');
      const btnPause = document.getElementById('btn-pause');
      const btnStartChase = document.getElementById('btn-start-chase');
      const btnStartEndless = document.getElementById('btn-start-endless');
      const btnResume = document.getElementById('btn-resume');
      const btnRestartPause = document.getElementById('btn-restart-pause');
      const btnCloseHelp = document.getElementById('btn-close-help');
      const btnHelpOk = document.getElementById('btn-help-ok');
      const btnEndPrimary = document.getElementById('btn-end-primary');
      const btnEndSecondary = document.getElementById('btn-end-secondary');
      const btnDrive = document.getElementById('btn-drive');
      const btnLoft = document.getElementById('btn-loft');
      const btnAimLeft = document.getElementById('btn-aim-left');
      const btnAimRight = document.getElementById('btn-aim-right');

      // --- Web Audio Synthesizer (Zero External Assets) ---
      let audioCtx = null;
      let soundEnabled = true;

      function ensureAudio() {
        if (!soundEnabled) return null;
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
        return audioCtx;
      }

      function playTone(freq, type, duration, gainVal, slideTo = null, delay = 0) {
        const ac = ensureAudio();
        if (!ac) return;
        const now = ac.currentTime + delay;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      }

      function playNoise(duration, gainVal, filterFreq = 1200, delay = 0) {
        const ac = ensureAudio();
        if (!ac) return;
        const now = ac.currentTime + delay;
        const bufferSize = Math.floor(ac.sampleRate * duration);
        const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        const src = ac.createBufferSource();
        src.buffer = buffer;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(filterFreq, now);
        const gain = ac.createGain();
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        src.start(now);
      }

      const SFX = {
        batHit(perfect) {
          playTone(perfect ? 320 : 210, 'triangle', 0.12, 0.35, 85);
          playNoise(0.06, perfect ? 0.28 : 0.18, perfect ? 2200 : 1400);
          if (perfect) {
            playTone(660, 'sine', 0.16, 0.18, 980, 0.02);
          }
        },
        swingMiss() {
          playNoise(0.12, 0.12, 700);
        },
        bounce() {
          playTone(150, 'sine', 0.07, 0.15, 70);
        },
        wallBank() {
          playTone(260, 'square', 0.09, 0.14, 160);
          playTone(520, 'sine', 0.14, 0.12, 740, 0.03);
        },
        tankBonk() {
          playTone(190, 'sine', 0.24, 0.35, 115);
          playTone(380, 'triangle', 0.2, 0.18, 290, 0.01);
          playTone(760, 'sine', 0.18, 0.12, 920, 0.04);
        },
        awningBounce() {
          playTone(220, 'sine', 0.22, 0.26, 540);
        },
        glassBreak() {
          playNoise(0.32, 0.35, 4200);
          playTone(1850, 'sawtooth', 0.12, 0.12, 620);
          playTone(2400, 'triangle', 0.16, 0.1, 900, 0.05);
          playTone(1400, 'square', 0.18, 0.09, 400, 0.1);
        },
        stumps() {
          playNoise(0.18, 0.32, 1600);
          playTone(340, 'square', 0.08, 0.2, 140);
          playTone(460, 'square', 0.09, 0.16, 180, 0.06);
          playTone(290, 'triangle', 0.12, 0.16, 110, 0.12);
        },
        cheer(big) {
          const notes = big ? [523, 659, 784, 1046] : [440, 554, 659];
          notes.forEach((n, idx) => playTone(n, 'triangle', 0.2, 0.16, n * 1.03, idx * 0.06));
        },
        wicket() {
          playTone(330, 'sawtooth', 0.18, 0.16, 220);
          playTone(220, 'sawtooth', 0.28, 0.18, 130, 0.14);
        }
      };

      // --- Neighborhood Levels ---
      const LEVELS = [
        {
          name: 'Chai Lane',
          target: 24,
          balls: 12,
          skyTop: '#241744',
          skyBot: '#5c2d5e',
          ground: '#c79a6b',
          groundAlt: '#b88b5e',
          pitch: '#dfc092',
          props: [
            { type: 'tank', x: 165, y: 120, r: 30, label: '+3 TANK' },
            { type: 'awning', x: 755, y: 215, w: 72, h: 42, label: 'BOUNCE' },
            { type: 'window', x: 740, y: 82, w: 78, h: 24, label: 'WINDOW!' },
            { type: 'wall', x: 64, y: 230, w: 22, h: 150, label: '+2 BANK' },
            { type: 'wall', x: 814, y: 310, w: 22, h: 140, label: '+2 BANK' }
          ],
          fielders: [
            { x: 250, y: 250, homeX: 250, homeY: 250, speed: 125, color: '#ef4444' },
            { x: 650, y: 265, homeX: 650, homeY: 265, speed: 125, color: '#3b82f6' },
            { x: 450, y: 155, homeX: 450, homeY: 155, speed: 115, color: '#10b981' }
          ]
        },
        {
          name: 'Monsoon Terrace',
          target: 36,
          balls: 12,
          skyTop: '#162447',
          skyBot: '#2e4c73',
          ground: '#8f969e',
          groundAlt: '#808890',
          pitch: '#c9b79c',
          props: [
            { type: 'tank', x: 725, y: 125, r: 30, label: '+3 TANK' },
            { type: 'tank', x: 180, y: 135, r: 26, label: '+3 TANK' },
            { type: 'awning', x: 120, y: 295, w: 66, h: 46, label: 'BOUNCE' },
            { type: 'window', x: 412, y: 80, w: 76, h: 24, label: 'WINDOW!' },
            { type: 'wall', x: 64, y: 160, w: 22, h: 110, label: '+2 BANK' },
            { type: 'wall', x: 814, y: 240, w: 22, h: 165, label: '+2 BANK' }
          ],
          fielders: [
            { x: 220, y: 230, homeX: 220, homeY: 230, speed: 140, color: '#f97316' },
            { x: 680, y: 230, homeX: 680, homeY: 230, speed: 140, color: '#06b6d4' },
            { x: 310, y: 365, homeX: 310, homeY: 365, speed: 135, color: '#ec4899' },
            { x: 590, y: 365, homeX: 590, homeY: 365, speed: 135, color: '#8b5cf6' }
          ]
        },
        {
          name: 'Sunset Skyline',
          target: 48,
          balls: 12,
          skyTop: '#31123a',
          skyBot: '#a83c4b',
          ground: '#a97b58',
          groundAlt: '#9a6d4b',
          pitch: '#e0c08f',
          props: [
            { type: 'tank', x: 450, y: 118, r: 30, label: '+3 TANK' },
            { type: 'awning', x: 145, y: 225, w: 68, h: 42, label: 'BOUNCE' },
            { type: 'awning', x: 755, y: 225, w: 68, h: 42, label: 'BOUNCE' },
            { type: 'window', x: 220, y: 80, w: 74, h: 24, label: 'WINDOW!' },
            { type: 'window', x: 606, y: 80, w: 74, h: 24, label: 'WINDOW!' },
            { type: 'wall', x: 64, y: 295, w: 22, h: 155, label: '+2 BANK' },
            { type: 'wall', x: 814, y: 295, w: 22, h: 155, label: '+2 BANK' }
          ],
          fielders: [
            { x: 205, y: 270, homeX: 205, homeY: 270, speed: 152, color: '#ef4444' },
            { x: 695, y: 270, homeX: 695, homeY: 270, speed: 152, color: '#3b82f6' },
            { x: 330, y: 185, homeX: 330, homeY: 185, speed: 148, color: '#10b981' },
            { x: 570, y: 185, homeX: 570, homeY: 185, speed: 148, color: '#f59e0b' }
          ]
        }
      ];

      // --- Delivery Types ---
      const DELIVERIES = [
        { id: 'fast', name: 'FAST SEAM', color: '#f43f5e', speed: 390, pitchY: 435, spin: 0, bounceVz: 165 },
        { id: 'spin', name: 'GOOGLY SPIN', color: '#a855f7', speed: 315, pitchY: 425, spin: 125, bounceVz: 155 },
        { id: 'bouncer', name: 'BOUNCER', color: '#f59e0b', speed: 365, pitchY: 360, spin: 0, bounceVz: 255 },
        { id: 'yorker', name: 'YORKER', color: '#06b6d4', speed: 410, pitchY: 492, spin: 0, bounceVz: 95 },
        { id: 'slow', name: 'KNUCKLEBALL', color: '#10b981', speed: 255, pitchY: 440, spin: -65, bounceVz: 140 }
      ];

      // --- Game State ---
      const state = {
        screen: 'start', // 'start' | 'playing' | 'paused' | 'ended'
        mode: 'chase', // 'chase' | 'endless'
        levelIdx: 0,
        runs: 0,
        wickets: 0,
        maxWickets: 3,
        ballsLeft: 12,
        ballsBowled: 0,
        target: 24,
        combo: 1,
        ricochetCount: 0,
        sixes: 0,
        bestScore: 0,
        recentBalls: [],
        phase: 'ready', // 'ready' | 'bowled' | 'hit' | 'resolved'
        phaseTimer: 0,
        shake: 0,
        aimAngle: -Math.PI / 2, // straight upfield
        keys: { left: false, right: false },
        batter: {
          x: 450,
          y: 505,
          swingTimer: 0,
          swingType: 'drive', // 'drive' | 'loft'
          swingAttempted: false
        },
        bowler: {
          x: 450,
          y: 235,
          runup: 0
        },
        stumpsBroken: false,
        stumpPieces: [],
        delivery: null,
        ball: {
          active: false,
          x: 450,
          y: 235,
          z: 36,
          vx: 0,
          vy: 0,
          vz: 0,
          bounces: 0,
          pitched: false,
          spin: 0,
          bounceVz: 150,
          pitchX: 450,
          pitchY: 430,
          bonusRuns: 0,
          hitProps: new Set(),
          trail: []
        },
        props: [],
        fielders: [],
        particles: [],
        popups: []
      };

      // Load Best Score safely
      try {
        const saved = localStorage.getItem('gully_ricochet_best');
        if (saved) state.bestScore = parseInt(saved, 10) || 0;
      } catch (_) {}
      startBest.textContent = `Best Score: ${state.bestScore}`;

      function saveBestScore() {
        if (state.runs > state.bestScore) {
          state.bestScore = state.runs;
          try { localStorage.setItem('gully_ricochet_best', String(state.bestScore)); } catch (_) {}
          startBest.textContent = `Best Score: ${state.bestScore}`;
        }
      }

      // --- Helpers ---
      function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

      function addPopup(text, x, y, color = '#fbbf24', size = 22) {
        state.popups.push({ text, x, y, color, size, life: 1.25, maxLife: 1.25 });
      }

      function spawnParticles(x, y, color, count = 14, speed = 180) {
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = speed * (0.35 + Math.random() * 0.85);
          state.particles.push({
            x, y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            r: 2.5 + Math.random() * 4,
            color,
            life: 0.45 + Math.random() * 0.4,
            maxLife: 0.85
          });
        }
      }

      function loadLevel(idx) {
        const lvl = LEVELS[idx % LEVELS.length];
        state.levelIdx = idx;
        state.target = state.mode === 'chase' ? lvl.target + Math.floor(idx / LEVELS.length) * 14 : 0;
        state.ballsLeft = lvl.balls;
        state.ballsBowled = 0;
        state.runs = 0;
        state.wickets = 0;
        state.combo = 1;
        state.ricochetCount = 0;
        state.sixes = 0;
        state.recentBalls = [];
        state.props = lvl.props.map(p => ({ ...p, flash: 0, broken: false }));
        state.fielders = lvl.fielders.map(f => ({ ...f, diveTimer: 0 }));
        resetForNextBall(0.8);
        updateHUD();
      }

      function resetForNextBall(delay = 1.0) {
        state.phase = 'ready';
        state.phaseTimer = delay;
        state.stumpsBroken = false;
        state.stumpPieces = [];
        state.batter.swingTimer = 0;
        state.batter.swingAttempted = false;
        state.ball.active = false;
        state.ball.trail = [];
        state.ball.bonusRuns = 0;
        state.ball.hitProps = new Set();
        state.fielders.forEach(f => {
          f.x = f.homeX;
          f.y = f.homeY;
          f.diveTimer = 0;
        });
        deliveryBadge.style.opacity = '0';
      }

      function startDelivery() {
        const pool = state.levelIdx === 0 && state.ballsBowled < 2
          ? [DELIVERIES[0], DELIVERIES[4]]
          : DELIVERIES;
        const del = pool[Math.floor(Math.random() * pool.length)];
        const spinDir = Math.random() < 0.5 ? -1 : 1;
        const levelBoost = 1 + Math.min(0.28, state.levelIdx * 0.08 + (state.mode === 'endless' ? state.ballsBowled * 0.008 : 0));

        state.delivery = del;
        state.phase = 'bowled';
        state.batter.swingAttempted = false;

        const pitchX = 450 + (Math.random() - 0.5) * 34;
        const pitchY = del.pitchY + (Math.random() - 0.5) * 16;
        const speed = del.speed * levelBoost;

        state.ball.active = true;
        state.ball.x = 450 + (Math.random() - 0.5) * 20;
        state.ball.y = 240;
        state.ball.z = 38;
        state.ball.bounces = 0;
        state.ball.pitched = false;
        state.ball.spin = del.spin * spinDir;
        state.ball.bounceVz = del.bounceVz;
        state.ball.pitchX = pitchX;
        state.ball.pitchY = pitchY;
        state.ball.bonusRuns = 0;
        state.ball.hitProps = new Set();
        state.ball.trail = [];

        const distY = pitchY - state.ball.y;
        const timeToPitch = distY / speed;
        state.ball.vx = (pitchX - state.ball.x) / timeToPitch;
        state.ball.vy = speed;
        // Solve z(t) = z0 + vz*t - 0.5*g*t^2 = 0 at t = timeToPitch
        const g = 560;
        state.ball.vz = (0.5 * g * timeToPitch * timeToPitch - state.ball.z) / timeToPitch;

        deliveryDot.style.backgroundColor = del.color;
        deliveryName.textContent = del.name;
        deliveryBadge.style.opacity = '1';
      }

      function attemptSwing(type) {
        if (state.screen !== 'playing') return;
        ensureAudio();
        if (state.phase !== 'bowled' || state.batter.swingAttempted) return;

        state.batter.swingAttempted = true;
        state.batter.swingType = type;
        state.batter.swingTimer = 0.28;

        const dy = state.ball.y - 498;
        const dx = Math.abs(state.ball.x - state.batter.x);
        const absDy = Math.abs(dy);

        // Generous yet skill-rewarding timing window
        if (absDy > 62 || dx > 66) {
          SFX.swingMiss();
          addPopup(dy < 0 ? 'TOO EARLY!' : 'TOO LATE!', state.batter.x, state.batter.y - 45, '#94a3b8', 17);
          return;
        }

        let quality = 'GOOD';
        let powerMult = 1.0;
        let angleJitter = 0;

        if (absDy <= 18 && dx <= 38) {
          quality = 'PERFECT';
          powerMult = 1.24;
          state.shake = 7;
          spawnParticles(state.ball.x, state.ball.y - state.ball.z * 0.6, '#fde047', 22, 230);
          addPopup('SWEET SPOT!', state.batter.x, state.batter.y - 54, '#fde047', 23);
        } else if (absDy <= 38) {
          quality = 'GOOD';
          powerMult = 1.0;
          angleJitter = (dy / 38) * 0.14;
          spawnParticles(state.ball.x, state.ball.y - state.ball.z * 0.6, '#ffffff', 12, 160);
        } else {
          quality = 'EDGE';
          powerMult = 0.72;
          angleJitter = (dy > 0 ? 1 : -1) * 0.34;
          addPopup('EDGED!', state.batter.x, state.batter.y - 45, '#fb923c', 18);
        }

        SFX.batHit(quality === 'PERFECT');

        const shotAngle = state.aimAngle + angleJitter;
        const baseSpeed = type === 'loft' ? 495 : 535;
        const finalSpeed = baseSpeed * powerMult;

        state.phase = 'hit';
        state.ball.vx = Math.cos(shotAngle) * finalSpeed;
        state.ball.vy = Math.sin(shotAngle) * finalSpeed;
        state.ball.vz = type === 'loft' ? (290 * powerMult) : (72 * powerMult);
        state.ball.bounces = 0;
        state.ball.spin = 0;
        state.ball.bonusRuns = 0;
        state.ball.hitProps = new Set();
        deliveryBadge.style.opacity = '0';
      }

      function recordBallOutcome(runsAwarded, isWicket, badgeText, badgeColor, popupText, popupColor) {
        if (state.phase === 'resolved') return;
        state.phase = 'resolved';
        state.ball.active = false;
        state.ballsBowled += 1;
        if (state.mode === 'chase') {
          state.ballsLeft = Math.max(0, state.ballsLeft - 1);
        }

        if (isWicket) {
          state.wickets += 1;
          state.combo = 1;
          SFX.wicket();
        } else {
          const totalRuns = runsAwarded;
          state.runs += totalRuns;
          if (runsAwarded >= 6) state.sixes += 1;
          if (totalRuns >= 4) {
            SFX.cheer(totalRuns >= 6);
          }
          if (state.ball.bonusRuns > 0) {
            state.combo = Math.min(4, state.combo + 1);
          } else if (totalRuns === 0) {
            state.combo = 1;
          }
        }

        state.recentBalls.push({ text: badgeText, color: badgeColor });
        if (state.recentBalls.length > 8) state.recentBalls.shift();

        if (popupText) {
          addPopup(popupText, WORLD_W / 2, 270, popupColor || '#fbbf24', 30);
        }

        saveBestScore();
        updateHUD();

        // Check End Conditions
        const wonChase = state.mode === 'chase' && state.runs >= state.target;
        const outOfWickets = state.wickets >= state.maxWickets;
        const outOfBalls = state.mode === 'chase' && state.ballsLeft <= 0;

        if (wonChase || outOfWickets || outOfBalls) {
          state.phaseTimer = 1.35;
          setTimeout(() => {
            if (state.screen === 'playing') showEndScreen(wonChase);
          }, 1250);
        } else {
          state.phaseTimer = 1.25;
        }
      }

      function showEndScreen(wonChase) {
        state.screen = 'ended';
        const lvl = LEVELS[state.levelIdx % LEVELS.length];
        const endBadge = document.getElementById('end-badge');
        const endTitle = document.getElementById('end-title');
        const endSub = document.getElementById('end-subtitle');
        document.getElementById('end-runs').textContent = state.runs;
        document.getElementById('end-ricochets').textContent = state.ricochetCount;
        document.getElementById('end-sixes').textContent = state.sixes;

        if (state.mode === 'chase' && wonChase) {
          endBadge.textContent = 'TARGET CHASED!';
          endBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider mb-2 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30';
          endTitle.textContent = `${lvl.name} Conquered!`;
          endSub.textContent = `You smashed ${state.runs} runs with ${state.ballsLeft} ball${state.ballsLeft === 1 ? '' : 's'} to spare.`;
          btnEndPrimary.textContent = 'NEXT NEIGHBORHOOD';
          btnEndPrimary.dataset.action = 'next';
          SFX.cheer(true);
        } else if (state.mode === 'endless') {
          endBadge.textContent = 'INNINGS OVER';
          endBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider mb-2 bg-amber-500/20 text-amber-300 border border-amber-400/30';
          endTitle.textContent = `Final Score: ${state.runs}`;
          endSub.textContent = `Best Endless Score: ${state.bestScore} · ${state.ballsBowled} balls faced.`;
          btnEndPrimary.textContent = 'PLAY AGAIN';
          btnEndPrimary.dataset.action = 'retry';
        } else {
          endBadge.textContent = state.wickets >= state.maxWickets ? 'ALL OUT!' : 'OUT OF BALLS!';
          endBadge.className = 'inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider mb-2 bg-rose-500/20 text-rose-300 border border-rose-400/30';
          endTitle.textContent = `Short by ${Math.max(1, state.target - state.runs)} Runs`;
          endSub.textContent = `Try banking off walls or bonking the Blue Tank for bonus runs!`;
          btnEndPrimary.textContent = 'RETRY LEVEL';
          btnEndPrimary.dataset.action = 'retry';
        }

        overlayEnd.classList.remove('hidden');
      }

      function updateHUD() {
        const lvl = LEVELS[state.levelIdx % LEVELS.length];
        hudLevel.textContent = state.mode === 'chase'
          ? `Level ${state.levelIdx + 1} · ${lvl.name}`
          : `Endless · ${lvl.name}`;
        hudScore.textContent = `${state.runs}/${state.wickets}`;
        if (state.mode === 'chase') {
          hudTargetLabel.textContent = 'Target';
          hudTarget.textContent = state.target;
          hudBalls.textContent = state.ballsLeft;
        } else {
          hudTargetLabel.textContent = 'Best';
          hudTarget.textContent = state.bestScore;
          hudBalls.textContent = `${Math.floor(state.ballsBowled / 6)}.${state.ballsBowled % 6}`;
        }
        hudCombo.textContent = `x${state.combo}`;
        btnMode.textContent = state.mode === 'chase' ? 'Chase' : 'Endless';

        ballFeed.innerHTML = '';
        state.recentBalls.forEach(b => {
          const el = document.createElement('div');
          el.className = 'w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black shadow border border-white/20';
          el.style.backgroundColor = b.color;
          el.textContent = b.text;
          ballFeed.appendChild(el);
        });
      }

      // --- Physics Update ---
      function update(dt) {
        if (state.screen !== 'playing') return;

        // Keyboard Aiming
        const aimSpeed = 2.4;
        if (state.keys.left) state.aimAngle -= aimSpeed * dt;
        if (state.keys.right) state.aimAngle += aimSpeed * dt;
        state.aimAngle = clamp(state.aimAngle, -Math.PI + 0.22, -0.22);

        // Subtle batter footwork aligned slightly with aim
        const targetBatterX = 450 + Math.cos(state.aimAngle) * 26;
        state.batter.x += (targetBatterX - state.batter.x) * Math.min(1, dt * 10);

        if (state.batter.swingTimer > 0) {
          state.batter.swingTimer = Math.max(0, state.batter.swingTimer - dt);
        }
        if (state.shake > 0) {
          state.shake = Math.max(0, state.shake - dt * 26);
        }

        // Update Props flash
        state.props.forEach(p => {
          if (p.flash > 0) p.flash = Math.max(0, p.flash - dt * 2.5);
        });

        // Update Particles
        for (let i = state.particles.length - 1; i >= 0; i--) {
          const p = state.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy *= 0.94;
          p.life -= dt;
          if (p.life <= 0) state.particles.splice(i, 1);
        }

        // Update Stump Pieces
        state.stumpPieces.forEach(sp => {
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.rot += sp.vrot * dt;
          sp.vx *= 0.96;
          sp.vy *= 0.96;
        });

        // Update Popups
        for (let i = state.popups.length - 1; i >= 0; i--) {
          const pop = state.popups[i];
          pop.y -= 36 * dt;
          pop.life -= dt;
          if (pop.life <= 0) state.popups.splice(i, 1);
        }

        // Phase Machine
        if (state.phase === 'ready') {
          state.phaseTimer -= dt;
          if (state.phaseTimer <= 0) startDelivery();
          return;
        }

        if (state.phase === 'resolved') {
          state.phaseTimer -= dt;
          if (state.phaseTimer <= 0 && state.screen === 'playing') {
            resetForNextBall(0.55);
          }
          return;
        }

        // Active Ball Physics
        const b = state.ball;
        if (!b.active) return;

        const g = 560;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vz -= g * dt;
        b.z += b.vz * dt;

        // Trail
        b.trail.push({ x: b.x, y: b.y, z: b.z });
        if (b.trail.length > 16) b.trail.shift();

        // Ground Bounce
        if (b.z <= 0) {
          b.z = 0;
          if (state.phase === 'bowled') {
            if (!b.pitched) {
              b.pitched = true;
              b.vz = b.bounceVz;
              b.vx += b.spin; // Apply spin turn after pitching!
              SFX.bounce();
              spawnParticles(b.x, b.y, '#e2c99e', 8, 90);
            } else {
              b.vz = Math.abs(b.vz) * 0.55;
            }
          } else if (state.phase === 'hit') {
            b.bounces += 1;
            b.vz = Math.abs(b.vz) * 0.58;
            b.vx *= 0.86;
            b.vy *= 0.86;
            if (b.vz > 35) {
              SFX.bounce();
              spawnParticles(b.x, b.y, '#d6b285', 6, 75);
            } else {
              b.vz = 0;
            }
          }
        }

        // Bowled Phase: Check Stumps / Past Keeper
        if (state.phase === 'bowled') {
          if (b.y >= 528 && b.y <= 548 && Math.abs(b.x - 450) < 23 && b.z < 34) {
            // BOWLED!
            state.stumpsBroken = true;
            state.shake = 10;
            SFX.stumps();
            state.stumpPieces = [
              { x: 438, y: 534, vx: -85, vy: 50, rot: 0, vrot: -8 },
              { x: 450, y: 534, vx: 15, vy: 95, rot: 0, vrot: 6 },
              { x: 462, y: 534, vx: 90, vy: 55, rot: 0, vrot: 9 }
            ];
            spawnParticles(450, 530, '#fbbf24', 18, 160);
            recordBallOutcome(0, true, 'W', '#e11d48', 'CLEAN BOWLED!', '#fb7185');
            return;
          }
          if (b.y > 590) {
            recordBallOutcome(0, false, '0', '#475569', 'DOT BALL', '#cbd5e1');
            return;
          }
          return;
        }

        // Hit Phase: Check Props, Boundaries & Fielders
        if (state.phase === 'hit') {
          // Ground Friction when rolling
          if (b.z <= 0.5 && b.vz < 20) {
            b.vx *= Math.pow(0.28, dt);
            b.vy *= Math.pow(0.28, dt);
          }

          // 1. Check Props (Water Tanks, Awnings, Windows, Brick Walls)
          for (let i = 0; i < state.props.length; i++) {
            const p = state.props[i];
            if (p.type === 'tank') {
              const dx = b.x - p.x;
              const dy = b.y - p.y;
              const dist = Math.hypot(dx, dy);
              if (dist < p.r + 9 && b.z < 75) {
                const nx = dx / (dist || 1);
                const ny = dy / (dist || 1);
                const dot = b.vx * nx + b.vy * ny;
                b.vx = (b.vx - 2 * dot * nx) * 0.92;
                b.vy = (b.vy - 2 * dot * ny) * 0.92;
                b.x = p.x + nx * (p.r + 11);
                b.y = p.y + ny * (p.r + 11);
                b.vz = Math.max(b.vz, 130);
                p.flash = 1;
                if (!b.hitProps.has(i)) {
                  b.hitProps.add(i);
                  b.bonusRuns += 3;
                  state.ricochetCount += 1;
                  state.shake = 7;
                  SFX.tankBonk();
                  spawnParticles(p.x, p.y, '#38bdf8', 20, 210);
                  addPopup('TANK BONK +3!', p.x, p.y - 26, '#38bdf8', 22);
                }
              }
            } else if (p.type === 'awning') {
              const insideX = b.x > p.x - p.w / 2 && b.x < p.x + p.w / 2;
              const insideY = b.y > p.y - p.h / 2 && b.y < p.y + p.h / 2;
              if (insideX && insideY && b.z < 52) {
                b.vz = 260;
                b.vy = Math.min(b.vy - 120, -280);
                p.flash = 1;
                if (!b.hitProps.has(i)) {
                  b.hitProps.add(i);
                  b.bonusRuns += 1;
                  state.ricochetCount += 1;
                  SFX.awningBounce();
                  spawnParticles(p.x, p.y, '#fb923c', 16, 170);
                  addPopup('AWNING BOOST +1!', p.x, p.y - 24, '#fb923c', 20);
                }
              }
            } else if (p.type === 'window' && !p.broken) {
              const insideX = b.x > p.x - 4 && b.x < p.x + p.w + 4;
              const insideY = b.y > p.y - 10 && b.y < p.y + p.h + 12;
              if (insideX && insideY && b.z > 12) {
                p.broken = true;
                p.flash = 1;
                state.shake = 12;
                SFX.glassBreak();
                spawnParticles(p.x + p.w / 2, p.y + p.h / 2, '#e0f2fe', 28, 250);
                recordBallOutcome(0, true, 'W', '#e11d48', "AUNTIE'S WINDOW! OUT!", '#fda4af');
                return;
              }
            } else if (p.type === 'wall') {
              const insideX = b.x > p.x - 9 && b.x < p.x + p.w + 9;
              const insideY = b.y > p.y - 6 && b.y < p.y + p.h + 6;
              if (insideX && insideY && b.z < 65) {
                b.vx = -b.vx * 0.92;
                b.x = b.x < WORLD_W / 2 ? p.x + p.w + 11 : p.x - 11;
                p.flash = 1;
                if (!b.hitProps.has(i)) {
                  b.hitProps.add(i);
                  b.bonusRuns += 2;
                  state.ricochetCount += 1;
                  state.shake = 5;
                  SFX.wallBank();
                  spawnParticles(b.x, b.y, '#f59e0b', 16, 175);
                  addPopup('WALL BANK +2!', b.x, b.y - 20, '#fbbf24', 20);
                }
              }
            }
          }

          // 2. Check Fielders (Direct Catch, 1-Tip 1-Hand, or Ground Stop)
          const speed = Math.hypot(b.vx, b.vy);
          for (let i = 0; i < state.fielders.length; i++) {
            const f = state.fielders[i];
            const dx = b.x - f.x;
            const dy = b.y - f.y;
            const dist = Math.hypot(dx, dy);

            // Chase ball if in front of batter
            if (b.y < 480 && dist > 8) {
              f.x += (dx / dist) * f.speed * dt;
              f.y += (dy / dist) * f.speed * dt;
              f.x = clamp(f.x, 95, WORLD_W - 95);
              f.y = clamp(f.y, 115, 455);
            }

            if (dist < 22) {
              // Full catch in the air!
              if (b.bounces === 0 && b.z >= 10 && b.z <= 44) {
                f.diveTimer = 0.4;
                spawnParticles(f.x, f.y, '#ef4444', 16, 140);
                recordBallOutcome(0, true, 'W', '#e11d48', 'CAUGHT OUT!', '#fb7185');
                return;
              }
              // Classic Gully Rule: One-Tip One-Hand!
              if (b.bounces === 1 && b.z >= 4 && b.z <= 36 && speed < 440) {
                f.diveTimer = 0.4;
                spawnParticles(f.x, f.y, '#34d399', 16, 140);
                recordBallOutcome(0, true, 'W', '#e11d48', 'ONE-TIP ONE-HAND! OUT!', '#34d399');
                return;
              }
              // Ground Fielding Stop
              if (b.z < 18) {
                const distHit = Math.hypot(b.x - 450, b.y - 505);
                const baseRun = distHit > 270 ? 2 : (distHit > 140 ? 1 : 0);
                const total = baseRun + b.bonusRuns;
                const txt = total > 0 ? `${total} RUN${total > 1 ? 'S' : ''}!` : 'FIELDED! DOT';
                recordBallOutcome(total, false, String(total), total > 0 ? '#0284c7' : '#475569', txt, total > 0 ? '#38bdf8' : '#cbd5e1');
                return;
              }
            }
          }

          // 3. Check Boundaries (Top Parapet, Left/Right Alley Exits)
          if (b.y <= 78) {
            if (b.bounces === 0 && b.z > 24) {
              const total = 6 + b.bonusRuns;
              state.shake = 10;
              spawnParticles(b.x, 78, '#fde047', 34, 280);
              recordBallOutcome(total, false, String(total), '#ea580c', b.bonusRuns > 0 ? `MEGA ${total}!` : 'ROOFTOP SIX!', '#fde047');
            } else {
              const total = 4 + b.bonusRuns;
              state.shake = 6;
              spawnParticles(b.x, 78, '#38bdf8', 22, 220);
              recordBallOutcome(total, false, String(total), '#0284c7', b.bonusRuns > 0 ? `RICOCHET ${total}!` : 'BOUNDARY 4!', '#38bdf8');
            }
            return;
          }

          if (b.x <= 55 || b.x >= WORLD_W - 55) {
            if (b.bounces === 0 && b.z > 28) {
              const total = 6 + b.bonusRuns;
              state.shake = 9;
              spawnParticles(b.x, b.y, '#fde047', 28, 240);
              recordBallOutcome(total, false, String(total), '#ea580c', b.bonusRuns > 0 ? `SUPER ${total}!` : 'ALLEY SIX!', '#fde047');
            } else {
              const total = 4 + b.bonusRuns;
              spawnParticles(b.x, b.y, '#38bdf8', 18, 190);
              recordBallOutcome(total, false, String(total), '#0284c7', b.bonusRuns > 0 ? `BANKED ${total}!` : 'FOUR RUNS!', '#38bdf8');
            }
            return;
          }

          // 4. Ball slowed to a stop
          if (speed < 28 && b.z < 2) {
            const distHit = Math.hypot(b.x - 450, b.y - 505);
            const baseRun = distHit > 300 ? 3 : (distHit > 210 ? 2 : (distHit > 110 ? 1 : 0));
            const total = baseRun + b.bonusRuns;
            recordBallOutcome(total, false, String(total), total > 0 ? '#10b981' : '#475569', total > 0 ? `${total} RUN${total > 1 ? 'S' : ''}!` : 'DOT BALL', '#34d399');
            return;
          }

          // 5. Behind batter edge exit
          if (b.y > WORLD_H + 10) {
            const total = b.bonusRuns;
            recordBallOutcome(total, false, String(total), total > 0 ? '#10b981' : '#475569', total > 0 ? `BONUS ${total}!` : 'BEHIND! DOT', '#cbd5e1');
          }
        }
      }

      // --- Rendering ---
      function resizeCanvas() {
        const parent = canvas.parentElement;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = parent.clientWidth;
        const h = parent.clientHeight;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        viewScale = Math.min(w / WORLD_W, h / WORLD_H);
        viewOffsetX = (w - WORLD_W * viewScale) / 2;
        viewOffsetY = (h - WORLD_H * viewScale) / 2;
        render();
      }

      function render() {
        const parent = canvas.parentElement;
        const w = parent.clientWidth;
        const h = parent.clientHeight;
        const lvl = LEVELS[state.levelIdx % LEVELS.length];

        // Full-bleed sky gradient
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, lvl.skyTop);
        bgGrad.addColorStop(1, lvl.skyBot);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        const sx = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
        const sy = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
        ctx.translate(viewOffsetX + sx, viewOffsetY + sy);
        ctx.scale(viewScale, viewScale);

        // Distant City Rooftop Silhouette
        drawSkyline();

        // Main Courtyard / Terrace Surface
        ctx.fillStyle = lvl.ground;
        roundRect(ctx, 55, 75, WORLD_W - 110, WORLD_H - 95, 18);
        ctx.fill();

        // Subtle Terrace Tile Grid
        ctx.strokeStyle = 'rgba(0,0,0,0.06)';
        ctx.lineWidth = 1;
        for (let gx = 95; gx < WORLD_W - 60; gx += 45) {
          ctx.beginPath();
          ctx.moveTo(gx, 78);
          ctx.lineTo(gx, WORLD_H - 22);
          ctx.stroke();
        }
        for (let gy = 110; gy < WORLD_H - 25; gy += 45) {
          ctx.beginPath();
          ctx.moveTo(58, gy);
          ctx.lineTo(WORLD_W - 58, gy);
          ctx.stroke();
        }

        // Back Parapet Wall (SIX / FOUR Line)
        ctx.fillStyle = '#47364f';
        ctx.fillRect(55, 64, WORLD_W - 110, 18);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(55, 78, WORLD_W - 110, 4);

        // Parapet Label
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.font = '800 10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▲ CLEAR PARAPET FOR MEGA 6 ▲', WORLD_W / 2, 57);

        // Left & Right Boundary Lines
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(60, 82); ctx.lineTo(60, WORLD_H - 30);
        ctx.moveTo(WORLD_W - 60, 82); ctx.lineTo(WORLD_W - 60, WORLD_H - 30);
        ctx.stroke();
        ctx.setLineDash([]);

        // Cricket Pitch Strip
        ctx.fillStyle = lvl.pitch;
        roundRect(ctx, 412, 240, 76, 305, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 2.5;
        // Bowling & Batting Creases
        ctx.beginPath();
        ctx.moveTo(400, 265); ctx.lineTo(500, 265);
        ctx.moveTo(395, 508); ctx.lineTo(505, 508);
        ctx.stroke();

        // Draw Interactive Props
        drawProps();

        // Draw Aim Cone & Sweet-Spot Timing Ring
        drawAimAndTiming();

        // Draw Bowler
        drawBowler();

        // Draw Fielders
        drawFielders();

        // Draw Stumps (behind batter)
        drawStumps();

        // Draw Batter
        drawBatter();

        // Draw Ball (with 2.5D Shadow & Trail)
        drawBall();

        // Draw Particles
        state.particles.forEach(p => {
          ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;

        // Draw Floating Popups
        state.popups.forEach(pop => {
          const alpha = clamp(pop.life / (pop.maxLife * 0.45), 0, 1);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = `900 ${pop.size}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 5;
          ctx.strokeStyle = 'rgba(15, 10, 28, 0.85)';
          ctx.strokeText(pop.text, pop.x, pop.y);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
          ctx.restore();
        });

        ctx.restore();
      }

      function drawSkyline() {
        ctx.fillStyle = 'rgba(18, 12, 34, 0.55)';
        const buildings = [
          [40, 15, 70, 55], [120, 25, 55, 45], [190, 10, 85, 60],
          [300, 22, 65, 48], [535, 18, 80, 52], [635, 8, 90, 62],
          [745, 24, 60, 46], [815, 14, 55, 56]
        ];
        buildings.forEach(([bx, by, bw, bh]) => {
          ctx.fillRect(bx, by, bw, bh);
        });
        // Warm glowing sunset sun
        const sunGrad = ctx.createRadialGradient(450, 40, 8, 450, 40, 65);
        sunGrad.addColorStop(0, 'rgba(253, 224, 71, 0.75)');
        sunGrad.addColorStop(0.5, 'rgba(251, 146, 60, 0.35)');
        sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = sunGrad;
        ctx.beginPath();
        ctx.arc(450, 40, 65, 0, Math.PI * 2);
        ctx.fill();
      }

      function drawProps() {
        state.props.forEach(p => {
          ctx.save();
          if (p.type === 'tank') {
            // Shadow
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.beginPath();
            ctx.ellipse(p.x + 5, p.y + 8, p.r, p.r * 0.85, 0, 0, Math.PI * 2);
            ctx.fill();
            // Blue Sintex-style Water Tank
            const g = ctx.createRadialGradient(p.x - 8, p.y - 8, 4, p.x, p.y, p.r);
            g.addColorStop(0, p.flash > 0 ? '#e0f2fe' : '#38bdf8');
            g.addColorStop(1, '#0369a1');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            // Lid
            ctx.fillStyle = '#0c4a6e';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 0.34, 0, Math.PI * 2);
            ctx.fill();
            // Label
            ctx.fillStyle = '#ffffff';
            ctx.font = '800 10px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.label, p.x, p.y + p.r + 14);
          } else if (p.type === 'awning') {
            const x0 = p.x - p.w / 2;
            const y0 = p.y - p.h / 2;
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            roundRect(ctx, x0 + 4, y0 + 6, p.w, p.h, 8);
            ctx.fill();
            // Striped Chai Stall Awning
            const stripes = 6;
            const sw = p.w / stripes;
            for (let s = 0; s < stripes; s++) {
              ctx.fillStyle = p.flash > 0 ? '#fef08a' : (s % 2 === 0 ? '#f97316' : '#fff7ed');
              ctx.fillRect(x0 + s * sw, y0, sw, p.h);
            }
            ctx.strokeStyle = '#9a3412';
            ctx.lineWidth = 2;
            ctx.strokeRect(x0, y0, p.w, p.h);
            ctx.fillStyle = '#fed7aa';
            ctx.font = '800 10px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.label, p.x, y0 + p.h + 13);
          } else if (p.type === 'window') {
            ctx.fillStyle = p.broken ? '#1e293b' : (p.flash > 0 ? '#ffffff' : '#7dd3fc');
            ctx.fillRect(p.x, p.y, p.w, p.h);
            ctx.strokeStyle = p.broken ? '#f43f5e' : '#f8fafc';
            ctx.lineWidth = 3;
            ctx.strokeRect(p.x, p.y, p.w, p.h);
            if (!p.broken) {
              ctx.beginPath();
              ctx.moveTo(p.x + p.w / 2, p.y); ctx.lineTo(p.x + p.w / 2, p.y + p.h);
              ctx.stroke();
            } else {
              // Cracked glass lines
              ctx.strokeStyle = '#fda4af';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(p.x + 8, p.y + 4); ctx.lineTo(p.x + p.w - 10, p.y + p.h - 4);
              ctx.moveTo(p.x + p.w - 14, p.y + 3); ctx.lineTo(p.x + 14, p.y + p.h - 3);
              ctx.stroke();
            }
            ctx.fillStyle = '#fda4af';
            ctx.font = '800 10px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.broken ? 'SHATTERED!' : 'AUNTIE WINDOW', p.x + p.w / 2, p.y + p.h + 13);
          } else if (p.type === 'wall') {
            ctx.fillStyle = p.flash > 0 ? '#fde047' : '#d97706';
            roundRect(ctx, p.x, p.y, p.w, p.h, 6);
            ctx.fill();
            ctx.strokeStyle = '#fef3c7';
            ctx.lineWidth = 2;
            ctx.stroke();
            // Brick pattern lines
            ctx.strokeStyle = 'rgba(120,53,15,0.45)';
            ctx.lineWidth = 1.5;
            for (let by = p.y + 18; by < p.y + p.h - 8; by += 18) {
              ctx.beginPath();
              ctx.moveTo(p.x + 2, by); ctx.lineTo(p.x + p.w - 2, by);
              ctx.stroke();
            }
            ctx.save();
            ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
            ctx.rotate(p.x < WORLD_W / 2 ? -Math.PI / 2 : Math.PI / 2);
            ctx.fillStyle = '#fffbeb';
            ctx.font = '900 10px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('+2 BANK', 0, 3);
            ctx.restore();
          }
          ctx.restore();
        });
      }

      function drawAimAndTiming() {
        const bx = state.batter.x;
        const by = state.batter.y;

        // Aim Cone
        if (state.phase === 'ready' || state.phase === 'bowled') {
          const len = 140;
          const ax = bx + Math.cos(state.aimAngle) * len;
          const ay = by + Math.sin(state.aimAngle) * len;

          const grad = ctx.createLinearGradient(bx, by, ax, ay);
          grad.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
          grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.arc(bx, by, len, state.aimAngle - 0.16, state.aimAngle + 0.16);
          ctx.closePath();
          ctx.fill();

          // Center aim dotted line
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(ax, ay);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Pitch Bounce Marker & Timing Ring during Bowled phase
        if (state.phase === 'bowled' && state.ball.active) {
          // Bounce spot indicator
          if (!state.ball.pitched) {
            ctx.strokeStyle = state.delivery ? state.delivery.color : '#f43f5e';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(state.ball.pitchX, state.ball.pitchY, 14, 7, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Sweet-spot ring at batter
          const progress = clamp((state.ball.y - 240) / (498 - 240), 0, 1.25);
          const outerR = Math.max(16, 62 * (1 - progress) + 18);
          const inSweet = Math.abs(state.ball.y - 498) <= 22;

          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bx, 498, 20, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = inSweet ? '#fde047' : 'rgba(56, 189, 248, 0.85)';
          ctx.lineWidth = inSweet ? 4 : 2.5;
          ctx.beginPath();
          ctx.arc(bx, 498, outerR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      function drawBowler() {
        const bx = state.bowler.x;
        const by = state.bowler.y;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.ellipse(bx, by + 12, 12, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Jersey
        ctx.fillStyle = '#7c3aed';
        ctx.beginPath();
        ctx.arc(bx, by, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Head
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(bx, by - 12, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      function drawFielders() {
        state.fielders.forEach(f => {
          // Catch radius hint when ball is in play
          if (state.phase === 'hit') {
            ctx.strokeStyle = 'rgba(255,255,255,0.16)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(f.x, f.y, 22, 0, Math.PI * 2);
            ctx.stroke();
          }
          // Shadow
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath();
          ctx.ellipse(f.x, f.y + 11, 11, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          // Body
          ctx.fillStyle = f.color;
          ctx.beginPath();
          ctx.arc(f.x, f.y, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          // Cap/Head
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.arc(f.x, f.y - 10, 6.5, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      function drawStumps() {
        if (!state.stumpsBroken) {
          ctx.fillStyle = '#fef08a';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 1.5;
          [-12, 0, 12].forEach(ox => {
            ctx.fillRect(450 + ox - 2.5, 514, 5, 28);
            ctx.strokeRect(450 + ox - 2.5, 514, 5, 28);
          });
          // Bails
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(438, 512, 11, 3.5);
          ctx.fillRect(451, 512, 11, 3.5);
        } else {
          state.stumpPieces.forEach(sp => {
            ctx.save();
            ctx.translate(sp.x, sp.y);
            ctx.rotate(sp.rot);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(-2.5, -14, 5, 28);
            ctx.restore();
          });
        }
      }

      function drawBatter() {
        const bx = state.batter.x;
        const by = state.batter.y;

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(bx, by + 13, 15, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bat Swing Arc
        ctx.save();
        ctx.translate(bx, by);
        const swingProg = state.batter.swingTimer > 0 ? (1 - state.batter.swingTimer / 0.28) : 0;
        const baseRot = state.aimAngle + Math.PI / 2;
        const batRot = state.batter.swingTimer > 0
          ? baseRot - 1.1 + swingProg * 2.5
          : baseRot - 0.9;
        ctx.rotate(batRot);

        // Bat Handle & Blade
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(6, -2.5, 10, 5);
        ctx.fillStyle = state.batter.swingType === 'loft' && state.batter.swingTimer > 0 ? '#fde047' : '#eab308';
        roundRect(ctx, 15, -5, 30, 10, 3);
        ctx.fill();
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        // Batter Jersey
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.arc(bx, by, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Helmet
        ctx.fillStyle = '#1d4ed8';
        ctx.beginPath();
        ctx.arc(bx, by - 12, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(bx - 5, by - 13, 10, 3);
      }

      function drawBall() {
        const b = state.ball;
        if (!b.active) return;

        // Motion Trail
        for (let i = 0; i < b.trail.length; i++) {
          const t = b.trail[i];
          const frac = (i + 1) / b.trail.length;
          ctx.fillStyle = state.phase === 'hit'
            ? `rgba(253, 224, 71, ${frac * 0.45})`
            : `rgba(244, 63, 94, ${frac * 0.4})`;
          ctx.beginPath();
          ctx.arc(t.x, t.y - t.z * 0.72, 2 + frac * 5.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ground Shadow (scales smaller as ball goes higher)
        const shadowScale = clamp(1 - b.z / 220, 0.35, 1);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 3, 7 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        // Ball Visual Position (2.5D height projection)
        const drawY = b.y - b.z * 0.72;
        const drawR = 6.5 + clamp(b.z / 45, 0, 4.5);

        const ballGrad = ctx.createRadialGradient(b.x - 2, drawY - 2, 1, b.x, drawY, drawR);
        ballGrad.addColorStop(0, '#ffffff');
        ballGrad.addColorStop(0.35, state.phase === 'hit' ? '#facc15' : (state.delivery ? state.delivery.color : '#ef4444'));
        ballGrad.addColorStop(1, state.phase === 'hit' ? '#ea580c' : '#881337');

        ctx.fillStyle = ballGrad;
        ctx.beginPath();
        ctx.arc(b.x, drawY, drawR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      function roundRect(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.lineTo(x + w - r, y);
        c.quadraticCurveTo(x + w, y, x + w, y + r);
        c.lineTo(x + w, y + h - r);
        c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        c.lineTo(x + r, y + h);
        c.quadraticCurveTo(x, y + h, x, y + h - r);
        c.lineTo(x, y + r);
        c.quadraticCurveTo(x, y, x + r, y);
        c.closePath();
      }

      // --- Main Animation Loop ---
      let lastTime = 0;
      let rafId = null;

      function loop(ts) {
        if (!lastTime) lastTime = ts;
        const dt = Math.min(0.05, (ts - lastTime) / 1000);
        lastTime = ts;
        update(dt);
        render();
        rafId = requestAnimationFrame(loop);
      }

      // --- Input Handling ---
      function updateAimFromClientPoint(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        const wx = (clientX - rect.left - viewOffsetX) / viewScale;
        const wy = (clientY - rect.top - viewOffsetY) / viewScale;
        const angle = Math.atan2(wy - state.batter.y, wx - state.batter.x);
        if (wy < state.batter.y + 40) {
          state.aimAngle = clamp(angle, -Math.PI + 0.22, -0.22);
        }
      }

      canvas.addEventListener('pointermove', (e) => {
        if (state.screen === 'playing') {
          updateAimFromClientPoint(e.clientX, e.clientY);
        }
      });

      canvas.addEventListener('pointerdown', (e) => {
        if (state.screen !== 'playing') return;
        updateAimFromClientPoint(e.clientX, e.clientY);
        if (e.button === 2) {
          attemptSwing('loft');
        } else {
          attemptSwing('drive');
        }
      });

      canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('keydown', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keys.left = true;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keys.right = true;
        if (state.screen !== 'playing') return;
        if (e.code === 'Space') {
          e.preventDefault();
          attemptSwing('drive');
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          attemptSwing('loft');
        } else if (e.code === 'Escape' || e.code === 'KeyP') {
          togglePause();
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') state.keys.left = false;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') state.keys.right = false;
      });

      // On-Screen Touch Buttons
      btnDrive.addEventListener('click', () => attemptSwing('drive'));
      btnLoft.addEventListener('click', () => attemptSwing('loft'));

      const bindHold = (btn, keyName) => {
        btn.addEventListener('pointerdown', (e) => { e.preventDefault(); state.keys[keyName] = true; });
        btn.addEventListener('pointerup', () => { state.keys[keyName] = false; });
        btn.addEventListener('pointerleave', () => { state.keys[keyName] = false; });
        btn.addEventListener('pointercancel', () => { state.keys[keyName] = false; });
      };
      bindHold(btnAimLeft, 'left');
      bindHold(btnAimRight, 'right');

      // UI Overlay & Toolbar Buttons
      function startGame(mode, levelIndex = 0) {
        ensureAudio();
        state.mode = mode;
        state.screen = 'playing';
        overlayStart.classList.add('hidden');
        overlayPause.classList.add('hidden');
        overlayEnd.classList.add('hidden');
        overlayHelp.classList.add('hidden');
        loadLevel(levelIndex);
      }

      function togglePause() {
        if (state.screen === 'playing') {
          state.screen = 'paused';
          overlayPause.classList.remove('hidden');
          btnPause.textContent = '▶';
        } else if (state.screen === 'paused') {
          state.screen = 'playing';
          overlayPause.classList.add('hidden');
          btnPause.textContent = '⏸';
          lastTime = 0;
        }
      }

      btnStartChase.addEventListener('click', () => startGame('chase', 0));
      btnStartEndless.addEventListener('click', () => startGame('endless', 0));

      btnMode.addEventListener('click', () => {
        const nextMode = state.mode === 'chase' ? 'endless' : 'chase';
        startGame(nextMode, 0);
      });

      btnSound.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        btnSound.textContent = soundEnabled ? '🔊' : '🔇';
        if (soundEnabled) ensureAudio();
      });

      btnPause.addEventListener('click', () => {
        if (state.screen === 'playing' || state.screen === 'paused') togglePause();
      });
      btnResume.addEventListener('click', () => togglePause());
      btnRestartPause.addEventListener('click', () => startGame(state.mode, state.levelIdx));

      let prevScreenBeforeHelp = 'start';
      function openHelp() {
        if (!overlayHelp.classList.contains('hidden')) return;
        prevScreenBeforeHelp = state.screen;
        if (state.screen === 'playing') state.screen = 'paused';
        overlayHelp.classList.remove('hidden');
      }
      function closeHelp() {
        overlayHelp.classList.add('hidden');
        if (prevScreenBeforeHelp === 'playing') {
          state.screen = 'playing';
          lastTime = 0;
        }
      }
      btnHelp.addEventListener('click', openHelp);
      btnCloseHelp.addEventListener('click', closeHelp);
      btnHelpOk.addEventListener('click', closeHelp);

      btnEndPrimary.addEventListener('click', () => {
        const action = btnEndPrimary.dataset.action;
        if (action === 'next') {
          startGame('chase', state.levelIdx + 1);
        } else {
          startGame(state.mode, state.levelIdx);
        }
      });

      btnEndSecondary.addEventListener('click', () => {
        overlayEnd.classList.add('hidden');
        overlayStart.classList.remove('hidden');
        state.screen = 'start';
      });

      // Init
      window.addEventListener('resize', resizeCanvas);
      window.onload = () => {
        loadLevel(0);
        state.screen = 'start';
        resizeCanvas();
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(loop);
      };
    })();
