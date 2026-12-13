# Checks
|ID|Given|Expect|Instrument|
|---|---|---|---|
|R-1|rotate, pan and zoom|tile centers pick the same coordinates|manual — inspect projected edges|
|R-2|exploration|fog hides enemies|manual — inspect frontier|
|R-3|end turn and reload|independent save resumes|manual — inspect resumed inventory|
|U-1|file launch|title and playable scene|manual — inspect desktop and phone screenshots|
|U-2|hover a visible enemy|effective Might and Defense in the tooltip and context bar|manual — inspect fight screenshot|
|U-3|exploration|green warrior HP bar, brown hut and red village roofs|manual — inspect landmarks and health|
|X-2|repeated UI redraws and selection changes|no stationary 3D draws or terrain rebuilds|manual — run browser check with MEASURE=1|
|X-1|first turn|can identify warrior and a legal move|manual — playtest|

Status 2026-12-12: `test/browser.cjs` exercises R-1 through R-3 and U-1 in
Chromium with both renderers, including one seeded movement and combat scenario.
Tile boundaries, long-run progression and X-1 still need human playtesting.
