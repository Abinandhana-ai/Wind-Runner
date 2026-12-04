
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = 900;
const H = 500;
const FLOOR = 425;
const LEVEL_DURATION = 3500;

const $ = id => document.getElementById(id);

let player;
let coins = [];
let obstacles = [];
let shields = [];
let leaves = [];
let rainDrops = [];
let fireOrbs = [];

let score = 0;
let health = 3;
let level = 1;
let speed = 4;

let camera = 0;
let levelDistance = 0;

let gameState = "menu";
let soundOn = true;
let audioContext = null;

let leftPressed = false;
let rightPressed = false;

let hitCooldown = 0;
let animationId = null;
let lastObstacleX = 0;
let lastCoinX = 0;
let lastShieldX = 0;
let lastFireOrbX = 0;
let level2ObstacleCount = 0;

// ---------- AUDIO ----------

let musicTimer = null;
let musicStep = 0;
let musicGain = null;

function initAudio() {
  try {
    const AudioClass = window.AudioContext || window.webkitAudioContext;

    if (!audioContext && AudioClass) {
      audioContext = new AudioClass();
      musicGain = audioContext.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(audioContext.destination);
    }

    if (audioContext?.state === "suspended") {
      audioContext.resume();
    }
  } catch (error) {
    console.log("Audio unavailable");
  }
}

function playTone(frequency, duration = 0.18, wave = "sine", volume = 0.12, delay = 0) {
  if (!soundOn || !audioContext) return;

  try {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const startAt = audioContext.currentTime + delay;

    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, startAt);

    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(volume, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.03);
  } catch (error) {
    console.log("Sound error");
  }
}

function playSound(type) {
  if (!soundOn || !audioContext) return;

  const patterns = {
    jump: [[440, 0], [660, 0.07]],
    coin: [[784, 0], [988, 0.07], [1175, 0.14]],
    hit: [[220, 0], [165, 0.09]],
    shield: [[523, 0], [659, 0.08], [784, 0.16]],
    level: [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36]],
    gameover: [[392, 0], [330, 0.13], [262, 0.26]]
  };

  (patterns[type] || [[523, 0]]).forEach(([frequency, delay]) => {
    playTone(frequency, 0.2, "sine", 0.13, delay);
  });
}

function startBackgroundMusic() {
  if (!soundOn || !audioContext || musicTimer) return;

  const melody = [
    523, 659, 784, 659,
    587, 698, 880, 698,
    523, 659, 784, 988,
    880, 784, 659, 587
  ];

  musicStep = 0;

  musicTimer = setInterval(() => {
    if (!soundOn || !audioContext || gameState !== "playing") return;

    const note = melody[musicStep % melody.length];

    playTone(note, 0.22, "triangle", 0.045);

    if (musicStep % 4 === 0) {
      playTone(note / 2, 0.32, "sine", 0.035);
    }

    musicStep++;
  }, 260);
}

function stopBackgroundMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

$("soundBtn").addEventListener("click", () => {
  soundOn = !soundOn;
  $("soundBtn").textContent = soundOn ? "🔊" : "🔇";

  if (soundOn) {
    initAudio();

    if (gameState === "playing") {
      startBackgroundMusic();
    }
  } else {
    stopBackgroundMusic();
  }
});

// ---------- UI ----------

function updateUI() {
  $("score").textContent = score;
  $("health").textContent = health;
  $("level").textContent = level;
}

// ---------- GAME SETUP ----------

function resetGame() {
  player = {
    x: 130,
    y: FLOOR - 78,
    width: 48,
    height: 78,
    velocityY: 0,
    jumping: false,
    hasShield: false,
    shieldTime: 0,
    animation: 0
  };

  coins = [];
  obstacles = [];
  shields = [];
  leaves = [];
  fireOrbs = [];

  rainDrops = [];

  for (let i = 0; i < 75; i++) {
    rainDrops.push({
      x: Math.random() * W,
      y: Math.random() * H,
      length: 7 + Math.random() * 8,
      drift: 0.7 + Math.random() * 0.5
    });
  }

  score = 0;
  health = 3;
  level = 1;
  speed = 4;

  camera = 0;
  levelDistance = 0;
  hitCooldown = 0;

  leftPressed = false;
  rightPressed = false;

  lastObstacleX = 900 + 4 * 430;
  lastCoinX = 650 + 4 * 300;
  lastShieldX = 1800;
  lastFireOrbX = 0;
  level2ObstacleCount = 0;

  for (let i = 0; i < 5; i++) {
    obstacles.push({
      x: 900 + i * 430,
      width: 40 + Math.random() * 12,
      height: 40 + Math.random() * 18,
      type: Math.random() > 0.5 ? "spike" : "rock"
    });

    coins.push({
      x: 650 + i * 300,
      y: FLOOR - 100 - Math.random() * 35,
      collected: false
    });
  }

  shields.push({
    x: 1800,
    y: FLOOR - 105,
    collected: false
  });

  updateUI();
}

// ---------- BACKGROUND ----------

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);

  if (level === 1) {
    sky.addColorStop(0, "#62c6ef");
    sky.addColorStop(0.55, "#b9e9f4");
    sky.addColorStop(1, "#e5e5ba");
  } else {
    sky.addColorStop(0, "#7652a8");
    sky.addColorStop(0.55, "#d887b9");
    sky.addColorStop(1, "#f4c0d5");
  }

  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = level === 1 ? "#fff3ae" : "#ffe0f0";

  ctx.beginPath();
  ctx.arc(735, 100, 43, 0, Math.PI * 2);
  ctx.fill();

  drawCloud(120 - (camera * 0.08) % 1050, 90);
  drawCloud(450 - (camera * 0.06) % 1100, 145);
  drawCloud(850 - (camera * 0.08) % 1100, 75);

  ctx.fillStyle = level === 1 ? "#83b7a0" : "#b17bb1";

  ctx.beginPath();
  ctx.moveTo(0, 330);

  for (let x = 0; x <= W; x += 45) {
    const y = 270 + Math.sin((x + camera * 0.12) * 0.012) * 35;
    ctx.lineTo(x, y);
  }

  ctx.lineTo(W, FLOOR);
  ctx.lineTo(0, FLOOR);
  ctx.fill();

  ctx.fillStyle = level === 1 ? "#4c9663" : "#a45f9a";

  ctx.beginPath();
  ctx.moveTo(0, 360);

  for (let x = 0; x <= W; x += 35) {
    const y = 315 + Math.sin((x + camera * 0.22) * 0.014) * 25;
    ctx.lineTo(x, y);
  }

  ctx.lineTo(W, FLOOR);
  ctx.lineTo(0, FLOOR);
  ctx.fill();

  for (let i = 0; i < 10; i++) {
    const x = ((i * 125 - camera * 0.4) % 1250 + 1250) % 1250 - 100;
    drawTree(x, 300, i);
  }

  ctx.fillStyle = level === 1 ? "#3b873d" : "#89558e";
  ctx.fillRect(0, FLOOR, W, H - FLOOR);

  ctx.fillStyle = level === 1 ? "#795437" : "#9c6685";
  ctx.fillRect(0, FLOOR + 13, W, H - FLOOR);

  ctx.fillStyle = level === 1 ? "#d0b77d" : "#edb2d0";

  for (let x = -(camera * 1.3 % 100); x < W; x += 100) {
    ctx.fillRect(x, FLOOR + 30, 48, 5);
  }

  ctx.strokeStyle = level === 1 ? "#a1d66d" : "#efb5dc";
  ctx.lineWidth = 2;

  for (let x = -(camera * 0.8 % 35); x < W; x += 35) {
    ctx.beginPath();
    ctx.moveTo(x, FLOOR + 1);
    ctx.lineTo(x + 4, FLOOR - 7);
    ctx.stroke();
  }
}

function drawCloud(x, y) {
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();

  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.arc(x + 23, y - 10, 24, 0, Math.PI * 2);
  ctx.arc(x + 49, y, 18, 0, Math.PI * 2);

  ctx.fill();
}

function drawTree(x, y, index) {
  const colors = level === 1
    ? ["#246444", "#34794b", "#2d7042"]
    : ["#704b91", "#925b9d", "#b16eaa"];

  ctx.fillStyle = level === 1 ? "#68452f" : "#805078";
  ctx.fillRect(x + 22, y - 55, 13, 95);

  ctx.fillStyle = colors[index % 3];

  ctx.beginPath();
  ctx.arc(x + 28, y - 75, 38, 0, Math.PI * 2);
  ctx.arc(x, y - 50, 28, 0, Math.PI * 2);
  ctx.arc(x + 55, y - 48, 28, 0, Math.PI * 2);
  ctx.fill();
}

// ---------- FLYING LEAVES ----------

function drawLeaves() {
  if (Math.random() < 0.12 && leaves.length < 35) {
    leaves.push({
      x: W + 10,
      y: 50 + Math.random() * 270,
      size: 5 + Math.random() * 7,
      speed: level === 1 ? 2 + Math.random() * 3 : 2.7 + Math.random() * 3.2,
      angle: Math.random() * 6
    });
  }

  for (let i = leaves.length - 1; i >= 0; i--) {
    const leaf = leaves[i];

    leaf.x -= leaf.speed;
    leaf.y += Math.sin(leaf.angle) * 0.8;
    leaf.angle += 0.08;

    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate(leaf.angle);

    ctx.fillStyle = level === 1 ? "#dca83e" : "#efad99";

    ctx.beginPath();
    ctx.ellipse(0, 0, leaf.size, leaf.size / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (leaf.x < -30) {
      leaves.splice(i, 1);
    }
  }
}

// ---------- LIGHT RAIN (LEVEL 2) ----------

function drawRain() {
  if (level !== 2) return;

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.42)";
  ctx.lineWidth = 1.2;
  ctx.lineCap = "round";

  rainDrops.forEach(drop => {
    ctx.beginPath();
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - 3, drop.y + drop.length);
    ctx.stroke();

    drop.x -= drop.drift;
    drop.y += 5.2;

    if (drop.y > H + 12) {
      drop.y = -drop.length;
      drop.x = Math.random() * (W + 80);
    }

    if (drop.x < -12) {
      drop.x = W + Math.random() * 40;
    }
  });

  ctx.restore();
}

// ---------- PLAYER ----------

function drawBoy() {
  const x = player.x;
  const y = player.y;

  const run = player.jumping ? 0 : Math.sin(player.animation) * 8;
  const armRun = player.jumping ? -5 : Math.sin(player.animation + Math.PI) * 9;

  ctx.fillStyle = "rgba(0,0,0,0.23)";

  ctx.beginPath();
  ctx.ellipse(x + 25, FLOOR + 4, 28, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();

  if (player.hasShield) {
    ctx.strokeStyle = "rgba(75,220,255,.8)";
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.arc(x + 25, y + 38, 48, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.strokeStyle = "#25354c";
  ctx.lineWidth = 12;

  ctx.beginPath();
  ctx.moveTo(x + 20, y + 49);
  ctx.lineTo(x + 15 + run, y + 66);
  ctx.lineTo(x + 8 + run, y + 72);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + 31, y + 49);
  ctx.lineTo(x + 35 - run, y + 66);
  ctx.lineTo(x + 44 - run, y + 72);
  ctx.stroke();

  ctx.fillStyle = "#202936";

  ctx.beginPath();
  ctx.ellipse(x + 9 + run, y + 73, 11, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 42 - run, y + 73, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#d99c72";
  ctx.lineWidth = 9;

  ctx.beginPath();
  ctx.moveTo(x + 13, y + 27);
  ctx.lineTo(x + 4 + armRun, y + 44);
  ctx.stroke();

  ctx.fillStyle = "#176db3";

  ctx.beginPath();
  ctx.roundRect(x + 9, y + 22, 34, 35, 9);
  ctx.fill();

  ctx.strokeStyle = "#57a9e8";
  ctx.lineWidth = 4;

  ctx.beginPath();
  ctx.moveTo(x + 16, y + 27);
  ctx.lineTo(x + 16, y + 48);
  ctx.stroke();

  ctx.fillStyle = "#e7f1fa";

  ctx.beginPath();
  ctx.moveTo(x + 20, y + 22);
  ctx.lineTo(x + 26, y + 29);
  ctx.lineTo(x + 32, y + 22);
  ctx.fill();

  ctx.strokeStyle = "#e5ad83";
  ctx.lineWidth = 9;

  ctx.beginPath();
  ctx.moveTo(x + 39, y + 28);
  ctx.lineTo(x + 47 + armRun, y + 43);
  ctx.stroke();

  ctx.fillStyle = "#d99c72";
  ctx.fillRect(x + 21, y + 15, 13, 12);

  ctx.fillStyle = "#e6b18a";

  ctx.beginPath();
  ctx.ellipse(x + 28, y + 13, 14, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x + 42, y + 14, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#29201b";

  ctx.beginPath();
  ctx.moveTo(x + 14, y + 14);
  ctx.quadraticCurveTo(x + 9, y - 3, x + 24, y - 3);
  ctx.quadraticCurveTo(x + 41, y - 7, x + 43, y + 8);
  ctx.lineTo(x + 40, y + 12);
  ctx.quadraticCurveTo(x + 32, y + 3, x + 26, y + 8);
  ctx.quadraticCurveTo(x + 19, y + 4, x + 14, y + 14);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x + 15, y + 7);
  ctx.quadraticCurveTo(x + 23, y - 1, x + 28, y + 8);
  ctx.quadraticCurveTo(x + 34, y + 1, x + 39, y + 10);
  ctx.lineTo(x + 17, y + 13);
  ctx.fill();

  ctx.fillStyle = "#201c1b";

  ctx.beginPath();
  ctx.arc(x + 34, y + 14, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#33221d";
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(x + 30, y + 9);
  ctx.lineTo(x + 36, y + 9);
  ctx.stroke();

  ctx.strokeStyle = "#bd805f";
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.moveTo(x + 40, y + 16);
  ctx.lineTo(x + 42, y + 19);
  ctx.stroke();

  ctx.strokeStyle = "#8e5143";

  ctx.beginPath();
  ctx.moveTo(x + 34, y + 24);
  ctx.quadraticCurveTo(x + 38, y + 26, x + 41, y + 23);
  ctx.stroke();

  ctx.restore();
}

// ---------- COINS ----------

function drawCoins() {
  coins.forEach(coin => {
    if (coin.collected) return;

    const x = coin.x - camera;
    const y = coin.y;

    ctx.save();
    ctx.translate(x, y);

    const width = 8 + Math.abs(Math.sin(Date.now() * 0.006)) * 5;

    ctx.fillStyle = "#e99a08";

    ctx.beginPath();
    ctx.ellipse(0, 0, width, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffd83c";

    ctx.beginPath();
    ctx.ellipse(-2, -2, width * 0.7, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#fff0a1";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.ellipse(0, 0, width * 0.5, 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  });
}

// ---------- OBSTACLES ----------

function drawObstacles() {
  obstacles.forEach(ob => {
    const x = ob.x - camera;

    if (ob.type === "spike") {
      ctx.fillStyle = "#7e2525";

      ctx.beginPath();
      ctx.moveTo(x, FLOOR);
      ctx.lineTo(x + ob.width / 2, FLOOR - ob.height);
      ctx.lineTo(x + ob.width, FLOOR);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#e64d42";

      ctx.beginPath();
      ctx.moveTo(x + 5, FLOOR - 3);
      ctx.lineTo(x + ob.width / 2, FLOOR - ob.height);
      ctx.lineTo(x + ob.width * 0.7, FLOOR - 3);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = "#494c51";

      ctx.beginPath();
      ctx.moveTo(x, FLOOR);
      ctx.lineTo(x + 5, FLOOR - ob.height * 0.7);
      ctx.lineTo(x + ob.width * 0.35, FLOOR - ob.height);
      ctx.lineTo(x + ob.width * 0.8, FLOOR - ob.height * 0.8);
      ctx.lineTo(x + ob.width, FLOOR);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#777b80";

      ctx.beginPath();
      ctx.moveTo(x + 9, FLOOR - ob.height * 0.65);
      ctx.lineTo(x + ob.width * 0.35, FLOOR - ob.height + 7);
      ctx.lineTo(x + ob.width * 0.48, FLOOR - ob.height * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  });
}

// ---------- SHIELDS ----------

function drawShields() {
  shields.forEach(shield => {
    if (shield.collected) return;

    const x = shield.x - camera;
    const y = shield.y;

    ctx.fillStyle = "#3cc9ed";

    ctx.beginPath();
    ctx.moveTo(x, y - 19);
    ctx.lineTo(x + 16, y - 10);
    ctx.lineTo(x + 13, y + 10);
    ctx.lineTo(x, y + 20);
    ctx.lineTo(x - 13, y + 10);
    ctx.lineTo(x - 16, y - 10);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#e7ffff";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "white";
    ctx.font = "bold 18px Arial";
    ctx.fillText("✦", x - 7, y + 6);
  });
}

// ---------- LEVEL 2 FIRE ORBS ----------

function drawFireOrbs() {
  if (level !== 2) return;

  fireOrbs.forEach(orb => {
    const x = orb.x - camera;
    const y = orb.y + Math.sin(Date.now() * 0.004 + orb.phase) * 18;

    ctx.save();

    ctx.shadowColor = "#ff4b00";
    ctx.shadowBlur = 25;

    const gradient = ctx.createRadialGradient(
      x, y, 2,
      x, y, orb.radius
    );

    gradient.addColorStop(0, "#fff8a0");
    gradient.addColorStop(0.4, "#ffb52e");
    gradient.addColorStop(1, "#ff3b08");

    ctx.fillStyle = gradient;

    ctx.beginPath();
    ctx.arc(x, y, orb.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.fillStyle = "#fff4c2";

    ctx.beginPath();
    ctx.arc(x - 4, y - 5, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });
}

// ---------- CREATE ITEMS ----------


function createItems() {
  const rightEdge = camera + W;

  if (lastObstacleX - camera < W + 100) {
    const gap = level === 1
      ? 370 + Math.random() * 160
      : 330 + Math.random() * 140;

    lastObstacleX = Math.max(lastObstacleX, rightEdge) + gap;

    obstacles.push({
      x: lastObstacleX,
      width: 40 + Math.random() * 15,
      height: level === 1 ? 40 + Math.random() * 18 : 48 + Math.random() * 22,
      type: Math.random() > 0.5 ? "spike" : "rock"
    });
  }

  if (lastCoinX - camera < W + 100) {
    lastCoinX = Math.max(lastCoinX, rightEdge) + 230 + Math.random() * 130;

    coins.push({
      x: lastCoinX,
      y: FLOOR - 90 - Math.random() * 50,
      collected: false
    });
  }

  if (lastShieldX - camera < W + 100) {
    lastShieldX = Math.max(lastShieldX, rightEdge) + 1500 + Math.random() * 700;

    shields.push({
      x: lastShieldX,
      y: FLOOR - 100,
      collected: false
    });
  }

  // Fire Orb only in Level 2
  // Orb appears before the next obstacle
  if (level === 2 && lastFireOrbX - camera < W + 100) {

    const fireX = lastObstacleX - 260;

    lastFireOrbX = fireX;

    fireOrbs.push({
      x: fireX,
      y: FLOOR - 150 - Math.random() * 15,
      radius: 18,
      phase: Math.random() * Math.PI * 2
    });
  }

  obstacles = obstacles.filter(ob => ob.x - camera > -100);
  coins = coins.filter(c => !c.collected && c.x - camera > -50);
  shields = shields.filter(s => !s.collected && s.x - camera > -50);
  fireOrbs = fireOrbs.filter(orb => orb.x - camera > -80);
}

// ---------- COLLISION ----------

function collides(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function checkCollisions() {
  const playerBox = {
    x: player.x + 7,
    y: player.y + 8,
    width: 35,
    height: 66
  };

  coins.forEach(coin => {
    if (coin.collected) return;

    const box = {
      x: coin.x - camera - 10,
      y: coin.y - 14,
      width: 20,
      height: 28
    };

    if (collides(playerBox, box)) {
      coin.collected = true;
      score += 10;
      playSound("coin");
      updateUI();
    }
  });

  shields.forEach(shield => {
    if (shield.collected) return;

    const box = {
      x: shield.x - camera - 15,
      y: shield.y - 20,
      width: 30,
      height: 40
    };

    if (collides(playerBox, box)) {
      shield.collected = true;
      health += 1;
      updateUI();
      playSound("shield");
    }
  });

  if (gameState !== "playing") return;

  for (const ob of obstacles) {
    const box = {
      x: ob.x - camera + 5,
      y: FLOOR - ob.height + 5,
      width: ob.width - 10,
      height: ob.height - 5
    };

    if (!collides(playerBox, box)) continue;

    if (ob.type === "spike") {
      playSound("hit");
      function restartLevel2() {
  if (gameState !== "gameover") return;

  const savedScore = score;

  initAudio();

  player = {
    x: 130,
    y: FLOOR - 78,
    width: 48,
    height: 78,
    velocityY: 0,
    jumping: false,
    hasShield: false,
    shieldTime: 0,
    animation: 0
  };

  coins = [];
  obstacles = [];
  shields = [];
  fireOrbs = [];
  leaves = [];

  score = 0;
  health = 3;
  level = 2;
  speed = 4.8;

  camera = 0;
  levelDistance = 0;
  hitCooldown = 0;

  level2ObstacleCount = 0;

  lastObstacleX = W + 200;
  lastCoinX = W + 150;
  lastShieldX = W + 1200;
  lastFireOrbX = 0;

  gameState = "playing";

  updateUI();

  $("screen").style.display = "none";
  $("pauseBtn").textContent = "Ⅱ";

  startBackgroundMusic();
}
      gameOver();
      return;
    }
  }

  // Fire Orb collision in Level 2
  if (level === 2) {
    for (const orb of fireOrbs) {
      const orbY = orb.y +
        Math.sin(Date.now() * 0.004 + orb.phase) * 18;

      const orbBox = {
        x: orb.x - camera - orb.radius,
        y: orbY - orb.radius,
        width: orb.radius * 2,
        height: orb.radius * 2
      };

      if (collides(playerBox, orbBox)) {
        playSound("hit");
        gameOver();
        return;
      }
    }
  }
}

// ---------- LEVEL SWITCH ----------

function switchLevel() {
  if (level !== 1 || gameState !== "playing") return;

  gameState = "levelcomplete";
  stopBackgroundMusic();
  playSound("level");

  $("screen").innerHTML = `
    <div class="screen-content">
      <div class="logo-icon">🏆</div>
      <h1>LEVEL 1 COMPLETED</h1>
      <p style="color:#ff4545;">CONGRATULATIONS!</p>
      <p>SCORE: ${score}</p>
      <button id="level2Btn" class="start-button">
        START LEVEL 2 ➜
      </button>
    </div>
  `;

  $("screen").style.display = "flex";

  $("level2Btn").addEventListener("click", startLevel2);
}

function startLevel2() {
  if (gameState !== "levelcomplete") return;

  level = 2;
  speed = 4.8;
  levelDistance = 0;

  obstacles = [];
  coins = [];
  shields = [];
  fireOrbs = [];

  level2ObstacleCount = 0;

  lastObstacleX = camera + W + 200;
  lastCoinX = camera + W + 150;
  lastShieldX = camera + W + 1200;
  lastFireOrbX = 0;

  gameState = "playing";
  updateUI();

  $("screen").style.display = "none";

  startBackgroundMusic();
}
function finishLevel2() {
  if (level !== 2 || gameState !== "playing") return;

  gameState = "levelcomplete";
  stopBackgroundMusic();
  playSound("level");

  $("screen").innerHTML = `
    <div class="screen-content">
      <div class="logo-icon">🏆</div>
      <h1>LEVEL 2 COMPLETED</h1>
      <p style="color:#ff4545;">CONGRATULATIONS!</p>
      <p>SCORE: ${score}</p>
      <button id="playAgainBtn" class="start-button">
        PLAY AGAIN ➜
      </button>
    </div>
  `;

  $("screen").style.display = "flex";

  $("playAgainBtn").addEventListener("click", startGame);
}

// ---------- UPDATE ----------

function update() {
  if (gameState !== "playing") return;

  speed = level === 1 ? 4 : 4.8;

  if (leftPressed) player.x -= 4;
  if (rightPressed) player.x += 4;

  player.x = Math.max(20, Math.min(350, player.x));

  player.velocityY += 0.65;
  player.y += player.velocityY;

  if (player.y + player.height >= FLOOR) {
    player.y = FLOOR - player.height;
    player.velocityY = 0;
    player.jumping = false;
  }

  player.animation += 0.18;

  if (hitCooldown > 0) {
    hitCooldown--;
  }

  camera += speed;

  // Same duration for both levels
  levelDistance += 4;

  function createItems() {
  const rightEdge = camera + W;

  // OBSTACLES
  if (lastObstacleX - camera < W + 100) {
    const gap = level === 1
      ? 370 + Math.random() * 160
      : 350 + Math.random() * 130;

    lastObstacleX = Math.max(lastObstacleX, rightEdge) + gap;

    let obstacleType;

    if (level === 1) {
      obstacleType = Math.random() > 0.5 ? "spike" : "rock";
    } else {
      // Exactly 4 triangles in Level 2
      const trianglePositions = [0, 2, 4, 6];

      obstacleType = trianglePositions.includes(level2ObstacleCount)
        ? "spike"
        : "rock";

      level2ObstacleCount++;
    }

    const newObstacle = {
      x: lastObstacleX,
      width: 40 + Math.random() * 15,
      height: level === 1
        ? 40 + Math.random() * 18
        : 48 + Math.random() * 22,
      type: obstacleType
    };

    obstacles.push(newObstacle);

    // Keep Fire Orbs away from triangles
    if (level === 2 && obstacleType === "spike") {
      fireOrbs.forEach(orb => {
        if (Math.abs(orb.x - newObstacle.x) < 220) {
          const nearbyCoin = coins.find(coin =>
            Math.abs(coin.x - orb.x) < 150
          );

          if (nearbyCoin) {
            orb.x = nearbyCoin.x - 65;
          } else {
            orb.x = newObstacle.x + 240;
          }
        }
      });
    }
  }

  // COINS
  if (lastCoinX - camera < W + 100) {
    lastCoinX = Math.max(lastCoinX, rightEdge)
      + 230 + Math.random() * 130;

    const coinY = FLOOR - 90 - Math.random() * 50;

    coins.push({
      x: lastCoinX,
      y: coinY,
      collected: false
    });

    // Fire Ball near every Level 2 coin
    if (level === 2) {
      let fireX = lastCoinX + 65;

      const nearbyTriangle = obstacles.find(ob =>
        ob.type === "spike" &&
        Math.abs(ob.x - fireX) < 220
      );

      if (nearbyTriangle) {
        fireX = lastCoinX - 65;
      }

      fireOrbs.push({
        x: fireX,
        y: coinY - 20,
        radius: 18,
        phase: Math.random() * Math.PI * 2
      });

      lastFireOrbX = fireX;
    }
  }

  // SHIELDS
  if (lastShieldX - camera < W + 100) {
    lastShieldX = Math.max(lastShieldX, rightEdge)
      + 1500 + Math.random() * 700;

    shields.push({
      x: lastShieldX,
      y: FLOOR - 100,
      collected: false
    });
  }

  obstacles = obstacles.filter(ob => ob.x - camera > -100);
  coins = coins.filter(c => !c.collected && c.x - camera > -50);
  shields = shields.filter(s => !s.collected && s.x - camera > -50);
  fireOrbs = fireOrbs.filter(orb => orb.x - camera > -80);
}

// ---------- MOUSE / TOUCH JUMP ----------

canvas.addEventListener("pointerdown", event => {
  if (event.button !== undefined && event.button !== 0) return;
  if (gameState !== "playing") return;

  event.preventDefault();
  jump();
});

// ---------- JUMP ----------

function jump() {
  if (gameState !== "playing") return;

  if (!player.jumping) {
    player.velocityY = -14;
    player.jumping = true;
    playSound("jump");
  }
}
function drawFinishFlag() {
  if (levelDistance < LEVEL_DURATION - 450) return;

  const flagX = player.x + 230;
  const poleTop = FLOOR - 115;

  // Flag pole
  ctx.fillStyle = "#eeeeee";
  ctx.fillRect(flagX, poleTop, 6, 115);

  // Red finish flag
  ctx.fillStyle = "#ff3333";

  ctx.beginPath();
  ctx.moveTo(flagX + 6, poleTop);
  ctx.lineTo(flagX + 65, poleTop + 12);
  ctx.lineTo(flagX + 6, poleTop + 25);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "white";
  ctx.font = "bold 13px Arial";
  ctx.fillText("FINISH", flagX - 10, poleTop - 12);
}

// ---------- DRAW ----------

function draw() {
  ctx.clearRect(0, 0, W, H);

  drawBackground();
  drawRain();
  drawLeaves();
  drawCoins();
  drawShields();
  drawObstacles();
  drawFireOrbs();
  drawFinishFlag();

  if (hitCooldown <= 0 || Math.floor(hitCooldown / 6) % 2 === 0) {
    drawBoy();
  }

  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.fillRect(15, 15, 180, 12);

  ctx.fillStyle = "#ffdb55";
  ctx.fillRect(
    15,
    15,
    180 * Math.min(levelDistance / LEVEL_DURATION, 1),
    12
  );

  ctx.fillStyle = "white";
  ctx.font = "bold 12px Arial";
  ctx.fillText("LEVEL " + level, 15, 42);
}

// ---------- MAIN GAME LOOP ----------

function gameLoop() {
  if (gameState === "playing") {
    update();
  }

  draw();
  animationId = requestAnimationFrame(gameLoop);
}

// ---------- START GAME ----------

function startGame() {
  if (gameState === "loading") return;

  initAudio();
  resetGame();

  gameState = "playing";
  startBackgroundMusic();

  $("screen").style.display = "none";
  $("pauseBtn").textContent = "Ⅱ";

  if (animationId === null) {
    gameLoop();
  }
}

$("startBtn").addEventListener("click", startGame);

// ---------- GAME OVER ----------

function gameOver() {
  if (gameState === "gameover") return;

  gameState = "gameover";
  stopBackgroundMusic();

  leftPressed = false;
  rightPressed = false;

  playSound("gameover");

  $("pauseBtn").textContent = "Ⅱ";

  $("screen").innerHTML = `
    <div class="screen-content">
      <div class="logo-icon">💨</div>
      <h1>GAME <span>OVER</span></h1>
      <p>YOUR SCORE: ${score}</p>
      <button id="restartBtn" class="start-button">
        PLAY AGAIN ➜
      </button>
    </div>
  `;

  $("screen").style.display = "flex";

  $("restartBtn").addEventListener("click", () => {
  if (level === 2) {
    restartLevel2();
  } else {
    startGame();
  }
});
}

// ---------- PAUSE / RESUME ----------

function pauseGame() {
  if (gameState !== "playing") return;

  gameState = "paused";
  stopBackgroundMusic();

  leftPressed = false;
  rightPressed = false;

  $("pauseBtn").textContent = "▶";

  $("screen").innerHTML = `
    <div class="screen-content">
      <div class="logo-icon">⏸️</div>
      <h1>PAUSED</h1>
      <p>TAKE A SHORT BREAK</p>
      <button id="resumeBtn" class="start-button">
        RESUME GAME ➜
      </button>
    </div>
  `;

  $("screen").style.display = "flex";

  $("resumeBtn").addEventListener("click", resumeGame);
}

function resumeGame() {
  if (gameState !== "paused") return;

  gameState = "playing";
  startBackgroundMusic();

  $("screen").style.display = "none";
  $("pauseBtn").textContent = "Ⅱ";
}

$("pauseBtn").addEventListener("click", () => {
  if (gameState === "playing") {
    pauseGame();
  } else if (gameState === "paused") {
    resumeGame();
  }
});

// ---------- FULLSCREEN ----------

$("fullBtn").addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.log("Fullscreen is not supported here.");
  }
});

// ---------- KEYBOARD CONTROLS ----------

document.addEventListener("keydown", event => {
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "Space"];

  if (keys.includes(event.code)) {
    event.preventDefault();
  }

  if (event.repeat && (
    event.code === "Space" ||
    event.code === "ArrowUp" ||
    event.code === "KeyW"
  )) {
    return;
  }

  if (event.code === "ArrowLeft" || event.code === "KeyA") {
    leftPressed = true;
  }

  if (event.code === "ArrowRight" || event.code === "KeyD") {
    rightPressed = true;
  }

  if (
    event.code === "Space" ||
    event.code === "ArrowUp" ||
    event.code === "KeyW"
  ) {
    jump();
  }
});

document.addEventListener("keyup", event => {
  if (event.code === "ArrowLeft" || event.code === "KeyA") {
    leftPressed = false;
  }

  if (event.code === "ArrowRight" || event.code === "KeyD") {
    rightPressed = false;
  }
});

window.addEventListener("blur", () => {
  leftPressed = false;
  rightPressed = false;
});

// ---------- MOBILE CONTROLS ----------

function holdButton(id, callback) {
  const button = $(id);

  button.addEventListener("pointerdown", event => {
    event.preventDefault();

    if (gameState !== "playing") return;

    callback(true);

    try {
      button.setPointerCapture(event.pointerId);
    } catch (error) {
      // Pointer capture unavailable.
    }
  });

  button.addEventListener("pointerup", event => {
    event.preventDefault();
    callback(false);
  });

  button.addEventListener("pointercancel", () => {
    callback(false);
  });

  button.addEventListener("lostpointercapture", () => {
    callback(false);
  });
}

holdButton("leftBtn", value => {
  leftPressed = value;
});

holdButton("rightBtn", value => {
  rightPressed = value;
});

$("jumpBtn").addEventListener("pointerdown", event => {
  event.preventDefault();
  jump();
});

// ---------- LOADING SCREEN ----------

function loadingScreen() {
  let progress = 0;

  const loadingTimer = setInterval(() => {
    progress += Math.floor(Math.random() * 5) + 2;

    if (progress >= 100) {
      progress = 100;
      clearInterval(loadingTimer);

      $("loadingBar").style.width = "100%";
      $("loadingText").textContent = "Loading... 100%";

      setTimeout(() => {
        $("loadingArea").hidden = true;
        $("startBtn").hidden = false;
        $("instructions").hidden = false;

        $("subtitle").textContent = "YOUR ADVENTURE STARTS HERE";

        if (gameState === "loading") {
          gameState = "menu";
        }
      }, 500);

    } else {
      $("loadingBar").style.width = progress + "%";
      $("loadingText").textContent = "Loading... " + progress + "%";
    }
  }, 100);
}

// ---------- INITIALIZE ----------

resetGame();
draw();

$("soundBtn").textContent = soundOn ? "🔊" : "🔇";
console.log("GAME SCRIPT LOADED");

if (animationId === null) {
  animationId = requestAnimationFrame(gameLoop);
}
}
