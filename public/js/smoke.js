// ── SMOKE / PARTICLE SYSTEM ────────────────────────────────────────────────
const canvas = document.getElementById('smokeCanvas');
const ctx = canvas.getContext('2d');
let particles = [];
let animating = false;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

function Particle(x, y, color, size, vx, vy) {
  return { x, y, color, size, vx, vy, life: 1, rot: Math.random() * Math.PI * 2, rotV: (Math.random() - 0.5) * 0.06 };
}

function spawnBurst(x, y, colorFn, count = 20) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const speed = Math.random() * 3 + 1;
    particles.push(Particle(
      x + (Math.random() - 0.5) * 40,
      y + (Math.random() - 0.5) * 40,
      colorFn(Math.random()),
      Math.random() * 28 + 8,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed - 1.5
    ));
  }
  if (!animating) loop();
}

function spawnRain(colorFn, count = 40) {
  for (let i = 0; i < count; i++) {
    particles.push(Particle(
      Math.random() * canvas.width,
      Math.random() * canvas.height * 0.6,
      colorFn(Math.random()),
      Math.random() * 35 + 12,
      (Math.random() - 0.5) * 2,
      -(Math.random() * 2.5 + 0.5)
    ));
  }
  if (!animating) loop();
}

function loop() {
  animating = true;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter(p => p.life > 0.01);
  if (particles.length === 0) { animating = false; return; }

  particles.forEach(p => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.life * 0.4;
    ctx.beginPath();
    ctx.arc(0, 0, p.size, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.restore();

    p.x += p.vx;
    p.y += p.vy;
    p.size += 0.4;
    p.life -= 0.016;
    p.rot += p.rotV;
    p.vx *= 0.98;
    p.vy *= 0.98;
  });

  requestAnimationFrame(loop);
}

// ── PUBLIC TRIGGERS ────────────────────────────────────────────────────────
window.smokeWin = function () {
  // Green/gold celebration rain
  spawnRain(t => `rgba(34,201,122,${t})`, 30);
  setTimeout(() => spawnRain(t => `rgba(255,215,0,${t})`, 25), 150);
  setTimeout(() => spawnRain(t => `rgba(108,99,255,${t})`, 20), 300);

  // Bursts at random positions
  for (let i = 0; i < 4; i++) {
    setTimeout(() => {
      spawnBurst(
        canvas.width * (0.2 + Math.random() * 0.6),
        canvas.height * (0.2 + Math.random() * 0.4),
        t => `rgba(34,201,122,${t})`,
        18
      );
    }, i * 180);
  }
};

window.smokeExpire = function () {
  // Red/orange drift
  spawnRain(t => `rgba(255,79,79,${t})`, 25);
  setTimeout(() => spawnRain(t => `rgba(245,166,35,${t})`, 20), 200);
  spawnBurst(canvas.width / 2, canvas.height / 2, t => `rgba(255,79,79,${t})`, 15);
};

window.smokeJoin = function () {
  spawnBurst(canvas.width / 2, canvas.height * 0.7, t => `rgba(108,99,255,${t})`, 12);
};
