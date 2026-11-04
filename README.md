# Pelagic v3 — evolving ecosystem and lineage skirmishes

Open **dist/Evolving-Ecosystem-v3.sb3** in Scratch 3, press the green flag,
then use full-screen mode. The original `bugs (1).sb3` remains unchanged.
The main `dist/Evolving-Ecosystem.sb3` is also the latest build; v2 is retained.

## New in v3

- **No native variable or list monitors.** All counters, labels, health/energy
  bars, vitals, genetics, history, and minimap are drawn inside the game.
- Click an organism to inspect it. **I** or a click inside the right panel switches
  between vitals and genes. The panel shows missing jaws, armor, antennae,
  remaining eyes, and surviving left/right limbs.
- The requested mixed population starts with **24 grazers, 12 omnivores, and
  6 carnivores**, distributed across six color-related founder lineages. Hunters
  begin as subadults; other founders are juveniles. Offspring still begin small.
- Stronger heritable variation: structural additions/removals/replacements,
  zero-to-three eyes, eyeless antenna users, segmented bodies, tails, paddles,
  grasping arms, armored arms, shells, jaws, and spikes. Most properties mutate
  in both directions; appearance is inherited rather than rerolled each frame.
- Actual asymmetric part loss. Limbs, jaws, shell armor, antennae, and eyes can be
  severed. Pieces drift and fade in world space. Wounds can heal, but a detached
  part stays absent for that individual's lifetime. Injuries are not inherited.
- Rooted paddle strokes, swaying antennae, attacking lunges/jaw motion, and hit
  marks. The visual model reflects lost parts and expressed genes.
- Predation, costly territorial clashes between lineages, and nearby kin reacting
  to an attack on a relative. Organisms may flee or abandon fights. Successful
  predatory bites provide energy; rivals pay for unproductive aggression.

These are autonomous organism skirmishes, **not** an RTS with commanded armies,
scripted wars, mandatory winners, or guaranteed perpetual predator populations.
There is no invisible respawn or automatic rescue from extinction.

## Controls

| Input | Action |
| --- | --- |
| Green flag | Start / restart the ecosystem |
| Click organism | Select and inspect |
| I or click inspector | Switch vitals / genes |
| F | Follow selected organism |
| Drag water / arrow keys | Pan |
| Q / E or − / = | Zoom out / in |
| R | Restore the closer observation view |
| O | Whole-world overview |
| Space or click LIVE/PAUSED | Pause / resume |
| 1 / 2 / 3 | 1 / 3 / 8 simulation steps per rendered frame |
| [ / ] | Change algae regeneration by 0.25 particles per tick |

The camera and inspector continue working while paused. Dragging does not also
select. Click the stage before using keys in an editor. Use full-screen mode for
readable text. The opening guide sprite keeps thousands of engine blocks out of
view; the Ecosystem sprite contains the generated simulation code.

## Ecology and tradeoffs

The world is 2400 × 1800 with 42 founders and an 80-organism slot cap. Regenerating
algae and decaying carrion supply energy. Organisms move, eat, grow, age, rest,
seek partners, hunt, fight, retreat, and die whether they are on camera or not.

Reproduction requires two compatible organisms to physically meet, reproductive
maturity, sufficient health and energy, and completed cooldowns. Each parent
pays energy. Genes recombine, then undergo bounded small or occasional larger
mutations. Individual IDs, parents, generations, and founder lineages are retained.

Paddles provide more propulsion; hook arms extend feeding reach; armored arms
reduce damage but add weight. Body armor, spikes, sensing, speed, size, segments,
and appendages have metabolic or movement costs. Severed paddles reduce propulsion;
missing jaws reduce feeding/attacking and prevent swallowing; missing armor loses
its protection. Eyeless organisms sense less visually, and functional antennae
provide an alternative, including longer-range mating pheromone detection. That
sensing finds a partner; reproduction still requires movement and contact.

Mating-ready organisms seek partners rather than endlessly resting beside food.
Predators can prefer nearby carrion and should not pursue prey using a severed
jaw. These rules increase opportunities for continuing reproduction and conflict,
but ecological outcomes remain stochastic. A population may collapse, predators
may disappear, or simple strategies may win. Restarting creates a new run.

## Generate and validate

Python 3.10+; **no Python packages are required**.

```sh
python3 generate.py
python3 -m unittest discover -s tests -v
python3 -m ecosystem.validation dist/Evolving-Ecosystem.sb3
```

`generate.py --source INPUT.sb3 --output OUTPUT.sb3` is supported. Preserve manual
Scratch edits under a different filename before regenerating an output. The
source artwork and generator produce byte-identical builds.

| Module | Responsibility |
| --- | --- |
| `dsl.py` | Scratch block AST and graph emission |
| `state.py` | Entity schema, settings, gene ranges |
| `project.py` | Assembly, start guide, archive packaging |
| `assets.py` | Rooted/mirrored SVG art, cached glyphs and panels |
| `genetics.py` | Mixed founders, recombination, mutations |
| `simulation.py` | Growth, resources, grid, reproduction, aging |
| `anatomy.py` | Permanent loss and bounded severed debris |
| `ai.py` | Sensing, steering, hunting, mates, rival/kin response |
| `combat.py` | Feeding, attacks, injuries, retaliation, swallowing |
| `rendering.py` | Culled/adaptive animated anatomy and debris |
| `camera.py` | Camera, selection, stable-ID following |
| `ui.py` | In-game text, bars, inspector, statistics and maps |
| `validation.py` | References, procedures, assets and hashes |

Modules live in `ecosystem/`. Fixed-slot parallel lists and linked spatial cells
avoid per-part clones and global all-pairs collision scans. Custom blocks use
run without screen refresh. Antenna-assisted mate searches are staggered. The
UI stamps cached glyphs and panel art, so it needs no custom extension or online
text service. The only extension is Scratch's built-in **Pen**.

## Tests and limits

Structural checks cover the block graph, shared variables/lists, procedure calls,
original artwork preservation, asset hashes, ZIP packaging and reproducible builds.
Actual Chromium/Scratch VM tests live in `tests/`:

- `startup_runtime.cjs`: real File > Load from your computer import, start guide,
  green flag, no visible monitors, advancing simulation.
- `camera_runtime.cjs`: pause, speeds, zoom, reset, selection, follow, dragging,
  rate adjustment and stable IDs.
- `expansion_runtime.cjs`: clickable custom inspector, image-changing animation,
  eyeless/missing-part rendering, no variable/list overlays.
- `runtime.cjs`: real feeding, contact reproduction and costs, combat, permanent
  severing, finite debris, functional loss, mortality, and a 4,000-tick ecology run.

Browser tests require Node.js, Chromium, Python 3.12+, and the local editor.
Optional Linux setup from the repository root:

```sh
bash tools/editor/install.sh
python3 tools/editor/server.py --port 8601
# In another terminal:
NODE_PATH="$PWD/tools/editor/node_modules" node tests/startup_runtime.cjs
```

The helper pins dependencies, verifies the editor archive's SHA-512, and serves
only this project's bundled assets. Online Scratch library additions are optional
and are not proxied by this helper. In
this prepared environment, use `NODE_PATH=/workspace/.cloud-setup/scratch/node_modules`
and `EDITOR_URL=http://127.0.0.1:8601/` before `node tests/NAME.cjs`.
See `dist/validation-results.md` for actual outcomes and their scope.

Performance varies with zoom, population, visible anatomy, and browser. The project uses standard Scratch blocks intended for portability, but this release
was validated in Scratch's browser VM; no TurboWarp-specific frame-rate claim is made. Injuries
use individual lost counts/flags plus aggregate structure-class wounds, not a full
finite-element body model. Body aspect has nine visual samples. History is
bounded, and no persistent ancestry tree or neural network is implemented.
