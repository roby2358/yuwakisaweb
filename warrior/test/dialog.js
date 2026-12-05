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
const { HavenDialog, VillageDialog, HutDialog, RuinDialog, LevelUpDialog, ShopDialog, ScrollDialog, BreachLootDialog, SettlementRewardDialog, SkillChoiceDialog, TrainDialog, MAX_SP, ALL_EQUIPMENT, STAT_NAMES, say, sayVariant, TEXT, SKILLS } = load(scripts.slice(0, scripts.indexOf('dialog.js') + 1), ['HavenDialog', 'VillageDialog', 'HutDialog', 'RuinDialog', 'LevelUpDialog', 'ShopDialog', 'ScrollDialog', 'BreachLootDialog', 'SettlementRewardDialog', 'SkillChoiceDialog', 'TrainDialog', 'MAX_SP', 'ALL_EQUIPMENT', 'STAT_NAMES', 'say', 'sayVariant', 'TEXT', 'SKILLS']);

const calls = [];
const record = name => (...args) => { calls.push([name, ...args]); };
const engine = { visitHaven: record('visitHaven'), restAtHaven: record('restAtHaven'), visitVillage: record('visitVillage'), restAtVillage: record('restAtVillage'),
    restAtHut: record('restAtHut'), learnHutLesson: record('learnHutLesson'),
    searchNewRuin: record('searchNewRuin'), searchQuietRuin: record('searchQuietRuin'), finishRuinLoot: record('finishRuinLoot'),
    visitRuin: ruin => { calls.push(['visitRuin', ruin]); return outcome; },
    visitHut: hut => { calls.push(['visitHut', hut]); return outcome; } };
const fakePlayer = { sumEquipped: () => 0, level: 4, statPoints: 2, stats: { might: 3, reflex: 3, warding: 2, vigor: 3 } };
engine.state = { player: fakePlayer };
engine.spendStatPoint = stat => { calls.push(['spendStatPoint', stat]); if (fakePlayer.statPoints <= 0) return false; fakePlayer.stats[stat]++; fakePlayer.statPoints--; return true; };
engine.pickUpScroll = scroll => { calls.push(['pickUpScroll', scroll]); return scroll.skill; };
engine.acceptSettlementReward = record('acceptSettlementReward');
engine.chooseSeekSkill = record('chooseSeekSkill');
let liveBody = false;
// A dialog body made from the html a dialog drew: it finds elements by the data attribute a
// selector names, gives each its dataset, and keeps what the dialog sets on the scroll and info panes.
const htmlBody = html => {
    const scroll = { scrollTop: 0 }, info = { innerHTML: '' }, clicks = [];
    const camel = name => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
    // A selector is a tag or class prefix (optional) and a data attribute: 'button[data-id]', '.shop-item[data-detail]', '[data-row]', '.skill-choice'.
    const parse = selector => {
        const [, prefix, attr] = selector.match(/^([\w.-]*)(?:\[data-([\w-]+)\])?$/);
        return { tag: /^\w/.test(prefix) ? prefix : null, cls: prefix.startsWith('.') ? prefix.slice(1) : null, attr };
    };
    return {
        scroll, info, clicks,
        querySelectorAll: selector => {
            const { tag, cls, attr } = parse(selector);
            const found = [];
            for (const m of html.matchAll(/<(\w+)([^>]*)>/g)) {
                if (tag && m[1] !== tag) continue;
                if (cls && !new RegExp('class="[^"]*\\b' + cls + '\\b').test(m[2])) continue;
                if (attr && !new RegExp('\\bdata-' + attr + '\\b').test(m[2])) continue;
                const dataset = {};
                for (const a of m[2].matchAll(/data-([\w-]+)(?:="([^"]*)")?/g)) dataset[camel(a[1])] = a[2] ?? '';
                found.push({ dataset, addEventListener: (ev, fn) => { clicks.push({ dataset, fn }); } });
            }
            return found;
        },
        querySelector: selector => ['.shop-scroll', '.train-scroll'].includes(selector) ? scroll : info,
    };
};
let outcome = null;
// A dialog body that finds the + buttons and the numbers by what the dialog's html names.
const fakeBody = () => {
    const text = {}, clicks = {};
    return {
        text, clicks,
        querySelectorAll: () => STAT_NAMES.map(stat => ({ dataset: { stat }, addEventListener: (ev, fn) => { clicks[stat] = fn; } })),
        querySelector: sel => ({ set textContent(v) { text[sel] = v; } }),
    };
};
let opened = null;
const dctx = {
    engine,
    showVerticalDialog: (title, body, buttons) => { opened = { title, body, buttons }; },
    showShopDialog: record('showShopDialog'),
    showTrainDialog: record('showTrainDialog'),
    showOffers: record('showOffers'),
    settlementTitle: type => 'title of ' + type,
    showDialog: (title, bodyHtml, buttons) => { opened = { title, body: bodyHtml, buttons }; if (liveBody) body = htmlBody(bodyHtml); },
    formatLootHtml: (intro, loot) => intro + '[loot ' + loot.goldFound + 'g]',
    skillBlurbHtml: skill => '[blurb of ' + skill.name + ']',
    poiSymbol: type => '<' + type + '>',
    dialogBody: () => body,
    closeDialog: () => calls.push(['closeDialog']),
    widenDialog: () => calls.push(['widenDialog']),
    skillSummaryHtml: id => '[values of ' + id + ']',
    rankInsignia: rank => '<rank ' + rank + '>',
};
let body = null;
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

// The level-up dialog: the points to assign, a + for each stat, and the numbers updated in place.
calls.length = 0;
body = fakeBody();
new LevelUpDialog(dctx, 3).open();
assert.ok(opened.body.includes(say('log_skill_point', { n: 3 })), 'the Skill Points gained are shown');
for (const s of STAT_NAMES) assert.ok(opened.body.includes('data-stat="' + s + '"'), s + ' has a + button');
assert.deepEqual(labels(opened.buttons), [say('btn_done', {})]);
body.clicks.might();
assert.deepEqual(calls, [['spendStatPoint', 'might']]);
assert.equal(body.text['#alloc-might'], 4);
assert.equal(body.text['#alloc-remaining'], say('levelup_remaining', { n: 1 }));
body.clicks.vigor();
body.clicks.vigor();
assert.equal(fakePlayer.statPoints, 0);
assert.equal(body.text['#alloc-vigor'], 4, 'a click with no points left changes nothing');

new LevelUpDialog(dctx, 0).open();
assert.ok(!opened.body.includes(say('log_skill_point', { n: 0 })), 'Renew grants no Skill Points: no line');

// A shop: what each smith lists, the buttons that call the engine, and a redraw after each that keeps the scroll place.
const [wares, boots] = Object.keys(ALL_EQUIPMENT).filter(id => !ALL_EQUIPMENT[id].magical && ALL_EQUIPMENT[id].slot);
engine.rollShopStock = poi => calls.push(['rollShopStock', poi]);
engine.shopItemsFor = () => [{ id: wares, name: ALL_EQUIPMENT[wares].name, price: 10 }];
engine.shopSkillsFor = kind => kind === 'magic' ? [{ id: 'aether_tap', name: 'Aether Tap', desc: 'taps', shopPrice: 50 }] : [];
engine.sellableFor = () => [boots];
engine.smithBuysAllAtOnce = kind => kind === 'weapon';
engine.sellPrice = () => 4;
for (const m of ['buyItem', 'buySkill', 'sellItem', 'sellAllItems', 'equipFromInventory', 'finishShopping']) engine[m] = record(m);
fakePlayer.gold = 12;
engine.state.player = fakePlayer;
dctx.hud = { itemRarityClass: () => 'rar', compareToEquippedHtml: () => '', itemStatLine: () => 'stats', shopItemDetailHtml: item => '[detail ' + item.name + ']' };
liveBody = true;
const haven2 = { id: 30, type: 'haven', q: 1, r: 1, shopItems: [] };
const pressShop = (selector, index) => { body.clicks[index].fn(); };
const drawn = () => opened.body;

calls.length = 0;
new ShopDialog(dctx, haven2, 'weapon').open();
assert.deepEqual(calls.shift(), ['rollShopStock', haven2]);
assert.ok(opened.title.includes('<haven>'), 'the shop title carries the symbol');
assert.ok(drawn().includes('data-id="' + wares + '"') && drawn().includes('data-sell-all') && drawn().includes('data-sell="' + boots + '"') && drawn().includes('data-shop-equip="' + boots + '"'));
assert.ok(!drawn().includes('data-buy-skill'), 'the Weaponsmith teaches nothing');
assert.deepEqual(labels(opened.buttons), [say('btn_done', {})]);
press(opened.buttons, say('btn_done', {}));
assert.deepEqual(calls.pop(), ['finishShopping']);

// each action calls the engine and redraws; the scroll place carries over
const clickByAttr = (attr, value) => body.clicks.find(c => (value === undefined ? attr in c.dataset : c.dataset[attr] === value)).fn();
body.scroll.scrollTop = 40;
const before = body;
clickByAttr('id', wares);
assert.deepEqual(calls.shift(), ['buyItem', haven2, wares]);
assert.notEqual(body, before, 'the shop is drawn again');
assert.equal(body.scroll.scrollTop, 40);
clickByAttr('sell', boots);
clickByAttr('shopEquip', boots);
clickByAttr('sellAll');
assert.deepEqual(calls, [['sellItem', boots], ['equipFromInventory', boots], ['sellAllItems', 'weapon']]);

// an unaffordable item's Buy button is disabled
fakePlayer.gold = 5;
new ShopDialog(dctx, haven2, 'weapon').open();
assert.ok(/<button data-id="[^"]*" disabled>/.test(drawn()));
fakePlayer.gold = 12;

// inspecting a row shows the item, but a click on its button does not
new ShopDialog(dctx, haven2, 'weapon').open();
const row = body.clicks.find(c => c.dataset.detail === wares);
row.fn({ target: { closest: () => ({}) } });
assert.equal(body.info.innerHTML, '', 'a button click inspects nothing');
row.fn({ target: { closest: () => null } });
assert.equal(body.info.innerHTML, '[detail ' + ALL_EQUIPMENT[wares].name + ']');

// the Magicsmith: skills for sale, and no sell-all
calls.length = 0;
new ShopDialog(dctx, haven2, 'magic').open();
assert.ok(drawn().includes('data-buy-skill="aether_tap"'));
assert.ok(!drawn().includes('data-sell-all'));
clickByAttr('buySkill', 'aether_tap');
assert.deepEqual(calls.pop(), ['buySkill', 'aether_tap']);
liveBody = false;

// A scroll: the engine claims it first, then the dialog tells which skill it taught (RETURN has its own words).
calls.length = 0;
const scrollSkill = Object.keys(SKILLS).find(id => id !== 'return');
const scroll = { id: 40, type: 'scroll', q: 1, r: 2, skill: scrollSkill };
new ScrollDialog(dctx, scroll).open();
assert.deepEqual(calls, [['pickUpScroll', scroll]]);
assert.ok(opened.title.includes(SKILLS[scrollSkill].name));
assert.ok(opened.body.includes('[blurb of ' + SKILLS[scrollSkill].name + ']'));
assert.ok(opened.body.includes(say('scroll_added', {})));
assert.deepEqual(labels(opened.buttons), [say('btn_continue', {})]);
new ScrollDialog(dctx, { ...scroll, skill: 'return' }).open();
assert.ok(opened.body.includes(say('scroll_return_how', {})), 'the RETURN scroll explains itself');

// Breach loot: the loot the engine rolled, with Continue.
new BreachLootDialog(dctx, { goldFound: 77, items: [] }).open();
assert.ok(opened.body.includes('[loot 77g]'));
assert.deepEqual(labels(opened.buttons), [say('btn_continue', {})]);

// A settlement's reward: Accept pays it, Decline does not.
calls.length = 0;
const town = { id: 41, type: 'village', q: 5, r: 5 };
new SettlementRewardDialog(dctx, town, 8).open();
assert.ok(opened.title.includes('<village>'));
assert.ok(opened.body.includes(say('offering', { gold: 8 })));
assert.deepEqual(labels(opened.buttons), [say('btn_accept', {}), say('btn_decline', {})]);
press(opened.buttons, say('btn_accept', {}));
assert.deepEqual(calls, [['acceptSettlementReward', town, 8]]);
assert.equal(opened.buttons[1].action, undefined, 'Decline only closes');

// Skill Seek's choice: a card per skill offered; a click takes the dialog down, then learns that skill.
calls.length = 0;
liveBody = true;
const offered = Object.keys(SKILLS).slice(0, 3).map(id => SKILLS[id]);
new SkillChoiceDialog(dctx, offered).open();
assert.equal(opened.buttons.length, 0, 'no button: the cards are the choice');
for (const skill of offered) assert.ok(opened.body.includes('data-skill="' + skill.id + '"') && opened.body.includes(skill.desc));
body.clicks.find(c => c.dataset.skill === offered[1].id).fn();
assert.deepEqual(calls, [['closeDialog'], ['chooseSeekSkill', offered[1].id]]);
liveBody = false;

// Training: a row per skill, an arrow per possible step, the info box on a row click, a redraw after each step.
{
    const [flat, tiered] = [Object.keys(SKILLS).find(id => !SKILLS[id].tiers && !SKILLS[id].freeAttune), Object.keys(SKILLS).find(id => SKILLS[id].tiers && !SKILLS[id].freeAttune)];
    const trained = new Set([tiered]);
    fakePlayer.freeSP = () => 3; fakePlayer.appliedSP = () => 1; fakePlayer.sp = 4;
    fakePlayer.activeSkills = trained; fakePlayer.rankOf = () => 2; fakePlayer.learnedSkills = new Set([flat, tiered]);
    engine.trainableSkills = () => [flat, tiered];
    engine.advanceInfo = id => id === tiered ? { kind: 'level', cost: 3, affordable: true, can: true } : { kind: 'train', cost: 1, affordable: false, can: false };
    engine.advanceSkill = id => { calls.push(['advanceSkill', id]); return true; };
    engine.reduceSkill = record('reduceSkill');
    engine.finishTraining = record('finishTraining');
    calls.length = 0;
    liveBody = true;
    new TrainDialog(dctx).open();
    assert.ok(calls.some(c => c[0] === 'widenDialog'), 'the train box is wide');
    assert.ok(opened.body.includes(say('train_sp', { free: 3, applied: 1, max: MAX_SP, sp: 4 })));
    assert.ok(opened.body.includes('data-advance="' + tiered + '"'), 'a trained skill with SP can advance');
    assert.ok(!opened.body.includes('data-advance="' + flat + '"'), 'a skill that cannot advance has no button');
    assert.ok(opened.body.includes('data-reduce="' + tiered + '"') && !opened.body.includes('data-reduce="' + flat + '"'), 'only a trained skill steps back');
    assert.ok(opened.body.includes('<rank 2>'), 'the rank shows beside the name');
    assert.ok(opened.body.includes(say('train_tip_level_up', { n: 3 })), 'the tip says what the step does');
    assert.ok(opened.body.includes(say('train_hint', {})), 'no skill picked yet: the hint');

    // an arrow steps the skill and redraws (the scroll place kept); it does not also inspect the row
    calls.length = 0;
    body.scroll.scrollTop = 25;
    const first = body;
    let stopped = 0;
    body.clicks.find(c => c.dataset.advance === tiered).fn({ stopPropagation: () => stopped++ });
    assert.deepEqual(calls.filter(c => c[0] === 'advanceSkill'), [['advanceSkill', tiered]]);
    assert.equal(stopped, 1);
    assert.notEqual(body, first, 'drawn again');
    assert.equal(body.scroll.scrollTop, 25);
    assert.ok(opened.body.includes('[values of ' + tiered + ']'), 'the stepped skill is the one inspected');

    // a step that cannot be taken draws nothing again
    engine.advanceSkill = () => false;
    const before = body;
    body.clicks.find(c => c.dataset.reduce === tiered).fn({ stopPropagation: () => {} });
    engine.reduceSkill = () => false;
    body.clicks.find(c => c.dataset.reduce === tiered).fn({ stopPropagation: () => {} });
    assert.equal(body, before);

    // a row click inspects without stepping
    body.clicks.find(c => c.dataset.row === flat).fn();
    assert.ok(body.info.innerHTML.includes(SKILLS[flat].name) && body.info.innerHTML.includes('[values of ' + flat + ']'));
    assert.ok(body.info.innerHTML.includes(say('train_state_latent', {})));
    press(opened.buttons, say('btn_done', {}));
    assert.deepEqual(calls.pop(), ['finishTraining']);
    liveBody = false;
}

console.log('dialog ok: the haven, village, hut, ruin, level-up, shop, scroll, breach loot, settlement reward, skill choice and train dialogs, their buttons and what each calls');
