import * as THREE from "./vendor/three.module.js";

const EMPTY = 0;
const TREE = 1;
const FIRE = 2;
const ASH = 3;

const GX = 32;
const GY = 24;
const GZ = 32;
const CELL = 1;

const SPREAD_CHANCE = 0.06;
const ASH_DECAY = 0.006;
const SEED_CHANCE = 0.004;
const GROW_CHANCE = 0.03;

function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

export class FireSim {
  constructor(w, h, host) {
    this.settings = { density: 0.8 };
    this.optionDefs = [{ key: "density", label: "Forest density", min: 0.3, max: 1, step: 0.05 }];

    this.host = host || null;
    this.w = w;
    this.h = h;
    this.gx = GX;
    this.gy = GY;
    this.gz = GZ;
    this.size = GX * GY * GZ;

    this.grid = new Uint8Array(this.size);
    this.next = new Uint8Array(this.size);
    this.life = new Uint8Array(this.size);
    this.columnActive = new Uint8Array(this.gx * this.gz);
    this.cellTint = new Float32Array(this.size);
    for (let i = 0; i < this.size; i++) this.cellTint[i] = Math.random();

    this.frame = 0;
    this.renderer = null;

    this.initThree();
    this.reset(w, h);
  }

  // ---------------------------------------------------------------- grid

  index(x, y, z) {
    return (z * this.gy + y) * this.gx + x;
  }

  seed() {
    this.grid.fill(EMPTY);
    this.next.fill(EMPTY);
    this.life.fill(0);

    const maxH = Math.max(4, Math.round(this.gy * 0.6));
    for (let z = 0; z < this.gz; z++) {
      for (let x = 0; x < this.gx; x++) {
        const active = Math.random() <= 0.88 * this.settings.density;
        this.columnActive[z * this.gx + x] = active ? 1 : 0;
        if (!active) continue;
        const height = 3 + Math.floor(Math.random() * (maxH - 3));
        for (let y = 0; y < height; y++) this.grid[this.index(x, y, z)] = TREE;
      }
    }
  }

  reset(w, h) {
    if (typeof w === "number") this.w = w;
    if (typeof h === "number") this.h = h;
    this.frame = 0;
    this.seed();
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    if (!this.renderer) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  ignite(cell, radius = 2) {
    const { gx, gy, gz } = this;
    const cx = cell % gx;
    const cy = ((cell / gx) | 0) % gy;
    const cz = (cell / (gx * gy)) | 0;
    const r2 = radius * radius;

    for (let dz = -radius; dz <= radius; dz++) {
      const z = cz + dz;
      if (z < 0 || z >= gz) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        const y = cy + dy;
        if (y < 0 || y >= gy) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const x = cx + dx;
          if (x < 0 || x >= gx) continue;
          if (dx * dx + dy * dy + dz * dz > r2) continue;

          const i = this.index(x, y, z);
          if (this.grid[i] === TREE) {
            this.grid[i] = FIRE;
            this.life[i] = 18 + ((Math.random() * 26) | 0);
          }
        }
      }
    }
  }

  step() {
    this.frame++;
    const { gx, gy, gz, grid, next, life } = this;

    for (let z = 0; z < gz; z++) {
      for (let y = 0; y < gy; y++) {
        for (let x = 0; x < gx; x++) {
          const i = (z * gy + y) * gx + x;
          const t = grid[i];

          if (t === FIRE) {
            if (life[i] > 0) {
              life[i]--;
              next[i] = FIRE;
            } else {
              next[i] = ASH;
            }
          } else if (t === TREE) {
            let burning = false;
            for (let dz = -1; dz <= 1 && !burning; dz++) {
              const nz = z + dz;
              if (nz < 0 || nz >= gz) continue;
              for (let dy = -1; dy <= 1 && !burning; dy++) {
                const ny = y + dy;
                if (ny < 0 || ny >= gy) continue;
                for (let dx = -1; dx <= 1; dx++) {
                  if (!dx && !dy && !dz) continue;
                  const nx = x + dx;
                  if (nx < 0 || nx >= gx) continue;
                  if (grid[(nz * gy + ny) * gx + nx] === FIRE) {
                    burning = true;
                    break;
                  }
                }
              }
            }

            if (burning && Math.random() < SPREAD_CHANCE) {
              next[i] = FIRE;
              life[i] = 18 + ((Math.random() * 26) | 0);
            } else {
              next[i] = TREE;
            }
          } else if (t === ASH) {
            next[i] = Math.random() < ASH_DECAY ? EMPTY : ASH;
          } else {
            next[i] = EMPTY;
          }
        }
      }
    }

    grid.set(next);
    this.collapse();
    this.grow();
  }

  // Unsupported voxels fall: a green cube, ash pile, or burning cell with
  // empty space below drops one cell per step until it lands.
  collapse() {
    const { gx, gy, gz, grid, life } = this;

    for (let z = 0; z < gz; z++) {
      for (let x = 0; x < gx; x++) {
        for (let y = 1; y < gy; y++) {
          const i = (z * gy + y) * gx + x;
          const t = grid[i];
          if (t !== TREE && t !== ASH && t !== FIRE) continue;
          const below = i - gx;
          if (grid[below] !== EMPTY) continue;
          grid[below] = t;
          grid[i] = EMPTY;
          if (t === FIRE) {
            life[below] = life[i];
            life[i] = 0;
          }
        }
      }
    }
  }

  // Trees regrow from the ground up: a sapling sprouts on the base block,
  // then each next voxel in the column can grow once the one below it is a tree.
  grow() {
    const { gx, gy, gz, grid } = this;

    for (let z = 0; z < gz; z++) {
      for (let x = 0; x < gx; x++) {
        if (!this.columnActive[z * gx + x]) continue;
        let y = 0;
        while (y < gy && grid[(z * gy + y) * gx + x] === TREE) y++;
        if (y >= gy) continue;

        const i = (z * gy + y) * gx + x;
        if (grid[i] !== EMPTY) continue;

        if (y === 0) {
          if (Math.random() < SEED_CHANCE) grid[i] = TREE;
        } else if (grid[i - gx] === TREE && Math.random() < GROW_CHANCE) {
          grid[i] = TREE;
        }
      }
    }
  }

  // --------------------------------------------------------------- three

  initThree() {
    if (!this.host) return;

    this.canvas = document.createElement("canvas");
    Object.assign(this.canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      display: "block",
      touchAction: "none",
      cursor: "grab",
    });
    this.host.appendChild(this.canvas);

    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    } catch (err) {
      console.warn("WebGL unavailable:", err);
      this.renderer = null;
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.w, this.h, false);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060910, 0.013);

    this.camera = new THREE.PerspectiveCamera(45, this.w / this.h, 0.1, 500);
    this.target = new THREE.Vector3(0, this.gy * 0.32, 0);
    this.radius = Math.max(this.gx, this.gz) * 1.55 + this.gy * 0.25;
    this.theta = 0.9;
    this.phi = 1.02;
    this.updateCamera();

    this.scene.add(new THREE.AmbientLight(0x9fb4d8, 1.2));

    const sun = new THREE.DirectionalLight(0xfff2dd, 2.1);
    sun.position.set(-18, 32, 14);
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x4a6bff, 0.7);
    rim.position.set(22, 12, -20);
    this.scene.add(rim);

    this.fireLight = new THREE.PointLight(0xff7a2a, 0, 50, 2);
    this.scene.add(this.fireLight);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshLambertMaterial({ color: 0x0b1220 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    this.scene.add(ground);

    const grid = new THREE.GridHelper(this.gx, this.gx, 0x1d2c46, 0x111a2b);
    this.scene.add(grid);

    const geo = new THREE.BoxGeometry(0.86, 0.86, 0.86);
    this.solidMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.fireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.solidMesh = new THREE.InstancedMesh(geo, this.solidMat, this.size);
    this.fireMesh = new THREE.InstancedMesh(geo, this.fireMat, this.size);
    for (const mesh of [this.solidMesh, this.fireMesh]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
    }

    this.color = new THREE.Color();
    this.solidMesh.setColorAt(0, this.color);
    this.fireMesh.setColorAt(0, this.color);
    this.solidCells = new Int32Array(this.size);
    this.dummy = new THREE.Object3D();

    this.cellMatrix = new Float32Array(this.size * 16);
    const dummy = new THREE.Object3D();
    for (let z = 0; z < this.gz; z++) {
      for (let y = 0; y < this.gy; y++) {
        for (let x = 0; x < this.gx; x++) {
          const i = this.index(x, y, z);
          dummy.position.set((x - (this.gx - 1) / 2) * CELL, y * CELL + 0.5, (z - (this.gz - 1) / 2) * CELL);
          dummy.updateMatrix();
          dummy.matrix.toArray(this.cellMatrix, i * 16);
        }
      }
    }

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.bindPointer();
  }

  updateCamera() {
    if (!this.camera) return;
    const sp = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sp * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * sp * Math.cos(this.theta),
    );
    this.camera.lookAt(this.target);
  }

  bindPointer() {
    this.drag = null;

    this.onPointerDown = (e) => {
      if (e.button !== 0) return;
      this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = "grabbing";
    };

    this.onPointerMove = (e) => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);

      this.theta -= dx * 0.006;
      this.phi = clamp(this.phi - dy * 0.006, 0.25, 1.45);
      this.updateCamera();
    };

    this.onPointerUp = (e) => {
      if (!this.drag) return;
      const wasTap = this.drag.moved < 8;
      this.drag = null;
      this.canvas.style.cursor = "grab";
      if (wasTap) this.pickIgnite(e);
    };

    this.onWheel = (e) => {
      e.preventDefault();
      this.radius = clamp(this.radius * (1 + Math.sign(e.deltaY) * 0.09), 14, 110);
      this.updateCamera();
    };

    this.onContextMenu = (e) => e.preventDefault();

    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("pointermove", this.onPointerMove);
    this.canvas.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
  }

  pickIgnite(e) {
    if (!this.renderer) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.solidMesh, false);
    if (!hits.length) return;
    const cell = this.solidCells[hits[0].instanceId];
    if (cell !== undefined) this.ignite(cell, 2);
  }

  syncInstances() {
    const solidArr = this.solidMesh.instanceMatrix.array;
    const fireArr = this.fireMesh.instanceMatrix.array;
    const cellM = this.cellMatrix;
    const { gx, gy, gz } = this;

    let s = 0;
    let f = 0;
    let fx = 0;
    let fy = 0;
    let fz = 0;

    for (let i = 0; i < this.size; i++) {
      const t = this.grid[i];
      if (t === EMPTY) continue;

      const x = i % gx;
      const y = ((i / gx) | 0) % gy;
      const z = (i / (gx * gy)) | 0;

      if (t === FIRE) {
        const scale = 0.55 + Math.random() * 0.65;
        this.dummy.position.set((x - (gx - 1) / 2) * CELL, y + 0.5, (z - (gz - 1) / 2) * CELL);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(scale, scale * (0.8 + Math.random() * 0.7), scale);
        this.dummy.updateMatrix();
        this.dummy.matrix.toArray(fireArr, f * 16);

        this.color.setHSL(0.05 + Math.random() * 0.05, 1, 0.55 + Math.random() * 0.2);
        this.fireMesh.setColorAt(f, this.color);
        f++;
        fx += x;
        fy += y;
        fz += z;
      } else {
        const base = i * 16;
        const dest = s * 16;
        for (let k = 0; k < 16; k++) solidArr[dest + k] = cellM[base + k];

        const tint = this.cellTint[i];
        if (t === TREE) {
          this.color.setHSL(0.31 + tint * 0.03, 0.5 + tint * 0.15, 0.13 + (y / gy) * 0.13 + tint * 0.05);
        } else {
          this.color.setHSL(0.07, 0.12, 0.05 + tint * 0.05);
        }
        this.solidMesh.setColorAt(s, this.color);
        this.solidCells[s] = i;
        s++;
      }
    }

    this.solidMesh.count = s;
    this.fireMesh.count = f;
    this.solidMesh.instanceMatrix.needsUpdate = true;
    this.fireMesh.instanceMatrix.needsUpdate = true;
    if (this.solidMesh.instanceColor) this.solidMesh.instanceColor.needsUpdate = true;
    if (this.fireMesh.instanceColor) this.fireMesh.instanceColor.needsUpdate = true;

    if (f > 0) {
      this.fireLight.position.set(fx / f - (gx - 1) / 2, fy / f + 0.5, fz / f - (gz - 1) / 2);
      this.fireLight.intensity = Math.min(5, f * 0.08) * (0.85 + Math.random() * 0.3);
    } else {
      this.fireLight.intensity = 0;
    }
  }

  draw(ctx) {
    if (this.renderer) {
      this.syncInstances();
      this.renderer.render(this.scene, this.camera);
    } else if (ctx) {
      ctx.save();
      ctx.fillStyle = "#8fa0bd";
      ctx.font = "14px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText("The 3D view needs WebGL, which this browser did not provide.", 24, 40);
      ctx.restore();
    }
  }

  dispose() {
    if (!this.canvas) return;

    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    this.canvas.remove();
    this.canvas = null;

    if (this.renderer) {
      this.scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.dispose();
        }
      });
      this.renderer.dispose();
      this.renderer.forceContextLoss?.();
      this.renderer = null;
    }
  }
}
