import { ParticlesSim } from "./particles.js";
import { EcosystemSim } from "./ecosystem.js";
import { SandSim } from "./sand.js";
import { FireSim } from "./fire.js";

const SIMS = [
  {
    id: "particles",
    label: "Particles",
    hint: "Click or drag to drop balls. They bounce, collide and settle.",
    ctor: ParticlesSim,
  },
  {
    id: "ecosystem",
    label: "Ecosystem",
    hint: "Grass grows, bunnies eat it, foxes hunt bunnies. Click to plant grass.",
    ctor: EcosystemSim,
  },
  {
    id: "sand",
    label: "Sand & Water",
    hint: "Drag to pour. Sand sinks through water and piles up on the floor.",
    ctor: SandSim,
  },
  {
    id: "fire",
    label: "Fire",
    hint: "Drag to orbit, scroll to zoom. Click a tree to ignite it; the forest regrows from the ground up.",
    ctor: FireSim,
  },
];

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const wrap = canvas.parentElement;
const tabsEl = document.getElementById("tabs");
const optionsEl = document.getElementById("options");
const hintEl = document.getElementById("hint");
const toggleBtn = document.getElementById("toggle");
const resetBtn = document.getElementById("reset");

let W = 0;
let H = 0;
let sim = null;
let currentId = null;
let paused = false;
let pointerActive = false;
let acc = 0;
let last = performance.now();
const STEP = 1 / 60;

function resize() {
  const rect = wrap.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = Math.max(1, Math.round(rect.width));
  H = Math.max(1, Math.round(rect.height));
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (sim) sim.resize(W, H);
}

function renderTabs() {
  tabsEl.replaceChildren(
    ...SIMS.map((def) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = def.label;
      btn.className = def.id === currentId ? "active" : "";
      btn.setAttribute("aria-pressed", String(def.id === currentId));
      btn.addEventListener("click", () => switchTo(def.id));
      return btn;
    }),
  );
}

function fmt(value) {
  const n = Number(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function renderOptions() {
  optionsEl.replaceChildren();
  if (!sim || !sim.optionDefs || !sim.optionDefs.length) return;

  for (const def of sim.optionDefs) {
    const label = document.createElement("label");
    label.className = "option";
    const name = document.createElement("span");
    name.textContent = def.label;
    label.append(name);

    if (def.type === "select") {
      const select = document.createElement("select");
      for (const choice of def.choices) {
        const opt = document.createElement("option");
        opt.value = choice.value;
        opt.textContent = choice.label;
        select.append(opt);
      }
      select.value = sim.settings[def.key];
      select.addEventListener("change", () => {
        sim.settings[def.key] = select.value;
      });
      label.append(select);
    } else {
      const input = document.createElement("input");
      input.type = "range";
      input.min = def.min;
      input.max = def.max;
      input.step = def.step ?? 1;
      input.value = sim.settings[def.key];
      const out = document.createElement("output");
      out.textContent = fmt(input.value);
      input.addEventListener("input", () => {
        sim.settings[def.key] = Number(input.value);
        out.textContent = fmt(input.value);
      });
      label.append(input, out);
    }

    optionsEl.append(label);
  }
}

function switchTo(id) {
  if (id === currentId) return;
  currentId = id;
  const def = SIMS.find((s) => s.id === id);
  sim?.dispose?.();
  sim = new def.ctor(W, H, wrap);
  hintEl.textContent = def.hint;
  acc = 0;
  renderTabs();
  renderOptions();
  if (location.hash !== `#${id}`) history.replaceState(null, "", `#${id}`);
}

function setPaused(value) {
  paused = value;
  toggleBtn.textContent = paused ? "Play" : "Pause";
}

function reset() {
  if (sim) sim.reset(W, H);
  acc = 0;
}

function localPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

canvas.addEventListener("pointerdown", (e) => {
  if (!sim) return;
  pointerActive = true;
  canvas.setPointerCapture(e.pointerId);
  const p = localPoint(e);
  sim.pointerDown?.(p.x, p.y, e.button);
});

canvas.addEventListener("pointermove", (e) => {
  if (!sim || !pointerActive) return;
  const p = localPoint(e);
  sim.pointerMove?.(p.x, p.y);
});

for (const type of ["pointerup", "pointercancel"]) {
  canvas.addEventListener(type, () => {
    pointerActive = false;
  });
}

toggleBtn.addEventListener("click", () => setPaused(!paused));
resetBtn.addEventListener("click", reset);

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.code === "Space") {
    e.preventDefault();
    setPaused(!paused);
  } else if (e.key === "r" || e.key === "R") {
    reset();
  } else if (/^[1-4]$/.test(e.key)) {
    switchTo(SIMS[Number(e.key) - 1].id);
  }
});

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (sim && !paused) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 6) {
      sim.step(STEP);
      acc -= STEP;
      steps++;
    }
    if (steps === 6) acc = 0;
  }

  if (sim) {
    ctx.clearRect(0, 0, W, H);
    sim.draw(ctx);
  }

  requestAnimationFrame(frame);
}

const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(wrap);
resize();
switchTo(SIMS.find((s) => location.hash === `#${s.id}`)?.id ?? SIMS[0].id);
requestAnimationFrame(frame);
