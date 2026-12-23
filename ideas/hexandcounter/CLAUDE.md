# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Hex & Counters** is a minimal browser hex-and-counter game intended as a clean baseline
for future board-wargame-style games. The current build is a movement puzzle: move the
player counter (P) across a procedurally generated terrain map to a target hex to win.

Design docs follow the ontology-spec format: **`ONTOLOGY.md`** is the implementation
reference (purpose/goals `G-n`, entities, invariants, rules as pseudocode, numbers,
commands); **`CRITERIA.md`** turns each rule into a row `R-n` that owns `test/R-n/`;
**`RATIONALE.md`** holds the why (`D-n`); **`ARCHITECTURE_LOG.md`** is the dated history.
`DYNAMICS.md` is why the puzzle works; `README.md` is intent + UI. Cite stable IDs
(`R-12`, `D-9`), never section numbers, and reconcile ONTOLOGY + CRITERIA + RATIONALE + log
in the same change as the code.

The codebase began as an extraction from the [Realm](../realm/) project, and `README.md`
notes the ongoing goal of stripping out Realm artifacts (danger points, resources,
installations) so they don't leak into new games.

## Running / Developing

No build or install step. Scripts load as plain globals, so you can **double-click
`index.html` to run from `file://`**. Serving over HTTP also works if you prefer:
```bash
npx serve .
# or
python -m http.server 8000
```

## Architecture

### What actually runs

The game is **`index.html` + game modules + shared libs + `index.css`**. It loads as
**plain `<script>` globals** (no ES modules) so the page runs from `file://` on a
double-click; `index.html` lists the scripts in dependency order and `index.js` is a thin
bootstrap that wires them together. The code is factored for an eventual client/server
split — the seam is drawn so State + Engine could run server-side unchanged:

| Module | Global | Role |
|---|---|---|
| `artifacts.js` | `GameArtifacts` | Static **rules-data** — `TERRAIN`, `MOVEMENT_COST`, `PLAYER_MP`, `MAP_COLS/ROWS`, and every generation constant (`GEN_MAX_ATTEMPTS`, `KNOWN_GOOD_SEED`, elevation cuts, scatter fractions, enemy dice). Server-side; no colors/pixels. |
| `displayartifacts.js` | `GameDisplayArtifacts` | Client-only **display attrs** — `HEX_SIZE`, `COUNTER_SIZE`, `TERRAIN_COLORS`, `TERRAIN_NAMES`, `PLAYER_COLOR`, `TARGET_COLOR`, plus canvas chrome (`BG_COLOR`, `INK_COLOR`, `HEX_LINE_COLOR`, `REACH_COLOR`, `ATTACK_COLOR`, `UI_FONT`), partly mirroring the `index.css` tokens. Keyed off `GameArtifacts.TERRAIN`; read only by `GameUI` and the pixel helpers in `hex.js`. |
| `piece.js` | `Piece` | Base type for a **positioned token** — `{ q, r, color, label }` plus `key`/`isAt`/`moveTo`. Player, target, and enemies are all `Piece`s; games on this base subclass it (hp, faction). DOM-free (depends only on `Hex`); a light record so state stays snapshot-able. |
| `board.js` | `Board` | **Query layer over the hex `Map`** — `moveCost`/`isPassable`/`passableHexes`/`neighbors`/`hasPath`. A transient wrapper around `GameState.hexes` (the plain serializable truth), rebuilt whenever the map is. DOM-free; reads `MOVEMENT_COST` from `GameArtifacts`. |
| `gamestate.js` | `GameState` | Authoritative, **serializable data only** — `seed`, `hexes`, `player`, `target`, `enemies` (each a `Piece`), `turn`, `mp`, `gameWon`, `phase`. No behavior, no DOM, no view/interaction state. |
| `gameengine.js` | `GameEngine` | **Rules + generation** over a `GameState`, delegating terrain queries to its `board`. DOM-free and render-free: methods mutate state and *return outcomes*. Owns `newGame`/`diamondSquare`/`assignTerrain`, `computeReachable`, `movePlayer`, `endTurn`, `moveEnemies`. |
| `gameui.js` | `GameUI` | The **client**: canvas rendering, DOM HUD, camera/pan, hover, selection/targeting/overlay modal state, and all input wiring. Drives the engine and re-renders from state. |

Shared libraries the game modules depend on:

| Module | Used for |
|---|---|
| `hex.js` | Axial hex math + `bfsHexes` (Dijkstra reachability), `Hex.key`, `drawHexPath`. Pixel helpers read `GameDisplayArtifacts.HEX_SIZE`; the axial math the engine uses needs neither artifacts file. |
| `rando.js` | `Rando` RNG helpers, **seedable** via `Rando.seed(n)` (mulberry32) so a game is reproducible from `state.seed` |
| `colortheory.js` | `ColorTheory.randomScheme` / `rgbToHex` for per-enemy counter colors |
| `sound.js` | `GameSound` — client-only WebAudio bleeps/boops (pulse wave over a pentatonic scale), adapted from Warrior. Owned by `GameUI`; randomizes with `Math.random` so it never perturbs the seeded `Rando` stream. |

Server-readiness notes baked into the split: all randomness routes through the seeded
`Rando` (map, spawns, and AI reproduce from `state.seed`); `GameEngine.movePlayer`
re-derives legality from its own `computeReachable` rather than trusting a caller-supplied
cost (the "never trust the client" rule). Still deferred — a serialized command/protocol
layer between UI and engine, and `GameState` (de)serialization; today `GameUI` calls engine
methods directly.

The live game draws flat-color hexes via `drawHexPath` + `TERRAIN_COLORS`; there is no
sprite/image pipeline. (Earlier `terrain.js` and `renderer.js` modules were Realm leftovers,
unwired and broken, and have been removed.)

### Input architecture (see `UI_CONTROLS.md`)

`UI_CONTROLS.md` is the **controls specification** for a family of hex-and-counter games,
organized in layers (core first, increasingly optional). **This game is the reference
implementation of its core (Layers 1–2)**; `gameui.js` carries the wiring and inert
extension points for the optional layers. Comments in `gameui.js` cite the layer they
implement (e.g. `L1.2`, `L2.1`, `L4`). The rule-side hooks they route to
(`computeAttackable`, `locationAt`) live on `GameEngine`.

- A stack of modal flags decides what any click/key means: `overlay` → `targeting` →
  `selection`, with `phase` gating the whole thing. Handlers check them in that priority order.
- `phase` gates map input to the player's turn (L1.1). `selection = { reachable, attackable }`
  is computed once at select time; the click handler is a **pure lookup** against those sets
  (L1.2). Movement auto-ends the turn at 0 MP (L1.4). Pan is a render-only offset; hover is
  tracked separately (L1.3). `primaryAction()` is the one context-sensitive action behind
  End-Turn / Space / Enter (L2.1). Esc peels back one modal layer, deepest first (L2.2).
  Overlays capture and consume their dismissing input (L5).
- **Extension points that are intentionally inert** in this move-only game (the optional
  layers): `computeAttackable()` returns empty — no combat (L3); the `targeting` modal state —
  no aimed abilities (L4); `locationAt()` returns null — no interactive locations (L2.1).
  When adding combat/skills/locations, fill these in — the dispatch already routes to them.

### Coordinate system

Axial `(q, r)`, pointy-top hexes, stored in a `Map<string, hex>` keyed by `"q,r"` via
`hexKey()`. The grid is laid out as a rectangle of `MAP_COLS × MAP_ROWS` with a per-row
`qOffset = -floor(row/2)`, so each hex also carries its `col`/`row`. Player/target placement
sorts by `col` for true left/right ends. Pan is a screen-space `(panX, panY)` offset applied
in `hexToScreen` / `screenToHex`.

### Hex object shape (as built in `gameengine.js`)

```javascript
{ q, r, col, row, elevation, isEdge, terrain }
```
`elevation` is generation-only. Forks add their own per-hex fields when a rule needs them.

## Game Model (see DYNAMICS.md)

- **Map**: 60×40 hex grid; terrain assigned by elevation percentile (water/plains/hills/
  mountain) then forest/scrub/rough scattered in; edges forced to water.
  `GameEngine.newGame` seeds `Rando` and regenerates (up to `GEN_MAX_ATTEMPTS`) until a
  path exists from player to target (`hasPath`); failing that it falls back to
  `KNOWN_GOOD_SEED` and records it, so every game is winnable and reproduces from `state.seed`.
- **Player**: `PLAYER_MP` (6) movement points per turn, spendable across multiple moves;
  reachability comes from `bfsHexes` treating enemy hexes as impassable.
- **Enemies**: 2d6 of them, spawned on passable hexes; each moves one random hex per turn.
  Water/mountain are impassable (`MOVEMENT_COST` of `Infinity`).
- **Win**: move onto the target hex. **No combat and no defeat condition** — landing on an
  enemy is impossible (enemy hexes are excluded from reachability), not an attack.

### Interaction

Click P to select → reachable hexes highlight yellow → click a highlighted hex to move.
Click P again or a non-highlighted hex to deselect. Left-drag pans: a stationary left
press is a click (select/move), a drag past a few px pans (see `DRAG_THRESHOLD` in
`gameui.js`). Space/Enter ends the turn. Movement auto-ends the turn when MP hits 0.

## Conventions

- Pure client-side — plain `<script>` globals (no ES modules), no Node/npm, no build step,
  no bundler. Most modules wrap their definition in an IIFE assigning one global to keep
  top-level names from colliding across scripts; the single-class value libs (`Hex`,
  `Piece`) declare the class at top level instead.
- Tests: `node test/run.js` (`-v` for every check). DOM-free: `test/helpers/load.js` boots
  the engine/state/board/piece stack in a vm (no canvas, no display artifacts). Each
  `CRITERIA.md` R-row owns `test/R-n/` (one rule per test); `test/integration/smoke.js` is a
  happy-path walkthrough; `test/coverage.js` fails if CRITERIA and the `R-n` dirs disagree.
  It's the regression net for refactors of this base platform.
- Every engine command returns `{ ok, ... }`; `ok:false` means illegal and nothing changed.
- Color values are 0–1 floats except when converting to `#rrggbb` strings for canvas.
- Terrain types come from `GameArtifacts.TERRAIN`; movement from `GameArtifacts.MOVEMENT_COST`.
  Colors/labels/geometry come from `GameDisplayArtifacts` (client-only — the engine never reads it).
