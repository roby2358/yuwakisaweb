// Rewrites the effect tables of docs/MAGIC_ITEMS.md from the pools in magic_items.js (node tools/magic_items_doc.js).
const fs = require('fs');
const path = require('path');
const { load } = require('../test/load.js');
const m = load(['rando.js','colortheory.js','config.js','skills.js','magic_items.js','text.js'],
  ['MELEE_EFFECTS','RANGED_EFFECTS','ARMOR_EFFECTS','PASSIVE_EFFECTS','EFFECT_NAMING','itemSpecialText']);
const table = (pool) => {
  const rows = pool.map(e => {
    const n = m.EFFECT_NAMING[e.special];
    return '| `' + e.special + '` | ' + m.itemSpecialText(e) + ' | ' + e.value + ' | ' + n.v.join(', ') + ' | ' + n.a.join(', ') + ' |';
  });
  return ['| Effect | Item text | Value | Verbings | Archetypes |', '|---|---|---|---|---|', ...rows].join('\n');
};
const p = path.join(__dirname, '..', 'docs', 'MAGIC_ITEMS.md');
const doc = fs.readFileSync(p, 'utf8');
const start = doc.indexOf('## Melee Weapon Effects');
if (start < 0) throw new Error('no "## Melee Weapon Effects" heading in ' + p);
const head = doc.slice(0, start);
const out = head +
'## Melee Weapon Effects\n\nOffensive effects that trigger when attacking in melee. Each row is one entry of `MELEE_EFFECTS` in magic_items.js; Item text is the stat line the item shows and Value is the entry\'s `value`.\n\n' + table(m.MELEE_EFFECTS) +
'\n\n## Ranged Weapon Effects\n\nEach row is one entry of `RANGED_EFFECTS`.\n\n' + table(m.RANGED_EFFECTS) +
'\n\n## Armor Effects\n\nDefensive effects with a combat component -- reactive damage, evasion, or combat-conditional bonuses. Each row is one entry of `ARMOR_EFFECTS`. Artifacts roll `dodge_bonus` too, at the same three sizes, alongside the passive effects below.\n\n' + table(m.ARMOR_EFFECTS) +
'\n\n## Passive Effects\n\nUtility and stat effects that are always active or non-combat. Each row is one entry of `PASSIVE_EFFECTS`; artifacts roll from these plus `dodge_bonus` (`ARTIFACT_EFFECTS`).\n\n' + table(m.PASSIVE_EFFECTS) + '\n';
fs.writeFileSync(p, out);
