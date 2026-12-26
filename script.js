const canvas = document.getElementById("pulseCanvas");
const ctx = canvas.getContext("2d");

canvas.width = 540;
canvas.height = 760;

// UI Elements
const scoreEl = document.getElementById("score");
const comboEl = document.getElementById("combo");
const bestEl = document.getElementById("best");
const energyFill = document.getElementById("energy-fill");
const menuOverlay = document.getElementById("menu-overlay");
const menuTitle = document.getElementById("menu-title");
const menuDesc = document.getElementById("menu-desc");
const finalStats = document.getElementById("final-stats");
const playBtn = document.getElementById("play-btn");

let bestScore = localStorage.getItem("cyberPulseBest") || 0;
bestEl.textContent = bestScore;

// Web Audio Synth
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function triggerTone(freq, endFreq, type, duration, vol = 0.06) {
  if (audioCtx.state === "suspended") audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(endFreq, audioCtx.currentTime + duration);
  gain.gain.setValueAtTime(vol, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

// Game State
let isRunning = false;
let score = 0;
let combo = 1;
let energy = 100;
let isSlowMo = false;
let shakeTime = 0;
let gridOffset = 0;
let frame = 0;

const player = {
  x: canvas.width / 2,
  y: canvas.height - 110,
  targetX: canvas.width / 2,
  radius: 14,
  trail: []
};

let obstacles = [];
let orbs = [];
let particles = [];
const keys = {};

// Controls
window.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.code === "Space" && isRunning) isSlowMo = true;
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
  if (e.code === "Space") isSlowMo = false;
});

canvas.addEventListener("mousemove", (e) => {
  if (!isRunning) return;
  const rect = canvas.getBoundingClientRect();
  player.targetX = e.clientX - rect.left;
});

canvas.addEventListener("mousedown", () => {
  if (isRunning) isSlowMo = true;
});

window.addEventListener("mouseup", () => {
  isSlowMo = false;
});

function spawnParticles(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 6 + 2;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      alpha: 1,
      size: Math.random() * 3 + 2,
      color
    });
  }
}

function startGame() {
  score = 0;
  combo = 1;
  energy = 100;
  isSlowMo = false;
  shakeTime = 0;
  frame = 0;
  obstacles = [];
  orbs = [];
  particles = [];
  player.x = canvas.width / 2;
  player.targetX = canvas.width / 2;
  player.trail = [];

  scoreEl.textContent = "0";
  comboEl.textContent = "x1";
  energyFill.style.width = "100%";

  isRunning = true;
  menuOverlay.classList.add("hidden");
  loop();
}

function endGame() {
  isRunning = false;
  shakeTime = 20;
  triggerTone(150, 30, "sawtooth", 0.5, 0.14);
  spawnParticles(player.x, player.y, "#ff2a2a", 35);
  draw();

  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem("cyberPulseBest", bestScore);
    bestEl.textContent = bestScore;
  }

  menuTitle.textContent = "SIGNAL LOST";
  menuDesc.textContent = "You collided with a firewall barrier.";
  finalStats.innerHTML = `FINAL SCORE: ${score} <br> PEAK COMBO: x${combo}`;
  finalStats.classList.remove("hidden");
  playBtn.textContent = "RECONNECT";
  menuOverlay.classList.remove("hidden");
}

function update() {
  frame++;

  // Manage Slow-Mo Phase Shift Energy
  if (isSlowMo && energy > 0) {
    energy = Math.max(0, energy - 0.9);
    if (energy === 0) isSlowMo = false;
  } else {
    energy = Math.min(100, energy + 0.25);
  }
  energyFill.style.width = `${energy}%`;

  const timeScale = isSlowMo ? 0.38 : 1;
  const baseSpeed = (5.5 + score * 0.008) * timeScale;

  // Player Movement (Keyboard + Smooth Mouse Follow)
  if (keys["arrowleft"] || keys["a"]) player.targetX -= 9;
  if (keys["arrowright"] || keys["d"]) player.targetX += 9;

  player.targetX = Math.max(24, Math.min(canvas.width - 24, player.targetX));
  player.x += (player.targetX - player.x) * 0.22;

  // Player Trail
  player.trail.push({ x: player.x, y: player.y });
  if (player.trail.length > 14) player.trail.shift();

  // Scroll Cyber Grid
  gridOffset = (gridOffset + baseSpeed) % 45;

  // Spawn Red Gates & White Orbs
  const spawnInterval = Math.max(22, Math.floor(46 - score * 0.02));
  if (frame % spawnInterval === 0) {
    const gapWidth = Math.max(115, 165 - score * 0.04);
    const gapX = Math.random() * (canvas.width - gapWidth - 40) + 20;

    obstacles.push({
      y: -25,
      height: 18,
      gapX,
      gapWidth,
      passed: false
    });

    // Place a White Energy Orb inside or near the gap
    orbs.push({
      x: gapX + gapWidth / 2 + (Math.random() - 0.5) * 40,
      y: -25,
      radius: 9
    });
  }

  // Update Obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.y += baseSpeed;

    // Check Collision with Left or Right Red Gate
    const hitY = player.y + player.radius > obs.y && player.y - player.radius < obs.y + obs.height;
    const hitLeft = player.x - player.radius < obs.gapX;
    const hitRight = player.x + player.radius > obs.gapX + obs.gapWidth;

    if (hitY && (hitLeft || hitRight)) {
      endGame();
      return;
    }

    // Score for passing gate
    if (!obs.passed && obs.y > player.y) {
      obs.passed = true;
      score += 5 * combo;
      scoreEl.textContent = score;
    }

    if (obs.y > canvas.height + 30) obstacles.splice(i, 1);
  }

  // Update White Orbs
  for (let i = orbs.length - 1; i >= 0; i--) {
    const orb = orbs[i];
    orb.y += baseSpeed;

    const dist = Math.hypot(player.x - orb.x, player.y - orb.y);
    if (dist < player.radius + orb.radius + 4) {
      combo++;
      score += 15 * combo;
      energy = Math.min(100, energy + 15);
      scoreEl.textContent = score;
      comboEl.textContent = `x${combo}`;
      triggerTone(440 + combo * 35, 880, "sine", 0.12, 0.07);
      spawnParticles(orb.x, orb.y, "#ffffff", 14);
      orbs.splice(i, 1);
      continue;
    }

    if (orb.y > canvas.height + 20) {
      // Missing an orb resets combo
      combo = 1;
      comboEl.textContent = "x1";
      orbs.splice(i, 1);
    }
  }

  // Update Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.alpha -= 0.035;
    if (p.alpha <= 0) particles.splice(i, 1);
  }
}

function draw() {
  ctx.save();

  // Screen Shake on Impact
  if (shakeTime > 0) {
    shakeTime--;
    ctx.translate((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
  }

  // Background Clear (Tint subtly red during Slow-Mo)
  ctx.fillStyle = isSlowMo ? "#140000" : "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw Perspective Synth Grid
  ctx.strokeStyle = isSlowMo ? "rgba(255, 42, 42, 0.25)" : "rgba(255, 255, 255, 0.07)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= canvas.width; x += 45) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = gridOffset; y <= canvas.height; y += 45) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Draw Red Firewall Obstacles
  obstacles.forEach((obs) => {
    ctx.fillStyle = "#ff2a2a";
    ctx.shadowBlur = 15;
    ctx.shadowColor = "#ff2a2a";

    // Left bar
    ctx.fillRect(0, obs.y, obs.gapX, obs.height);
    // Right bar
    ctx.fillRect(obs.gapX + obs.gapWidth, obs.y, canvas.width - (obs.gapX + obs.gapWidth), obs.height);

    // White hot inner edge
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(obs.gapX - 3, obs.y, 3, obs.height);
    ctx.fillRect(obs.gapX + obs.gapWidth, obs.y, 3, obs.height);
  });

  // Draw White Energy Orbs
  orbs.forEach((orb) => {
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.shadowBlur = 15;
    ctx.shadowColor = "#ffffff";
    ctx.fill();
  });

  // Draw Player Motion Trail
  player.trail.forEach((pos, idx) => {
    const ratio = idx / player.trail.length;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y - (player.trail.length - idx) * 3, player.radius * ratio * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = isSlowMo ? `rgba(255, 42, 42, ${ratio * 0.5})` : `rgba(255, 255, 255, ${ratio * 0.35})`;
    ctx.fill();
  });

  // Draw Player Core
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.shadowBlur = 20;
  ctx.shadowColor = "#ff2a2a";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(player.x, player.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#ff2a2a";
  ctx.fill();

  // Draw Particles
  particles.forEach((p) => {
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  });
  ctx.globalAlpha = 1;

  ctx.restore();
}

function loop() {
  if (!isRunning) return;
  update();
  draw();
  requestAnimationFrame(loop);
}

playBtn.addEventListener("click", startGame);
