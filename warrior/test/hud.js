// Checks the Hud against a tiny fake DOM: the bars and MP pips, the context bar,
// the skill bar's reasons, and the combat log's pin and fade. Run: node test/hud.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadWith } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);

// ---- fake DOM ----
function el() {
    const classes = new Set();
    return {
        textContent: '', innerHTML: '', title: '', style: {}, dataset: {}, children: [], parentNode: null,
        scrollTop: 0, scrollHeight: 0,
        classList: {
            toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
            add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c),
        },
        appendChild(c) { c.parentNode = this; this.children.push(c); },
        remove() { this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1); this.parentNode = null; },
        querySelectorAll() { return this.children.slice(); },
        querySelector() { return (this.parts = this.parts || {})[arguments[0]] ||= el(); },
    };
}
const nodes = {};
const document = {
    getElementById: id => (nodes[id] ||= el()),
    createElement: () => el(),
    querySelector: sel => (nodes[sel] ||= el()),
};
const timers = [];
const setTimeout = fn => { timers.push(fn); return timers.length; };
const clearTimeout = () => {};

const g = loadWith(scripts.slice(0, scripts.indexOf('hud.js') + 1), ['Hud', 'Player', 'ALL_EQUIPMENT'], { document, setTimeout, clearTimeout });
const { Hud } = g;

// ---- the bars ----
const player = new g.Player();
const state = { turn: 7, hovered: null, targeting: null, playerTurn: true };
const hud = new Hud({
    get player() { return player; },
    get turn() { return state.turn; },
    get hoveredHex() { return state.hovered; },
    get targeting() { return state.targeting; },
    levelCap: 10,
    xpForLevel: level => level * 100,
    isPlayerTurn: () => state.playerTurn,
    checkSkillUsage: () => null,
    terrainName: () => 'Plains',
});

hud.update();
assert.equal(nodes['hp-text'].textContent, player.hp + '/' + player.maxHP());
assert.equal(nodes['hp-fill'].style.width, '100%');
assert.equal(nodes['hp-fill'].style.background, 'var(--life)');
player.hp = 1;
hud.update();
assert.equal(nodes['hp-fill'].style.background, 'var(--blood)');

// MP pips: one per point, spent ones marked, bonus ones past the maximum.
player.mp = player.maxMP() + 1;
hud.updateMpPips();
assert.equal((nodes['mp-info'].innerHTML.match(/pip bonus/g) || []).length, 1);
player.mp = 0;
hud.updateMpPips();
assert.equal((nodes['mp-info'].innerHTML.match(/pip spent/g) || []).length, player.maxMP());

// ---- the skill bar ----
assert.equal(hud.aetherShortfall(0), null);
player.skills = [];
player.aether = 0;
assert.equal(typeof hud.aetherShortfall(1), 'string');
hud.updateSkillBar();
const emptySlot = nodes['.skill-slot[data-slot="0"]'];
assert.ok(emptySlot.classList.contains('disabled'));
assert.equal(emptySlot.parts['.skill-name'].textContent, '-');

// ---- the combat log: entries fade, pinning keeps them ----
hud.log('one', 'log-info');
const log = nodes['combat-log'];
assert.equal(log.children.length, 1);
assert.equal(log.children[0].className, 'log-entry log-info');
timers.pop()();
assert.equal(log.children.length, 0);

hud.toggleLogPin();
hud.log('two', 'log-dmg');
const before = timers.length;
assert.equal(log.children.length, 1);
assert.equal(timers.length, before, 'a pinned entry is not set to fade');
hud.toggleLogPin();
assert.equal(timers.length, before + 1, 'unpinning sets the kept entries to fade');

// ---- the side panels: one shown at a time, the collapse button re-opens the last ----
const refreshed = [];
hud.addPanel('a-panel', () => refreshed.push('a'));
hud.addPanel('b-panel', () => refreshed.push('b'));
nodes['a-panel'] = el(); nodes['b-panel'] = el();
nodes['a-panel'].classList.add('hidden'); nodes['b-panel'].classList.add('hidden');
assert.equal(hud.anyPanelOpen(), false);

hud.showPanel('b-panel');
assert.deepEqual(refreshed, ['b']);
assert.equal(hud.panelIsOpen('b-panel'), true);
assert.equal(hud.panelIsOpen('a-panel'), false);
assert.equal(nodes['btn-collapse'].classList.contains('open'), true);

hud.showPanel('b-panel');               // showing again never toggles off
assert.equal(hud.panelIsOpen('b-panel'), true);

hud.refreshOpenPanels();                // only the open one refreshes
assert.deepEqual(refreshed.slice(2), ['b']);

hud.toggleCollapse();                   // collapse: everything closed
assert.equal(hud.anyPanelOpen(), false);
assert.equal(nodes['btn-collapse'].textContent, '☰');
hud.toggleCollapse();                   // expand: the last panel shown
assert.equal(hud.panelIsOpen('b-panel'), true);
hud.showPanel('a-panel');
assert.equal(hud.panelIsOpen('b-panel'), false);

// ---- item readouts: rarity, comparison with what is worn, the summary row ----
const weapons = Object.values(g.ALL_EQUIPMENT).filter(i => i.slot === 'weapon' && !i.magical && i.damage !== undefined);
const [worn, other] = weapons;
assert.ok(worn && other, 'two mundane weapons exist');
player.equipment.weapon = worn.id;
assert.equal(hud.compareToEquippedHtml(worn), '', 'an item compared with itself shows nothing');
const gap = other.damage - worn.damage;
assert.equal(hud.compareToEquippedHtml(other).includes('delta'), gap !== 0 || other.range !== worn.range);
assert.equal(hud.itemRarityClass({ magical: true }), 'rar-magic');
assert.equal(hud.itemRarityClass({ tier: 0 }), 'rar-poor');
assert.equal(hud.itemRarityClass({ tier: 3 }), 'rar-fine');
assert.equal(hud.itemRarityClass({ tier: 1 }), 'rar-common');
const plain = hud.itemSummaryHtml(worn, false);
assert.ok(plain.includes(worn.name) && plain.includes('(' + worn.slot + ')'));
assert.ok(hud.itemStatLine(worn).length > 0);
assert.ok(hud.shopItemDetailHtml(worn).includes('si-stats'));

// ---- Hud.fill: html set, then a click handler per matching element ----
const box = el();
const hits = [];
const found = { '.a': [el(), el()], '.b': [el()] };
for (const [sel, els] of Object.entries(found)) els.forEach((x, i) => { x.listeners = []; x.addEventListener = (ev, fn) => x.listeners.push(fn); });
box.querySelectorAll = sel => found[sel];
Hud.fill(box, '<i>x</i>', [['.a', (e, ev) => hits.push(['a', ev])], ['.b', e => hits.push(['b'])]]);
assert.equal(box.innerHTML, '<i>x</i>');
found['.a'][1].listeners[0]('evt');
found['.b'][0].listeners[0]('evt');
assert.deepEqual(hits, [['a', 'evt'], ['b']]);

console.log('hud ok');
