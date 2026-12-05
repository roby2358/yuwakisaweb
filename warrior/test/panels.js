// Checks the side panels against a tiny fake DOM and a real Player: the Character panel's stats,
// derived numbers, equipment and metrics; the Skills panel's slots and lists with their clicks;
// the Inventory panel's rows and its buttons; the skill summaries. Run: node test/panels.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadWith } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);

// ---- fake DOM: an element keeps its html, finds elements in it by tag, class or data attribute, and records their click handlers ----
const nodes = {};
function element() {
    const found = [];
    const self = {
        found,
        textContent: '',
        _html: '',
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = v; found.length = 0; },
        querySelectorAll(selector) {
            const [, tag, cls, attr] = selector.match(/^(\w*)(?:\.([\w-]+))?(?:\[data-([\w-]+)\])?$/);
            const els = [];
            for (const m of this._html.matchAll(/<(\w+)([^>]*)>/g)) {
                if (tag && m[1] !== tag) continue;
                if (cls && !new RegExp('class="[^"]*\\b' + cls + '\\b').test(m[2])) continue;
                if (attr && !new RegExp('\\bdata-' + attr + '\\b').test(m[2])) continue;
                const dataset = {};
                for (const a of m[2].matchAll(/data-([\w-]+)(?:="([^"]*)")?/g)) dataset[a[1].replace(/-(\w)/g, (_, c) => c.toUpperCase())] = a[2] ?? '';
                const el = { dataset, tag: m[1], attrs: m[2], click: null, addEventListener(ev, fn) { this.click = fn; } };
                els.push(el); found.push(el);
            }
            return els;
        },
    };
    return self;
}
const document = { getElementById: id => (nodes[id] ||= element()) };
const press = (el, event) => el.click(event || { target: { closest: () => null }, stopPropagation() {} });

const g = loadWith(scripts.slice(0, scripts.indexOf('panels.js') + 1),
    ['CharPanel', 'SkillsPanel', 'InventoryPanel', 'SkillSummaries', 'SKILL_POWER', 'Player', 'ALL_EQUIPMENT', 'SKILLS', 'STAT_NAMES', 'SKILL_SLOTS', 'say', 'EQUIP_SLOT', 'NON_MAGICAL_ITEMS'], { document });

// ---- the context: a real player in a plain state, and stubs for the rest ----
const calls = [];
const record = name => (...a) => { calls.push([name, ...a]); };
const state = { player: new g.Player(0, 0) };
const turn = { playerTurn: true };
const pctx = {
    state,
    engine: { playerDefense: () => 7, spendStatPoint: record('spendStatPoint'), equipFromInventory: record('equipFromInventory'), unequip: record('unequip') },
    hud: { itemRarityClass: () => 'rar', itemSummaryHtml: (item, compare) => '[' + item.name + (compare ? ' vs' : '') + ']', updateSkillBar: record('updateSkillBar') },
    isPlayerTurn: () => turn.playerTurn,
    checkSkillUsage: () => null,
    activateSkill: record('activateSkill'),
    render: record('render'),
    turnTimes: { all: [], nonPoi: [] },
};
const { player } = state;

// ---- Character ----
assert.equal(g.CharPanel.turnTimeStats([]), null);
const stats = g.CharPanel.turnTimeStats([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
assert.equal(stats.n, 10);
assert.equal(stats.avg, 55);
assert.equal(stats.p50, 60);
assert.equal(stats.p90, 100);

const charPanel = new g.CharPanel(pctx);
player.statPoints = 0;
charPanel.update();
assert.equal(nodes['char-stats'].querySelectorAll('button').length, 0, 'no + buttons without points');
for (const s of g.STAT_NAMES) assert.ok(nodes['char-stats'].innerHTML.includes(g.say('stat_' + s, {})));
assert.ok(nodes['char-derived'].innerHTML.includes(g.say('char_defense', { n: 7 })), 'the defense comes from the engine');
assert.ok(nodes['char-derived'].innerHTML.includes(g.say('char_dodge', { n: player.dodge() })));
assert.ok(nodes['char-equipment'].innerHTML.includes(g.say('char_empty_slot', {})), 'an empty slot is named');
assert.ok(nodes['char-metrics'].innerHTML.includes(g.say('metric_no_data', {})), 'no turns timed yet');
pctx.turnTimes.all.push(120, 80);
charPanel.update();
assert.ok(nodes['char-metrics'].innerHTML.includes(g.say('metric_row', { label: g.say('metric_all_turns', {}), n: 2 })));

player.statPoints = 2;
charPanel.update();
const plus = nodes['char-stats'].querySelectorAll('button');
assert.equal(plus.length, g.STAT_NAMES.length);
assert.ok(nodes['char-stats'].innerHTML.includes(g.say('char_points', { n: 2 })));
charPanel.update();
press(nodes['char-stats'].found.find(el => el.dataset.stat === 'vigor'));
assert.deepEqual(calls.splice(0), [['spendStatPoint', 'vigor'], ['updateSkillBar'], ['render']]);

// ---- the skill summaries ----
const summaries = new g.SkillSummaries(pctx);
const tieredId = Object.keys(g.SKILLS).find(id => g.SKILLS[id].tiers && g.SKILL_POWER[id]);
assert.ok(summaries.html(tieredId).includes('s-fac'), 'a tiered skill shows its factors');
assert.ok(summaries.line(tieredId, 'opacity:0.7').includes('style="opacity:0.7"'), 'the dim style is carried');
const untiered = Object.keys(g.SKILLS).find(id => !g.SKILLS[id].tiers && !g.SKILL_POWER[id]);
assert.equal(summaries.html(untiered), '');
assert.equal(summaries.line(untiered, ''), '');
assert.ok(summaries.blurbHtml(g.SKILLS[tieredId]).includes(g.SKILLS[tieredId].desc));
assert.ok(g.SkillSummaries.rankInsignia(1).includes('★') && g.SkillSummaries.rankInsignia(3).includes('rank-lg'));
assert.ok(g.SkillSummaries.rankInsignia(5).includes('❧'), 'max rank is flanked');

// ---- Skills ----
const [a, b, c] = Object.keys(g.SKILLS).filter(id => !g.SKILLS[id].freeAttune);
player.learnedSkills = new Set([a, b, c]);
player.activeSkills = new Set([a, b]);
player.skills = player.skills.map(() => null);
player.skills[0] = a;
const skillsPanel = new g.SkillsPanel(pctx, summaries);
skillsPanel.update();
const list = nodes['skills-list'];
assert.ok(list.innerHTML.includes('data-unequip="0"'), 'the slotted skill can be taken off');
assert.ok(list.innerHTML.includes(g.say('skills_empty_slot', { n: 2 })));
assert.ok(list.innerHTML.includes('data-equip="' + b + '"'), 'a trained skill off the bar can be put on');
assert.ok(!list.innerHTML.includes('data-equip="' + c + '"'), 'a latent skill cannot');
assert.ok(list.innerHTML.includes(g.say('skills_latent', {})));

press(list.found.find(el => el.dataset.equip === b), { target: { closest: sel => (sel === '[data-use]' ? {} : null) } });
assert.equal(player.skills.includes(b), false, 'a click on Use does not equip');
skillsPanel.update();
press(list.found.find(el => el.dataset.equip === b));
assert.equal(player.skills[1], b, 'the first empty slot');
assert.deepEqual(calls.splice(0), [['updateSkillBar']]);
skillsPanel.update();
press(list.found.find(el => el.dataset.unequip === '0'));
assert.equal(player.skills[0], null);
assert.deepEqual(calls.splice(0), [['updateSkillBar']]);

// a full bar: a newly equipped skill takes the last slot
const fillers = Object.keys(g.SKILLS).filter(id => ![a, b].includes(id));
player.skills = player.skills.map((_, i) => (i === 0 ? a : fillers[i]));
skillsPanel.update();
press(list.found.find(el => el.dataset.equip === b));
assert.equal(player.skills.at(-1), b);
calls.length = 0;

// a panel-invokable skill the player can afford shows its name as a Use button, and acts on a click
const usable = Object.keys(g.SKILLS).find(id => g.SKILLS[id].panelInvoke);
if (usable) {
    player.learnedSkills = new Set([usable]); player.activeSkills = new Set([usable]); player.skills = player.skills.map(() => null);
    player.aether = 9999;
    skillsPanel.update();
    const use = list.found.find(el => el.dataset.use === usable);
    assert.ok(use, 'a usable skill shows Use');
    press(use);
    assert.deepEqual(calls.splice(0), [['activateSkill', usable]]);
    turn.playerTurn = false;
    skillsPanel.update();
    assert.ok(!list.innerHTML.includes('data-use='), 'no Use outside the player\'s turn');
    turn.playerTurn = true;
}

// ---- Inventory ----
const [sword, mail] = g.NON_MAGICAL_ITEMS.map(i => i.id).filter(id => g.ALL_EQUIPMENT[id]).slice(0, 2);
player.gold = 33;
player.equipment = { [g.ALL_EQUIPMENT[sword].slot]: sword };
player.inventory = [mail];
const invPanel = new g.InventoryPanel(pctx);
invPanel.update();
assert.ok(nodes['inv-gold'].innerHTML.includes(g.say('inv_gold', { gold: 33 })));
const inv = nodes['inv-list'];
assert.ok(inv.innerHTML.includes('data-action="unequip" data-id="' + sword + '"'));
assert.ok(inv.innerHTML.includes('data-action="equip" data-id="' + mail + '"'));
assert.ok(!inv.innerHTML.includes(' disabled'));
press(inv.found.find(el => el.dataset.action === 'equip'));
press(inv.found.find(el => el.dataset.action === 'unequip'));
assert.deepEqual(calls.splice(0), [['equipFromInventory', mail], ['render'], ['unequip', g.ALL_EQUIPMENT[sword].slot], ['render']]);
turn.playerTurn = false;
invPanel.update();
assert.ok(inv.innerHTML.includes(' disabled'), 'the buttons are dead out of turn');
press(inv.found.find(el => el.dataset.action === 'equip'));
assert.deepEqual(calls, [], 'and do nothing');
turn.playerTurn = true;
player.equipment = {}; player.inventory = [];
invPanel.update();
assert.ok(inv.innerHTML.includes(g.say('inv_no_items', {})));

console.log('panels ok: the Character, Skills and Inventory panels, their clicks and the skill summaries');
