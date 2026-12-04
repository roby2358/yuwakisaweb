# Star Warrior

A single-player tactical hex RPG in space. You fly one ship through a large procedural
sector that chaos is tearing apart. You fight with guns only, in two reaches: point-blank
guns hit the next hex and draw return fire, long-range guns reach farther and are never
answered. The ship grows through fights, loot and skills, seals the rifts, and ends the run
by sealing the Maw. Starbases and outposts offer missions (clearing the space around a
base, carrying cargo to another), which pay credits, skill points and a reputation that
opens harder and better-paid work.

Star Warrior is a port of the fantasy hex RPG Warrior to a space theme. It keeps that
game's rules and balance and changes the setting, the vocabulary and the art.

## Run

Double-click `index.html`. The game runs from `file://` with plain `<script>` includes:
no build step, no server, no dependencies. Progress is saved in the browser's
localStorage.

## Check

The checks need only Node, no browser. Run them from this directory:

```
node test/scripts.js
node test/fx.js
node test/skilllibrary.js
node test/text.js
node test/creatures.js
node test/skillformulas.js
node test/rend.js
node test/stealth.js
node test/missions.js
node test/world.js
node test/glyphs.js
node test/smoke.js
```

`test/smoke.js` plays a whole seeded game against a small DOM stub and takes about 30
seconds.

## Docs

- [DYNAMICS.md](DYNAMICS.md): the design. Theme, drivers, combat, enemies, skills, strategies.
- [ONTOLOGY.md](ONTOLOGY.md): the implementation reference. Entities, rules as pseudocode, numbers, commands.
- [DECISIONS.md](DECISIONS.md): what was decided, the alternatives and the history.
- [missions/ONTOLOGY.md](missions/ONTOLOGY.md): the implementation reference for the mission system (`missions/missions.js`); [missions/MISSIONS.md](missions/MISSIONS.md) is its design discussion.
- [CLAUDE.md](CLAUDE.md): architecture notes for working on the code.
