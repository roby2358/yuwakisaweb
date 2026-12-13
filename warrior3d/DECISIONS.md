# Decisions
### D-1 Local fork with an orthographic view — Proposed
2026-12-12: copied the playable MIT scripts instead of linking to the sibling or
reimplementing the RPG. This keeps file launch independent (G-2) and lets the
overview and tactical view share rules (G-1). No balance retuning.

### D-2 Two rasterizers, one scene — Proposed
2026-12-12: use WebGL 2 with shadows when available; otherwise project and
depth-test the same triangles on the CPU. This retains G-1 on browsers without
GPU acceleration, unlike a fallback to a flat map.
