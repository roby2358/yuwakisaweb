# Sunwake — implementation reference
Tags: [D] requested, [P] proposed design, [T] tunable.

## Purpose [D]
G-1: Craft in an explorable 3D browser island. G-2: Sustain play across visits.
Priority [P]: immediate agency, attachment, then depth. Single-player; no survival debt.

## Entities [P]
Save — Serves G-2

|Field|Type|Notes|
|---|---|---|
|x,z,yaw|number|position and camera heading|
|time|seconds|played|
|bag|item → count|wood, stone, fiber, shell, fish, berry, crystal|
|made|recipe → level|starter tools, buildings|
|ready|id → timestamp (ms)|wild renewal deadline or producer build/last collection time|
|voyages|integer|completed shipments|
|boost|seconds|berry speed remaining|
|step|integer|journal progress|
|slot|integer|active item|
|track|item or null|Pip's selected resource|

Templates — Serves G-1

|Field|Type|Notes|
|---|---|---|
|source: id, x, z, kind|string, coordinates, key|stable, linked to harvest table|
|recipe: name, cost, needs, text, max|string, counts, optional key, string, integer|base costs and level cap|

## Rules and commands [P]
Pass the save as the first argument to commands and queries. `now` is wall time in milliseconds. Commands preserve nonnegative balances and return a message on success or an empty string on rejection without mutation. `fresh()` starts at camp with three berries and level-one tools.

R-1 harvest(source, now), preview via offer — Serves G-1, G-2
```
require within REACH, ready, producer built or required tool equipped
wild: add base + applicable tool upgrades + floor(voyages / 3); renew at now + REST
producer: add min(10, floor(elapsed / GROW)) × current level; restart clock
```
R-2 craft(key, now), preview via plan — Serves G-1
```
quote = base cost × (level + 1)
require below max, prerequisite built and quote funded
deduct quote, increment level; start producer clock only on first build
```
R-3 ship(), quote via order — Serves G-2
```
order = cargo[voyages % 3] × (1 + floor(voyages / 3))
require beacon and complete order; deduct goods; increment voyages
```
R-4 select(slot) — Serves G-1
```
slots 0–3: equip hand, axe, pickaxe or rod
slot 4: require a berry; spend one, add BOOST seconds, keep equipment
reject other slots
```
R-5 track(item), query scout(nodes, now) — Serves G-1
```
require garden and valid item; toggle selection
return closest ready accessible source of selected item, or null
```
The journal guides, not gates: gather workbench materials → build workbench → garden and rack → kiln → beacon → repeat trade. Only the kiln requires the workbench on the path to the beacon; the garden and rack are optional for trade.

The client equips a missing tool on first interaction. Berries multiply speed by 1.5 and the cabin by 1.2, including while running. Menus pause movement, the day clock and boost time; renewal and production continue offline. Autosave uses `sunwake-island` in local storage after successful commands, every five seconds, on blur and on page hide.

## Numbers [T]
|Name|Value|Unit|
|---|---|---|
|REACH|3|meters|
|GROW|60000|ms per production interval|
|REST|90000|ms per renewal|
|BOOST|45|seconds|
|DAY|1200|seconds|

Recipe and source tables in core.js define content values [T].
