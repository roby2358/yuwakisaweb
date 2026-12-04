// test/smoke.js — boots the real game and plays it.
//
// Every script index.html lists is run, in order, as one shared scope (the way
// the browser's classic <script> tags do) against test/domstub.js, then driven
// through its own input handlers: clicks on the map, hotkeys, HUD buttons and
// dialog buttons. One run starts a new game, opens the panels and the world
// map, moves onto a pickup, fires point-blank and long-range, casts Restore,
// levels up, visits a starbase, an outpost, a hermitage, a derelict and a
// beacon and presses every button they offer (shops and Train included),
// trains with more skill points than can be applied,
// fires a weapon of every xenotech special while wearing every armor and
// device special, casts every skill in SKILLS with each kind of enemy
// alongside, and ends each turn through the full enemy and spawn phases. It
// takes a Clear mission and a Deliver through their cards' Accept buttons and
// plays each through to its reward dialog,
// then saves and loads, seals a rift and the Maw, claims the RETURN beacon,
// wins by RETURN, starts again and dies.
//
// The script sets the scene by reaching into game state (it moves the player,
// places enemies through EnemyManager.spawn, clears others away, shatters a
// hex, tops up HP); everything it checks is done through the game's own
// handlers.
//
// It fails (non-zero exit, the step named) on any thrown error or rejected
// promise, a getElementById that finds nothing, a missing text key (say()
// throws), NaN in the player's numbers, the words "NaN" or "undefined" in any
// text on the page or the canvas, a stalled turn loop, or a save that does not
// load back to the same state.
//
// Rando draws only from Math.random, which is replaced here by a seeded
// generator, so a seed always plays out the same way.
//
// Run: node test/smoke.js            (seed 1, about twenty seconds: every frame redraws the map)
//      node test/smoke.js 2 3 4      (the seeds given, for a wider net)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeDom } = require('./domstub.js');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SCRIPTS = [...HTML.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const DEFAULT_SEEDS = [1];
const MIN_TURNS = 30;
const OPEN_SPACE_SEARCH = 20;    // how far the script looks for plain open space to stand on
const SETTLE_LIMIT = 200000;     // timer callbacks one settle() may run before it calls the game stuck
// The numbers an active mission carries (missions/ONTOLOGY.md, the Mission record).
const ACTIVE_MISSION_NUMBERS = ['level', 'rewardLevel', 'wording', 'anchor.q', 'anchor.r', 'anchorPoiId', 'sourcePoiId', 'timeoutTurn'];

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// A promise nobody awaits (the game loop) rejects into here.
let strayError = null;
process.on('unhandledRejection', err => { strayError = strayError || err; });

async function playSeed(seed) {
    const dom = makeDom(HTML);
    const context = vm.createContext({ ...dom.globals, console, seededRandom: mulberry32(seed) });
    vm.runInContext('Math.random = seededRandom;', context);
    for (const file of SCRIPTS) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: path.join(ROOT, file) });
    }
    const g = code => vm.runInContext(code, context);

    // Live view of the game's top-level state (lets and consts are not
    // properties of the context object, so they are read from inside it).
    const G = g(`({
        get player() { return player; }, get world() { return world; }, get em() { return em; }, get missions() { return missions; },
        get phase() { return phase; }, get turn() { return turn; },
        get gameOver() { return gameOver; }, get gameWon() { return gameWon; },
        get waiting() { return endTurnResolve !== null; },
        get selected() { return selected; }, get reachable() { return reachable; },
        get attackable() { return attackable; }, get targeting() { return targeting; },
        get threatOverlay() { return threatOverlay; }, get showingWorldMap() { return showingWorldMap; },
        SKILLS, SKILL_USAGE, POI, TERRAIN, ENEMY_TYPE, MOVEMENT_COST, SHATTERED_VERSION, UNSHATTERED_VERSION,
        ALL_EQUIPMENT, SAVE_KEY, STARTING_STATS,
        hexToScreen, hexNeighbors, hexesInRange, hexDistance, hexKey, parseHexKey,
        enemyIsLongrange, checkSkillUsage, rollXenotechItem, killEnemy, closeRift,
        POINTBLANK_EFFECTS, LONGRANGE_EFFECTS, ARMOR_EFFECTS, DEVICE_EFFECTS, POD_ICONS,
    })`);

    const $ = id => dom.document.getElementById(id);
    const hidden = id => $(id).classList.contains('hidden');
    const canvas = $('game');
    let step = 'boot';
    let turnsPlayed = 0;
    const cast = [];          // skills that changed something when cast
    const inert = [];         // skills whose cast changed nothing we watch
    const seenEnemies = new Set();

    const fail = msg => { throw new Error(msg); };
    const expect = (cond, msg) => { if (!cond) fail(msg); };

    // ---- Checks run after every step ----
    function check() {
        if (strayError) throw strayError;
        if (dom.problems.length) fail(dom.problems.join('; '));
        const p = G.player;
        if (p) {
            for (const field of ['hp', 'energy', 'mp', 'credits', 'xp', 'level', 'sp', 'statPoints', 'q', 'r']) {
                expect(Number.isFinite(p[field]), 'player.' + field + ' is ' + p[field]);
            }
            for (const stat of Object.keys(G.STARTING_STATS)) expect(Number.isFinite(p.stats[stat]), 'player.stats.' + stat + ' is ' + p.stats[stat]);
            expect(p.hp >= 0 && p.energy >= 0 && p.mp >= 0, 'negative vitals: hp ' + p.hp + ', energy ' + p.energy + ', mp ' + p.mp);
            expect(p.hp <= p.maxHP() && p.energy <= p.maxEnergy(), 'vitals above their maximum: hp ' + p.hp + '/' + p.maxHP() + ', energy ' + p.energy + '/' + p.maxEnergy());
        }
        const m = G.missions;
        if (m) {
            expect(Number.isFinite(m.reputation), 'missions.reputation is ' + m.reputation);
            if (m.active) {
                const numbers = { ...m.active, 'anchor.q': m.active.anchor.q, 'anchor.r': m.active.anchor.r };
                for (const field of ACTIVE_MISSION_NUMBERS) expect(Number.isFinite(numbers[field]), 'missions.active.' + field + ' is ' + numbers[field]);
            }
        }
        for (const el of [dom.document.body, ...dom.document.body.descendants()]) {
            const own = el.childNodes.filter(n => typeof n === 'string').join(' ') + ' ' + [...el.attrs.values()].join(' ');
            const bad = /NaN|undefined/.exec(own);
            if (bad) fail('"' + bad[0] + '" on the page in <' + el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ' class="' + el.className + '">: ' + own.trim().slice(0, 160));
        }
    }

    // Let promises and timers run until the game is waiting on the player (or over).
    async function settle() {
        for (let i = 0; ; i++) {
            await new Promise(setImmediate);
            if (strayError) throw strayError;
            if (dom.runNextTimer()) {
                if (i > SETTLE_LIMIT) fail('timers never run dry');
                continue;
            }
            await new Promise(setImmediate);
            if (!dom.pendingTimers()) break;
        }
        expect(G.waiting || G.gameOver, 'the turn loop stalled in phase "' + G.phase + '": not waiting on the player and not over');
        check();
    }

    // ---- Input ----
    function clickHex(q, r) {
        const { x, y } = G.hexToScreen(q, r);
        dom.fire(canvas, 'mousedown', { clientX: x, clientY: y });
        dom.fire(dom.window, 'mouseup', { clientX: x, clientY: y });
    }
    const hoverHex = (q, r) => { const { x, y } = G.hexToScreen(q, r); dom.fire(canvas, 'mousemove', { clientX: x, clientY: y }); };
    const key = k => dom.fire(dom.window, 'keydown', { key: k });
    const press = id => expect(dom.click($(id)) > 0, 'nothing handles a click on #' + id);

    // ---- Dialogs ----
    const dialogOpen = () => !hidden('dialog-overlay');
    const dialogButtons = () => $('dialog-buttons').children;
    const inDialog = selector => $('dialog-body').querySelector(selector);
    const dialogTitle = () => $('dialog-title').textContent;

    // Close whatever dialogs are up: spend any stat points a level-up offers,
    // pick the first skill of a skill choice, else press the last button
    // (Leave / Done / Continue / OK).
    async function closeDialogs() {
        await closeDialogsUntil(() => false);
    }
    // The same, stopping at a dialog the caller wants to read (or when none is left).
    async function closeDialogsUntil(wanted) {
        for (let i = 0; dialogOpen() && !wanted(); i++) {
            expect(i < 30, 'dialogs keep opening: "' + dialogTitle() + '"');
            const statBtn = inDialog('button[data-stat]');
            for (let n = 0; statBtn && G.player.statPoints > 0; n++) {
                expect(n < 500, 'stat points never run out');
                dom.click(statBtn);
            }
            const buttons = dialogButtons();
            if (buttons.length) dom.click(buttons[buttons.length - 1]);
            else dom.click(inDialog('.skill-choice') || fail('dialog "' + dialogTitle() + '" has no way out'));
            await settle();
        }
    }

    // Poke everything a shop or the Train dialog offers.
    function workDialog() {
        if (inDialog('.shop-item')) {
            const row = inDialog('.shop-item[data-detail]');
            if (row) {
                dom.click(row);
                expect(inDialog('[data-shop-info] .si-name'), 'clicking a shop row shows no item detail');
            }
            const buy = $('dialog-body').querySelectorAll('button[data-id]').find(b => !b.disabled);
            if (buy) {
                const id = buy.dataset.id;
                dom.click(buy);
                expect(G.player.inventory.includes(id), 'bought ' + id + ' but it is not in the inventory');
            }
            const equip = inDialog('button[data-shop-equip]');
            if (equip) {
                const id = equip.dataset.shopEquip;
                dom.click(equip);
                expect(Object.values(G.player.equipment).includes(id), 'the shop Equip button did not equip ' + id);
            }
            const sell = inDialog('button[data-sell]');
            if (sell) {
                const before = G.player.inventory.length;
                dom.click(sell);
                expect(G.player.inventory.length === before - 1, 'selling an item left the inventory at ' + G.player.inventory.length);
            }
            const sellAll = inDialog('button[data-sell-all-nm]');
            if (sellAll) dom.click(sellAll);
            const skill = $('dialog-body').querySelectorAll('button[data-buy-skill]').find(b => !b.disabled);
            if (skill) {
                dom.click(skill);
                expect(G.player.learnedSkills.has(skill.dataset.buySkill), 'bought skill ' + skill.dataset.buySkill + ' but did not learn it');
            }
        }
        if (inDialog('.train-row')) {
            dom.click(inDialog('[data-row]') || fail('the Train dialog lists no skill'));
            expect($('dialog-body').querySelector('.train-info').textContent.length > 0, 'the Train dialog shows no skill info');
            for (const selector of ['[data-reduce]', '[data-advance]', '[data-advance]']) {
                const arrow = inDialog(selector);   // re-queried: each arrow redraws the dialog
                if (arrow) dom.click(arrow);
            }
            expect(G.player.freeSP() >= 0, 'training overspent skill points: ' + G.player.freeSP());
        }
        check();
    }

    // ---- Test setup helpers (these reach into game state on purpose) ----
    const enemyAt = (q, r) => G.em.enemies.find(e => e.q === q && e.r === r);
    const hexFree = h => {
        const hex = G.world.getHex(h.q, h.r);
        return hex && G.MOVEMENT_COST[hex.terrain] !== Infinity && !G.world.poiAt(h.q, h.r) && !enemyAt(h.q, h.r)
            && !(h.q === G.player.q && h.r === G.player.r);
    };
    const ringAround = (q, r, dist) => G.hexesInRange(q, r, dist).filter(h => G.hexDistance(q, r, h.q, h.r) === dist);
    const cleanSpace = h => hexFree(h) && G.world.getHex(h.q, h.r).terrain === G.TERRAIN.SPACE;

    // Rift and Maw guardians are left alone: only their death opens a rift to sealing.
    // So is the Unraveler, wherever it has roamed: the run kills it for real near the end.
    const isGuardian = e => G.world.pois.some(p => p.guardianId === e.id);
    const isUnraveler = e => e.type === G.ENEMY_TYPE.UNRAVELER;
    function clearEnemiesNear(q, r, radius) {
        for (const e of [...G.em.enemies]) if (G.hexDistance(q, r, e.q, e.r) <= radius && !isGuardian(e) && !isUnraveler(e)) G.em.remove(e);
    }
    async function teleport(q, r) {
        G.player.q = q; G.player.r = r;
        g('deselectPlayer(); targeting = null; refreshVision(); centerOn(player); render(); updateSkillBar();');
        await settle();
        await closeDialogs();      // first sight of the Unraveler opens one
    }
    // Stand on plain open space with room around, as near (q, r) as it comes.
    const roomySpots = (q, r, maxDist, suits) => G.hexesInRange(q, r, maxDist)
        .filter(h => suits(h) && G.hexNeighbors(h.q, h.r).filter(hexFree).length >= 4)
        .sort((a, b) => G.hexDistance(q, r, a.q, a.r) - G.hexDistance(q, r, b.q, b.r));
    async function standOnCleanSpace(q, r, maxDist) {
        const chaos = G.world.pois.filter(p => p.type === G.POI.RIFT || p.type === G.POI.MAW);
        const spots = roomySpots(q, r, maxDist, h => cleanSpace(h) && chaos.every(p => G.hexDistance(h.q, h.r, p.q, p.r) > 6));
        expect(spots.length > 0, 'no open space within ' + maxDist + ' of ' + q + ',' + r);
        await teleport(spots[0].q, spots[0].r);
    }
    // Stand on an unspoiled hex two steps or less from a starbase or outpost, with it in plain sight.
    async function standBySettlement() {
        const unspoiled = h => hexFree(h) && G.SHATTERED_VERSION[G.world.getHex(h.q, h.r).terrain] !== undefined;
        for (const poi of G.world.pois.filter(p => p.type === G.POI.STARBASE || p.type === G.POI.OUTPOST)) {
            for (const spot of roomySpots(poi.q, poi.r, 2, unspoiled)) {
                await teleport(spot.q, spot.r);
                if (G.world.visible.has(G.hexKey(poi.q, poi.r))) return;
            }
        }
        fail('no settlement on the map has an unspoiled hex in sight of it');
    }
    const freeHexBeside = poi => G.hexNeighbors(poi.q, poi.r).find(hexFree) || fail('no free hex beside the ' + poi.type + ' at ' + poi.q + ',' + poi.r);
    function castRestore() {
        // The Train dialog may have left Restore latent or off the bar.
        if (!G.player.activeSkills.has('restore')) g('setSkillActive("restore", true)');
        if (!G.player.skills.includes('restore')) {
            press('btn-skills');
            dom.click($('skills-list').querySelector('[data-equip="restore"]') || fail('the Skills panel does not offer Restore for a slot'));
            press('btn-collapse');
        }
        const slot = G.player.skills.indexOf('restore');
        expect(slot >= 0, 'Restore is not on the skill bar');
        const blocked = G.checkSkillUsage(G.SKILLS.restore);
        expect(!blocked, 'the smoke test set up Restore badly: ' + blocked);
        key(String(slot + 1));
    }
    // Put an enemy of a type on a free hex at an exact distance, in sight.
    function placeEnemy(type, dist) {
        const p = G.player;
        const spot = ringAround(p.q, p.r, dist).find(h => hexFree(h) && G.world.visible.has(G.hexKey(h.q, h.r)) && G.world.hasLOS(p, h));
        expect(spot, 'no free visible hex ' + dist + ' from the player at ' + p.q + ',' + p.r);
        const enemy = G.em.spawn(type, spot.q, spot.r, spot.q, spot.r);
        expect(enemy, 'EnemyManager.spawn made no "' + type + '"');
        seenEnemies.add(type);
        g('render()');
        return enemy;
    }
    function shatterNeighbors(count) {
        const done = [];
        for (const n of G.hexNeighbors(G.player.q, G.player.r)) {
            const hex = G.world.getHex(n.q, n.r);
            if (done.length < count && hex && G.SHATTERED_VERSION[hex.terrain] !== undefined && !G.world.poiAt(n.q, n.r)) {
                hex.terrain = G.SHATTERED_VERSION[hex.terrain];
                done.push(hex);
            }
        }
        expect(done.length === count, 'could not shatter ' + count + ' hexes next to the player');
        return done;
    }
    const nearestPoi = type => G.world.pois.filter(p => p.type === type)
        .sort((a, b) => G.hexDistance(G.player.q, G.player.r, a.q, a.r) - G.hexDistance(G.player.q, G.player.r, b.q, b.r))[0];

    // ---- Turns ----
    // One scripted player turn, then the enemy and spawn phases. The player is
    // patched up first so the script, not the dice, decides when the run ends.
    async function playTurn(name, actions) {
        step = name;
        expect(G.phase === 'player' && !G.gameOver, 'not the player\'s turn at the start of "' + name + '" (phase ' + G.phase + ')');
        G.player.hp = G.player.maxHP();
        G.player.energy = G.player.maxEnergy();
        const startTurn = G.turn;
        await actions();
        await settle();
        await closeDialogs();
        if (G.threatOverlay) key(' ');
        if (G.turn === startTurn) {
            // End Turn reopens the dialog of a settlement, hermitage or derelict the player stands on instead.
            const here = G.world.poiAt(G.player.q, G.player.r);
            if (here && g('POI_DIALOGS')[here.type]) g('endTurn()'); else press('end-turn');
            await settle();
            await closeDialogs();
        }
        expect(!G.gameOver, 'the player died on turn ' + startTurn);
        expect(G.turn === startTurn + 1, 'turn ' + startTurn + ' ended at turn ' + G.turn);
        expect(G.phase === 'player', 'phase is "' + G.phase + '" after the enemy phase');
        turnsPlayed++;
    }

    // ================= The run =================

    try {
    step = 'intro';
    expect(!hidden('intro-overlay'), 'the intro overlay is not showing at boot');
    expect($('intro-continue').disabled, 'Continue is enabled with no save');
    press('intro-new');
    await settle();
    expect(hidden('intro-overlay') && G.turn === 1 && G.phase === 'player', 'New Game did not start a game');
    expect(G.world.poiAt(G.player.q, G.player.r), 'the player does not start on a settlement');
    expect(G.em.enemies.length > 0, 'a new game has no enemies');
    const fauna = Object.keys(G.em.creatureDefs);
    const pointblankFauna = fauna.filter(t => !G.enemyIsLongrange(G.em.getDef(t)));
    const longrangeFauna = fauna.filter(t => G.enemyIsLongrange(G.em.getDef(t)));
    expect(pointblankFauna.length > 0 && longrangeFauna.length > 0, 'the run has no point-blank or no long-range fauna');

    await playTurn('panels, world map and a move', async () => {
        const panels = { 'btn-char': 'char-panel', 'btn-skills': 'skills-panel', 'btn-mission': 'mission-panel', 'btn-inv': 'inv-panel' };
        const fills = { 'char-panel': 'char-stats', 'skills-panel': 'skills-list', 'mission-panel': 'mission-reputation', 'inv-panel': 'inv-list' };
        const onlyOpen = id => Object.values(panels).every(p => hidden(p) === (p !== id));
        for (const [btn, panel] of Object.entries(panels)) {
            press(btn);
            expect(onlyOpen(panel), btn + ' did not open only ' + panel);
            expect($(fills[panel]).children.length > 0, panel + ' opened empty');
            check();
        }
        press('btn-collapse');
        expect(onlyOpen(null), 'the collapse button left a panel open');
        press('btn-collapse');
        expect(onlyOpen('inv-panel'), 'the collapse button did not reopen the last panel');
        for (const [k, panel] of [['c', 'char-panel'], ['s', 'skills-panel'], ['i', 'inv-panel'], ['j', 'mission-panel']]) {
            key(k);
            expect(onlyOpen(panel), 'key ' + k + ' did not open ' + panel);
        }
        // The mission panel with no mission: it says so, and shows the ship's standing.
        expect(G.missions.active === null && $('mission-active').textContent.includes(g("say('mission_panel_none', {})")), 'the mission panel does not say no mission is active');
        expect(!$('mission-active').querySelector('button'), 'the mission panel offers Abandon with no mission');
        for (const line of ["say('mission_panel_reputation', { points: 0 })", "say('mission_panel_reputation_level', { level: 0 })",
            "say('mission_panel_next_level', { points: MISSION_CURVES.REPUTATION_FOR_LEVEL(1), level: 1 })"]) {
            expect($('mission-reputation').textContent.includes(g(line)), 'the mission panel of a new ship lacks "' + g(line) + '"');
        }
        key('Escape');
        expect(onlyOpen(null), 'Escape left a panel open');
        press('btn-map');
        expect(G.showingWorldMap, 'the map button did not open the world map');
        press('btn-map');
        key('m');
        expect(G.showingWorldMap, 'key m did not open the world map');
        key('m');
        expect(!G.showingWorldMap, 'the world map did not close');
        press('log-pin-btn');
        press('log-pin-btn');
        check();

        // A drag pans the map and is not a click.
        const panX = g('panX');
        dom.fire(canvas, 'mousedown', { clientX: 100, clientY: 100 });
        dom.fire(canvas, 'mousemove', { clientX: 160, clientY: 130 });
        dom.fire(dom.window, 'mouseup', { clientX: 160, clientY: 130 });
        expect(g('panX') === panX + 60 && !G.selected, 'a drag did not pan the map by its length');
        g('centerOn(player); render();');

        const from = { q: G.player.q, r: G.player.r };
        clickHex(from.q, from.r);
        expect(G.selected && G.reachable && G.reachable.size > 0, 'clicking the player selected nothing to move to');
        const target = [...G.reachable].map(([k, cost]) => ({ ...G.parseHexKey(k), cost }))
            .filter(h => !G.world.poiAt(h.q, h.r)).sort((a, b) => a.cost - b.cost)[0];
        // The hex moved onto carries one of each pickup.
        Object.assign(G.world.getHex(target.q, target.r), { cargoCache: 3, pod: G.POD_ICONS[0], datacore: true, xenotechItem: true });
        G.player.hp -= 5;
        const had = { mp: G.player.mp, credits: G.player.credits, sp: G.player.sp, items: G.player.inventory.length, hp: G.player.hp };
        hoverHex(target.q, target.r);
        clickHex(target.q, target.r);
        expect(G.player.q === target.q && G.player.r === target.r, 'the player did not move to ' + target.q + ',' + target.r);
        expect(G.player.mp === had.mp - target.cost, 'a ' + target.cost + ' MP move left MP at ' + G.player.mp + ' from ' + had.mp);
        expect(G.player.credits === had.credits + 3, 'a supply pod of 3 took credits from ' + had.credits + ' to ' + G.player.credits);
        expect(G.player.hp > had.hp, 'a supply pod repaired nothing');
        expect(G.player.sp === had.sp + 1, 'a datacore gave no skill point');
        expect(G.player.inventory.length === had.items + 1, 'a xenotech prize hex gave no item');
    });

    await playTurn('point-blank shot', async () => {
        await standOnCleanSpace(G.player.q, G.player.r, OPEN_SPACE_SEARCH);
        clearEnemiesNear(G.player.q, G.player.r, 4);
        const enemy = placeEnemy(pointblankFauna[0], 1);
        hoverHex(enemy.q, enemy.r);
        expect($('ctx-entity').textContent.length > 0, 'hovering an enemy shows nothing in the context bar');
        clickHex(G.player.q, G.player.r);
        expect(G.attackable && G.attackable.has(G.hexKey(enemy.q, enemy.r)), 'an adjacent enemy is not attackable');
        const mp = G.player.mp;
        clickHex(enemy.q, enemy.r);
        expect(enemy.hp < enemy.maxHp || !G.em.enemies.includes(enemy), 'the point-blank shot did no damage');
        expect(G.player.mp < mp, 'the point-blank shot cost no MP');
    });

    await playTurn('approach and fire', async () => {
        await standOnCleanSpace(G.player.q, G.player.r, OPEN_SPACE_SEARCH);
        clearEnemiesNear(G.player.q, G.player.r, 4);
        const enemy = placeEnemy(pointblankFauna[0], 2);
        key('a');
        expect(G.targeting && G.targeting.skill === '__pointblank__' && G.targeting.validHexes.has(G.hexKey(enemy.q, enemy.r)),
            'key a does not target an enemy two hexes away');
        clickHex(enemy.q, enemy.r);
        expect(enemy.hp < enemy.maxHp || !G.em.enemies.includes(enemy), 'the approach shot did no damage');
        expect(!G.em.enemies.includes(enemy) || G.hexDistance(G.player.q, G.player.r, enemy.q, enemy.r) === 1, 'the player did not close with its target');
    });

    await playTurn('long-range shot', async () => {
        await standOnCleanSpace(G.player.q, G.player.r, OPEN_SPACE_SEARCH);
        clearEnemiesNear(G.player.q, G.player.r, 4);
        press('btn-inv');
        dom.click($('inv-list').querySelector('button[data-action="equip"][data-id="scrap_launcher"]') || fail('no Equip button for the Scrap Launcher'));
        expect(G.player.equipment.weapon === 'scrap_launcher', 'the Scrap Launcher is not equipped');
        expect(G.player.inventory.includes('worn_pulse_gun'), 'the old weapon did not go back to the inventory');
        expect($('longrange-slot').style.display !== 'none', 'the long-range slot stays hidden with a launcher equipped');
        dom.click($('inv-list').querySelector('button[data-action="unequip"][data-slot="armor"]') || fail('no Unequip button for the armor'));
        expect(G.player.equipment.armor === null && G.player.inventory.includes('patched_plating'), 'Unequip left the armor on');
        dom.click($('inv-list').querySelector('button[data-action="equip"][data-id="patched_plating"]'));
        expect(G.player.equipment.armor === 'patched_plating', 'the armor did not go back on');
        const enemy = placeEnemy(pointblankFauna[0], 2);
        placeEnemy(longrangeFauna[0], 2);      // one that shoots back in the enemy phase
        key('r');
        dom.fire(canvas, 'contextmenu');
        expect(!G.targeting, 'a right click did not cancel targeting');
        press('longrange-slot');
        expect(G.targeting && G.targeting.skill === '__longrange__' && G.targeting.validHexes.has(G.hexKey(enemy.q, enemy.r)),
            'the long-range slot does not target an enemy two hexes away');
        const mp = G.player.mp;
        clickHex(enemy.q, enemy.r);
        expect(enemy.hp < enemy.maxHp || !G.em.enemies.includes(enemy), 'the long-range shot did no damage');
        expect(G.player.mp < mp, 'the long-range shot cost no MP');
    });

    await playTurn('Restore, cast from the Skills panel beside a settlement', async () => {
        await standBySettlement();
        clearEnemiesNear(G.player.q, G.player.r, 4);
        const shattered = shatterNeighbors(2);
        g('render()');
        expect(G.player.skills[0] === 'restore', 'Restore is not in the first skill slot');
        press('btn-skills');
        dom.click($('skills-list').querySelector('[data-unequip="0"]') || fail('the Skills panel does not list slot 1'));
        expect(G.player.skills[0] === null, 'clicking an equipped skill did not unslot it');
        const restored = g('victory').hexesRestored;
        dom.click($('skills-list').querySelector('[data-use="restore"]') || fail('Restore cannot be cast from the Skills panel'));
        expect(shattered.every(h => G.UNSHATTERED_VERSION[h.terrain] === undefined), 'Restore left a shattered hex');
        expect(g('victory').hexesRestored === restored + 2, 'Restore did not count its two hexes');
        // The settlement nearby offers a reward for the mended space.
        expect(dialogOpen() && dialogButtons().length === 2, 'no settlement offered a reward for restored space');
        const credits = G.player.credits;
        dom.click(dialogButtons()[0]);
        expect(G.player.credits > credits, 'accepting the settlement reward paid nothing');
        await settle();
        await closeDialogs();
        dom.click($('skills-list').querySelector('[data-equip="restore"]') || fail('the Skills panel does not offer Restore for a slot'));
        expect(G.player.skills[0] === 'restore', 'clicking a learned skill did not slot it');
        press('btn-collapse');
    });

    await playTurn('level up', async () => {
        const level = G.player.level;
        g('gainXP(xpForLevel(player.level + 1))');
        expect(G.player.level === level + 1 && G.player.statPoints > 0, 'enough XP did not raise the level');
        await settle();
        const statBtn = dialogOpen() && inDialog('button[data-stat]');
        expect(statBtn, 'levelling up opened no stat dialog');
        const points = G.player.statPoints, stat = statBtn.dataset.stat, value = G.player.stats[stat];
        dom.click(statBtn);
        expect(G.player.stats[stat] === value + 1 && G.player.statPoints === points - 1, 'the stat dialog did not spend a point');
        expect($('alloc-' + stat).textContent === String(value + 1), 'the stat dialog did not show the new ' + stat);
        check();
        dom.click(dialogButtons()[dialogButtons().length - 1]);     // Done, with points left over
        await settle();
        press('btn-char');
        for (let i = 0; G.player.statPoints > 0; i++) {
            expect(i < 50, 'the Character panel never spends the last stat points');
            dom.click($('char-stats').querySelector('.plus-btn') || fail('the Character panel offers no + with points to spend'));
        }
        expect(!$('char-stats').querySelector('.plus-btn'), 'the Character panel still offers + with no points left');
        press('btn-collapse');
    });

    // ---- Every button of every place ----
    // A place is visited once per button. pick(labels) names the one to press
    // this visit; the visit returns the label pressed.
    async function visit(poi, pick) {
        let pressed = null;
        await playTurn(poi.type + ' dialog', async () => {
            G.player.credits = Math.max(G.player.credits, 2000);
            clearEnemiesNear(poi.q, poi.r, 4);
            await teleport(poi.q, poi.r);
            if (!dialogOpen()) press('end-turn');
            expect(dialogOpen(), 'End Turn on a ' + poi.type + ' opened no dialog');
            expect(dialogTitle().length > 0 && $('dialog-body').textContent.length > 0, 'the ' + poi.type + ' dialog is blank');
            check();
            const buttons = dialogButtons();
            const labels = buttons.map(b => b.textContent);
            pressed = pick(labels);
            step = poi.type + ' dialog, button "' + pressed + '"';
            dom.click(buttons[labels.indexOf(pressed)] || fail('the ' + poi.type + ' dialog has no button "' + pressed + '" among ' + labels.join(' / ')));
            await settle();
            if (dialogOpen()) workDialog();
        });
        return pressed;
    }
    const visited = [];
    const buttonsPressed = {};
    for (const type of [G.POI.STARBASE, G.POI.OUTPOST, G.POI.HERMITAGE]) {
        const poi = nearestPoi(type);
        expect(poi, 'the map has no ' + type);
        visited.push(type);
        // Press whatever has not been pressed yet (a hermitage's Learn button is gone once used).
        const done = buttonsPressed[type] = [];
        for (let more = true; more;) {
            expect(done.length < 10, 'the ' + type + ' dialog never runs out of buttons');
            more = false;
            await visit(poi, labels => {
                const fresh = labels.filter(l => !done.includes(l));
                more = fresh.length > 1;
                done.push(fresh[0] || labels[labels.length - 1]);
                return done[done.length - 1];
            });
        }
    }
    expect(buttonsPressed[G.POI.STARBASE].length === 6 && buttonsPressed[G.POI.OUTPOST].length === 4 && buttonsPressed[G.POI.HERMITAGE].length >= 3,
        'the settlement dialogs offered ' + JSON.stringify(buttonsPressed));
    const derelict = nearestPoi(G.POI.DERELICT);
    if (derelict) {
        visited.push(G.POI.DERELICT);
        // Search until it is explored (things stir, then the loot), search the
        // quiet wreck once more, then take the last button (Leave or Continue).
        for (let i = 0; derelict.derelictState !== 'explored'; i++) {
            expect(i < 8, 'the derelict is still "' + derelict.derelictState + '" after ' + i + ' searches');
            await visit(derelict, labels => labels[0]);
        }
        await visit(derelict, labels => labels[0]);
        await visit(derelict, labels => labels[labels.length - 1]);
    }
    const beacon = nearestPoi(G.POI.BEACON);
    if (beacon) {
        visited.push(G.POI.BEACON);
        await playTurn('beacon', async () => {
            clearEnemiesNear(beacon.q, beacon.r, 4);
            await teleport(beacon.q, beacon.r);
            press('end-turn');
            expect(dialogOpen() && G.player.learnedSkills.has(beacon.skill), 'the beacon did not teach ' + beacon.skill);
            expect(!G.world.pois.includes(beacon), 'the beacon was not consumed');
        });
    }

    await playTurn('skill choice and a hermit\'s gift', async () => {
        const known = G.player.learnedSkills.size, items = G.player.inventory.length;
        g('showSkillChoiceDialog()');
        dom.click((dialogOpen() && inDialog('.skill-choice')) || fail('the skill choice offered nothing to learn'));
        expect(G.player.learnedSkills.size === known + 1 && !dialogOpen(), 'choosing a skill did not teach it');
        g('giveHermitageGift()');
        expect(dialogOpen() && G.player.inventory.length === items + 1, 'the hermit\'s gift did not arrive');
    });

    // ---- Skill points have no ceiling; MAX_SP is the most that can be applied ----
    // Sets the player up with more points than can be applied and every skill
    // learned, trains through the Train dialog's own arrows until none is left,
    // then puts the player's skills back as they were.
    await playTurn('skill points past the cap', async () => {
        const p = G.player, MAX_SP = g('MAX_SP');
        const before = { sp: p.sp, learned: [...p.learnedSkills], active: [...p.activeSkills], ranks: { ...p.skillRanks }, bar: [...p.skills] };
        p.sp = MAX_SP + 10;
        const spent = [...p.activeSkills].reduce((sum, id) => sum + p.skillSPCost(id), 0);
        expect(p.freeSP() === MAX_SP - spent, 'with ' + p.sp + ' SP owned, free SP is ' + p.freeSP() + ', not ' + MAX_SP + ' less the ' + spent + ' spent');
        for (const id of Object.keys(G.SKILLS)) p.learnedSkills.add(id);
        g('showTrainDialog()');
        for (let n = 0, arrow; (arrow = inDialog('[data-advance]')); n++) {   // re-queried: each arrow redraws the dialog
            expect(n < 500, 'the Train dialog never runs out of steps');
            dom.click(arrow);
        }
        expect(p.appliedSP() === MAX_SP && p.freeSP() === 0, 'Train stopped at ' + p.appliedSP() + ' SP applied with ' + p.freeSP() + ' free, not at ' + MAX_SP);
        expect(p.sp === MAX_SP + 10, 'training changed the SP owned to ' + p.sp);
        expect([...p.learnedSkills].some(id => !p.activeSkills.has(id)), 'no latent skill was left to show Train refusing a step');
        const trainText = $('dialog-body').textContent;
        expect(trainText.includes(MAX_SP + ' / ' + MAX_SP) && trainText.includes(String(p.sp)), 'the Train dialog does not show points applied out of ' + MAX_SP + ' and points owned: ' + trainText.slice(0, 160));
        g("showPanel('char-panel')");
        const charText = $('char-panel').textContent;
        expect(charText.includes(MAX_SP + ' / ' + MAX_SP) && charText.includes(String(p.sp)), 'the Character panel does not show points applied out of ' + MAX_SP + ' and points owned: ' + charText.slice(0, 160));
        g('closeAllPanels()');
        check();
        const chanceAt = sp => { p.sp = sp; return g('datacoreDropChance()'); };
        expect(chanceAt(50) > 0, 'the datacore chance at 50 SP is ' + chanceAt(50));
        for (const sp of [100, 150]) expect(chanceAt(sp) === 0, 'the datacore chance at ' + sp + ' SP is ' + chanceAt(sp));
        p.sp = before.sp;
        p.learnedSkills = new (g('Set'))(before.learned);
        p.activeSkills = new (g('Set'))(before.active);
        p.skillRanks = before.ranks;
        p.skills = before.bar;
    });

    // ---- Every xenotech special: a weapon fired, armor and a device worn under fire ----
    // Items come from the game's own roller, rolled until each special has turned up.
    function rollOneOfEach(category, effects) {
        const wanted = new Set(effects.map(e => e.special));
        const found = new Map();
        for (let rolls = 0; found.size < wanted.size; rolls++) {
            expect(rolls < 5000, 'rolling ' + category + ' items never produced: ' + [...wanted].filter(s => !found.has(s)).join(', '));
            const item = G.rollXenotechItem(category);
            if (wanted.has(item.special) && !found.has(item.special)) found.set(item.special, item);
        }
        return [...found.values()];
    }
    const enemyTypes = [...Object.values(G.ENEMY_TYPE), ...fauna];
    const weapons = [...rollOneOfEach('pointblank', G.POINTBLANK_EFFECTS), ...rollOneOfEach('longrange', G.LONGRANGE_EFFECTS)];
    const armors = rollOneOfEach('armor', G.ARMOR_EFFECTS);
    const devices = rollOneOfEach('device', G.DEVICE_EFFECTS);
    const fortify = () => {
        // Tough enough to stand next to anything for a turn, and never short of energy.
        G.player.stats.hull = Math.max(G.player.stats.hull, 60);
        G.player.stats.reactor = Math.max(G.player.stats.reactor, 30);
        G.player.hp = G.player.maxHP();
        G.player.energy = G.player.maxEnergy();
        G.player.credits = Math.max(G.player.credits, 2000);
    };
    function equipThroughPanel(item) {
        if (Object.values(G.player.equipment).includes(item.id)) return;
        if (!G.player.inventory.includes(item.id)) G.player.inventory.push(item.id);
        press('btn-inv');
        dom.click($('inv-list').querySelector('button[data-action="equip"][data-id="' + item.id + '"]') || fail('no Equip button for ' + item.id));
        expect(G.player.equipment[item.slot] === item.id, 'the Inventory panel did not equip ' + item.id);
    }
    for (const [i, weapon] of weapons.entries()) {
        const worn = [weapon, armors[i % armors.length], devices[i % devices.length]];
        await playTurn('gear ' + worn.map(item => item.special).join(' + '), async () => {
            await standOnCleanSpace(G.player.q, G.player.r, OPEN_SPACE_SEARCH);
            clearEnemiesNear(G.player.q, G.player.r, 4);
            worn.forEach(equipThroughPanel);
            press('btn-char');
            fortify();
            g('refreshVision(); render(); updateSkillBar();');
            await settle();
            await closeDialogs();      // a Maw-revealing device shows the Unraveler
            check();
            const adjacent = placeEnemy(G.ENEMY_TYPE.VOID_STALKER, 1);
            placeEnemy(pointblankFauna[i % pointblankFauna.length], 1);
            const distant = placeEnemy(longrangeFauna[i % longrangeFauna.length], 2);
            placeEnemy(enemyTypes[i % enemyTypes.length], 3);      // one that has to close in, in plain sight
            const target = weapon.type === 'longrange' ? distant : adjacent;
            target.hp = 1;             // the shot kills, so on-kill specials fire too
            press('btn-map');          // the world map, with enemies in sight
            press('btn-map');
            if (weapon.type === 'longrange') {
                key('r');
                expect(G.targeting && G.targeting.validHexes.has(G.hexKey(target.q, target.r)), 'a ' + weapon.special + ' launcher cannot target two hexes away');
            } else {
                clickHex(G.player.q, G.player.r);
                expect(G.attackable && G.attackable.has(G.hexKey(target.q, target.r)), 'a ' + weapon.special + ' gun cannot attack an adjacent enemy');
            }
            clickHex(target.q, target.r);
            expect(target.hp < target.maxHp || !G.em.enemies.includes(target), 'firing a ' + weapon.special + ' weapon did no damage');
            check();
        });
    }

    // ---- Every skill, with every kind of enemy alongside ----
    const starbase = nearestPoi(G.POI.STARBASE);
    const watched = () => JSON.stringify([G.player.q, G.player.r, G.player.hp, G.player.energy, G.player.mp, G.player.credits, G.player.xp,
        G.player.sp, G.player.statPoints, G.player.warpShieldTurns, G.player.reflectTurns, G.player.evadeSkillBonus, G.turn,
        G.player.learnedSkills.size, G.world.revealed.size, G.world.pois.length, !!G.threatOverlay, dialogOpen(),
        G.em.enemies.map(e => [e.q, e.r, e.hp, e.burnDamage, e.defReduction, e.stunnedNextTurn]),
        [...G.world.hexes.values()].reduce((sum, h) => sum + h.terrain + (h.cargoCache || 0), 0)]);
    // Commission Platform goes first, so the platform has the rest of the run to finish building.
    const skillIds = ['platform', ...Object.keys(G.SKILLS).filter(id => id !== 'restore' && id !== 'return' && id !== 'platform')];
    for (const [i, id] of skillIds.entries()) {
        const skill = G.SKILLS[id];
        await playTurn('skill ' + id, async () => {
            fortify();
            if (id === 'starbase_barrage') {
                clearEnemiesNear(starbase.q, starbase.r, 4);
                await teleport(starbase.q, starbase.r);
                await closeDialogs();
            } else {
                if (id === 'platform') await standBySettlement();
                else await standOnCleanSpace(G.player.q, G.player.r, OPEN_SPACE_SEARCH);
                clearEnemiesNear(G.player.q, G.player.r, 4);
            }
            press('btn-skills');

            // Make room: skill points and a hotbar slot for the skill under test.
            for (const other of [...G.player.activeSkills]) {
                if (other !== id && other !== 'restore' && !G.SKILLS[other].freeAttune) g('setSkillActive(' + JSON.stringify(other) + ', false)');
            }
            if (!G.player.skills.includes(id) && !G.player.skills.includes(null)) G.player.skills[G.player.skills.length - 1] = null;
            if (!G.player.learnedSkills.has(id)) g('learnSkill(' + JSON.stringify(id) + ', { active: true })');
            if (!G.player.activeSkills.has(id)) g('setSkillActive(' + JSON.stringify(id) + ', true)');
            if (!G.player.skills.includes(id)) g('autoEquipIfActive(' + JSON.stringify(id) + '); updateSkillBar();');
            const slot = G.player.skills.indexOf(id);
            expect(slot >= 0, id + ' was learned active but is in no skill slot');

            const combat = (skill.usage || G.SKILL_USAGE.ANYTIME) === G.SKILL_USAGE.ANYTIME;
            if (combat) {
                const adjacent = placeEnemy(enemyTypes[i % enemyTypes.length], 1);
                placeEnemy(enemyTypes[(i + Math.floor(enemyTypes.length / 2)) % enemyTypes.length], 2);
                if (id === 'execute') adjacent.hp = 1;
                await settle();
                await closeDialogs();      // the Unraveler's first-sight dialog
            }
            if (id === 'salvage') shatterNeighbors(2);
            if (id === 'channel') G.player.energy = 0;     // Reroute Power has nothing to do on a full reactor
            g('render(); updateSkillBar();');
            const blocked = G.checkSkillUsage(skill);
            expect(!blocked, 'the smoke test set up ' + id + ' badly: ' + blocked);

            const before = watched();
            key(String(slot + 1));
            if (G.targeting) {
                expect(G.targeting.skill === id, 'casting ' + id + ' is targeting ' + G.targeting.skill);
                const targets = [...G.targeting.validHexes].map(k => G.parseHexKey(k));
                expect(targets.length > 0, id + ' entered targeting with nothing to target');
                const target = targets.find(h => enemyAt(h.q, h.r)) || targets[0];
                clickHex(target.q, target.r);
                expect(!G.targeting, id + ' is still targeting after its target was clicked');
            }
            await settle();
            (watched() !== before ? cast : inert).push(id);
            check();
        });
    }
    expect(inert.length === 0, 'these skills did nothing when cast: ' + inert.join(', '));

    await playTurn('a finished platform fires on chaos', async () => {
        const platform = G.world.pois.find(p => p.type === G.POI.PLATFORM_BUILD || p.type === G.POI.PLATFORM);
        expect(platform, 'Commission Platform left no platform on the map');
        if (platform.type === G.POI.PLATFORM_BUILD) {      // the build roll has not come up yet: finish it by hand
            platform.type = G.POI.PLATFORM;
            G.world.getHex(platform.q, platform.r).poi = G.POI.PLATFORM;
        }
        clearEnemiesNear(platform.q, platform.r, 6);
        await teleport(platform.q, platform.r);
        placeEnemy(G.ENEMY_TYPE.VOID_STALKER, 2);
        const kills = g('victory').platformKills, turn = G.turn;
        press('end-turn');
        await settle();
        expect(G.turn === turn + 1, 'End Turn did nothing on a platform hex');
        expect(g('victory').platformKills === kills + 1, 'the platform did not fire on a chaos enemy in range');
    });
    expect(turnsPlayed >= MIN_TURNS, 'only ' + turnsPlayed + ' turns were played');
    for (const type of enemyTypes) expect(seenEnemies.has(type), 'enemy type ' + type + ' never took the field');

    // ---- The mission offer panel, through the base dialogs' own Missions button ----
    step = 'mission offers';
    const missionsLabel = g("say('btn_missions', {})");
    const SLOT_STATE = g('SLOT_STATE');
    const acceptButtons = () => $('dialog-body').querySelectorAll('button[data-accept]');
    // Docks at the base and opens its offer panel with every slot waiting to be worked out.
    async function openOffers(poi) {
        clearEnemiesNear(poi.q, poi.r, 4);
        await teleport(poi.q, poi.r);
        if (!dialogOpen()) press('end-turn');
        for (const slot of G.missions.slotsAt(poi)) { slot.state = SLOT_STATE.RANDOM; delete slot.offer; }
        const button = dialogButtons().find(b => b.textContent === missionsLabel) || fail('the ' + poi.type + ' dialog has no Missions button');
        dom.click(button);
        expect(dialogOpen() && dialogTitle().includes(missionsLabel), 'the Missions button of a ' + poi.type + ' opened "' + dialogTitle() + '"');
        check();
    }
    function expectCards(poi) {
        const cards = $('dialog-body').querySelectorAll('.mission-card');
        const offers = G.missions.slotsAt(poi).filter(s => s.state === SLOT_STATE.OFFER);
        expect(cards.length > 0 && cards.length === offers.length, 'the ' + poi.type + ' panel shows ' + cards.length + ' cards for ' + offers.length + ' offers');
        expect(G.missions.slotsAt(poi).every(s => s.state !== SLOT_STATE.RANDOM), 'opening the panel left a slot of the ' + poi.type + ' not worked out');
        cards.forEach((card, i) => {
            const text = card.textContent;
            const title = g("say('mission_card_title', { mission: say('" + g('MISSION_DEFS')[offers[i].offer.missionId].nameKey + "', {}), level: " + offers[i].offer.level + " })");
            const shown = [title, ' turns', 'reputation', 'SP'];
            expect(!text.includes('%'), 'an offer card shows a percentage: ' + text.replace(/\s+/g, ' '));
            expect(text.includes('xenotech item') === offers[i].offer.xenotech, 'an offer card and its offer disagree on the xenotech item: ' + text.replace(/\s+/g, ' '));
            for (const part of shown) expect(text.includes(part), 'an offer card lacks "' + part + '": ' + text.replace(/\s+/g, ' '));
            expect(card.querySelector('button[data-accept]'), 'an offer card has no Accept button');
        });
        // A brief has 20 wordings; an offer keeps its own when the list is drawn again.
        const briefs = () => $('dialog-body').querySelectorAll('.mc-brief').map(b => b.textContent);
        const before = briefs();
        expect(before.length === cards.length && before.every(Boolean), 'an offer card has no brief');
        g('showMissionsDialog')(poi, '');
        expect(briefs().join('|') === before.join('|'), 'drawing the offer list again reworded a brief: ' + before.join('|') + ' -> ' + briefs().join('|'));
        return offers;
    }
    // Opens the base's panel, its slots dealt afresh each time, until it lists an offer that suits.
    // Returns that offer and its place on the list.
    async function openOffersUntil(poi, suits, what) {
        for (let i = 0; ; i++) {
            expect(i < 40, 'the ' + poi.type + ' never offered ' + what);
            if (dialogOpen()) dom.click(dialogButtons()[0]);      // Done
            await openOffers(poi);
            const offers = G.missions.slotsAt(poi).filter(s => s.state === SLOT_STATE.OFFER).map(s => s.offer);
            const index = offers.findIndex(suits);
            if (index >= 0) return { offer: offers[index], index };
        }
    }
    const plain = html => html.replace(/<[^>]+>/g, '');      // prose as textContent gives it
    // The rewards line an offer's card should carry: the reward level's amounts, with the item wording when a xenotech item comes too.
    const cardRewardsLine = offer => {
        const rewards = g('missionRewards')(offer);
        return g('say')(rewards.xenotech ? 'mission_card_rewards_item' : 'mission_card_rewards', { credits: rewards.credits, reputation: rewards.reputation, sp: rewards.sp });
    };
    const panelText = () => $('mission-active').textContent.replace(/\s+/g, ' ');
    const rewardTitle = g("say('title_mission_complete', {})");
    const rewardShown = () => dialogOpen() && G.phase === 'dialog' && dialogTitle() === rewardTitle;
    // What a mission's rewards are counted against.
    const holdings = () => ({ credits: G.player.credits, sp: G.player.sp, items: G.player.inventory.length, reputation: G.missions.reputation });
    // Missions.complete is the one place a reward is paid. Each call is noted with what the ship held just
    // before and just after it, so what the finishing action found by itself (a kill's credits, a drop, a
    // level's skill point) is not taken for reward.
    const completions = [];
    g('(watch => { const complete = Missions.prototype.complete; Missions.prototype.complete = function () { return watch(() => complete.call(this)); }; })')(pay => {
        const had = holdings();
        const reward = pay();
        completions.push({ had, now: holdings(), reward });
        return reward;
    });
    // Presses Accept on the card at this place on the open list. Returns the rewards the card shows.
    function acceptOffer(poi, { offer, index }) {
        const button = acceptButtons()[index];
        const rewards = g('missionRewards')(offer);
        expect(button.closest('.mission-card').querySelector('.mc-rewards').textContent === cardRewardsLine(offer), 'the card of the ' + offer.missionId + ' offer does not show its rewards');
        expect(!button.disabled, 'Accept is disabled on a level ' + offer.level + ' ' + offer.missionId + ' at reputation ' + G.missions.reputation);
        dom.click(button);
        expect(!dialogOpen() && G.phase === 'player', 'Accept did not close the offer panel');
        const active = G.missions.active;
        expect(active && active.missionId === offer.missionId && active.anchorPoiId === offer.anchorPoiId && active.sourcePoiId === poi.id, 'Accept did not start the ' + offer.missionId + ' mission');
        expect(active.timeoutTurn > G.turn, 'the accepted mission is already out of time');
        completions.length = 0;
        check();
        return rewards;
    }
    // The mission has just been completed by the last action: it was paid once, exactly what the card
    // promised, and the reward dialog (once the dialogs over it are closed) says the same.
    async function expectRewardPaid(mission, rewards) {
        expect(G.missions.active === null, 'the action that met the goal of the ' + mission.missionId + ' mission did not complete it');
        const paidOut = completions.splice(0);
        expect(paidOut.length === 1 && paidOut[0].reward.mission === mission, 'the ' + mission.missionId + ' mission was paid ' + paidOut.length + ' times since it was accepted');
        const { had, now, reward } = paidOut[0];
        const paid = 'the ' + mission.missionId + ' mission (reward level ' + mission.rewardLevel + ')';
        expect(now.reputation === had.reputation + rewards.reputation, paid + ' took reputation from ' + had.reputation + ' to ' + now.reputation);
        expect(now.sp === had.sp + rewards.sp, paid + ' took skill points from ' + had.sp + ' to ' + now.sp + ', its card showed ' + rewards.sp);
        expect(now.credits === had.credits + rewards.credits, paid + ' took credits from ' + had.credits + ' to ' + now.credits + ', its card showed ' + rewards.credits);
        const items = reward.item ? [reward.item] : [];
        expect(items.length === (mission.xenotech ? 1 : 0) && now.items === had.items + items.length,
            paid + ' gave ' + (now.items - had.items) + ' items; its offer ' + (mission.xenotech ? 'carried' : 'did not carry') + ' a xenotech item');
        await closeDialogsUntil(rewardShown);
        expect(rewardShown(), 'completing the ' + mission.missionId + ' mission opened no reward dialog');
        const body = $('dialog-body').textContent;
        const lines = [g('say')('mission_reward_gains', { credits: rewards.credits, reputation: rewards.reputation, sp: rewards.sp }),
            ...items.map(item => g('say')('mission_reward_item', { item: item.name })),
            g('say')('mission_reward_standing', { points: now.reputation, level: G.missions.reputationLevel() })];
        for (const line of lines) expect(body.includes(line), 'the reward dialog lacks "' + line + '": ' + body);
        expect($('dialog-body').querySelectorAll('.mc-rewards').length === 1 + items.length, 'the reward dialog and the offer disagree on the xenotech item: ' + body);
        check();
        dom.click(dialogButtons()[0]);
        expect(!rewardShown(), 'OK did not close the reward dialog');
    }
    const offerBases = [G.POI.STARBASE, G.POI.OUTPOST].map(nearestPoi);
    const clearIdentifyAt = g('MISSION_TEMPLATES').clear.identifyAt;
    const reputationKept = G.missions.reputation;
    g('missions').active = null;
    await playTurn('mission offers at a starbase', async () => {
        const starbase = offerBases[0];
        // A new ship is offered levels 0 and 1 and can take only level 0: open until both kinds are on the list.
        G.missions.reputation = 0;
        let offers = [];
        for (let i = 0; !(offers.some(s => s.offer.level === 0) && offers.some(s => s.offer.level === 1)); i++) {
            expect(i < 40, 'the starbase never offered both a level 0 and a level 1 mission');
            if (dialogOpen()) dom.click(dialogButtons()[0]);      // Done
            expect(G.phase === 'player' && G.player.mp > 0, 'Done on the offer panel cost the turn');
            await openOffers(starbase);
            offers = expectCards(starbase);
        }
        const buttons = acceptButtons();
        offers.forEach((slot, i) => {
            const card = buttons[i].closest('.mission-card');
            expect(buttons[i].disabled === (slot.offer.level > 0), 'Accept on a level ' + slot.offer.level + ' offer is ' + (buttons[i].disabled ? 'disabled' : 'enabled') + ' at reputation level 0');
            if (buttons[i].disabled) expect(card.querySelector('.mc-why').textContent.includes('level 1'), 'a locked card does not name the level it needs: ' + card.querySelector('.mc-why').textContent);
            // The rewards line is the reward level's amounts and nothing else: a boosted offer is not marked.
            expect(card.querySelector('.mc-rewards').textContent === cardRewardsLine(slot.offer), 'the rewards line of a card of level ' + slot.offer.level + ', reward level ' + slot.offer.rewardLevel + ' is not the plain rewards: ' + card.querySelector('.mc-rewards').textContent);
        });
        const taken = offers.findIndex(s => s.offer.level === 0);
        const takenOffer = offers[taken].offer;
        const logLines = $('combat-log').children.length;
        dom.click(buttons[taken]);
        expect(!dialogOpen() && G.phase === 'player', 'Accept did not close the offer panel');
        expect(G.missions.active && G.missions.active.missionId === takenOffer.missionId && G.missions.active.sourcePoiId === starbase.id, 'Accept did not start the mission');
        expect($('combat-log').children.length > logLines, 'accepting a mission logged nothing');
        check();
        // The rest: every Accept is disabled, with the reason on the card.
        const active = g("say('why_mission_active', {})");
        for (const poi of offerBases) {
            for (let i = 0; i === 0 || acceptButtons().length === 0; i++) {
                expect(i < 40, 'the ' + poi.type + ' never had an offer to show');
                if (dialogOpen()) dom.click(dialogButtons()[0]);
                await openOffers(poi);
                if (acceptButtons().length === 0) expect($('dialog-body').textContent.includes(g("say('mission_none_on_offer', {})")), 'an empty offer panel does not say so');
            }
            const shownOffers = expectCards(poi);
            const shownButtons = Array.from(acceptButtons());
            for (const [i, button] of shownButtons.entries()) {
                const whyText = button.closest('.mission-card').querySelector('.mc-why').textContent;
                const offer = shownOffers[i].offer;
                expect(button.disabled, 'Accept is enabled at the ' + poi.type + ' while a mission is active');
                expect(whyText.startsWith(active), 'a card at the ' + poi.type + ' does not say a mission is active');
                // A locked offer still names the level it needs.
                expect((whyText !== active) === (offer.level > 0) && (offer.level === 0 || whyText.includes('level ' + offer.level)), 'a level ' + offer.level + ' card says "' + whyText + '" while a mission is active');
                expect(dom.click(button) === 0, 'a disabled Accept took a click');
            }
            dom.click(dialogButtons()[0]);
        }
    });
    // A withdrawn offer: accept finds nothing left to do, says so on the panel and the list is drawn again.
    await playTurn('a withdrawn offer', async () => {
        const starbase = offerBases[0];
        g('missions').active = null;
        G.missions.reputation = 0;
        const level0 = (await openOffersUntil(starbase, offer => offer.level === 0, 'a level 0 mission')).index;
        const before = acceptButtons().length;
        g('MISSION_TEMPLATES').clear.identifyAt = g('(() => null)');
        dom.click(acceptButtons()[level0]);
        g('MISSION_TEMPLATES').clear.identifyAt = clearIdentifyAt;
        expect(dialogOpen() && G.missions.active === null, 'a withdrawn offer was accepted or closed the panel');
        expect(inDialog('.mission-notice') && inDialog('.mission-notice').textContent === g("say('why_mission_withdrawn', {})"), 'the panel does not say the offer was withdrawn');
        expect(acceptButtons().length === before - 1, 'the list was not drawn again without the withdrawn offer');
        check();
    });

    // ---- A mission taken through its card's Accept button and seen through to its reward ----
    const clearRemaining = mission => g('MISSION_TEMPLATES').clear.remaining(g('missionCtx'), mission);
    const fullMP = () => { G.player.mp = G.player.maxMP(); };
    // One strike at a thing that stands against a Clear mission's goal, by the mission.
    const CLEAR_STRIKES = {
        // A shattered hex: Restore, cast on it with no enemy near (setup left chaos among the hexes). The cast spends the turn.
        clean: async hex => {
            clearEnemiesNear(hex.q, hex.r, 8);
            await teleport(hex.q, hex.r);
            castRestore();
        },
        // An enemy: point-blank shots from the next hex until it is gone. It is weakened first, and the gun
        // is the light one, so the shots leave MP and every enemy falls in the one turn, before any can wander off.
        relieve: async enemy => {
            const beside = G.hexNeighbors(enemy.q, enemy.r).find(hexFree) || fail('no free hex beside the ' + enemy.type + ' at ' + enemy.q + ',' + enemy.r);
            await teleport(beside.q, beside.r);
            equipThroughPanel(G.ALL_EQUIPMENT.worn_pulse_gun);
            enemy.hp = 1;
            for (let shots = 0; G.em.enemies.includes(enemy); shots++) {
                expect(shots < 20, 'twenty point-blank shots did not kill an enemy of 1 HP');
                fullMP();
                G.player.hp = G.player.maxHP();
                if (!G.selected) clickHex(G.player.q, G.player.r);
                expect(G.attackable && G.attackable.has(G.hexKey(enemy.q, enemy.r)), 'a mission enemy beside the ship is not attackable');
                clickHex(enemy.q, enemy.r);
            }
        },
    };
    // The mission can be offered here at this level with its target still to be set up: no base in reach has one already.
    const setupOnOffer = (missionId, poi, level) => {
        const def = g('MISSION_DEFS')[missionId];
        const plans = g('basesInReach')(g('missionCtx'), poi, def.params.anchors, level)
            .map(base => g('missionTemplate')(missionId).identifyAt(g('missionCtx'), def, base, level)).filter(plan => plan !== null);
        return plans.length > 0 && plans.every(plan => plan.needsSetup);
    };
    // Docked at the starbase: a level 0 Clean whose target accept has yet to put on the map, or a Relieve where the map allows no such Clean.
    async function acceptClear(starbase) {
        g('missions').active = null;
        G.missions.reputation = 0;
        clearEnemiesNear(starbase.q, starbase.r, 4);      // as docking will: what a Relieve finds here is settled before it is asked
        const missionId = Object.keys(CLEAR_STRIKES).find(id => setupOnOffer(id, starbase, 0)) || fail('neither a Clean nor a Relieve at the starbase would need its setup');
        const found = await openOffersUntil(starbase, offer => offer.level === 0 && offer.missionId === missionId && offer.needsSetup, 'a level 0 ' + missionId + ' that needs its setup');
        expect(clearRemaining(found.offer).length === 0, 'an offer that needs its setup already has a target');
        const rewards = acceptOffer(starbase, found);
        const mission = G.missions.active;
        const made = clearRemaining(mission).length;
        expect(made > 0, 'accepting a ' + mission.missionId + ' mission that needs its setup changed nothing on the map');
        return { mission, rewards, made, weapon: G.player.equipment.weapon };
    }
    const goalLine = (mission, n) => g('say')(g('MISSION_DEFS')[mission.missionId].goalKey, { n, base: g('missionAnchorText')(G.player, mission).name });
    let clearRun = null;         // the mission accepted, the rewards its card showed, how many things setup made
    let clearPlayed = null;      // set when it is finished and paid
    for (let turns = 0; !clearPlayed; turns++) {
        expect(turns < 20, 'twenty turns did not finish the Clear mission');
        await playTurn('a Clear mission accepted at a starbase and finished', async () => {
            if (!clearRun) clearRun = await acceptClear(offerBases[0]);
            const { mission, rewards, made, weapon } = clearRun;
            // Strikes go on while the turn does: a Restore spends it, a shot from the light gun does not.
            for (const turn = G.turn; G.turn === turn && G.player.mp > 0 && !clearPlayed;) {
                const left = clearRemaining(mission);
                expect(left.length > 0 && G.missions.active === mission, 'the ' + mission.missionId + ' mission ended with ' + left.length + ' left and no strike made');
                if (hidden('mission-panel')) press('btn-mission');
                expect(panelText().includes(goalLine(mission, left.length)), 'the goal line does not read "' + goalLine(mission, left.length) + '": ' + panelText());
                await CLEAR_STRIKES[mission.missionId](left[0]);
                const now = clearRemaining(mission).length;
                expect(now < left.length, 'a strike left ' + now + ' of ' + left.length + ' standing against the ' + mission.missionId + ' mission');
                if (now > 0) {
                    expect(G.missions.active === mission, 'the ' + mission.missionId + ' mission ended with ' + now + ' left');
                    await settle();
                    await closeDialogs();      // a settlement's thanks, a level-up
                    continue;
                }
                await expectRewardPaid(mission, rewards);
                clearPlayed = { missionId: mission.missionId, made, turns: turns + 1, xenotech: mission.xenotech };
            }
            if (!clearPlayed) return;
            if (hidden('mission-panel')) press('btn-mission');
            expect(panelText().includes(g("say('mission_panel_none', {})")), 'the mission panel still shows the finished mission: ' + panelText());
            equipThroughPanel(G.ALL_EQUIPMENT[weapon]);
            press('btn-collapse');
        });
    }

    let deliverPlayed = null;
    await playTurn('a Deliver accepted at a starbase and flown to its dropoff', async () => {
        const HAUL_LEVEL = 2;      // hauls start here: below it no other base is in reach
        G.missions.reputation = g('MISSION_CURVES.REPUTATION_FOR_LEVEL')(HAUL_LEVEL);
        const starbase = G.world.pois.filter(p => p.type === G.POI.STARBASE && g('basesInReach')(g('missionCtx'), p, g('BASE_POI_TYPES'), HAUL_LEVEL).length > 1)
            .sort((a, b) => G.hexDistance(G.player.q, G.player.r, a.q, a.r) - G.hexDistance(G.player.q, G.player.r, b.q, b.r))[0]
            || fail('no starbase has another base within reach of a level ' + HAUL_LEVEL + ' haul');
        const found = await openOffersUntil(starbase, offer => offer.missionId === 'deliver' && G.missions.canAccept(offer.level), 'a Deliver the ship can take');
        const rewards = acceptOffer(starbase, found);
        const mission = G.missions.active;
        const dropoff = G.world.poiById(mission.anchorPoiId);
        expect(dropoff.id !== starbase.id && dropoff.q === mission.anchor.q && dropoff.r === mission.anchor.r, 'a Deliver is anchored on its own source or off its dropoff');
        clearEnemiesNear(dropoff.q, dropoff.r, 4);
        const beside = freeHexBeside(dropoff);
        await teleport(beside.q, beside.r);
        expect(G.missions.active === mission, 'the delivery ended before the ship reached its dropoff');
        fullMP();
        clickHex(G.player.q, G.player.r);
        expect(G.reachable.has(G.hexKey(dropoff.q, dropoff.r)), 'the dropoff is not in reach from the hex beside it');
        clickHex(dropoff.q, dropoff.r);
        expect(G.player.q === dropoff.q && G.player.r === dropoff.r, 'the ship did not fly onto the dropoff');
        await expectRewardPaid(mission, rewards);
        deliverPlayed = { level: mission.level, rewardLevel: mission.rewardLevel, xenotech: mission.xenotech };
    });
    g('missions').active = null;
    G.missions.reputation = reputationKept;

    // ---- Missions: the goal check and the timeout run from the real handlers ----
    // (test/missions.js covers the rules; this is the wiring into index.js.)
    step = 'missions';
    await standOnCleanSpace(G.player.q, G.player.r, OPEN_SPACE_SEARCH);
    const farBase = G.world.pois.find(p => p.type === G.POI.STARBASE);
    const haulTo = (anchor, timeoutTurn) => g('missions').active = { missionId: 'deliver', level: 0, rewardLevel: 0, wording: 0, xenotech: false,
        anchor: { q: anchor.q, r: anchor.r }, anchorPoiId: farBase.id, needsSetup: false,
        sourcePoiId: farBase.id, timeoutTurn };
    // The mission panel with a mission, the marker, and Abandon through its button and confirmation.
    const abandonButton = () => $('mission-active').querySelector('button');
    g('var markersDrawn = 0; const drawMissionMarkerReal = drawMissionMarker; drawMissionMarker = (...a) => { markersDrawn++; drawMissionMarkerReal(...a); };');
    const markersIn = draw => g('markersDrawn = 0; ' + draw + '; markersDrawn');
    await playTurn('the mission panel and an abandon', async () => {
        const base = nearestPoi(G.POI.STARBASE);
        const source = nearestPoi(G.POI.OUTPOST);      // another base than the anchor, so the two lines differ
        const beside = freeHexBeside(base);
        const enemy = G.em.spawn(pointblankFauna[0], beside.q, beside.r, beside.q, beside.r);
        g('missions').active = { missionId: 'relieve', level: 0, rewardLevel: 2, wording: 0, xenotech: true, anchor: { q: base.q, r: base.r }, anchorPoiId: base.id,
            needsSetup: false, sourcePoiId: source.id, timeoutTurn: G.turn + 60 };
        expect(markersIn('drawScene()') === 1 && markersIn('renderWorldMap()') === 1, 'the anchor of an active mission is not marked once on the map and once on the world map');
        press('btn-mission');
        const left = g('enemiesAround(missionCtx, missions.active.anchor, RELIEVE_RADIUS).length');
        const shown = [
            "say('mission_card_title', { mission: say('mission_relieve', {}), level: 0 })",
            "say('mission_panel_source', { base: baseWhereText(player, missionSourcePoi(world, missions.active)).name })",
            "say('mission_goal_relieve', { n: " + left + ", base: missionAnchorText(player, missions.active).name })",
            "missionAnchorText(player, missions.active).where",
            "say('mission_panel_turns', { turns: 60 })",
            "say('mission_card_rewards_item', (r => ({ credits: r.credits, reputation: r.reputation, sp: r.sp }))(missionRewards(missions.active)))",      // the reward level's, not the level's
            "say('mission_card_abandon', { reputation: 1 })",
        ];
        for (const line of shown) expect(panelText().includes(g(line)), 'the mission panel lacks "' + g(line) + '": ' + panelText());
        // The count is live: the panel redraws as the area empties.
        G.em.remove(enemy);
        g('render()');
        expect(left > 0 && panelText().includes(g("say('mission_goal_relieve', { n: " + (left - 1) + ", base: missionAnchorText(player, missions.active).name })")),
            'the goal count did not fall from ' + left + ' with an enemy gone: ' + panelText());
        // Abandon belongs to the player phase.
        g("changePhase('enemy')");
        expect(abandonButton().disabled && dom.click(abandonButton()) === 0, 'Abandon is live outside the player phase');
        g("changePhase('player')");
        const had = G.missions.reputation;
        dom.click(abandonButton());
        expect(dialogOpen() && G.phase === 'dialog' && dialogButtons().length === 2 && G.missions.active, 'Abandon did not ask for confirmation');
        expect($('dialog-body').textContent.includes(plain(g("say('mission_abandon_confirm', { mission: say('mission_relieve', {}), reputation: 1 })"))), 'the confirmation does not state the cost: ' + $('dialog-body').textContent);
        dom.click(dialogButtons()[0]);
        expect(!dialogOpen() && G.missions.active && G.missions.reputation === had, 'declining the confirmation did not keep the mission');
        dom.click(abandonButton());
        dom.click(dialogButtons()[1]);
        expect(!dialogOpen() && G.phase === 'player' && G.missions.active === null, 'confirming did not abandon the mission');
        expect(G.missions.reputation === Math.max(-1, had - 1), 'abandoning a level 0 mission took reputation from ' + had + ' to ' + G.missions.reputation);
        expect(panelText().includes(g("say('mission_panel_none', {})")) && !abandonButton(), 'the panel still shows the abandoned mission');
        expect(markersIn('drawScene()') === 0 && markersIn('renderWorldMap()') === 0, 'the marker outlived its mission');
        g('render()');
        press('btn-collapse');
        check();
    });

    await playTurn('a delivery made by a move, and its reward dialog', async () => {
        clickHex(G.player.q, G.player.r);
        const target = [...G.reachable].map(([k, cost]) => ({ ...G.parseHexKey(k), cost }))
            .filter(h => !G.world.poiAt(h.q, h.r)).sort((a, b) => a.cost - b.cost)[0];
        haulTo(target, G.turn + 100);
        G.missions.reputation = g('MISSION_CURVES.REPUTATION_FOR_LEVEL(1)') - 1;      // one point short of level 1
        const had = { credits: G.player.credits, reputation: G.missions.reputation };
        clickHex(target.q, target.r);
        expect(G.missions.active === null, 'a move onto the dropoff did not complete the delivery');
        expect(G.missions.reputation === had.reputation + 1 && G.player.credits >= had.credits + 10,
            'a level 0 delivery paid ' + (G.player.credits - had.credits) + 'cr and ' + (G.missions.reputation - had.reputation) + ' reputation');
        expect(rewardShown(), 'completing a mission opened no reward dialog');
        const body = $('dialog-body').textContent;
        for (const line of ["say('mission_reward_gains', { credits: 10, reputation: 1, sp: 1 })",
            "say('mission_reward_standing', { points: " + G.missions.reputation + ", level: 1 })", "say('mission_reward_level_rise', { level: 1 })"]) {
            expect(body.includes(g(line)), 'the reward dialog lacks "' + g(line) + '": ' + body);
        }
        check();
        // A dialog that opens over the reward does not lose it.
        g('showLevelUpDialog(0)');
        expect(!rewardShown(), 'the level-up dialog did not open over the reward');
        dom.click(dialogButtons()[0]);
        expect(rewardShown(), 'the reward dialog was lost to a dialog that opened over it');
        dom.click(dialogButtons()[0]);
        expect(!dialogOpen() && G.phase === 'player', 'OK did not close the reward dialog');
    });
    const reputationBefore = G.missions.reputation;
    step = 'a mission lapses';
    const lapseTurn = G.turn;
    haulTo(farBase, G.turn + 1);
    press('end-turn');
    await settle();
    expect(G.turn === lapseTurn + 1 && G.missions.active === null, 'a mission outlived its timeout turn');
    expect(G.missions.reputation === reputationBefore - 1, 'a lapsed level 0 mission took reputation from ' + reputationBefore + ' to ' + G.missions.reputation);
    expect(dialogOpen() && G.phase === 'dialog' && dialogTitle() === g("say('title_mission_lapsed', {})"), 'a lapsed mission opened no notice (phase ' + G.phase + ', dialog "' + dialogTitle() + '")');
    expect($('dialog-body').textContent.includes(plain(g("say('mission_lapse_body', { mission: say('mission_card_title', { mission: say('mission_deliver', {}), level: 0 }), reputation: 1 })"))), 'the lapse notice does not name the mission and its cost: ' + $('dialog-body').textContent);
    dom.click(dialogButtons()[0]);
    expect(!dialogOpen() && G.phase === 'player', 'OK did not close the lapse notice');
    turnsPlayed++;
    check();

    // ---- Save, load, and the loaded game is the saved one ----
    step = 'save and load';
    await standOnCleanSpace(G.player.q, G.player.r, OPEN_SPACE_SEARCH);
    haulTo(farBase, G.turn + 1000);      // saved and loaded with a mission active
    // missionCtx's path cost is the ship's own movement cost: nothing to its own hex, one step to the next.
    const timeouts = g(`(() => {
        const here = { q: player.q, r: player.r, id: 'here' };
        const beside = hexNeighbors(player.q, player.r).map(n => world.getHex(n.q, n.r)).find(h => h && playerMoveCost(h) !== Infinity);
        return [missionTimeout(missionCtx, { missionId: 'deliver', anchor: here }, here),
            missionTimeout(missionCtx, { missionId: 'courier', anchor: here }, here),
            missionCtx.pathCost(here, beside), playerMoveCost(beside)];
    })()`);
    expect(timeouts[0] === 50 && timeouts[1] === 5, 'a mission to the ship\'s own hex times out in ' + timeouts[0] + ' / ' + timeouts[1] + ' turns');
    expect(timeouts[2] === timeouts[3], 'missionCtx.pathCost to the next hex is ' + timeouts[2] + ', the move costs ' + timeouts[3]);
    const snapshot = () => JSON.stringify({
        q: G.player.q, r: G.player.r, hp: G.player.hp, energy: G.player.energy, mp: G.player.mp, turn: G.turn,
        credits: G.player.credits, xp: G.player.xp, level: G.player.level, sp: G.player.sp, stats: G.player.stats,
        equipment: G.player.equipment, inventory: G.player.inventory, skills: G.player.skills,
        learned: [...G.player.learnedSkills].sort(), active: [...G.player.activeSkills].sort(),
        enemies: G.em.enemies.map(e => [e.id, e.type, e.q, e.r, e.hp]),
        pois: G.world.pois.map(p => [p.type, p.q, p.r]), revealed: G.world.revealed.size,
        missions: G.missions.toJSON(),
    });
    g('saveGame()');
    const saved = snapshot();
    const savedRaw = dom.globals.localStorage.getItem(G.SAVE_KEY);
    expect(savedRaw, 'saveGame() wrote nothing under ' + G.SAVE_KEY);
    const savedTurn = G.turn;
    // Wreck the live game, so only a real load can bring it back.
    G.player.hp = 1; G.player.credits = 0; G.player.q += 1; G.player.inventory.length = 0;
    clearEnemiesNear(G.player.q, G.player.r, 30);
    g('turn = 9999; showIntro();');
    expect(!hidden('intro-overlay') && !$('intro-continue').disabled, 'Continue is disabled with a current save');
    press('intro-continue');
    await settle();
    expect(hidden('intro-overlay') && G.turn === savedTurn && G.phase === 'player', 'Continue did not load the game');
    const loaded = snapshot();
    if (loaded !== saved) {
        const a = JSON.parse(saved), b = JSON.parse(loaded);
        const differing = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
        fail('the loaded game differs from the saved one in: ' + differing.map(k => k + ' (' + JSON.stringify(a[k]).slice(0, 60) + ' -> ' + JSON.stringify(b[k]).slice(0, 60) + ')').join(', '));
    }
    g('saveGame()');
    const resaved = dom.globals.localStorage.getItem(G.SAVE_KEY);
    if (resaved !== savedRaw) {
        const a = JSON.parse(savedRaw), b = JSON.parse(resaved);
        fail('saving the loaded game writes a different save; sections that differ: ' + Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).join(', '));
    }
    expect(G.missions.active && G.missions.active.timeoutTurn === savedTurn + 1000, 'the active mission was not loaded');
    g('missions.abandon()');
    expect(G.missions.active === null && G.missions.reputation === reputationBefore - 2, 'abandoning a level 0 mission left reputation at ' + G.missions.reputation);
    await playTurn('a turn after loading', async () => {
        clickHex(G.player.q, G.player.r);
        expect(G.selected, 'the loaded game does not take a click');
    });

    step = 'a save from another version';
    const current = dom.globals.localStorage.getItem(G.SAVE_KEY);
    dom.globals.localStorage.setItem(G.SAVE_KEY, JSON.stringify({ ...JSON.parse(current), version: -1 }));
    g('showIntro()');
    expect($('intro-continue').disabled, 'Continue is enabled for a save from another version');
    dom.globals.localStorage.setItem(G.SAVE_KEY, current);
    $('intro-overlay').classList.add('hidden');
    check();

    // ---- The way home: seal a rift, seal the Maw, claim the RETURN beacon ----
    // Restore seals by chance, so each seal takes as many turns as the dice ask.
    async function sealWithRestore(poi) {
        for (let tries = 1; !poi.closed; tries++) {
            expect(tries <= 80, 'Restore never sealed the ' + poi.type);
            await playTurn('seal the ' + poi.type + ', try ' + tries, async () => {
                // A guardian may have come back through since the last try.
                const guardian = G.em.enemies.find(e => e.id === poi.guardianId);
                if (guardian) await killForReal(guardian);
                expect(poi.guardianDefeated, 'killing its guardian did not open the ' + poi.type + ' to sealing');
                clearEnemiesNear(poi.q, poi.r, 5);
                if (G.hexDistance(G.player.q, G.player.r, poi.q, poi.r) !== 1) {
                    const spot = freeHexBeside(poi);
                    await teleport(spot.q, spot.r);
                }
                g('render(); updateSkillBar();');
                castRestore();
                expect(poi.closed || dialogOpen(), 'Restore beside an open ' + poi.type + ' neither sealed it nor said why');
            });
        }
    }
    async function killForReal(enemy) {
        G.killEnemy(enemy, {});
        await settle();
        await closeDialogs();
    }
    step = 'seal a rift';
    // A rift whose guardian the re-forming Unraveler took the place of has none
    // to kill until a new one comes through: pick one that is guarded or ready.
    const rift = G.world.pois.find(p => p.type === G.POI.RIFT && !p.closed
        && (p.guardianDefeated || G.em.enemies.some(e => e.id === p.guardianId)));
    expect(rift, 'no open rift on the map has a guardian to kill');
    const sealedBefore = G.world.riftsClosed;
    await sealWithRestore(rift);
    expect(G.world.riftsClosed === sealedBefore + 1 && G.world.getHex(rift.q, rift.r).terrain === G.TERRAIN.NEBULA,
        'the sealed rift did not settle into nebula');

    step = 'close the other rifts and kill the Unraveler';
    for (const other of G.world.pois.filter(p => p.type === G.POI.RIFT && !p.closed)) {
        G.closeRift(other);
        await settle();
        await closeDialogs();
    }
    expect(G.em.enemies.some(isUnraveler), 'no Unraveler is left on the map to kill');
    for (let i = 0; ; i++) {
        const unraveler = G.em.enemies.find(isUnraveler);
        if (!unraveler) break;
        expect(i < 200, 'the Unraveler keeps coming back');
        await killForReal(unraveler);
    }
    const maw = nearestPoi(G.POI.MAW);
    // While the Unraveler roams beyond UNRAVELER_LEASH of the Maw a Rift Guardian
    // may come through it and become the Maw's guardian; the Unraveler is then
    // one more enemy, and killing it does not open the Maw. That guardian holds
    // the Maw: sealWithRestore kills it.
    expect(maw && (maw.guardianDefeated || G.em.enemies.some(e => e.id === maw.guardianId)),
        'the Unraveler is dead but the Maw is neither guarded nor open to sealing');
    await sealWithRestore(maw);
    const returnBeacon = G.world.pois.find(p => p.type === G.POI.BEACON && p.skill === 'return');
    expect(returnBeacon, 'sealing the Maw left no RETURN beacon');
    expect(G.hexDistance(maw.q, maw.r, returnBeacon.q, returnBeacon.r) <= 3, 'the RETURN beacon fell far from the Maw');
    await playTurn('claim the RETURN beacon', async () => {
        clearEnemiesNear(returnBeacon.q, returnBeacon.r, 4);
        await teleport(returnBeacon.q, returnBeacon.r);
        if (!dialogOpen()) press('end-turn');
        expect(G.player.learnedSkills.has('return'), 'the RETURN beacon did not teach RETURN');
    });

    // ---- RETURN wins the run ----
    step = 'RETURN';
    await standOnCleanSpace(starbase.q, starbase.r, OPEN_SPACE_SEARCH);     // far from the Maw's broken space
    clearEnemiesNear(G.player.q, G.player.r, 4);
    G.player.energy = G.player.maxEnergy();
    expect(G.player.activeSkills.has('return'), 'RETURN did not come active when learned');
    g('activateSkill("return")');
    expect(dialogOpen() && dialogButtons().length === 2, 'RETURN did not ask for confirmation');
    dom.click(dialogButtons()[1]);
    await settle();
    expect(G.gameOver && G.gameWon && !hidden('endgame-overlay'), 'confirming RETURN did not end the run in victory');
    expect($('endgame-body').textContent.length > 0, 'the endgame screen is blank');
    expect(dom.globals.localStorage.getItem(G.SAVE_KEY) === null, 'the save outlived the end of the run');

    // ---- A new game from the endgame screen, and a defeat ----
    step = 'new game after the end';
    press('endgame-newgame');
    await settle();
    expect(!G.gameOver && G.turn === 1 && hidden('endgame-overlay') && G.phase === 'player', 'New Game on the endgame screen did not start a game');
    await playTurn('first turn of the second game', async () => {});

    step = 'defeat';
    for (let i = 0; !G.gameOver; i++) {
        expect(i < 200, 'the player cannot be killed');
        g('dealDamageToPlayer(100000, "smoke test", {})');     // a hit can be evaded
    }
    await settle();
    expect(G.gameOver && !G.gameWon && !hidden('endgame-overlay') && G.player.hp === 0, 'a lethal hit did not end the run in defeat');
    press('new-game');     // the HUD button; the stub's confirm() says yes
    await settle();
    expect(!G.gameOver && G.turn === 1, 'the New button did not start a game');

    return { seed, turns: turnsPlayed, skills: cast.length, enemies: seenEnemies.size, places: visited, clearPlayed, deliverPlayed };
    } catch (err) {
        err.message = 'seed ' + seed + ', step "' + step + '": ' + err.message;
        throw err;
    }
}

async function main() {
    const seeds = process.argv.slice(2).map(Number);
    const results = [];
    for (const seed of seeds.length ? seeds : DEFAULT_SEEDS) {
        results.push(await playSeed(seed));
        const r = results[results.length - 1];
        console.log('  seed ' + r.seed + ': ' + r.turns + ' turns, ' + r.skills + ' skills cast, ' + r.enemies + ' enemy types met, visited ' + r.places.join('/'));
        console.log('    missions accepted and finished: ' + r.clearPlayed.missionId + ' (setup made ' + r.clearPlayed.made + ', ' + r.clearPlayed.turns + ' turns' + (r.clearPlayed.xenotech ? ', xenotech item' : '')
            + '), deliver (level ' + r.deliverPlayed.level + ', reward level ' + r.deliverPlayed.rewardLevel + (r.deliverPlayed.xenotech ? ', xenotech item' : '') + ')');
    }
    await new Promise(setImmediate);
    if (strayError) throw strayError;
    console.log('smoke ok: ' + SCRIPTS.length + ' scripts booted and played through ' + results.reduce((n, r) => n + r.turns, 0)
        + ' turns over seeds ' + results.map(r => r.seed).join(', '));
}

main().catch(err => {
    console.error('smoke FAILED: ' + (err && err.stack || err));
    process.exit(1);
});
