# Hard Company
Open index.html directly in a modern browser. No build or network access required. The browser stores one campaign locally where storage is available. Guide → New campaign resets it. If the game cannot load a save, it protects the original and displays a warning. Play in that session is temporary. Confirming New campaign allows the game to replace the protected save.

Start in Dusthaven. Hire from Company, accept the Radio Hill bounty, then move east along the highlighted hexes. Each step costs 35 credits. The marked site deploys the roster automatically. Drag the map to pan, scroll to zoom and use ◎ to fit it.

Select a green counter and move into the gold area. Click a red-ringed enemy to shoot. An order beyond the highlighted area advances as far as possible. Choose Group to combine stacked fire. Fresh units can react to movement. End round hands control to the enemy. Smoke lasts through that enemy phase. Press Withdraw to regroup at a cost. After victory walk back to any flag to recruit or reinforce. Three successful jobs reveal the vault contract.

This is a playable prototype. Salvage, extermination, defense, raid, recon and treasure hunts require three consecutive rounds with an unbroken friendly on the objective. The count advances after enemy fire, before rally. Losing coverage resets the count. Once secured, the win stays available while the company survives. Choose Radio in victory under Orders to finish any successful battle and collect payment. The convoy follows adjacent movement and rescue requires returning the carrier west. The operating account allows debt. Sound starts muted.

## Files
campaign.js owns campaign and battle state. atlas.js renders SVG terrain and counters. console.js runs orders, audio and saves. hex.js is shared with the original movement demo in base/index.html.

Use `just cc-build` to rebuild the standalone Hard-Company.html after edits.

## Triage
On victory, roll once for each eliminated friendly counter. On loss or withdrawal, roll once for each deployed counter except those that escaped by routing off the west edge. A broken unit still on the map remains exposed. Each roll gives 50% immediate return, 25% incapacitation for 5–10 strategic days or 25% permanent loss. Returning units retain experience. Incapacitated counters occupy roster slots and stay out of combat until recovered. Operations shows the latest report. Company shows remaining recovery time. When nobody can deploy, wait one day at the usual 35-credit cost or recruit. A completely empty roster triggers the existing emergency rifle hire.

## Debrief
Victory, defeat and withdrawal open a saved report over the final battlefield. Review the payout or expenses, readiness and individual triage outcomes. Choose Return to strategic map to resume the campaign.

## Verification
Run these recipes from the Hard Company directory with Just and Node installed.

- `just cc-check` runs the complete suite and builds the standalone page.
- `just cc-test` checks campaign progression, tactical orders, recruitment and outcomes.
- `just cc-browser` rebuilds and exercises both launchers. It requires Playwright and Chromium. Set CHROMIUM_PATH to select a local Chromium executable.
- `just cc-legacy` checks the original movement demo against base/CRITERIA.md.
- `just cc-format` formats active scripts and tests with Prettier.

Playing either launcher requires none of the development tools.
