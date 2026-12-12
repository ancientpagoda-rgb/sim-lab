const HUES = [205, 165, 45, 330, 265, 15];

function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

export class ParticlesSim {
  constructor(w, h) {
    this.settings = { gravity: 1, bounce: 0.72 };
    this.optionDefs = [
      { key: "gravity", label: "Gravity", min: 0, max: 2.5, step: 0.1 },
      { key: "bounce", label: "Bounciness", min: 0.1, max: 0.95, step: 0.05 },
    ];
    this.reset(w, h);
  }

  reset(w, h) {
    this.w = w;
    this.h = h;
    this.balls = [];
    this.hue = 0;
    this.burst(48, w * 0.5, h * 0.25);
  }

  resize(w, h) {
    const sx = this.w ? w / this.w : 1;
    const sy = this.h ? h / this.h : 1;
    for (const b of this.balls) {
      b.x *= sx;
      b.y *= sy;
    }
    this.w = w;
    this.h = h;
  }

  burst(count, cx, cy) {
    const max = 300;
    for (let i = 0; i < count && this.balls.length < max; i++) {
      const r = 5 + Math.random() * 12;
      this.balls.push({
        x: clamp(cx + (Math.random() - 0.5) * 90, r, Math.max(r, this.w - r)),
        y: clamp(cy + (Math.random() - 0.5) * 90, r, Math.max(r, this.h - r)),
        vx: (Math.random() - 0.5) * 420,
        vy: (Math.random() - 0.5) * 300,
        r,
        m: r * r,
        hue: HUES[this.hue++ % HUES.length],
      });
    }
  }

  pointerDown(x, y) {
    this.burst(10, x, y);
  }

  pointerMove(x, y) {
    this.burst(2, x, y);
  }

  step(dt) {
    if (this.w <= 0 || this.h <= 0) return;
    const g = 1500 * this.settings.gravity;
    const e = this.settings.bounce;
    const SUB = 2;
    const sdt = dt / SUB;

    for (let s = 0; s < SUB; s++) {
      for (const b of this.balls) {
        b.vy += g * sdt;
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;

        if (b.x - b.r < 0) {
          b.x = b.r;
          b.vx = Math.abs(b.vx) * e;
        } else if (b.x + b.r > this.w) {
          b.x = this.w - b.r;
          b.vx = -Math.abs(b.vx) * e;
        }

        if (b.y - b.r < 0) {
          b.y = b.r;
          b.vy = Math.abs(b.vy) * e;
        } else if (b.y + b.r > this.h) {
          b.y = this.h - b.r;
          b.vy = -Math.abs(b.vy) * e;
          b.vx *= 0.99;
          if (Math.abs(b.vy) < 25) b.vy = 0;
        }
      }

      this.collide();
    }
  }

  collide() {
    const balls = this.balls;
    const e = this.settings.bounce;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rr = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;

        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = rr - d;
        const total = a.m + b.m;

        a.x -= nx * overlap * (b.m / total);
        a.y -= ny * overlap * (b.m / total);
        b.x += nx * overlap * (a.m / total);
        b.y += ny * overlap * (a.m / total);

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn > 0) continue;

        const impulse = (-(1 + e) * vn) / (1 / a.m + 1 / b.m);
        a.vx -= (impulse * nx) / a.m;
        a.vy -= (impulse * ny) / a.m;
        b.vx += (impulse * nx) / b.m;
        b.vy += (impulse * ny) / b.m;
      }
    }
  }

  draw(ctx) {
    for (const b of this.balls) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${b.hue} 85% 58%)`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, b.r * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
      ctx.fill();
    }
  }
}
