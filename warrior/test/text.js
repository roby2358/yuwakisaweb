// Checks text.js: every entry has a known kind and a non-empty array of string
// variants, every variant of an entry uses the same placeholders, the keys are
// unique, and say() fails fast on a missing key, an unfilled placeholder or an
// unused var, that sayVariant() returns the variant asked for, that each quest
// brief has 20 distinct variants, and that every item special's line fills from the item. Also
// checks that every say('key') named in index.js / actions.js / enemy_ai.js
// exists, that every key-shaped literal there and in quests.js is a TEXT key,
// and that every TEXT key is reachable. Run: node test/text.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load } = require('./load.js');
const { TEXT, TEXT_RENDER, say, sayVariant, sayCount, textVarsFrom, itemSpecialText, ALL_EQUIPMENT, MagicItems,
    SKILLS, SETTLEMENTS, NON_MAGICAL_ITEMS, MELEE_EFFECTS, RANGED_EFFECTS, ARMOR_EFFECTS, PASSIVE_EFFECTS, ARTIFACT_EFFECTS } = load(
    ['rando.js', 'colortheory.js', 'config.js', 'skills.js', 'magic_items.js', 'text.js'],
    ['TEXT', 'TEXT_RENDER', 'say', 'sayVariant', 'sayCount', 'textVarsFrom', 'itemSpecialText', 'ALL_EQUIPMENT', 'MagicItems',
        'SKILLS', 'SETTLEMENTS', 'NON_MAGICAL_ITEMS', 'MELEE_EFFECTS', 'RANGED_EFFECTS', 'ARMOR_EFFECTS', 'PASSIVE_EFFECTS', 'ARTIFACT_EFFECTS']);

const ROOT = path.join(__dirname, '..');
const placeholders = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');

for (const [key, entry] of Object.entries(TEXT)) {
    assert.ok(entry.kind in TEXT_RENDER, key + ': unknown kind ' + entry.kind);
    assert.ok(Array.isArray(entry.variants) && entry.variants.length > 0, key + ': no variants');
    entry.variants.forEach(v => assert.equal(typeof v, 'string', key + ': variant is not a string'));
    const want = placeholders(entry.variants[0]);
    entry.variants.forEach(v => assert.equal(placeholders(v), want, key + ': variants disagree on placeholders'));
}

// An object literal keeps the last of two equal keys without complaint.
const src = fs.readFileSync(path.join(ROOT, 'text.js'), 'utf8');
const seen = new Set();
for (const m of src.matchAll(/^ {8}(\w+): (?:label|log|narration|stage|speech)\(/gm)) {
    assert.ok(!seen.has(m[1]), 'duplicate text key ' + m[1]);
    seen.add(m[1]);
}
assert.equal(seen.size, Object.keys(TEXT).length, 'text.js entries not all in the one-per-line form');

// Fail fast.
assert.throws(() => say('no_such_key', {}), /no entry/);
assert.throws(() => say('log_xp', {}), /needs \{n\}/);
assert.throws(() => say('log_xp', { n: undefined }), /needs \{n\}/);
assert.throws(() => say('log_xp', { n: 1, extra: 2 }), /has no \{extra\}/);
assert.equal(say('log_xp', { n: 5 }), '+5 XP');

// sayVariant takes the caller's pick of variant, wrapped to the entry's count,
// and fails fast as say() does.
const FLAVOR_VARIANTS = 20;
const briefKeys = Object.keys(TEXT).filter(k => k.startsWith('quest_brief_'));
assert.equal(briefKeys.length, 8, 'a brief for each of the eight quests');
for (const key of briefKeys) {
    const variants = TEXT[key].variants;
    assert.equal(variants.length, FLAVOR_VARIANTS, key + ': ' + variants.length + ' variants');
    assert.equal(new Set(variants).size, FLAVOR_VARIANTS, key + ': a variant is repeated');
    variants.forEach((v, i) => {
        assert.equal(sayVariant(key, i, { anchor: 'this haven' }), TEXT_RENDER.narration(v).replace('{anchor}', 'this haven'));
        assert.equal(sayVariant(key, i + FLAVOR_VARIANTS, { anchor: 'X' }), sayVariant(key, i, { anchor: 'X' }), key + ': the index does not wrap');
        // The anchor arrives lower-case ("this haven"), so it never opens a sentence.
        assert.ok(!/(^|[.:?!] )\{anchor\}/.test(v), key + ': {anchor} opens a sentence: ' + v);
    });
}
// The lapse dialog's prose is flavor too: 20 distinct variants, no placeholders.
assert.equal(TEXT.quest_lapse_prose.variants.length, FLAVOR_VARIANTS, 'quest_lapse_prose: ' + TEXT.quest_lapse_prose.variants.length + ' variants');
assert.equal(new Set(TEXT.quest_lapse_prose.variants).size, FLAVOR_VARIANTS, 'quest_lapse_prose: a variant is repeated');
assert.ok(say('quest_lapse_body', { quest: 'Cull · level 2', renown: 4 }).includes('Time ran out on Cull · level 2. It cost 4 renown.'));
assert.equal(say('quest_reward_gains', { gold: 10, renown: 1, sp: 2 }), '+10g, +1 renown, +2 SP');
assert.equal(say('quest_reward_renown', { points: 7, level: 2 }), 'Renown 7, level 2');
assert.equal(say('quest_reward_item', { item: 'Ember Ring' }), 'Magic item: Ember Ring');
assert.equal(say('quest_reward_level_rise', { level: 3 }), 'Your renown rose to level 3.');
assert.throws(() => sayVariant('no_such_key', 0, {}), /no entry/);
assert.throws(() => sayVariant('quest_brief_cleanse', 0, {}), /needs \{anchor\}/);
assert.throws(() => sayVariant('quest_brief_cleanse', 0, { anchor: 'X', extra: 1 }), /has no \{extra\}/);
assert.throws(() => sayVariant('quest_brief_cleanse', -1, { anchor: 'X' }), /variant index/);
assert.throws(() => sayVariant('quest_brief_cleanse', 1.5, { anchor: 'X' }), /variant index/);
assert.throws(() => sayVariant('quest_brief_cleanse', undefined, { anchor: 'X' }), /variant index/);

// The offer card's lines: an anchor reads "this haven" or "the village to the
// north-east", and the reward line ends on the magic item when there is one.
assert.equal(say('quest_anchor_here', { base: say('word_haven', {}) }), 'this haven');
assert.equal(say('quest_anchor_away', { base: say('word_village', {}), direction: say('dir_ne', {}) }), 'the village to the north-east');
assert.equal(say('quest_card_here', { base: say('word_haven', {}) }), 'At this haven');
assert.ok(say('quest_card_rewards_item', { gold: 1, renown: 2, sp: 3 }).endsWith('and a magic item'));
assert.equal(say('why_quest_locked', { level: 4 }), 'Needs renown level 4.');
// The journal's lines: the next-level line takes what Quests.renownNextLevel() returns.
assert.equal(say('journal_source', { source: 'the haven to the north' }), 'From the haven to the north');
assert.equal(say('journal_turns_left', { turns: 12 }), 'Turns left: 12');
assert.equal(say('journal_next_level', { level: 0, points: 1 }), '1 more to level 0');
assert.equal(say('quest_goal_relieve', { base: 'this village', n: 3 }), 'Clear the enemies around this village: 3 left');
assert.equal(say('quest_abandon_confirm', { quest: 'Cull', renown: 4 }), 'Abandon Cull? It costs 4 renown.');
// A Fetch: the goal line counts the pickups left, then reads "return to" the giver; a pickup taken has a log line.
assert.equal(say('quest_fetch', {}), 'Fetch');
assert.equal(say('quest_goal_fetch', { base: 'the village to the south', n: 1 }), 'Take what waits at the marked place: 1 left, then return to the village to the south');
assert.equal(say('quest_goal_fetch_return', { base: 'this haven' }), 'Return to this haven');
assert.equal(say('log_quest_fetch_taken', {}), 'You take what you were sent for. Now to carry it back.');
// A Gather: its own goal lines and taken line, and the count that opens its card's distance line.
assert.equal(say('quest_gather', {}), 'Gather');
assert.equal(say('quest_goal_gather', { base: 'this village', n: 3 }), 'Gather from the marked places: 3 left, then return to this village');
assert.equal(say('quest_goal_gather_return', { base: 'this haven' }), 'Carry what you gathered back to this haven');
assert.equal(say('log_quest_gather_taken', {}), 'You gather what waits at the mark.');
assert.equal(say('quest_card_gather_count', { n: 7 }), '7 marked places, the farthest');
// A Rescue: "clear the way" with the enemies in the way, then "lead them home to"; its taken and blocked log lines; the journal's line on the party's hex.
assert.equal(say('quest_rescue', {}), 'Rescue');
assert.equal(say('quest_goal_rescue', { base: 'this village', n: 2 }), 'Clear the way to the stranded party (enemies near: 2), then lead them home to this village');
assert.equal(say('quest_goal_rescue_return', { base: 'this haven' }), 'Lead them home to this haven');
assert.equal(say('log_quest_rescue_taken', {}), 'The way is clear. The stranded party falls in behind you.');
assert.equal(say('log_quest_rescue_blocked', {}), 'The stranded party will not move while enemies are near. Clear the way first.');
assert.equal(say('quest_card_at_mark', {}), 'You stand at the marked place');
// A Gather brief names no number: the count is the card's to give.
TEXT.quest_brief_gather.variants.forEach(v => assert.ok(!/\d|\b(two|three|four|five|six|seven)\b/i.test(v), 'quest_brief_gather names a number: ' + v));

assert.throws(() => textVarsFrom('no_such_key', {}), /no entry/);
assert.equal(JSON.stringify(textVarsFrom('spec_chain', { chainCount: 3, damage: 9 })), '{"chainCount":3}');

// sayCount picks none / one / many and hands {n} only to a line that shows it.
const counts = { none: 'log_prospect_none', one: 'log_prospect_one', many: 'log_prospect_many' };
assert.equal(sayCount(0, counts, {}), say('log_prospect_none', {}));
assert.equal(sayCount(1, counts, {}), say('log_prospect_one', {}));
assert.equal(sayCount(3, counts, {}), say('log_prospect_many', { n: 3 }));
assert.equal(sayCount(2, { one: 'word_hex', many: 'word_hexes' }, {}), say('word_hexes', {}));
assert.throws(() => sayCount(0, { one: 'word_hex', many: 'word_hexes' }, {}), /no key for n=0/);
assert.throws(() => sayCount(2, counts, { extra: 1 }), /has no \{extra\}/);

// Every item special's stat line fills from the item's own fields (say throws
// otherwise), across the fixed gear and a spread of rolled magic items.
for (let i = 0; i < 300; i++) MagicItems.roll();
for (const item of Object.values(ALL_EQUIPMENT)) {
    if (item.special) itemSpecialText(item);
}

// Rendering by kind, checked on every variant (flavor entries have many).
TEXT.sage_teach.variants.forEach(v =>
    assert.match(TEXT_RENDER.speech(v), /^<p>"[^"<]*<b>\{skill\}<\/b>[^"<]*"<\/p>$/, 'sage_teach: ' + v));
TEXT.sage_peers.variants.forEach(v =>
    assert.match(TEXT_RENDER.stage(v), /^<p><i>[^<]+<\/i><\/p>$/, 'sage_peers: ' + v));
assert.match(say('sage_teach', { skill: 'Sprint' }), /<b>Sprint<\/b>/);

// Speech is wrapped in quotes, so a variant must not carry its own.
for (const [key, entry] of Object.entries(TEXT)) {
    if (entry.kind !== 'speech') continue;
    entry.variants.forEach(v => assert.ok(!v.includes('"'), key + ': speech variant has its own quotes: ' + v));
}
assert.equal((say('maw_hungers', {}).match(/<p>/g) || []).length, 2);

// Every literal key the game passes to say() exists.
for (const file of ['index.js', 'actions.js', 'enemy_ai.js', 'quest_views.js', 'hud.js', 'panels.js', 'game_view.js', 'game_engine.js', 'dialog.js']) {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of code.matchAll(/say\(([^()]*?),/g)) {
        for (const k of m[1].matchAll(/(?<!=== ?)'(\w+)'(?! *\+)/g)) assert.ok(k[1] in TEXT, file + ': say() names missing key ' + k[1]);
    }
}

// Every key-shaped literal in the game code is a TEXT key. Key-shaped: a quoted
// word whose prefix (text before the first _) some TEXT key also has. This
// catches keys held in tables (SMITHS, MELEE_AFFIX_LABEL, SETTLEMENTS, ...), not
// just the ones passed straight to say(). Item specials, item ids and skill ids
// share some prefixes but are not text; a literal ending in _ is the stem of a
// dynamic key and must be listed in DYNAMIC_STEMS.
const GAME_FILES = ['index.js', 'actions.js', 'enemy_ai.js', 'quests.js', 'quest_views.js', 'hud.js', 'panels.js', 'game_view.js', 'game_engine.js', 'dialog.js'];   // quests.js: the keys QUEST_DEFS holds
const DYNAMIC_STEMS = new Set(['stat_']);   // say('stat_' + s) over the four stats (index.js)
const itemSpecials = new Set([...NON_MAGICAL_ITEMS, ...MELEE_EFFECTS, ...RANGED_EFFECTS, ...ARMOR_EFFECTS, ...PASSIVE_EFFECTS, ...ARTIFACT_EFFECTS]
    .map(i => i.special).filter(Boolean));
const keyPrefix = k => k.split('_')[0];
const textPrefixes = new Set(Object.keys(TEXT).filter(k => k.includes('_')).map(keyPrefix));
const literals = new Set();
for (const file of GAME_FILES) {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const m of code.matchAll(/'(\w+)'/g)) literals.add(m[1]);
}
// config.js holds the SETTLEMENTS table's keys (it also holds ids that only look like keys, so it is not scanned whole).
for (const entry of Object.values(SETTLEMENTS)) for (const [field, value] of Object.entries(entry)) if (field.endsWith('Key')) literals.add(value);
for (const lit of literals) {
    if (!lit.includes('_') || !textPrefixes.has(keyPrefix(lit))) continue;
    if (itemSpecials.has(lit) || lit in ALL_EQUIPMENT || lit in SKILLS) continue;
    if (lit.endsWith('_')) { assert.ok(DYNAMIC_STEMS.has(lit), 'unlisted dynamic key stem ' + lit); continue; }
    assert.ok(lit in TEXT, 'key-shaped literal is not a text key: ' + lit);
}

// And the reverse: every TEXT key is reachable. Either it is a literal in the
// game code, or the line of an item special some loaded item has (fixed gear
// and the rolled-magic effect tables), or one of the documented dynamic keys.
const DYNAMIC_KEYS = {
    stat_might: "say('stat_' + s) over the four stats (index.js)",
    stat_reflex: "say('stat_' + s) over the four stats (index.js)",
    stat_warding: "say('stat_' + s) over the four stats (index.js)",
    stat_vigor: "say('stat_' + s) over the four stats (index.js)",
    spec_charge_mult: 'itemSpecialText (text.js) for a charge item with chargeMultiplier',
};
assert.ok(MELEE_EFFECTS.some(e => e.special === 'charge' && e.chargeMultiplier), 'spec_charge_mult: no charge effect has chargeMultiplier');
for (const key of Object.keys(TEXT)) {
    if (literals.has(key) || key in DYNAMIC_KEYS) continue;
    if (key.startsWith('spec_') && itemSpecials.has(key.slice('spec_'.length))) continue;
    assert.fail('unreachable text key ' + key);
}

console.log('text ok: ' + Object.keys(TEXT).length + ' entries');
