---
name: hard-company
description: Local build and verification commands for the Hard Company browser game.
---
Run recipes in ideas/hardcompany. Edit the source files and regenerate the standalone page.

- `just cc-build` builds Hard-Company.html.
- `just cc-test` runs the campaign and tactical checks.
- `just cc-legacy` runs the original engine suite.
- `just cc-browser` builds and tests both launchers using Playwright. Use CHROMIUM_PATH to select a local Chromium executable.
- `just cc-check` runs all three suites and rebuilds the standalone page.
- `just cc-format` formats active game scripts and tests with Prettier on PATH.
