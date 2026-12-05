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
const { HavenDialog, VillageDialog, HutDialog, RuinDialog, say, sayVariant, TEXT, SKILLS } = load(scripts.slice(0, scripts.indexOf('dialog.js') + 1), ['HavenDialog', 'VillageDialog', 'HutDialog', 'RuinDialog', 'say', 'sayVariant', 'TEXT', 'SKILLS']);

const calls = [];
const record = name => (...args) => { calls.push([name, ...args]); };
const engine = { visitHaven: record('visitHaven'), restAtHaven: record('restAtHaven'), visitVillage: record('visitVillage'), restAtVillage: record('restAtVillage'),
    restAtHut: record('restAtHut'), learnHutLesson: record('learnHutLesson'),
    searchNewRuin: record('searchNewRuin'), searchQuietRuin: record('searchQuietRuin'), finishRuinLoot: record('finishRuinLoot'),
    visitRuin: ruin => { calls.push(['visitRuin', ruin]); return outcome; },
    visitHut: hut => { calls.push(['visitHut', hut]); return outcome; } };
let outcome = null;
let opened = null;
const dctx = {
    engine,
    showVerticalDialog: (title, body, buttons) => { opened = { title, body, buttons }; },
    showShopDialog: record('showShopDialog'),
    showTrainDialog: record('showTrainDialog'),
    showOffers: record('showOffers'),
    settlementTitle: type => 'title of ' + type,
    showDialog: (title, body, buttons) => { opened = { title, body, buttons }; },
    formatLootHtml: (intro, loot) => intro + '[loot ' + loot.goldFound + 'g]',
    skillBlurbHtml: skill => '[blurb of ' + skill.name + ']',
    poiSymbol: type => '<' + type + '>',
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

// A hut: what the visit came to decides the sage's words and whether Learn is offered.
const hut = { id: 12, type: 'hut', q: 2, r: 2 };
const skillId = Object.keys(SKILLS)[0];
const hutLabels = (...keys) => keys.map(k => say(k, {}));

calls.length = 0;
outcome = { kind: 'lesson', skillId };
new HutDialog(dctx, hut).open();
assert.deepEqual(calls.shift(), ['visitHut', hut]);
assert.ok(opened.title.includes('<hut>'), 'the hut title carries its symbol');
assert.ok(opened.body.includes('[blurb of ' + SKILLS[skillId].name + ']'), 'the lesson shows the skill blurb');
assert.deepEqual(labels(opened.buttons), hutLabels('btn_learn', 'btn_rest', 'btn_train', 'btn_leave'));
press(opened.buttons, say('btn_learn', {}));
press(opened.buttons, say('btn_rest', {}));
press(opened.buttons, say('btn_train', {}));
assert.deepEqual(calls, [['learnHutLesson', skillId], ['restAtHut'], ['showTrainDialog']]);

calls.length = 0;
outcome = { kind: 'gift', item: { name: 'Odd Blade' } };
new HutDialog(dctx, hut).open();
assert.ok(opened.body.includes('Odd Blade'), 'the gift names the item');
assert.deepEqual(labels(opened.buttons), hutLabels('btn_rest', 'btn_train', 'btn_leave'), 'no Learn with a gift');

outcome = { kind: 'nothing' };
new HutDialog(dctx, hut).open();
assert.deepEqual(labels(opened.buttons), hutLabels('btn_rest', 'btn_train', 'btn_leave'), 'no Learn with nothing to teach');

// A ruin: guardians about show nothing; new and quiet ruins offer a search; cleared ones show the loot.
const ruin = { id: 20, type: 'ruin', q: 4, r: 4 };
calls.length = 0;
opened = null;
outcome = { kind: 'guarded' };
new RuinDialog(dctx, ruin).open();
assert.equal(opened, null, 'guardians still about: no dialog');

outcome = { kind: 'new' };
new RuinDialog(dctx, ruin).open();
assert.ok(opened.title.includes('<ruin>'));
assert.deepEqual(labels(opened.buttons), [say('btn_search', {}), say('btn_leave', {})]);
press(opened.buttons, say('btn_search', {}));
outcome = { kind: 'quiet' };
new RuinDialog(dctx, ruin).open();
press(opened.buttons, say('btn_search', {}));
assert.deepEqual(calls.filter(c => c[0] !== 'visitRuin'), [['searchNewRuin', ruin], ['searchQuietRuin', ruin]]);

calls.length = 0;
outcome = { kind: 'loot', loot: { goldFound: 12, items: [] } };
new RuinDialog(dctx, ruin).open();
assert.ok(opened.body.includes('[loot 12g]'));
assert.deepEqual(labels(opened.buttons), [say('btn_continue', {})]);
press(opened.buttons, say('btn_continue', {}));
assert.deepEqual(calls.filter(c => c[0] !== 'visitRuin'), [['finishRuinLoot']]);

console.log('dialog ok: the haven, village, hut and ruin dialogs, their buttons and what each calls');
