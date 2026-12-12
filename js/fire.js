const EMPTY = 0;
const TREE = 1;
const FIRE = 2;
const ASH = 3;

export class FireSim {
  constructor(w, h) {
    this.settings = { wind: 0.4, density: 0.8 };
    this.optionDefs = [
      { key: "wind", label: "Wind", min: -1, max: 1, step: 0.1 },
      { key: "density", label: "Forest density", min: 0.3, max: 1, step: 0.05 },
    ];
    this.reset(w, h);
  }

  reset(w, h) {
    this.w = w;
    this.h = h;
    this.cell = Math.max(4, Math.round(Math.min(w || 4, h || 4) / 110));
    this.cols = Math.max(1, Math.floor(w / this.cell));
    this.rows = Math.max(1, Math.floor(h / this.cell));

    const len = this.cols * this.rows;
    this.grid = new Uint8Array(len);
    this.next = new Uint8Array(len);
    this.life = new Uint8Array(len);
    this.variation = new Uint8Array(len);

    for (let i = 0; i < len; i++) {
      this.variation[i] = (Math.random() * 255) | 0;
      if (Math.random() < 0.6 * this.settings.density) this.grid[i] = TREE;
    }

    this.frame = 0;
    this.buildCanvas();
  }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    this.reset(w, h);
  }

  buildCanvas() {
    this.off = document.createElement("canvas");
    this.off.width = this.cols;
    this.off.height = this.rows;
    this.offCtx = this.off.getContext("2d");
    this.img = this.offCtx.createImageData(this.cols, this.rows);
  }

  pointerDown(x, y) {
    this.ignite(x, y);
  }

  pointerMove(x, y) {
    this.ignite(x, y);
  }

  ignite(px, py) {
    const cx = Math.floor(px / this.cell);
    const cy = Math.floor(py / this.cell);
    const r = 3;

    for (let y = cy - r; y <= cy + r; y++) {
      if (y < 0 || y >= this.rows) continue;
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || x >= this.cols) continue;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > r * r) continue;

        const i = y * this.cols + x;
        if (this.grid[i] === TREE) {
          this.grid[i] = FIRE;
          this.life[i] = 14 + ((Math.random() * 20) | 0);
        }
      }
    }
  }

  step() {
    this.frame++;
    const { cols, rows, grid, next } = this;
    const wind = this.settings.wind;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const t = grid[i];

        if (t === FIRE) {
          if (this.life[i] > 0) {
            this.life[i]--;
            next[i] = FIRE;
          } else {
            next[i] = ASH;
          }
        } else if (t === TREE) {
          let p = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= rows) continue;
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const nx = x + dx;
              if (nx < 0 || nx >= cols) continue;
              if (grid[ny * cols + nx] !== FIRE) continue;

              const chance = 0.12 + (dx === 0 ? 0 : dx * wind * 0.18);
              if (chance > p) p = chance;
            }
          }

          if (p > 0 && Math.random() < p) {
            next[i] = FIRE;
            this.life[i] = 10 + ((Math.random() * 18) | 0);
          } else {
            next[i] = TREE;
          }
        } else if (t === ASH) {
          next[i] = Math.random() < 0.004 ? EMPTY : ASH;
        } else {
          next[i] = Math.random() < 0.0012 ? TREE : EMPTY;
        }
      }
    }

    grid.set(next);
  }

  draw(ctx) {
    const data = this.img.data;
    const { grid, variation } = this;
    const flicker = (this.frame * 7) & 255;

    for (let i = 0; i < grid.length; i++) {
      const t = grid[i];
      const o = i * 4;
      if (t === EMPTY) {
        data[o + 3] = 0;
        continue;
      }

      const v = variation[i];
      if (t === TREE) {
        data[o] = 30 + (v % 30);
        data[o + 1] = 120 + ((v >> 2) % 70);
        data[o + 2] = 45 + ((v >> 4) % 30);
      } else if (t === FIRE) {
        const f = (v + flicker * 3) & 255;
        data[o] = 255;
        data[o + 1] = 90 + ((f * 2) & 140);
        data[o + 2] = f & 60;
      } else {
        data[o] = 60 + (v % 20);
        data[o + 1] = 58 + ((v >> 3) % 16);
        data[o + 2] = 55 + ((v >> 5) % 14);
      }
      data[o + 3] = 255;
    }

    this.offCtx.putImageData(this.img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.off, 0, 0, this.w, this.h);
    ctx.imageSmoothingEnabled = true;
  }
}
