// Checks the settlement dialogs against stub hooks: what a haven and a village
// open with, which buttons each offers in order, and which GameEngine method
// each button calls. Run: node test/dialog.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const { HavenDialog, VillageDialog, say, sayVariant, TEXT } = load(scripts.slice(0, scripts.indexOf('dialog.js') + 1), ['HavenDialog', 'VillageDialog', 'say', 'sayVariant', 'TEXT']);

const calls = [];
const record = name => (...args) => { calls.push([name, ...args]); };
const engine = { visitHaven: record('visitHaven'), restAtHaven: record('restAtHaven'), visitVillage: record('visitVillage'), restAtVillage: record('restAtVillage') };
let opened = null;
const dctx = {
    engine,
    showVerticalDialog: (title, body, buttons) => { opened = { title, body, buttons }; },
    showShopDialog: record('showShopDialog'),
    showTrainDialog: record('showTrainDialog'),
    showOffers: record('showOffers'),
    settlementTitle: type => 'title of ' + type,
};
const isVariantOf = (key, body) => TEXT[key].variants.some((_, i) => sayVariant(key, i, {}) === body);
const labels = buttons => Array.from(buttons, b => b.label);   // a plain array: the buttons come from another realm
const press = (buttons, label) => buttons.find(b => b.label === label).action();

// A haven: the visit comes first, then the menu.
const haven = { id: 4, type: 'haven', q: 3, r: 5 };
new HavenDialog(dctx, haven).open();
assert.deepEqual(calls.shift(), ['visitHaven', haven]);
assert.equal(opened.title, 'title of haven');
assert.ok(isVariantOf('haven_intro', opened.body), 'the intro is one of the haven\'s variants');
assert.deepEqual(labels(opened.buttons), ['btn_rest', 'btn_weaponsmith', 'btn_magicsmith', 'btn_train', 'btn_quests', 'btn_leave'].map(k => say(k, {})));
press(opened.buttons, say('btn_rest', {}));
press(opened.buttons, say('btn_weaponsmith', {}));
press(opened.buttons, say('btn_magicsmith', {}));
press(opened.buttons, say('btn_train', {}));
press(opened.buttons, say('btn_quests', {}));
assert.deepEqual(calls, [['restAtHaven'], ['showShopDialog', haven, 'weapon'], ['showShopDialog', haven, 'magic'], ['showTrainDialog'], ['showOffers', haven]]);
assert.equal(opened.buttons.at(-1).action, undefined, 'Leave only closes');
calls.length = 0;

// A village: no magicsmith and no training.
const village = { id: 9, type: 'village', q: 7, r: 1 };
new VillageDialog(dctx, village).open();
assert.deepEqual(calls.shift(), ['visitVillage', village]);
assert.equal(opened.title, 'title of village');
assert.ok(isVariantOf('village_intro', opened.body), 'the intro is one of the village\'s variants');
assert.deepEqual(labels(opened.buttons), ['btn_rest', 'btn_weaponsmith', 'btn_quests', 'btn_leave'].map(k => say(k, {})));
press(opened.buttons, say('btn_rest', {}));
press(opened.buttons, say('btn_weaponsmith', {}));
press(opened.buttons, say('btn_quests', {}));
assert.deepEqual(calls, [['restAtVillage'], ['showShopDialog', village, 'weapon'], ['showOffers', village]]);

console.log('dialog ok: the haven and village menus, their buttons and what each calls');
