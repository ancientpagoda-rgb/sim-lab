const MAX_PLANTS = 260;
const MAX_BUNNIES = 420;
const MAX_FOXES = 80;

const COLORS = {
  plants: "#3ecf6a",
  bunnies: "#cfe4ff",
  foxes: "#ff9a4d",
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class EcosystemSim {
  constructor(w, h) {
    this.settings = { growth: 1 };
    this.optionDefs = [{ key: "growth", label: "Grass growth", min: 0.2, max: 3, step: 0.1 }];
    this.reset(w, h);
  }

  reset(w, h) {
    this.w = w;
    this.h = h;
    this.plants = [];
    this.bunnies = [];
    this.foxes = [];
    this.plantAcc = 0;
    this.sampleAcc = 0;
    this.history = [];

    for (let i = 0; i < 90; i++) this.addPlant();
    for (let i = 0; i < 24; i++) this.bunnies.push(this.newBunny(Math.random() * w, Math.random() * h));
    for (let i = 0; i < 4; i++) this.foxes.push(this.newFox(Math.random() * w, Math.random() * h));
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
  }

  wrap(v, size) {
    return ((v % size) + size) % size;
  }

  wrapDelta(d, size) {
    return d - size * Math.round(d / size);
  }

  addPlant(x = Math.random() * this.w, y = Math.random() * this.h) {
    if (this.plants.length >= MAX_PLANTS) return;
    this.plants.push({ x: this.wrap(x, this.w), y: this.wrap(y, this.h) });
  }

  newBunny(x, y) {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      energy: 55 + Math.random() * 25,
      wander: Math.random() * Math.PI * 2,
      dead: false,
    };
  }

  newFox(x, y) {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      energy: 90 + Math.random() * 30,
      wander: Math.random() * Math.PI * 2,
      dead: false,
    };
  }

  nearest(e, list) {
    let best = null;
    let bestD2 = Infinity;
    for (const item of list) {
      const dx = this.wrapDelta(item.x - e.x, this.w);
      const dy = this.wrapDelta(item.y - e.y, this.h);
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = item;
      }
    }
    return best ? { item: best, d2: bestD2 } : null;
  }

  seek(e, tx, ty, dt, accel) {
    const dx = this.wrapDelta(tx - e.x, this.w);
    const dy = this.wrapDelta(ty - e.y, this.h);
    const d = Math.hypot(dx, dy) || 1;
    e.vx += (dx / d) * accel * dt;
    e.vy += (dy / d) * accel * dt;
  }

  wander(e, dt, accel) {
    e.wander += (Math.random() - 0.5) * 4 * dt;
    e.vx += Math.cos(e.wander) * accel * dt;
    e.vy += Math.sin(e.wander) * accel * dt;
  }

  move(e, dt, maxSpeed) {
    const sp = Math.hypot(e.vx, e.vy);
    if (sp > maxSpeed) {
      e.vx *= maxSpeed / sp;
      e.vy *= maxSpeed / sp;
    }
    e.x = this.wrap(e.x + e.vx * dt, this.w);
    e.y = this.wrap(e.y + e.vy * dt, this.h);
  }

  updateBunny(b, dt) {
    const threat = this.nearest(b, this.foxes);
    const target = this.nearest(b, this.plants);

    if (threat && threat.d2 < 150 * 150) {
      this.seek(b, threat.item.x, threat.item.y, dt, -340);
    } else if (target && target.d2 < 340 * 340) {
      this.seek(b, target.item.x, target.item.y, dt, 260);
    } else {
      this.wander(b, dt, 120);
    }

    this.move(b, dt, 75);
    b.energy -= 3.2 * dt;

    for (let i = this.plants.length - 1; i >= 0; i--) {
      const p = this.plants[i];
      const dx = this.wrapDelta(p.x - b.x, this.w);
      const dy = this.wrapDelta(p.y - b.y, this.h);
      if (dx * dx + dy * dy < 100) {
        this.plants.splice(i, 1);
        b.energy = Math.min(b.energy + 42, 140);
        break;
      }
    }

    if (b.energy > 115 && this.bunnies.length < MAX_BUNNIES) {
      b.energy -= 55;
      this.bunnies.push(this.newBunny(b.x, b.y));
    }

    if (b.energy <= 0) b.dead = true;
  }

  updateFox(f, dt) {
    const target = this.nearest(f, this.bunnies);
    if (target && target.d2 < 420 * 420) this.seek(f, target.item.x, target.item.y, dt, 300);
    else this.wander(f, dt, 140);

    this.move(f, dt, 100);
    f.energy -= 5.5 * dt;

    if (target && target.d2 < 100 && !target.item.dead) {
      target.item.dead = true;
      f.energy = Math.min(f.energy + 60, 170);
    }

    if (f.energy > 165 && this.foxes.length < MAX_FOXES) {
      f.energy -= 85;
      this.foxes.push(this.newFox(f.x, f.y));
    }

    if (f.energy <= 0) f.dead = true;
  }

  step(dt) {
    if (this.w <= 0 || this.h <= 0) return;

    this.plantAcc += dt * 20 * this.settings.growth;
    while (this.plantAcc >= 1) {
      this.plantAcc -= 1;
      this.addPlant();
    }

    for (const b of this.bunnies) this.updateBunny(b, dt);
    for (const f of this.foxes) this.updateFox(f, dt);

    this.bunnies = this.bunnies.filter((b) => !b.dead);
    this.foxes = this.foxes.filter((f) => !f.dead);

    this.sampleAcc += dt;
    if (this.sampleAcc >= 0.25) {
      this.sampleAcc -= 0.25;
      this.history.push({
        plants: this.plants.length,
        bunnies: this.bunnies.length,
        foxes: this.foxes.length,
      });
      if (this.history.length > 240) this.history.shift();
    }
  }

  pointerDown(x, y) {
    for (let i = 0; i < 6; i++) {
      this.addPlant(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30);
    }
  }

  draw(ctx) {
    ctx.fillStyle = COLORS.plants;
    for (const p of this.plants) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = COLORS.bunnies;
    for (const b of this.bunnies) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = COLORS.foxes;
    for (const f of this.foxes) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawChart(ctx);
  }

  drawChart(ctx) {
    const hist = this.history;
    const w = Math.min(340, this.w - 24);
    const h = 96;
    if (w < 80 || hist.length < 2) return;

    const x0 = 16;
    const y0 = this.h - h - 16;

    ctx.save();
    ctx.fillStyle = "rgba(8, 12, 20, 0.62)";
    ctx.strokeStyle = "rgba(120, 150, 200, 0.25)";
    ctx.lineWidth = 1;
    roundRect(ctx, x0, y0, w, h, 10);
    ctx.fill();
    ctx.stroke();

    let max = 20;
    for (const s of hist) max = Math.max(max, s.plants, s.bunnies, s.foxes);

    const plotX = x0 + 10;
    const plotY = y0 + 10;
    const plotW = w - 20;
    const plotH = h - 30;
    const series = [
      ["plants", COLORS.plants],
      ["bunnies", COLORS.bunnies],
      ["foxes", COLORS.foxes],
    ];

    for (const [key, color] of series) {
      ctx.beginPath();
      hist.forEach((s, i) => {
        const x = plotX + (i / (hist.length - 1)) * plotW;
        const y = plotY + plotH - (s[key] / max) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const counts = hist[hist.length - 1];
    let lx = plotX;
    ctx.font = "11px ui-sans-serif, system-ui, sans-serif";
    for (const [key, color] of series) {
      ctx.fillStyle = color;
      ctx.fillRect(lx, y0 + h - 14, 8, 8);
      ctx.fillStyle = "rgba(220, 232, 250, 0.8)";
      ctx.fillText(String(counts[key]), lx + 12, y0 + h - 7);
      lx += 56;
    }

    ctx.restore();
  }
}
