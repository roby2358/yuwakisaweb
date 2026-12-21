# Campaign checks
HC1. Reject distant clicks and deduct exactly one day per step.
HC2. Check cash, standing and roster capacity before hiring.
HC3. Check cover, blocked shots, reduced strength and legal paths.
HC4. Verify payout, vault unlock, retreat and persistence.
HC5. Check interrupted and consecutive holds, continued combat after success, saved progress and single payment on radio confirmation.
HC6. Check probability boundaries, both recovery limits, no duplicate rolls, routed escapes, deployment and persisted recovery.
HC7. Verify all three outcomes, persisted reports, locked orders and single settlement.

Automated checks in test/orders.cjs cover HC2 reinforcement, HC3 order cancellation and HC5 defense, escort and rescue. The Playwright checks in test/browser.cjs cover both launchers, including reloading during combat and all three debrief outcomes.
HC8. Browser tests verify that invalid saves survive a redraw and cancelled reset, and that a confirmed reset writes a fresh campaign.
