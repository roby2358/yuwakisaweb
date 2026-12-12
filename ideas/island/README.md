# Sunwake

Open `index.html` directly in a WebGL-capable browser. Gather **5 wood and 3 stone**, then open Crafting to build your workbench. Follow the journal to grow your camp, light the beacon and send merchant shipments.

- **Move:** WASD, arrow keys, touch joystick or click the ground. Hold Shift to run. Drag to turn and scroll to zoom.
- **Gather:** press E or tap the nearby prompt. If it says Equip, press again to gather. Keys 1–4 select hand, axe, pickaxe or rod. Press 5 to eat a berry for speed.
- **Explore:** C crafting, B backpack, J journal, M map. Use the map to return to camp. Esc closes a menu or opens settings.
- **Scout:** build a garden to attract Pip the parrot. In your backpack, choose Find next to any material, then follow Pip. Select Stop to end the search.

Progress autosaves locally when browser storage is available. Reopen the same file in the same browser. The garden, fish rack and glass kiln store up to ten minutes of production while you're away.

## Checks

Run from this directory with Node.js. The browser check also needs Playwright with Chromium installed.

```sh
node --test test/R-*/*.test.js test/coverage.test.js
node test/browser.cjs
node tools/tune.js 6
```

The last command estimates cumulative harvests through six voyages, not play time.
