// Checks QuestViews' owed notices against a stub game: a notice waits while a
// dialog is up or it is not the player phase, shows once the dialog closes,
// and stays owed when a dialog opens over it. Run: node test/quest_views.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { QuestViews } = load(scripts.slice(0, scripts.indexOf('quest_views.js') + 1), ['QuestViews']);

const shown = [];
const state = { dialogOpen: false, playerTurn: true };
const vctx = {
    isPlayerTurn: () => state.playerTurn,
    dialogIsOpen: () => state.dialogOpen,
    showDialog: (title, body) => { shown.push(title); state.dialogOpen = true; },
};
const views = new QuestViews(vctx);
const notice = title => ({ title, body: '' });

// Owed with a dialog up: nothing shows, and the notice waits.
state.dialogOpen = true;
views.owe(notice('first'));
assert.deepEqual(shown, []);
assert.equal(views.notices.length, 1);

// That dialog closes: the notice shows.
state.dialogOpen = false;
views.dialogClosed();
assert.deepEqual(shown, ['first']);
assert.equal(views.shownNotice.title, 'first');

// A dialog opens over it: it stays owed, and shows again when that one closes.
views.dialogOpened();
assert.equal(views.shownNotice, null);
assert.equal(views.notices.length, 1);
state.dialogOpen = false;
views.dialogClosed();
assert.deepEqual(shown, ['first', 'first']);

// Read: the next one owed is shown.
views.owe(notice('second'));          // a dialog is open (the first), so it waits
assert.deepEqual(shown, ['first', 'first']);
state.dialogOpen = false;
views.dialogClosed();                 // the first is read
assert.deepEqual(shown, ['first', 'first', 'second']);

// Outside the player phase nothing shows; clearing drops what is owed.
views.dialogClosed();
state.playerTurn = false;
views.owe(notice('third'));
assert.equal(shown.length, 3);
views.clearNotices();
assert.equal(views.notices.length, 0);
assert.equal(views.shownNotice, null);

console.log('quest_views ok: notices owed, shown on close, kept when covered, cleared');
