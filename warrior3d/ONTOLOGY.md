# Warrior 3D — view contract
## 0 Purpose
[D] G-1 Play Warrior in an isometric browser world. G-2 Keep Warrior isolated.
[P] Prioritize legible actions over scenery. The copied game engine owns all rules.

## View state [P] — Serves G-1
|Field|Type|Notes|
|---|---|---|
|panX, panY|pixels|projected origin|
|scale|pixels per world unit|zoom|
|tilt, angle|radians|orthographic camera elevation and orbit|
|showingWorldMap|boolean|overview intercepts clicks|
|state|GameState|read only in the view|

## Rules and interface [P]
R-1 Projection and picking — Serves G-1
```
project axial x,z and tile height through the orthographic camera
pick the highest intersected tile top, falling back to the ground plane in gaps
use engine.reach() and the existing action dispatch for legality
```
R-2 Visibility — Serves G-1
```
draw revealed terrain, dim remembered tiles, omit unseen enemies
```
R-3 Persistence — Serves G-2
```
save and continue only through the 3D store
```
Camera commands panTo(x,y), centerOn(hex), rotate(direction) and zoom(factor,x,y) change display only.
Existing MoveAction, strikes, skills, AI and quest events remain authoritative.

## Map readability [D] — Serves G-1
Start at 34.5 pixels per hex radius. A green bar follows warrior HP.
Brown roofs identify wise men; red roofs identify villages. Enemy inspection
shows current melee attack (Might) and Defense from the engine.
Small pans can shift the buffered scene; update projected markers every frame.
