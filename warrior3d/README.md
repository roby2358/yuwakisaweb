# Warrior — The Shattered Realm

Double-click `index.html` in a modern browser. All scripts, models, fonts and
textures are local. Saves use the browser storage key `warrior3d_save`.

Drag the title island to spin it. In play, click a gold-outlined hex to move,
or a marked enemy to attack. Click the knight to reselect. Space interacts
with your location or ends the turn. Drag to pan, scroll to zoom, use the
curved arrows to rotate, Home to recenter, and M for the overview.
Use C, S, I and J for character, skills, inventory and the journal.
Your knight has a green health bar. Hover over an enemy for current Might
and Defense, including terrain and status modifiers. Brown-roofed huts are
home to wise men; red roofs mark villages.

`isometric.js` extends the shared `GameView` for the tactical map. `realm.js`
sets up the orthographic camera and lights; `models.js` and `landscape.js`
build the geometry. `software.js` renders without WebGL when needed.

## Browser checks

With Playwright and Chromium installed, set `CHROMIUM_PATH` to the executable
and `TMPDIR` to a screenshot directory. Run `node test/browser.cjs` and
`SOFTWARE=1 node test/browser.cjs`. Without `CHROMIUM_PATH` the Linux test
runner uses `@sparticuz/chromium`. No test dependencies are needed to play.
Set `MEASURE=1` to report stationary redraws, terrain rebuilds, and frame times
for selection, panning, dragging and zooming. The benchmark waits for WebGL
draws to finish so queued GPU work is included in the timings. It also adds
four nearby enemies and times End Turn through the first frame with player
control restored, including autosave but not the rest of the movement animation.

Warrior by Rob Young and Three.js are MIT licensed. Cinzel is distributed
under the SIL Open Font License. See the local license files.
