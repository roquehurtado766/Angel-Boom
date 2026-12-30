(() => {
  "use strict";

  const VGA_H = 480;
  const GROUND_Y = 408;
  const MAX_LEVELS = 50;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const appEl = document.getElementById("app");

  const hudLevel = document.getElementById("hudLevel");
  const hudScore = document.getElementById("hudScore");
  const hudBest = document.getElementById("hudBest");
  const hudLives = document.getElementById("hudLives");
  const hudShield = document.getElementById("hudShield");
  const hudBar = document.getElementById("hudBar");
  const hudDist = document.getElementById("hudDist");
  const powersHud = document.getElementById("powersHud");

  const overlay = document.getElementById("overlay");
  const levelGrid = document.getElementById("levelGrid");
  const btnPlay = document.getElementById("btnPlay");
  const btnToggleLevels = document.getElementById("btnToggleLevels");
  const btnLevels = document.getElementById("btnLevels");
  const btnAudio = document.getElementById("btnAudio");
  const btnCrt = document.getElementById("btnCrt");
  const btnFull = document.getElementById("btnFull");
  const btnRestart = document.getElementById("btnRestart");

  const heroImg = new Image();
  heroImg.src = "./Polish_20261230_133142327.svg";

  const enemyImg = new Image();
  enemyImg.src = "./Polish_20261230_133321366.svg";

  const storage = {
    get(k, fallback) {
      try {
        const v = localStorage.getItem(k);
        return v === null ? fallback : v;
      } catch {
        return fallback;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch {}
    }
  };

  let audioCtx = null;
  let sfxEnabled = true;
  function playTone(freq, dur = 0.08, type = "square", gainVal = 0.06) {
    if (!sfxEnabled) return;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = gainVal;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  const LANDSCAPES = [
    { name: "DÍA VGA", skyTop: "#1b56b8", skyBot: "#87cefa", hill: "#1d7a46", rail: "#ffe66d" },
    { name: "ATARDECER", skyTop: "#4b1d52", skyBot: "#f27d42", hill: "#5c2747", rail: "#ffd166" },
    { name: "NOCHE CIBER", skyTop: "#090f24", skyBot: "#1b2e5e", hill: "#123b4a", rail: "#4ef2e0" },
    { name: "DESIERTO", skyTop: "#b85d19", skyBot: "#f5c26b", hill: "#9e471c", rail: "#fff3b0" },
    { name: "VOLCÁN", skyTop: "#290b0e", skyBot: "#8c1d18", hill: "#3d1216", rail: "#ff6b35" },
    { name: "GLACIAR", skyTop: "#1b4965", skyBot: "#bee9e8", hill: "#3a7ca5", rail: "#ffffff" }
  ];

  function getLevelConfig(lvl) {
    const enemyCount = Math.min(6, 1 + Math.floor((lvl - 1) / 8));
    const goalDistance = 18000 + (lvl - 1) * 3600;
    const theme = LANDSCAPES[(lvl - 1) % LANDSCAPES.length];
    return { lvl, enemyCount, goalDistance, theme };
  }

  const state = {
    mode: "menu",
    level: 1,
    unlockedLevel: Number(storage.get("angel_boom_unlocked", "1")) || 1,
    score: 0,
    bestScore: Number(storage.get("angel_boom_best", "0")) || 0,
    nextHeartScore: 1000,
    lives: 5,
    hitsTaken: 0,
    cameraX: 0,
    shake: 0,
    bannerTimer: 0,
    floatingTexts: [],
    platforms: [],
    coins: [],
    powerups: [],
    projectiles: [],
    particles: [],
    enemies: [],
    player: {
      x: 120,
      y: GROUND_Y - 76,
      w: 44,
      h: 76,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      jumpsUsed: 0,
      invuln: 0,
      kickTimer: 0,
      shootCd: 0,
      jumpBoostTimer: 0,
      speedBoostTimer: 0,
      shootPowerTimer: 0
    }
  };

  const keys = { left: false, right: false, jump: false, action: false };

  function resizeCanvas() {
    const ratio = window.innerWidth / Math.max(1, window.innerHeight);
    const vgaW = Math.max(640, Math.min(1280, Math.round(VGA_H * ratio)));
    if (canvas.width !== vgaW || canvas.height !== VGA_H) {
      canvas.width = vgaW;
      canvas.height = VGA_H;
    }
  }

  function addFloatingText(text, x, y, color = "#ffe66d") {
    state.floatingTexts.push({ text, x, y, color, life: 1.1 });
  }

  function spawnParticles(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 240;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 4 + Math.random() * 6,
        color,
        life: 0.45 + Math.random() * 0.4
      });
    }
  }

  function buildLevel(lvl) {
    const cfg = getLevelConfig(lvl);
    state.level = lvl;
    state.cameraX = 0;
    state.bannerTimer = 2.4;
    state.platforms = [];
    state.coins = [];
    state.powerups = [];
    state.projectiles = [];
    state.particles = [];
    state.floatingTexts = [];

    const p = state.player;
    p.x = 120;
    p.y = GROUND_Y - p.h;
    p.vx = 0;
    p.vy = 0;
    p.facing = 1;
    p.grounded = true;
    p.jumpsUsed = 0;
    p.invuln = 1.0;

    for (let x = 520; x < cfg.goalDistance - 400; x += 310 + ((x * 17) % 130)) {
      const w = 130 + ((x * 13) % 70);
      const y = GROUND_Y - (72 + ((x * 29) % 96));
      state.platforms.push({ x, y, w, h: 22 });

      state.coins.push({ x: x + w * 0.35, y: y - 34, taken: false });
      state.coins.push({ x: x + w * 0.65, y: y - 34, taken: false });
    }

    const powerTypes = ["jump", "speed", "shoot"];
    for (let x = 900; x < cfg.goalDistance - 600; x += 1450) {
      const type = powerTypes[(x / 1450 | 0) % powerTypes.length];
      state.powerups.push({ x, y: GROUND_Y - 125, type, taken: false });
    }

    state.enemies = [];
    for (let i = 0; i < cfg.enemyCount; i++) {
      state.enemies.push({
        x: 520 + i * 260,
        y: GROUND_Y - 56,
        w: 58,
        h: 56,
        vx: 0,
        vy: 0,
        fuse: 3.4 + (i % 3) * 0.7,
        maxFuse: 3.8,
        grounded: true
      });
    }
  }

  function addScore(pts) {
    state.score += pts;
    if (state.score > state.bestScore) {
      state.bestScore = state.score;
      storage.set("angel_boom_best", String(state.bestScore));
    }
    while (state.score >= state.nextHeartScore) {
      state.lives += 1;
      state.nextHeartScore += 1000;
      playTone(880, 0.22, "triangle", 0.09);
      addFloatingText("+1 ♥ (1000 PTS)", state.player.x, state.player.y - 26, "#ff6b9d");
    }
  }

  function registerBombHit(sourceX) {
    const p = state.player;
    if (p.invuln > 0) return;

    state.hitsTaken += 1;
    p.invuln = 1.25;
    p.vx = (p.x < sourceX ? -1 : 1) * 340;
    p.vy = -260;
    state.shake = 12;
    playTone(150, 0.2, "sawtooth", 0.09);

    if (state.hitsTaken >= 3) {
      state.hitsTaken = 0;
      state.lives -= 1;
      addFloatingText("-1 ♥", p.x, p.y - 20, "#ff4d6d");
      if (state.lives <= 0) {
        state.lives = 0;
        state.mode = "gameover";
        showOverlay("GAME OVER", `Llegaste al nivel ${state.level} con ${state.score} pts.`);
      }
    } else {
      addFloatingText(`IMPACTO ${state.hitsTaken}/3`, p.x, p.y - 20, "#ffd166");
    }
  }

  function triggerJump() {
    if (state.mode !== "playing") return;
    const p = state.player;
    const maxJumps = p.jumpBoostTimer > 0 ? 2 : 1;
    if (p.grounded || p.jumpsUsed < maxJumps) {
      p.vy = p.jumpBoostTimer > 0 ? -640 : -555;
      p.grounded = false;
      p.jumpsUsed += 1;
      playTone(460 + p.jumpsUsed * 120, 0.09, "square", 0.06);
    }
  }

  function triggerAction() {
    if (state.mode !== "playing") return;
    const p = state.player;

    let kicked = false;
    for (const e of state.enemies) {
      const dx = e.x - p.x;
      const dy = Math.abs(e.y - p.y);
      if (Math.abs(dx) < 92 && dy < 70) {
        const dir = dx >= 0 ? 1 : -1;
        e.vx = dir * 640;
        e.vy = -260;
        e.fuse = Math.min(e.maxFuse, e.fuse + 1.8);
        kicked = true;
        addScore(75);
        addFloatingText("¡PATADA +75!", e.x, e.y - 16, "#48e59b");
      }
    }
    p.kickTimer = 0.22;
    if (kicked) {
      playTone(620, 0.12, "triangle", 0.08);
      return;
    }

    if (p.shootCd <= 0) {
      p.shootCd = p.shootPowerTimer > 0 ? 0.16 : 0.36;
      state.projectiles.push({
        x: p.x + (p.facing > 0 ? p.w : -14),
        y: p.y + p.h * 0.45,
        vx: p.facing * (p.shootPowerTimer > 0 ? 780 : 620),
        life: 1.4
      });
      playTone(760, 0.06, "square", 0.05);
    }
  }

  function update(dt) {
    if (state.mode !== "playing") return;

    const cfg = getLevelConfig(state.level);
    const p = state.player;

    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
    if (p.shootCd > 0) p.shootCd = Math.max(0, p.shootCd - dt);
    if (p.jumpBoostTimer > 0) p.jumpBoostTimer = Math.max(0, p.jumpBoostTimer - dt);
    if (p.speedBoostTimer > 0) p.speedBoostTimer = Math.max(0, p.speedBoostTimer - dt);
    if (p.shootPowerTimer > 0) p.shootPowerTimer = Math.max(0, p.shootPowerTimer - dt);

    const baseSpeed = p.speedBoostTimer > 0 ? 520 : 370;
    const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (moveDir !== 0) {
      p.facing = moveDir;
      p.vx += moveDir * baseSpeed * 7.5 * dt;
      if (Math.abs(p.vx) > baseSpeed) p.vx = moveDir * baseSpeed;
    } else {
      p.vx *= Math.pow(0.001, dt);
    }

    p.vy += 1480 * dt;
    const prevBottom = p.y + p.h;
    p.x = Math.max(0, p.x + p.vx * dt);
    p.y += p.vy * dt;

    p.grounded = false;
    for (const pl of state.platforms) {
      if (
        p.vy >= 0 &&
        prevBottom <= pl.y + 10 &&
        p.y + p.h >= pl.y &&
        p.x + p.w > pl.x &&
        p.x < pl.x + pl.w
      ) {
        p.y = pl.y - p.h;
        p.vy = 0;
        p.grounded = true;
        p.jumpsUsed = 0;
      }
    }

    if (p.y + p.h >= GROUND_Y) {
      p.y = GROUND_Y - p.h;
      p.vy = 0;
      p.grounded = true;
      p.jumpsUsed = 0;
    }

    for (const c of state.coins) {
      if (!c.taken && Math.hypot(p.x + p.w / 2 - c.x, p.y + p.h / 2 - c.y) < 34) {
        c.taken = true;
        addScore(50);
        playTone(980, 0.06, "sine", 0.05);
      }
    }

    for (const pw of state.powerups) {
      if (!pw.taken && Math.hypot(p.x + p.w / 2 - pw.x, p.y + p.h / 2 - pw.y) < 38) {
        pw.taken = true;
        if (pw.type === "jump") {
          p.jumpBoostTimer = 14;
          addFloatingText("SALTO X2", pw.x, pw.y - 12, "#4ef2e0");
        } else if (pw.type === "speed") {
          p.speedBoostTimer = 14;
          addFloatingText("VELOCIDAD+", pw.x, pw.y - 12, "#ffe66d");
        } else {
          p.shootPowerTimer = 14;
          addFloatingText("DISPARO+", pw.x, pw.y - 12, "#ff7b54");
        }
        playTone(690, 0.16, "triangle", 0.07);
      }
    }

    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      pr.x += pr.vx * dt;
      pr.life -= dt;
      let hit = false;
      for (const e of state.enemies) {
        if (pr.x > e.x && pr.x < e.x + e.w && pr.y > e.y && pr.y < e.y + e.h) {
          e.vx += Math.sign(pr.vx) * 260;
          e.fuse = Math.min(e.maxFuse, e.fuse + 0.8);
          spawnParticles(pr.x, pr.y, 8, "#ff595e");
          addScore(25);
          hit = true;
          break;
        }
      }
      if (hit || pr.life <= 0) state.projectiles.splice(i, 1);
    }

    const chaseSpeed = 235 + Math.min(130, state.level * 2.5);
    for (const e of state.enemies) {
      const dir = p.x >= e.x ? 1 : -1;
      e.vx += dir * 560 * dt;
      if (Math.abs(e.vx) > chaseSpeed) e.vx = dir * chaseSpeed;

      e.vy += 1400 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      if (e.y + e.h >= GROUND_Y) {
        e.y = GROUND_Y - e.h;
        e.vy = 0;
        e.grounded = true;
      }
      if (e.grounded && Math.abs(p.y - e.y) > 45 && Math.random() < dt * 2.2) {
        e.vy = -520;
        e.grounded = false;
      }

      e.fuse -= dt;
      const dist = Math.hypot(p.x + p.w / 2 - (e.x + e.w / 2), p.y + p.h / 2 - (e.y + e.h / 2));
      if (e.fuse <= 0 || dist < 44) {
        spawnParticles(e.x + e.w / 2, e.y + e.h / 2, 26, "#ff3b30");
        state.shake = 14;
        playTone(110, 0.25, "sawtooth", 0.1);
        if (dist < 115) registerBombHit(e.x + e.w / 2);

        e.x = Math.max(240, p.x + (Math.random() < 0.5 ? -420 : 520));
        e.y = GROUND_Y - e.h;
        e.vx = 0;
        e.vy = 0;
        e.fuse = e.maxFuse;
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 460 * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    const targetCam = Math.max(0, p.x - canvas.width * 0.34);
    state.cameraX += (targetCam - state.cameraX) * Math.min(1, dt * 8);

    if (p.x >= cfg.goalDistance) {
      addScore(500);
      if (state.level < MAX_LEVELS) {
        state.unlockedLevel = Math.max(state.unlockedLevel, state.level + 1);
        storage.set("angel_boom_unlocked", String(state.unlockedLevel));
        buildLevel(state.level + 1);
        addFloatingText(`¡NIVEL ${state.level}!`, p.x, p.y - 40, "#48e59b");
      } else {
        state.mode = "victory";
        showOverlay("¡VICTORIA TOTAL!", `Completaste los 50 niveles con ${state.score} pts.`);
      }
    }

    syncHud(cfg.goalDistance);
  }

  function syncHud(goalDistance) {
    const p = state.player;
    const pct = Math.max(0, Math.min(100, Math.round((p.x / goalDistance) * 100)));
    hudLevel.textContent = String(state.level);
    hudScore.textContent = String(state.score);
    hudBest.textContent = String(state.bestScore);
    hudLives.textContent = String(state.lives);
    hudShield.textContent = `ESC ${state.hitsTaken}/3`;
    hudShield.style.borderColor = state.hitsTaken === 2 ? "#ff4d6d" : "rgba(255,255,255,0.28)";
    hudBar.style.width = `${pct}%`;
    hudDist.textContent = `${pct}%`;

    const chips = [];
    if (p.jumpBoostTimer > 0) chips.push(`SALTO ${p.jumpBoostTimer.toFixed(1)}s`);
    if (p.speedBoostTimer > 0) chips.push(`VEL ${p.speedBoostTimer.toFixed(1)}s`);
    if (p.shootPowerTimer > 0) chips.push(`TIRO ${p.shootPowerTimer.toFixed(1)}s`);
    powersHud.innerHTML = chips.map((c) => `<span class="power-chip">${c}</span>`).join("");
  }

  function drawSpriteOrFallback(img, x, y, w, h, fallbackColor, label) {
    if (img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, x, y, w, h);
    } else {
      ctx.fillStyle = fallbackColor;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#111";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 11px monospace";
      ctx.fillText(label, x + 4, y + h / 2);
    }
  }

  function render() {
    const cfg = getLevelConfig(state.level);
    const theme = cfg.theme;

    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    grad.addColorStop(0, theme.skyTop);
    grad.addColorStop(1, theme.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 82px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText("ÁNGEL BOOM", canvas.width * 0.5, 210);
    ctx.restore();

    ctx.fillStyle = theme.hill;
    const hillOffset = -(state.cameraX * 0.25) % 240;
    for (let x = hillOffset - 240; x < canvas.width + 240; x += 240) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x + 120, GROUND_Y - 120);
      ctx.lineTo(x + 240, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "#1d222b";
    ctx.fillRect(0, GROUND_Y, canvas.width, VGA_H - GROUND_Y);
    ctx.fillStyle = theme.rail;
    ctx.fillRect(0, GROUND_Y, canvas.width, 6);

    ctx.save();
    ctx.translate(-state.cameraX, 0);

    for (const pl of state.platforms) {
      if (pl.x + pl.w < state.cameraX - 40 || pl.x > state.cameraX + canvas.width + 40) continue;
      ctx.fillStyle = "#2b3648";
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.fillStyle = theme.rail;
      ctx.fillRect(pl.x, pl.y, pl.w, 5);
      ctx.strokeStyle = "#0a0e14";
      ctx.lineWidth = 2;
      ctx.strokeRect(pl.x, pl.y, pl.w, pl.h);
    }

    const gx = cfg.goalDistance;
    ctx.fillStyle = "#ffe66d";
    ctx.fillRect(gx, GROUND_Y - 150, 12, 150);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(gx + 12, GROUND_Y - 150, 74, 42);
    ctx.fillStyle = "#07110a";
    ctx.font = "bold 16px monospace";
    ctx.fillText("META", gx + 24, GROUND_Y - 123);

    for (const c of state.coins) {
      if (c.taken) continue;
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(c.x, c.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8a5a00";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (const pw of state.powerups) {
      if (pw.taken) continue;
      const color = pw.type === "jump" ? "#4ef2e0" : pw.type === "speed" ? "#ffe66d" : "#ff7b54";
      ctx.fillStyle = color;
      ctx.fillRect(pw.x - 15, pw.y - 15, 30, 30);
      ctx.strokeStyle = "#090d14";
      ctx.lineWidth = 2;
      ctx.strokeRect(pw.x - 15, pw.y - 15, 30, 30);
    }

    ctx.fillStyle = "#fff07c";
    for (const pr of state.projectiles) {
      ctx.fillRect(pr.x, pr.y, 16, 6);
    }

    for (const e of state.enemies) {
      drawSpriteOrFallback(enemyImg, e.x, e.y, e.w, e.h, "#d62828", "TNT");
      const ratio = Math.max(0, e.fuse / e.maxFuse);
      ctx.fillStyle = "#111";
      ctx.fillRect(e.x, e.y - 12, e.w, 7);
      ctx.fillStyle = ratio < 0.35 ? "#ff2e63" : "#ffb703";
      ctx.fillRect(e.x, e.y - 12, e.w * ratio, 7);
    }

    const p = state.player;
    if (p.invuln <= 0 || Math.floor(p.invuln * 14) % 2 === 0) {
      drawSpriteOrFallback(heroImg, p.x, p.y, p.w, p.h, "#2a9d8f", "ANGEL");
      if (p.kickTimer > 0) {
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.fillRect(p.facing > 0 ? p.x + p.w : p.x - 24, p.y + p.h - 24, 24, 14);
      }
    }

    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }

    ctx.font = "bold 15px monospace";
    for (const ft of state.floatingTexts) {
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore();

    if (state.bannerTimer > 0) {
      ctx.fillStyle = "rgba(10, 14, 24, 0.72)";
      ctx.fillRect(canvas.width * 0.5 - 190, 92, 380, 56);
      ctx.strokeStyle = "#48e59b";
      ctx.lineWidth = 2;
      ctx.strokeRect(canvas.width * 0.5 - 190, 92, 380, 56);
      ctx.fillStyle = "#5cf2a6";
      ctx.font = "bold 24px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`ÁNGEL BOOM — NIVEL ${state.level}`, canvas.width * 0.5, 128);
      ctx.textAlign = "left";
    }

    ctx.restore();
  }

  function showOverlay(title, subtitle) {
    overlay.querySelector(".title").textContent = title;
    overlay.querySelector(".subtitle").textContent = subtitle;
    overlay.classList.remove("hidden");
  }

  function startGame(lvl = state.level) {
    state.score = 0;
    state.nextHeartScore = 1000;
    state.lives = 5;
    state.hitsTaken = 0;
    state.mode = "playing";
    buildLevel(lvl);
    overlay.classList.add("hidden");
    levelGrid.classList.add("hidden");
    syncHud(getLevelConfig(lvl).goalDistance);
  }

  function buildLevelGrid() {
    levelGrid.innerHTML = "";
    for (let i = 1; i <= MAX_LEVELS; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = String(i);
      const unlocked = i <= state.unlockedLevel;
      btn.className = `lvl-btn ${unlocked ? "unlocked" : ""}`;
      btn.addEventListener("click", () => startGame(i));
      levelGrid.appendChild(btn);
    }
  }

  function bindHold(el, onDown, onUp) {
    const down = (e) => {
      e.preventDefault();
      el.classList.add("active");
      onDown();
    };
    const up = (e) => {
      e.preventDefault();
      el.classList.remove("active");
      onUp();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", up);
  }

  bindHold(document.getElementById("btnLeft"), () => { keys.left = true; }, () => { keys.left = false; });
  bindHold(document.getElementById("btnRight"), () => { keys.right = true; }, () => { keys.right = false; });
  bindHold(document.getElementById("btnA"), () => { keys.jump = true; triggerJump(); }, () => { keys.jump = false; });
  bindHold(document.getElementById("btnB"), () => { keys.action = true; triggerAction(); }, () => { keys.action = false; });

  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space", " "].includes(e.key)) e.preventDefault();
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") keys.left = true;
    if (k === "arrowright" || k === "d") keys.right = true;
    if (k === "arrowup" || k === "w" || e.code === "Space") {
      if (!keys.jump) triggerJump();
      keys.jump = true;
    }
    if (k === "x" || k === "j" || k === "b") {
      if (!keys.action) triggerAction();
      keys.action = true;
    }
  });

  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") keys.left = false;
    if (k === "arrowright" || k === "d") keys.right = false;
    if (k === "arrowup" || k === "w" || e.code === "Space") keys.jump = false;
    if (k === "x" || k === "j" || k === "b") keys.action = false;
  });

  btnPlay.addEventListener("click", () => startGame(state.level));
  btnRestart.addEventListener("click", () => startGame(state.level));
  btnToggleLevels.addEventListener("click", () => {
    buildLevelGrid();
    levelGrid.classList.toggle("hidden");
  });
  btnLevels.addEventListener("click", () => {
    state.mode = "menu";
    buildLevelGrid();
    levelGrid.classList.remove("hidden");
    showOverlay("ÁNGEL BOOM", "Selecciona un nivel desbloqueado.");
  });
  btnAudio.addEventListener("click", () => {
    sfxEnabled = !sfxEnabled;
    btnAudio.textContent = `SFX: ${sfxEnabled ? "ON" : "OFF"}`;
  });
  btnCrt.addEventListener("click", () => {
    const on = appEl.classList.toggle("crt-on");
    btnCrt.textContent = `CRT: ${on ? "ON" : "OFF"}`;
  });
  btnFull.addEventListener("click", () => {
    if (!document.fullscreenElement && appEl.requestFullscreen) {
      appEl.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  });

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("blur", () => {
    keys.left = keys.right = keys.jump = keys.action = false;
  });

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    try {
      update(dt);
      render();
    } catch (err) {
      console.error("Error en bucle de juego:", err);
    }
    requestAnimationFrame(loop);
  }

  resizeCanvas();
  buildLevel(1);
  syncHud(getLevelConfig(1).goalDistance);

  if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch(() => {});
    });
  }

  requestAnimationFrame(loop);
})();
