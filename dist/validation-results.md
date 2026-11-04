# Pelagic v3 validation

The release contains **6,405 standard Scratch blocks, 29 custom procedures,
three targets, 126 costume references and 99 unique SVG assets**. Pen is the
only extension. No native variable or list monitors are displayed.

## Checks completed

- Five structural/reproducibility unit tests pass: valid block connections,
  shared variable/list references, procedure definitions/calls, asset hashes,
  preserved supplied artwork, complete ZIP packaging, corrupt-reference rejection,
  undefined-procedure rejection and byte-identical generation.
- The actual **File > Load from your computer** journey passes in Chromium with
  Scratch GUI/VM 15.3.0. It opens the guide/start screen, starts from the green
  flag, advances time, draws the custom HUD and leaves zero native monitors visible.
- Camera checks pass for pause, speed, zoom/reset, selection, body-edge picking,
  following, drag/click separation, algae adjustment and stable-ID slot reuse.
- Inspector tests pass for both I-key and panel-click page switching. A cropped
  world image changes between two paused animation phases, confirming actual
  appendage rendering changes rather than just an increasing timer label.
- Eyeless and asymmetric missing-part diagnostic scenes render correctly.
- Actual VM mechanics checks pass for natural movement/feeding/growth, physical
  two-parent reproduction and paid energy/cooldowns, rejecting distant parents,
  idempotent death, swallowing, damage, retaliation, starvation and senescence.
- Controlled severing removes exactly the available parts: two left limbs, one
  jaw, shell, antenna structure and eye produced six debris pieces. An additional
  attempt cannot remove an already absent limb. Healing does not regrow them.
  Even after acute wounds are cleared, missing paddles reduce propulsion.
- Fractional algae generation produces one particle over four ticks at rate 0.25.
- The included optional editor setup was run: pinned npm dependencies installed,
  GUI archive SHA-512 verified, archive extracted, and structural tests passed.

## Natural 4,000-tick run

The test invokes the delivered Scratch procedures through the real VM sequencer;
it does not substitute a Python/JavaScript simulation. The natural run contains
no forced births, deaths, trait changes, respawns or combat outcomes.

| Measurement | Observed result |
| --- | ---: |
| Founders | 42: 24 grazers, 12 omnivores, 6 carnivores |
| Births | 52 |
| Deaths, all causes | 58 |
| Final living population | 36 |
| Highest living generation | 5 |
| Mean living generation | 2.9 |
| Attack attempts | 790 |
| Landed hits | 607 |
| Combat deaths | 21 |
| Severed parts | 63 |
| Carnivores at ticks 1,000 / 2,000 / 3,000 / 4,000 | 2 / 1 / 1 / 0 |
| Test wall time, simulation calls | 75.8 seconds |

All sampled numeric state remained finite, every organism stayed within the
world bounds, and the population counter matched occupied live slots. This
supports continued multi-generation ecology and visible conflict in that run;
it does **not** establish indefinite stability. Carnivores can disappear, as they
did by the end of this run. Surviving omnivores/territorial organisms can continue
fighting. No artificial predator replacement is hidden in the simulation.

The full ecology test preceded the final eye-placement-only rendering correction;
structural, startup, camera and inspector/rendering checks were rerun afterward.

## Performance and scope

Default-scene checks measured roughly 16–18 simulation ticks/second in isolated
headless Scratch-browser runs. Concurrent browser test runs were slower. These
figures depend on zoom, anatomy, population and machine; they are not a TurboWarp
benchmark. Full-screen mode improves readability, not computational throughput.

Diagnostic anatomy screenshots deliberately set traits and injuries to exercise
rendering branches; they are not claimed to be naturally evolved individuals.
The normal release starts from the documented mixed population. The original
artwork file remains unchanged.

The system models territorial/kin-response skirmishes, not a scripted army or
political war simulator. It has bounded history/debris and no persistent family
tree, neural network, automatic rescue, or guaranteed evolutionary progression.
