// Plays the rules of GameEngine headless, with a stub ui and no display: defense
// and attack numbers, damage to an enemy and to the player, a kill's gold, XP and
// drops, a level-up, the end of the game, stun, and the item rules.
// Run: node test/game_engine.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const g = load(scripts.slice(0, scripts.indexOf('game_engine.js') + 1),
    ['GameEngine', 'GameState', 'WorldBuilder', 'Player', 'EnemyManager', 'ENEMY_TYPE', 'POI', 'NON_MAGICAL_ITEMS', 'computeMawDistances', 'Quests', 'TERRAIN', 'hexKey', 'hexNeighbors', 'Rando', 'SKILLS', 'hexDistance', 'ALL_EQUIPMENT', 'MagicItems', 'SKILL_MAX_RANK']);

// ---- a stub ui that records what the rules asked the display to do ----
const seen = { log: [], floats: [], flashes: [], dialogs: [], levelUps: [], ended: [], rewards: [], skillChoices: [], sounds: [], pois: [], breachLoots: 0, questChecks: 0, hudRefreshes: 0, panelRefreshes: 0, renders: 0, turnEnds: 0, skillRefreshes: 0 };
const sound = new Proxy({}, { get: (_, name) => () => seen.sounds.push(name) });
const ui = {
    log: (msg, cls) => seen.log.push([msg, cls]),
    sound,
    damageFloat: (q, r, n, who) => seen.floats.push([n, who]),
    hitFlash: () => seen.flashes.push(1),
    showDialog: title => seen.dialogs.push(title),
    levelUp: sp => seen.levelUps.push(sp),
    endGame: won => seen.ended.push(won),
    showSettlementReward: (poi, gold) => { seen.rewards.push({ poi, gold }); },
    showOnceDialog: () => {},
    openPoi: poi => seen.pois.push(poi),
    refreshHud: () => { seen.hudRefreshes++; },
    refreshPanels: () => { seen.panelRefreshes++; },
    showSkillChoice: skills => { seen.skillChoices.push(skills); },
    showBreachLoot: loot => { seen.breachLoots++; seen.lastBreachLoot = loot; },
    render: () => { seen.renders++; },
    checkQuests: () => { seen.questChecks++; },
    turnEnding: () => { seen.turnEnds++; },
    refreshSkills: () => { seen.skillRefreshes++; },
};

// ---- a started run ----
const state = new g.GameState();
state.world = g.WorldBuilder.build();
const haven = state.world.pois.find(p => p.type === g.POI.HAVEN);
state.player = new g.Player(haven.q, haven.r);
state.em = new g.EnemyManager();
state.em.generateCreatureTypes();
g.computeMawDistances(state.world);
const engine = new g.GameEngine(state, ui);

const spawnNear = type => {
    const hex = [...state.world.hexes.values()].find(h => state.world.isPassable(h) && !state.world.poiAt(h.q, h.r)
        && !state.em.enemies.some(e => e.q === h.q && e.r === h.r) && (h.q !== state.player.q || h.r !== state.player.r));
    return state.em.spawn(type, hex.q, hex.r, hex.q, hex.r);
};

// The XP curve and the cap.
assert.equal(g.GameEngine.xpForLevel(1), 50);
assert.ok(g.GameEngine.xpForLevel(5) > g.GameEngine.xpForLevel(4));

// Enemy numbers: a defense reduction lowers it, never below 0.
const drudge = spawnNear(g.ENEMY_TYPE.DRUDGE);
const def = state.em.getDef(drudge.type);
const baseDefense = engine.enemyDefense(drudge, def);
drudge.defReduction = 1;
assert.equal(engine.enemyDefense(drudge, def), Math.max(0, baseDefense - 1));
drudge.defReduction = 1000;
assert.equal(engine.enemyDefense(drudge, def), 0);
drudge.defReduction = 0;
assert.ok(engine.enemyEffectiveMaxHp(drudge) >= drudge.maxHp);

const realBool = g.Rando.bool;
const gemHexes = () => [...state.world.hexes.values()].filter(h => h.skillGem);

// Damage to an enemy: always at least 1, logged, floated, and a kill pays out.
const before = { gold: state.player.gold, dealt: state.victory.damageDealt, defeated: state.victory.enemiesDefeated, xp: state.player.xp };
const hit = engine.dealDamageToEnemy(drudge, 1, 'Test', { ignoreDefense: true });
assert.ok(hit.dealt >= 1);
assert.equal(state.victory.damageDealt, before.dealt + hit.dealt);
assert.equal(seen.floats.at(-1)[1], 'enemy');
assert.equal(seen.flashes.length, 1);
const victim = spawnNear(g.ENEMY_TYPE.DRUDGE);
const gemsBefore = gemHexes().length;
g.Rando.bool = () => true;
const killed = engine.dealDamageToEnemy(victim, 10000, 'Test', { ignoreDefense: true });
g.Rando.bool = realBool;
assert.equal(killed.killed, true);
assert.equal(state.em.enemies.includes(victim), false);
assert.equal(state.victory.enemiesDefeated, before.defeated + 1);
assert.ok(state.player.gold > before.gold, 'a kill pays gold');
assert.ok(state.player.xp > before.xp || state.player.level > 1, 'a kill pays XP');
assert.equal(gemHexes().length, gemsBefore + 1, 'a kill can drop a skill gem');

// The gem chance: a hump over SP owned, none at the span, never on the kill hex or under the player.
state.player.sp = 0;
assert.equal(engine.skillGemDropChance(), 0);
state.player.sp = 50;
assert.ok(Math.abs(engine.skillGemDropChance() - 0.25) < 1e-9, 'the midpoint is the peak');
state.player.sp = 25;
assert.ok(engine.skillGemDropChance() < 0.25 && engine.skillGemDropChance() > 0);
state.player.sp = 100;
assert.equal(engine.skillGemDropChance(), 0);
state.player.sp = 500;
assert.equal(engine.skillGemDropChance(), 0, 'stays zero past the span');
state.player.sp = 50;
for (const h of gemHexes()) h.skillGem = false;
g.Rando.bool = () => false;
engine.trySpawnSkillGem(state.player.q + 2, state.player.r);
assert.equal(gemHexes().length, 0, 'a missed roll drops nothing');
g.Rando.bool = () => true;
const killSpot = { q: state.player.q + 2, r: state.player.r };
engine.trySpawnSkillGem(killSpot.q, killSpot.r);
g.Rando.bool = realBool;
const [gem] = gemHexes();
assert.equal(gemHexes().length, 1);
assert.equal(g.hexDistance(killSpot.q, killSpot.r, gem.q, gem.r), 1, 'it lands adjacent when it can');
assert.ok(!(gem.q === state.player.q && gem.r === state.player.r) && !(gem.q === killSpot.q && gem.r === killSpot.r));
assert.ok(seen.log.at(-1)[0].includes('skill gem glints'), 'the gem glints');
gem.skillGem = false;

// A level-up: full vitals, stat points, a Skill Point, and the dialog asked for.
const level = state.player.level, statPoints = state.player.statPoints;
engine.gainXP(g.GameEngine.xpForLevel(level + 1));
assert.equal(state.player.level, level + 1);
assert.equal(state.player.statPoints, statPoints + 3);
assert.equal(state.player.hp, state.player.maxHP());
assert.equal(seen.levelUps.length >= 1, true);

// Damage to the player: a hit lowers HP; death ends the game, lost.
state.player.hp = state.player.maxHP();
state.player.warpShieldTurns = 0;
let took = 0;
for (let i = 0; i < 200 && took === 0; i++) took = engine.dealDamageToPlayer(50, 'Test', {}).dealt;
assert.ok(took >= 1 && state.player.hp < state.player.maxHP());
assert.equal(seen.floats.at(-1)[1], 'player');
state.player.hp = 1;
for (let i = 0; i < 200 && seen.ended.length === 0; i++) engine.dealDamageToPlayer(500, 'Test', {});
assert.deepEqual(seen.ended, [false]);
assert.equal(state.player.hp, 0);

// Stun: no bucket, no roll; one roll per enemy per turn.
const target = spawnNear(g.ENEMY_TYPE.DRUDGE);
assert.equal(engine.rollPlayerStun(target, 100, null, 0), false);
assert.equal(target.stunRolledThisTurn, undefined);
engine.rollPlayerStun(target, 100, 'primary', 1000);
assert.equal(target.stunRolledThisTurn, true);
assert.equal(engine.rollPlayerStun(target, 100, 'primary', 1000), false, 'a second roll in one turn');

// The item rules.
const item = g.NON_MAGICAL_ITEMS.find(i => !engine.playerHasItem(i.id));
assert.ok(engine.sellPrice(item) >= 1);
assert.equal(engine.playerHasItem(item.id), false);
state.player.inventory.push(item.id);
assert.equal(engine.playerHasItem(item.id), true);
const gold = state.player.gold;
const loot = engine.rollPoiLoot(5, 20);
assert.ok(loot.goldFound >= 5 && loot.goldFound <= 20);
assert.equal(state.player.gold, gold + loot.goldFound);
assert.ok(loot.items.some(i => i.magical), 'a search always finds a magical item');
assert.equal(engine.rollNonMagicalDrops(2, 2).length, 2);

// ---- Turn and movement: a living player on a fresh run ----
state.player.hp = state.player.maxHP();
state.player.mp = state.player.maxMP();
state.quests = new g.Quests({ get world() { return state.world; }, get turn() { return state.turn; } });
state.quests.dealSlots();

// Vision: the hexes round the player become visible.
engine.refreshVision();
assert.ok(state.world.visible.has(g.hexKey(state.player.q, state.player.r)));

// Move cost: a settlement costs the flat settlement cost whatever lies under it.
assert.equal(engine.playerMoveCost(state.world.getHex(haven.q, haven.r)), 1);

// Reach: not the player's own hex, every cost within the MP left, none at 0 MP.
const fresh1 = engine.reach();
assert.equal(fresh1.reachable.has(g.hexKey(state.player.q, state.player.r)), false);
assert.ok(fresh1.reachable.size > 0);
for (const cost of fresh1.reachable.values()) assert.ok(cost <= state.player.mp);
state.player.mp = 0;
const spent = engine.reach();
assert.equal(spent.reachable.size, 0);
assert.equal(spent.attackable.size, 0);
state.player.mp = state.player.maxMP();

// An enemy blocks its hex and shows as attackable when the player is next to it.
const next = g.hexNeighbors(state.player.q, state.player.r).find(n => state.world.isPassable(state.world.getHex(n.q, n.r)) && !state.em.enemies.some(e => e.q === n.q && e.r === n.r));
const guard = state.em.spawn(g.ENEMY_TYPE.DRUDGE, next.q, next.r, next.q, next.r);
const withGuard = engine.reach();
assert.equal(withGuard.reachable.has(g.hexKey(next.q, next.r)), false, 'an enemy hex cannot be walked onto');
assert.ok(engine.meleeAttackable(withGuard.reachable).has(g.hexKey(next.q, next.r)));
state.em.remove(guard);

// Entering a hex: a gold deposit is taken once, and a POI there is opened.
const hexHere = state.world.getHex(state.player.q, state.player.r);
hexHere.goldDeposit = 7;
const goldBefore = state.player.gold, collected = state.victory.goldCollected;
engine.checkHexEntry();
assert.equal(state.player.gold, goldBefore + 7);
assert.equal(state.victory.goldCollected, collected + 7);
assert.equal(hexHere.goldDeposit, 0);
assert.ok(seen.pois.includes(state.world.poiAt(state.player.q, state.player.r)), 'a POI is opened on entering');

// Sealing a breach: it becomes hills, counted, and the loot dialog is asked for.
const breach = state.world.pois.find(p => p.type === g.POI.BREACH);
const sealed = state.victory.breachesSealed;
engine.closeBreach(breach);
assert.equal(state.world.getHex(breach.q, breach.r).terrain, g.TERRAIN.HILLS);
assert.equal(state.victory.breachesSealed, sealed + 1);
assert.equal(seen.breachLoots, 1);
assert.ok(seen.lastBreachLoot.goldFound >= 50 && seen.lastBreachLoot.goldFound <= 100, 'the breach pays its loot');

// The turn's bookkeeping: the turn counts, MP is back, one stun roll per turn again, quests checked.
state.player.mp = 0;
const stunned = spawnNear(g.ENEMY_TYPE.DRUDGE);
stunned.stunRolledThisTurn = true;
const turnBefore = state.turn;
engine.advanceTurn();
assert.equal(state.turn, turnBefore + 1);
assert.ok(state.player.mp >= 1);
assert.equal(stunned.stunRolledThisTurn, false);
assert.equal(seen.questChecks, 1);

// A close call is counted when a player turn starts on low HP.
state.player.hp = 1;
const close = state.victory.nearDeathMoments;
state.combatAlerted = true;
engine.startPlayerTurn();
assert.equal(state.combatAlerted, false);
assert.equal(state.victory.nearDeathMoments, close + 1);

// Garrisons: a garrison in range of a chaos enemy slays it.
const garrison = state.world.pois.find(p => p.type === g.POI.HAVEN);
garrison.type = g.POI.GARRISON;
const chaos = state.em.spawn(g.ENEMY_TYPE.BREACH_CRAWLER, garrison.q, garrison.r + 1, garrison.q, garrison.r + 1)
    || state.em.spawn(g.ENEMY_TYPE.BREACH_CRAWLER, garrison.q + 1, garrison.r, garrison.q + 1, garrison.r);
assert.ok(chaos, 'a chaos enemy was placed beside the garrison');
const garrisonKills = state.victory.garrisonKills;
engine.tickGarrisons();
assert.equal(state.victory.garrisonKills, garrisonKills + 1);
assert.equal(state.em.enemies.includes(chaos), false);

(async () => {
    // Havens: the first visit is worth one Skill Point, once; Rest restores all and spends the MP.
const haven2 = state.world.pois.find(p => p.type === g.POI.HAVEN && p.id !== garrison.id);
const sp0 = state.player.sp;
engine.visitHaven(haven2);
engine.visitHaven(haven2);
assert.equal(state.player.sp, sp0 + 1, 'a second visit grants no more');
state.player.hp = 1; state.player.aether = 0; state.player.mp = 3;
engine.restAtHaven();
assert.equal(state.player.hp, state.player.maxHP());
assert.equal(state.player.aether, state.player.maxAether());
assert.equal(state.player.mp, 0);

// Villages: Rest restores a fraction (rounded down) and spends the MP; a visit may grow a crop beside it.
state.player.hp = 1; state.player.aether = 0; state.player.mp = 3;
engine.restAtVillage();
assert.equal(state.player.hp, 1 + Math.floor(state.player.maxHP() * 0.5));
assert.equal(state.player.aether, Math.floor(state.player.maxAether() * 0.5));
assert.equal(state.player.mp, 0);
const village = state.world.pois.find(p => p.type === g.POI.VILLAGE);
g.Rando.bool = () => true;
engine.visitVillage(village);
g.Rando.bool = realBool;
const cropped = g.hexNeighbors(village.q, village.r).map(n => state.world.getHex(n.q, n.r)).filter(h => h && h.crop);
assert.equal(cropped.length, 1, 'one crop grew beside the village');
assert.ok(cropped[0].goldDeposit >= 1 && cropped[0].goldDeposit <= 3);

// The smiths: stock by kind, buying, selling one and all, equipping and taking off.
const shopHaven = { shopItems: [] };
const mundaneIds = Object.keys(g.ALL_EQUIPMENT).filter(id => !g.ALL_EQUIPMENT[id].magical && g.ALL_EQUIPMENT[id].slot);
const magicalIds = [g.MagicItems.roll().id, g.MagicItems.roll().id];
state.player.equipment = {}; state.player.inventory = [];
const priced = id => ({ id, name: g.ALL_EQUIPMENT[id].name, price: 10 });
shopHaven.shopItems = [priced(mundaneIds[0]), priced(mundaneIds[1]), priced(magicalIds[0])];
assert.deepEqual(engine.shopItemsFor(shopHaven, 'weapon').map(i => i.id), [mundaneIds[0], mundaneIds[1]]);
assert.deepEqual(engine.shopItemsFor(shopHaven, 'magic').map(i => i.id), [magicalIds[0]]);
assert.equal(engine.shopSkillsFor('weapon').length, 0, 'the Weaponsmith teaches nothing');
assert.ok(engine.shopSkillsFor('magic').every(s => s.shopOnly));
assert.equal(engine.smithBuysAllAtOnce('weapon'), true);
assert.equal(engine.smithBuysAllAtOnce('magic'), false);

state.player.gold = 25;
assert.equal(engine.buyItem(shopHaven, mundaneIds[0]), true);
assert.equal(state.player.gold, 15);
assert.deepEqual(Array.from(state.player.inventory), [mundaneIds[0]]);
assert.deepEqual(engine.shopItemsFor(shopHaven, 'weapon').map(i => i.id), [mundaneIds[1]], 'an owned item is no longer for sale');
assert.equal(engine.buyItem(shopHaven, mundaneIds[1]), true);
assert.equal(engine.buyItem(shopHaven, magicalIds[0]), false, 'not enough gold');
assert.equal(engine.buyItem(shopHaven, 'nothing-stocked'), false);
assert.equal(state.player.gold, 5);

const sellPrice0 = engine.sellPrice(g.ALL_EQUIPMENT[mundaneIds[0]]);
engine.sellItem(mundaneIds[0]);
assert.equal(state.player.gold, 5 + sellPrice0);
assert.deepEqual(Array.from(state.player.inventory), [mundaneIds[1]]);
assert.throws(() => engine.sellItem(mundaneIds[0]), /not carrying/);

state.player.inventory.push(magicalIds[0], mundaneIds[0]);
assert.deepEqual(Array.from(engine.sellableFor('weapon')), [mundaneIds[1], mundaneIds[0]]);
assert.deepEqual(Array.from(engine.sellableFor('magic')), [magicalIds[0]]);
const goldBefore = state.player.gold;
const soldAll = engine.sellAllItems('weapon');
assert.equal(soldAll.n, 2);
assert.equal(state.player.gold, goldBefore + soldAll.gold);
assert.deepEqual(Array.from(state.player.inventory), [magicalIds[0]], 'the Weaponsmith leaves the magic item');

const shopSkill = engine.shopSkillsFor('magic')[0];
if (shopSkill) {
    state.player.gold = shopSkill.shopPrice - 1;
    assert.equal(engine.buySkill(shopSkill.id), false);
    state.player.gold = shopSkill.shopPrice;
    assert.equal(engine.buySkill(shopSkill.id), true);
    assert.equal(state.player.gold, 0);
    assert.equal(state.player.learnedSkills.has(shopSkill.id), true);
    assert.equal(engine.buySkill(shopSkill.id), false, 'already learned: no longer on sale');
}

// Equipping puts the old piece at the front of the inventory; taking off does the same; vitals stay within the maximums.
const slot = g.ALL_EQUIPMENT[mundaneIds[0]].slot;
state.player.equipment = {}; state.player.inventory = [mundaneIds[0], mundaneIds[1]];
engine.equipFromInventory(mundaneIds[0]);
assert.equal(state.player.equipment[slot], mundaneIds[0]);
assert.ok(!state.player.inventory.includes(mundaneIds[0]));
const same = g.ALL_EQUIPMENT[mundaneIds[1]].slot === slot;
engine.equipFromInventory(mundaneIds[1]);
if (same) assert.equal(state.player.inventory[0], mundaneIds[0], 'the replaced piece goes to the front');
engine.unequip(slot);
assert.equal(state.player.equipment[slot], null);
assert.equal(state.player.inventory[0], same ? mundaneIds[1] : mundaneIds[0]);
assert.throws(() => engine.unequip(slot), /nothing worn/);
state.player.hp = 9999; state.player.aether = 9999;
engine.equipFromInventory(state.player.inventory[0]);
assert.ok(state.player.hp <= state.player.maxHP() && state.player.aether <= state.player.maxAether());

// Stocking: a new magic item joins a shop on the roll.
g.Rando.bool = () => true;
const stockBefore = shopHaven.shopItems.length;
engine.rollShopStock(shopHaven);
assert.equal(shopHaven.shopItems.length, stockBefore + 1);
g.Rando.bool = () => false;
engine.rollShopStock(shopHaven);
assert.equal(shopHaven.shopItems.length, stockBefore + 1);
g.Rando.bool = realBool;
state.player.mp = 3;
engine.finishShopping();
assert.equal(state.player.mp, 0);

// Training: the list leaves out always-on skills; → trains then ranks up at a rising cost; ← steps back down to latent.
{
    const ids = Object.keys(g.SKILLS);
    const tiered = ids.find(id => g.SKILLS[id].tiers && !g.SKILLS[id].freeAttune);
    const flat = ids.find(id => !g.SKILLS[id].tiers && !g.SKILLS[id].freeAttune);
    const always = ids.find(id => g.SKILLS[id].freeAttune);
    const p = state.player;
    p.learnedSkills = new Set([tiered, flat, always]); p.activeSkills = new Set(); p.skillRanks = {}; p.skills = p.skills.map(() => null);
    p.sp = 30;
    const name = id => g.SKILLS[id].name;
    assert.deepEqual(Array.from(engine.trainableSkills()), [tiered, flat].sort((a, b) => name(a).localeCompare(name(b))));

    assert.deepEqual({ ...engine.advanceInfo(tiered) }, { kind: 'train', cost: 1, affordable: true, can: true });
    assert.equal(engine.advanceSkill(tiered), true);
    assert.equal(p.activeSkills.has(tiered), true);
    assert.equal(p.rankOf(tiered), 1);
    assert.deepEqual({ ...engine.advanceInfo(tiered) }, { kind: 'level', cost: 2, affordable: true, can: true });
    const freeBefore = p.freeSP();
    engine.advanceSkill(tiered);
    assert.equal(p.rankOf(tiered), 2);
    assert.equal(p.freeSP(), freeBefore - 2, 'the step costs the rank it reaches');
    while (engine.advanceSkill(tiered));
    assert.equal(p.rankOf(tiered), g.SKILL_MAX_RANK);
    assert.equal(engine.advanceInfo(tiered).kind, 'max');
    assert.equal(engine.advanceInfo(tiered).can, false);

    engine.advanceSkill(flat);
    assert.equal(engine.advanceInfo(flat).kind, 'untiered');
    assert.equal(engine.advanceSkill(flat), false, 'nothing to level');

    p.activeSkills.delete(flat); delete p.skillRanks[flat];
    p.sp = p.appliedSP();
    assert.equal(engine.advanceInfo(flat).affordable, false);
    assert.equal(engine.advanceSkill(flat), false, 'no free SP');

    const top = p.rankOf(tiered);
    assert.equal(engine.reduceSkill(tiered), true);
    assert.equal(p.rankOf(tiered), top - 1);
    while (p.rankOf(tiered) > 1) engine.reduceSkill(tiered);
    p.skills[0] = tiered;
    engine.reduceSkill(tiered);
    assert.equal(p.activeSkills.has(tiered), false, 'rank 1 steps back to latent');
    assert.equal(p.skills.includes(tiered), false, 'and leaves the hotbar');
    assert.equal(engine.reduceSkill(tiered), false, 'a latent skill has nothing to reduce');
    p.mp = 3;
    engine.finishTraining();
    assert.equal(p.mp, 0);
}

// Skill Seek: up to three learnable skills are offered; none left means a Skill Point instead; picking learns it.
seen.skillChoices.length = 0;
const spBefore = state.player.sp;
engine.skillSeekInsight();
const offer = seen.skillChoices.at(-1);
assert.ok(offer.length >= 1 && offer.length <= 3, 'a few skills on offer');
assert.equal(new Set(offer.map(s => s.id)).size, offer.length);
assert.ok(offer.every(s => !state.player.learnedSkills.has(s.id)));
assert.equal(state.player.sp, spBefore, 'no consolation while skills remain');
engine.chooseSeekSkill(offer[0].id);
assert.equal(state.player.learnedSkills.has(offer[0].id), true);
const realPool = state.skillLibrary.poolSkills;
state.skillLibrary.poolSkills = () => [];
seen.skillChoices.length = 0;
engine.skillSeekInsight();
state.skillLibrary.poolSkills = realPool;
assert.equal(seen.skillChoices.length, 0, 'nothing to offer');
assert.equal(state.player.sp, spBefore + 1, 'the insight condenses into a Skill Point');

// A settlement's thanks: offered for a threat cleared within reach, paid on accept; nothing far away.
const town = state.world.pois.find(p => p.type === g.POI.VILLAGE || p.type === g.POI.HAVEN);
seen.rewards.length = 0;
assert.equal(engine.offerSettlementReward([{ q: town.q + 40, r: town.r + 40 }]), false, 'a threat far from any settlement earns nothing');
assert.equal(engine.offerSettlementReward([{ q: town.q, r: town.r }]), true);
const offered = seen.rewards.at(-1);
assert.ok(offered.gold >= 1 && offered.gold <= 20);
const goldWas = state.player.gold, restored = state.victory.settlementsRestored, collected = state.victory.goldCollected;
engine.acceptSettlementReward(offered.poi, offered.gold);
assert.equal(state.player.gold, goldWas + offered.gold);
assert.equal(state.victory.settlementsRestored, restored + 1);
assert.equal(state.victory.goldCollected, collected + offered.gold);

// A scroll: its skill is learned (attuned when an SP slot is free) and the scroll is gone; a bad scroll throws.
const unknown = Object.keys(g.SKILLS).filter(id => !state.player.learnedSkills.has(id));
const scroll = state.world.addPoi(state.world.getHex(town.q + 1, town.r), g.POI.SCROLL, { skill: unknown[0] });
assert.equal(engine.pickUpScroll(scroll), unknown[0]);
assert.equal(state.player.learnedSkills.has(unknown[0]), true);
assert.equal(state.world.pois.includes(scroll), false);
const blank = state.world.addPoi(state.world.getHex(town.q + 2, town.r), g.POI.SCROLL, { skill: null });
assert.throws(() => engine.pickUpScroll(blank), /carries no skill/);
const dup = state.world.addPoi(state.world.getHex(town.q + 3, town.r), g.POI.SCROLL, { skill: unknown[0] });
assert.throws(() => engine.pickUpScroll(dup), /teaches known skill/);

// Stat points: one spent at a time, none when there are none, HP and aether kept within the new maximums.
state.player.statPoints = 2;
const might = state.player.stats.might, hudBefore = seen.hudRefreshes;
assert.equal(engine.spendStatPoint('might'), true);
assert.equal(state.player.stats.might, might + 1);
assert.equal(state.player.statPoints, 1);
assert.ok(seen.hudRefreshes > hudBefore);
assert.equal(engine.spendStatPoint('vigor'), true);
assert.equal(engine.spendStatPoint('vigor'), false, 'no points left');
assert.equal(state.player.stats.might, might + 1);
assert.throws(() => engine.spendStatPoint('luck'), /no stat luck/);
state.player.hp = state.player.maxHP();
state.player.statPoints = 1;
engine.spendStatPoint('warding');
assert.ok(state.player.hp <= state.player.maxHP());

// Huts: a gift (when the roll hits), else the hut's lesson, else nothing; one roll per turn.
const hut = state.world.pois.find(p => p.type === g.POI.HUT);
const unlearned = Object.keys(g.SKILLS).filter(id => !state.player.learnedSkills.has(id));
hut.skill = unlearned[0];
hut.rolledTurn = undefined;
const invBefore = state.player.inventory.length;
g.Rando.bool = () => true;
const gift = engine.visitHut(hut);
assert.equal(gift.kind, 'gift');
assert.equal(state.player.inventory.length, invBefore + 1);
assert.equal(state.player.inventory.at(-1), gift.item.id);
hut.rolledTurn = undefined;
g.Rando.bool = () => false;
const lesson = engine.visitHut(hut);
assert.deepEqual({ ...lesson }, { kind: 'lesson', skillId: unlearned[0] });
// Same turn: no second try at the gift, even where the roll would hit.
g.Rando.bool = () => true;
assert.equal(engine.visitHut(hut).kind, 'lesson');
g.Rando.bool = realBool;

// Learning the lesson: known, latent (not trained), the MP spent; teaching it twice does nothing more.
state.player.mp = 3;
engine.learnHutLesson(unlearned[0]);
assert.equal(state.player.learnedSkills.has(unlearned[0]), true);
assert.equal(state.player.mp, 0);
assert.equal(engine.learnSkill(unlearned[0]), false, 'a known skill is not learned again');
assert.ok(seen.skillRefreshes >= 1);

// With nothing left to teach and no reroll, the visit comes to nothing.
hut.rolledTurn = undefined;
g.Rando.bool = () => false;
assert.equal(engine.visitHut(hut).kind, 'nothing');
g.Rando.bool = realBool;

// Hut Rest: a quarter of max HP (at least 1) and half of max aether (rounded up); the MP spent.
state.player.hp = 1; state.player.aether = 0; state.player.mp = 3;
engine.restAtHut();
assert.equal(state.player.hp, 1 + Math.max(1, Math.floor(state.player.maxHP() * 0.25)));
assert.equal(state.player.aether, Math.ceil(state.player.maxAether() * 0.5));
assert.equal(state.player.mp, 0);

// Ruins: guardians out first, the loot once they are cleared, and a quiet ruin that may stir again.
const ruin = state.world.pois.find(p => p.type === g.POI.RUIN);
const clearAround = () => { for (const e of state.em.enemies.slice()) if (g.hexDistance(e.q, e.r, ruin.q, ruin.r) <= 2) state.em.remove(e); };
clearAround();
ruin.ruinState = 'new';
const logsBefore = seen.log.length;
assert.deepEqual({ ...engine.visitRuin(ruin) }, { kind: 'new' });
state.player.level = 3;
state.player.mp = 3;
engine.searchNewRuin(ruin);
const guards = state.em.enemies.filter(e => g.hexDistance(e.q, e.r, ruin.q, ruin.r) <= 2);
assert.ok(guards.length > 0, 'searching a new ruin stirs its guardians');
assert.equal(ruin.ruinState, 'spawned');
assert.equal(state.player.mp, 3, 'a search that stirs guardians keeps the MP');
assert.deepEqual({ ...engine.visitRuin(ruin) }, { kind: 'guarded' }, 'guardians still about');
assert.ok(seen.log.length > logsBefore);
clearAround();
const ruinsDone = state.victory.ruinsExplored;
const claimed = engine.visitRuin(ruin);
assert.equal(claimed.kind, 'loot');
assert.ok(claimed.loot.goldFound >= 5 && claimed.loot.goldFound <= 20);
assert.ok(claimed.loot.items.some(i => i.magical));
assert.equal(ruin.ruinState, 'explored');
assert.equal(state.victory.ruinsExplored, ruinsDone + 1);
engine.finishRuinLoot();
assert.equal(state.player.mp, 0);

// An explored ruin is quiet: a search finds nothing (and spends the turn), or stirs it again.
assert.deepEqual({ ...engine.visitRuin(ruin) }, { kind: 'quiet' });
state.player.mp = 3;
g.Rando.bool = () => false;
engine.searchQuietRuin(ruin);
assert.equal(state.player.mp, 0);
assert.equal(ruin.ruinState, 'explored');
state.player.mp = 3;
g.Rando.bool = () => true;
engine.searchQuietRuin(ruin);
g.Rando.bool = realBool;
assert.equal(ruin.ruinState, 'spawned', 'a lucky search stirs the ruin again');
assert.equal(state.player.mp, 3);
clearAround();

// Ending the turn: the loop's wait is released once, and not once the game is over.
    let released = 0;
    const waiting = engine.waitForEndTurn().then(() => { released++; });
    engine.endTurn();
    engine.endTurn();          // nothing waits any more
    await waiting;
    assert.equal(released, 1);
    assert.equal(seen.turnEnds, 2, 'the view hears each end of turn');
    state.gameOver = true;
    engine.endTurn();
    assert.equal(seen.turnEnds, 2, 'no end of turn in a finished game');
    state.gameOver = false;

    console.log('game_engine ok: damage, kills, XP and levels, death, stun, the item rules, vision, reach, hex entry, breaches, the turn, ending it, garrisons, havens, villages, huts and ruins, with no display');
})();
