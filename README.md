# Sim Lab

A tiny collection of interactive browser simulations, built with plain HTML, CSS,
JavaScript and `<canvas>` — no build step, no dependencies.

**Live:** <https://sim-lab.ancientpagoda.workers.dev> · **Source:** <https://github.com/ancientpagoda-rgb/sim-lab>

| Simulation   | What it shows                                                        |
| ------------ | -------------------------------------------------------------------- |
| Particles    | Ball physics: gravity, wall bounces, elastic ball-to-ball collisions   |
| Ecosystem    | Predator/prey dynamics: grass → bunnies → foxes, with a live population chart |
| Sand & Water | Falling-sand cellular automaton: sand piles up and sinks through water |
| Fire         | 3D voxel forest fire: a 3D cellular automaton you can orbit, with click-to-ignite and ground-up regrowth |

## Controls

- **Space** pause / play
- **R** reset the current simulation
- **1–4** switch simulations
- Drag on the canvas to interact (drop balls, plant grass, pour sand/water, ignite trees)

## Run locally

Any static file server works:

```bash
python3 -m http.server 8000
# or
npx serve .
```

Then open <http://localhost:8000>.

## Project layout

```
index.html      page shell
style.css       layout and theme
js/main.js      simulation switching, fixed-timestep loop, canvas + input plumbing
js/particles.js ball physics
js/ecosystem.js grass / bunny / fox agents + population chart
js/sand.js      falling sand & water
js/fire.js      3D voxel forest fire (three.js)
js/vendor/      vendored three.js (MIT)
```

## Deploy

### 1. Push to GitHub

```bash
git init -b main
git add .
git commit -m "Sim Lab: browser simulations"
gh repo create sim-lab --public --source=. --push
```

If you don't have the `gh` CLI, create an empty repository on github.com, then:

```bash
git remote add origin git@github.com:<you>/sim-lab.git
git push -u origin main
```

### 2. Host on Cloudflare

The site is a static-assets Worker (Cloudflare's current unified Pages/Workers
platform), configured by `wrangler.jsonc`:

```bash
npx wrangler login   # once
npm run deploy       # wrangler deploy
```

Live at <https://sim-lab.ancientpagoda.workers.dev>.

For automatic deploys on every push, connect the repository in the Cloudflare
dashboard under **Workers & Pages → Create → Import a repository**.
