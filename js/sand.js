const EMPTY = 0;
const SAND = 1;
const WATER = 2;

export class SandSim {
  constructor(w, h) {
    this.settings = { brush: "sand", size: 10 };
    this.optionDefs = [
      {
        key: "brush",
        label: "Brush",
        type: "select",
        choices: [
          { value: "sand", label: "Sand" },
          { value: "water", label: "Water" },
          { value: "erase", label: "Erase" },
        ],
      },
      { key: "size", label: "Size", min: 3, max: 30, step: 1 },
    ];
    this.reset(w, h);
  }

  reset(w, h) {
    this.w = w;
    this.h = h;
    this.cell = Math.max(4, Math.round(Math.min(w || 4, h || 4) / 130));
    this.cols = Math.max(1, Math.floor(w / this.cell));
    this.rows = Math.max(1, Math.floor(h / this.cell));

    const len = this.cols * this.rows;
    this.grid = new Uint8Array(len);
    this.moved = new Uint8Array(len);
    this.variation = new Uint8Array(len);
    for (let i = 0; i < len; i++) this.variation[i] = (Math.random() * 255) | 0;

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
    this.paint(x, y);
  }

  pointerMove(x, y) {
    this.paint(x, y);
  }

  paint(px, py) {
    const cx = Math.floor(px / this.cell);
    const cy = Math.floor(py / this.cell);
    const r = Math.max(1, Math.round(this.settings.size / 2));
    const brush = this.settings.brush;

    for (let y = cy - r; y <= cy + r; y++) {
      if (y < 0 || y >= this.rows) continue;
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || x >= this.cols) continue;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > r * r) continue;
        if (Math.random() > 0.85) continue;

        const i = y * this.cols + x;
        if (brush === "erase") this.grid[i] = EMPTY;
        else this.grid[i] = brush === "sand" ? SAND : WATER;
      }
    }
  }

  swap(a, b) {
    const t = this.grid[a];
    this.grid[a] = this.grid[b];
    this.grid[b] = t;
    this.moved[b] = 1;
  }

  step() {
    this.frame++;
    const { cols, rows, grid, moved } = this;
    moved.fill(0);
    const dir = this.frame % 2 === 0 ? 1 : -1;

    for (let y = rows - 1; y >= 0; y--) {
      for (let k = 0; k < cols; k++) {
        const x = dir === 1 ? k : cols - 1 - k;
        const i = y * cols + x;
        const type = grid[i];
        if ((type !== SAND && type !== WATER) || moved[i]) continue;

        const below = y + 1 < rows ? i + cols : -1;
        const order = Math.random() < 0.5 ? [-1, 1] : [1, -1];

        if (type === SAND) {
          if (below >= 0 && (grid[below] === EMPTY || grid[below] === WATER)) {
            this.swap(i, below);
            continue;
          }
          for (const dx of order) {
            const nx = x + dx;
            if (below < 0 || nx < 0 || nx >= cols) continue;
            const j = below + dx;
            if (grid[j] === EMPTY || grid[j] === WATER) {
              this.swap(i, j);
              break;
            }
          }
        } else {
          if (below >= 0 && grid[below] === EMPTY) {
            this.swap(i, below);
            continue;
          }
          let done = false;
          if (below >= 0) {
            for (const dx of order) {
              const nx = x + dx;
              if (nx < 0 || nx >= cols) continue;
              const j = below + dx;
              if (grid[j] === EMPTY) {
                this.swap(i, j);
                done = true;
                break;
              }
            }
          }
          if (done) continue;

          for (const dx of order) {
            const nx = x + dx;
            if (nx < 0 || nx >= cols) continue;
            const j = i + dx;
            if (grid[j] === EMPTY) {
              this.swap(i, j);
              break;
            }
          }
        }
      }
    }
  }

  draw(ctx) {
    const data = this.img.data;
    const { grid, variation } = this;

    for (let i = 0; i < grid.length; i++) {
      const t = grid[i];
      const o = i * 4;
      if (t === EMPTY) {
        data[o + 3] = 0;
        continue;
      }

      const v = variation[i];
      if (t === SAND) {
        data[o] = 214 + (v % 24);
        data[o + 1] = 178 + ((v >> 3) % 30);
        data[o + 2] = 120 + ((v >> 5) % 40);
        data[o + 3] = 255;
      } else {
        data[o] = 50;
        data[o + 1] = 130;
        data[o + 2] = 230;
        data[o + 3] = 205;
      }
    }

    this.offCtx.putImageData(this.img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.off, 0, 0, this.w, this.h);
    ctx.imageSmoothingEnabled = true;
  }
}
