// test/skillpoints.js — skill points owned have no ceiling; MAX_SP limits the
// points applied (Player.gainSP / appliedSP / freeSP), and the save record no
// longer carries a per-player limit. Run: node test/skillpoints.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { Player, MAX_SP, STARTING_SP } = load(
    scripts.slice(0, scripts.indexOf('player.js') + 1),
    ['Player', 'MAX_SP', 'STARTING_SP']);

// Owning: gainSP adds past MAX_SP.
const player = new Player(0, 0);
assert.equal(player.sp, STARTING_SP);
player.gainSP(MAX_SP + 10 - STARTING_SP);
assert.equal(player.sp, MAX_SP + 10, 'gainSP stopped short of the points given');

// Applying: only MAX_SP of the points owned can be applied.
const applied = player.appliedSP();
assert.ok(applied > 0, 'a new player has a trained skill');
assert.equal(player.freeSP(), MAX_SP - applied, 'free SP is MAX_SP less the points applied');

// Below MAX_SP owned, free SP is points owned less points applied.
const fresh = new Player(0, 0);
assert.equal(fresh.freeSP(), STARTING_SP - fresh.appliedSP());

// The save record holds the points owned and no limit of its own.
const saved = JSON.parse(JSON.stringify(player));
assert.equal(saved.sp, MAX_SP + 10);
assert.ok(!('maxSP' in saved), 'the save record still carries maxSP');
assert.equal(Player.fromJSON(saved).freeSP(), MAX_SP - applied);

console.log('skillpoints ok: ' + (MAX_SP + 10) + ' owned, ' + player.freeSP() + ' free of ' + MAX_SP);
