'use strict';
// magic_items.js — the random magic item generator: name pools, effect pools,
// and the MagicItems class that rolls them. Loaded after config.js (it reads ALL_EQUIPMENT and EQUIP_SLOT).

const MAGIC_DAMAGE = [2, 6];
const MAGIC_RANGE = [3, 5];
const MAGIC_DEFENSE = [2, 6];
const MELEE_STRONG_BONUS = 3;   // a melee weapon rolled strong (d6 4-5) hits this much harder, still for 1 MP

// ---- Random Magical Item Generation ----

const MODES = [
    'Aether', 'Arc', 'Astral', 'Blast', 'Blink', 'Blood', 'Chaos', 'Dusk',
    'Ember', 'Flux', 'Gale', 'Hawk', 'Ley', 'Nova', 'Null', 'Phase', 'Pulse',
    'Rift', 'Rune', 'Smoke', 'Soul', 'Star', 'Stasis', 'Storm', 'Thorn',
    'Umbra', 'Void', 'Wrath', 'Wyrm'
];
const VERBING_GENERAL = [
    'Blazing', 'Burning', 'Flickering', 'Searing', 'Shrieking', 'Withering'
];
const VERBERS = [
    'breaker', 'caster', 'fang', 'piercer', 'reaver', 'runner', 'seeker',
    'splitter', 'strike', 'render', 'singer', 'ward', 'weave', 'wrath', 'bane'
];
const VERBS = [
    'blessed', 'bound', 'forged', 'kissed', 'sworn', 'tempered',
    'touched', 'ward', 'wrought', 'woven', 'scarred', 'claimed'
];
const ARCHETYPES_GENERAL = [
    'Navigator', 'Operator', 'Pilot', 'Replicant', 'Starpilot',
    'Technomancer', 'Wanderer', 'Witch', 'Wraith', 'Xenarch'
];
// Noun tables run from 2 to 6 damage (weapons) or defense (armor), one row each:
// a 6-damage blade is a Powersword, 5-defense armor is Plate. The top row absorbs
// anything above 6 — heavy weapons double their damage past the end of the table.
const COMMON_MELEE = [
    ['Blade', 'Edge', 'Sword'],
    ['Axe', 'Mace', 'Ripper', 'Lance', 'Glaive', 'Spear'],
    ['Slipblade', 'Warhammer', 'Blade Spear', 'Ionmace', 'Shockglaive'],
    ['Great Sword', 'Great Axe', 'Ionblade', 'High Lance', 'Blazespear', 'Sunspear'],
    ['Powersword', 'Riftspear', 'Star Pike', 'Worldcleaver', 'Godlance', 'Astralglaive']
];
const OTHER_MELEE = [
    ['Cleaver', 'Spike', 'Fist'],
    ['Pick', 'Shard', 'Thorn'],
    ['Vane', 'Flail', 'Maul'],
    ['Scythe', 'Wrack', 'Rend'],
    ['Scythe', 'Wrack', 'Rend']
];
// Common nouns are listed three times so they roll roughly three times as often as the rest.
const MELEE_ITEMS = COMMON_MELEE.map((c, i) => [...c, ...c, ...c, ...OTHER_MELEE[i]]);

const COMMON_RANGED = [
    ['Short Bow', 'Pistol', 'Needler', 'Darter'],
    ['Crossbow', 'Bolt', 'Carbine', 'Wand', 'Hexpistol', 'Runecaster', 'Scattergun'],
    ['Longbow', 'Cannon', 'Rifle', 'Launcher', 'Repeater', 'Boltcaster', 'Flechette Bow'],
    ['Great Bow', 'Handcannon', 'Coilgun', 'Hexthrower', 'Stormcannon', 'Manalauncher', 'Ley Cannon'],
    ['Great Bow', 'Great Gun', 'Boomstick', 'Dragonmaw', 'Voidbow', 'Worldpiercer'],
];
const OTHER_RANGED = [
    ['Sling', 'Caster'],
    ['Javelin'],
    ['Arbalest', 'Rod'],
    ['Emitter', 'Accelerator'],
    ['Emitter', 'Accelerator']
];
const RANGED_ITEMS = COMMON_RANGED.map((c, i) => [...c, ...c, ...c, ...OTHER_RANGED[i]]);
const ARMOR_ITEMS = [
    ['Cloak', 'Hide', 'Tunic', 'Weave', 'Hauberk', 'Wrap', 'Jerkin'],
    ['Shield', 'Cuirass', 'Mail', 'Robe', 'Sheath'],
    ['Aegis', 'Baldric', 'Vest', 'Harness', 'Lattice', 'Scale', 'Ward'],
    ['Plate', 'Carapace', 'Mantle', 'Frame', 'Husk', 'Membrane'],
    ['Rig', 'Exo', 'Battle Armor', 'Null Suit', 'Phase Mail']
];
const ARTIFACT_ITEMS = [
    'Hide', 'Robe', 'Tunic', 'Vest', 'Weave', 'Mantle', 'Hauberk', 'Wrap',
    'Cowl', 'Baldric',
    'Amulet', 'Anchor', 'Boots', 'Bracers', 'Circlet', 'Compass', 'Crown',
    'Crystal', 'Gloves', 'Hood', 'Jewel', 'Lens', 'Ring', 'Shroud', 'Sigil',
    'Signet', 'Stone', 'Talisman', 'Torc', 'Veil', 'Ward', 'Wraps', 'Lantern',
    'Transponder', 'Injector', 'Capacitor'
];

// Effect-specific naming: first verb is unique to each effect (a thematic signature),
// remaining two are drawn from the shared pool. Vivid adjectives and -ing forms both fine.
const EFFECT_NAMING = {
    armor_pierce:      { v: ['Cleaving', 'Rending', 'Piercing'],     a: ['Slayer', 'Warden', 'Operator'] },
    aether_siphon:     { v: ['Draining', 'Weeping', 'Withering'],    a: ['Witch', 'Technomancer', 'Seer'] },
    burn:              { v: ['Igniting', 'Searing', 'Burning'],      a: ['Zealot', 'Witch', 'Xenarch'] },
    chain:             { v: ['Arcing', 'Shrieking', 'Flickering'],   a: ['Technomancer', 'Operator', 'Starpilot'] },
    chaos_bonus:       { v: ['Maddening', 'Warding', 'Sundering'],   a: ['Sentinel', 'Warden', 'Zealot'] },
    counter_mastery:   { v: ['Vigilant', 'Warding', 'Piercing'],     a: ['Warden', 'Sentinel', 'Slayer'] },
    counter_deflect:   { v: ['Parrying', 'Deflecting', 'Warding'],   a: ['Sentinel', 'Warden', 'Slayer'] },
    defense_shred:     { v: ['Shredding', 'Sundering', 'Rending'],   a: ['Surgeon', 'Operator', 'Slayer'] },
    double_strike:     { v: ['Twinning', 'Flickering', 'Blazing'],   a: ['Replicant', 'Slayer', 'Pilot'] },
    triple_strike:     { v: ['Trebling', 'Flickering', 'Shrieking'], a: ['Replicant', 'Slayer', 'Zealot'] },
    ignore_defense:    { v: ['Phasing', 'Piercing', 'Sundering'],    a: ['Xenarch', 'Surgeon', 'Technomancer'] },
    knockback:         { v: ['Hurling', 'Sundering', 'Shrieking'],   a: ['Warden', 'Sentinel', 'Slayer'] },
    lifesteal:         { v: ['Transfusioning', 'Thirsting', 'Weeping'], a: ['Wraith', 'Witch', 'Surgeon'] },
    charge:            { v: ['Slashing', 'Sundering', 'Shrieking'],  a: ['Slayer', 'Pilot', 'Wayfarer'] },
    channel:           { v: ['Kicking', 'Shrieking', 'Searing'],     a: ['Zealot', 'Slayer', 'Xenarch'] },
    reverberate:       { v: ['Echoing', 'Shrieking', 'Sundering'],   a: ['Technomancer', 'Xenarch', 'Operator'] },
    riposte:           { v: ['Riposting', 'Warding', 'Piercing'],    a: ['Warden', 'Sentinel', 'Slayer'] },
    double_shot:       { v: ['Volleying', 'Flickering', 'Blazing'],  a: ['Replicant', 'Ranger', 'Starpilot'] },
    triple_shot:       { v: ['Storming', 'Shrieking', 'Blazing'],    a: ['Replicant', 'Starpilot', 'Zealot'] },
    free_ranged:       { v: ['Loosing', 'Flickering', 'Warding'],    a: ['Navigator', 'Seer', 'Wanderer'] },
    free_action:       { v: ['Quickening', 'Flickering', 'Soaring'], a: ['Wanderer', 'Wayfarer', 'Pilot'] },
    piercing:          { v: ['Piercing', 'Rending', 'Sundering'],    a: ['Ranger', 'Scout', 'Slayer'] },
    sniper:            { v: ['Sniping', 'Warding', 'Searing'],       a: ['Ranger', 'Scout', 'Starpilot'] },
    splash:            { v: ['Bursting', 'Blazing', 'Shrieking'],    a: ['Operator', 'Technomancer', 'Xenarch'] },
    stun:              { v: ['Concussing', 'Stunning', 'Crushing'],  a: ['Sentinel', 'Slayer', 'Warden'] },
    sweep:             { v: ['Sweeping', 'Crashing', 'Reaping'],     a: ['Slayer', 'Warden', 'Sentinel'] },
    burning_aura:      { v: ['Smouldering', 'Blazing', 'Burning'],   a: ['Zealot', 'Witch', 'Xenarch'] },
    dodge_bonus:       { v: ['Slipping', 'Flickering', 'Vanishing'], a: ['Scout', 'Wanderer', 'Wraith'] },
    heal_on_kill:      { v: ['Devouring', 'Thirsting', 'Rending'],   a: ['Slayer', 'Wraith', 'Surgeon'] },
    high_def_mp_penalty: { v: ['Lumbering', 'Warding', 'Sundering'], a: ['Sentinel', 'Warden', 'Xenarch'] },
    last_stand:        { v: ['Defiant', 'Warding', 'Shrieking'],     a: ['Sentinel', 'Zealot', 'Warden'] },
    momentum:          { v: ['Crushing', 'Streaming', 'Overbearing'], a: ['Wraith', 'Navigator', 'Wayfarer'] },
    ranged_defense:    { v: ['Deflecting', 'Warding', 'Flickering'], a: ['Sentinel', 'Warden', 'Technomancer'] },
    ranged_immune:     { v: ['Mirrored', 'Warding', 'Flickering'],   a: ['Sentinel', 'Warden', 'Technomancer'] },
    thorns:            { v: ['Bristling', 'Piercing', 'Rending'],    a: ['Sentinel', 'Warden', 'Xenarch'] },
    wall_of_steel:     { v: ['Stalwart', 'Warding', 'Sundering'],    a: ['Sentinel', 'Warden', 'Slayer'] },
    aether_bonus:      { v: ['Brimming', 'Flickering', 'Glowing'],   a: ['Seer', 'Technomancer', 'Witch'] },
    aether_discount:   { v: ['Sparing', 'Whispering', 'Flickering'], a: ['Seer', 'Witch', 'Navigator'] },
    aether_regen:      { v: ['Welling', 'Whispering', 'Flickering'], a: ['Seer', 'Witch', 'Navigator'] },
    aether_signet:     { v: ['Anointing', 'Blazing', 'Searing'],     a: ['Technomancer', 'Xenarch', 'Zealot'] },
    blink_ring:        { v: ['Blinking', 'Flickering', 'Shifting'],  a: ['Navigator', 'Pilot', 'Wraith'] },
    breach_jewel:      { v: ['Sealing', 'Blazing', 'Warding'],       a: ['Sentinel', 'Warden', 'Zealot'] },
    chaos_attune:      { v: ['Resonant', 'Withering', 'Warping'],    a: ['Witch', 'Xenarch', 'Wanderer'] },
    chaos_circlet:     { v: ['Twisting', 'Withering', 'Flickering'], a: ['Witch', 'Xenarch', 'Wanderer'] },
    chaos_defense:     { v: ['Sheltering', 'Warding', 'Withering'],  a: ['Sentinel', 'Warden', 'Zealot'] },
    disengage:         { v: ['Stepping', 'Flickering', 'Drifting'],  a: ['Scout', 'Wanderer', 'Ranger'] },
    heal:              { v: ['Mending', 'Soothing', 'Warding'],      a: ['Surgeon', 'Seer', 'Wanderer'] },
    hp_bonus:          { v: ['Hardy', 'Warding', 'Blazing'],         a: ['Warden', 'Sentinel', 'Zealot'] },
    mp_bonus:          { v: ['Striding', 'Flickering', 'Blazing'],   a: ['Wanderer', 'Wayfarer', 'Scout'] },
    opportunist:       { v: ['Stalking', 'Flickering', 'Thirsting'], a: ['Scout', 'Ranger', 'Operator'] },
    ranger_defense:    { v: ['Camouflaged', 'Warding', 'Flickering'], a: ['Ranger', 'Scout', 'Wanderer'] },
    reveal_maw:        { v: ['Scrying', 'Piercing', 'Flickering'],   a: ['Seer', 'Navigator', 'Scout'] },
    revive:            { v: ['Resurrecting', 'Renewing', 'Warding'], a: ['Surgeon', 'Seer', 'Wanderer'] },
    soul_harvest:      { v: ['Reaping', 'Thirsting', 'Withering'],   a: ['Wraith', 'Witch', 'Slayer'] },
    strider:           { v: ['Coursing', 'Flickering', 'Blazing'],   a: ['Wanderer', 'Wayfarer', 'Ranger'] },
    threat_shroud:     { v: ['Cloaking', 'Veiling', 'Flickering'],   a: ['Scout', 'Wraith', 'Wanderer'] },
    vigor_bonus:       { v: ['Thriving', 'Hardy', 'Warding'],        a: ['Warden', 'Sentinel', 'Surgeon'] },
    vision_bonus:      { v: ['Watching', 'Piercing', 'Flickering'],  a: ['Seer', 'Scout', 'Navigator'] },
    wraith_immune:     { v: ['Hallowed', 'Warding', 'Blazing'],      a: ['Sentinel', 'Warden', 'Technomancer'] },
};

// Effect pools — pure stat data, naming handled by EFFECT_NAMING
const MELEE_EFFECTS = [
    { special: 'armor_pierce', pierceAmount: 2, value: 2 },
    { special: 'armor_pierce', pierceAmount: 4, value: 3 },
    { special: 'aether_siphon', siphonAmount: 1, value: 2 },
    { special: 'aether_siphon', siphonAmount: 2, value: 3 },
    { special: 'burn', burnDamage: 2, value: 2 },
    { special: 'burn', burnDamage: 3, value: 3 },
    { special: 'burn', burnDamage: 5, value: 4 },
    { special: 'chain', chainCount: 2, value: 3 },
    { special: 'chain', chainCount: 3, value: 4 },
    { special: 'chain', chainCount: 5, value: 5 },
    { special: 'chaos_bonus', chaosBonus: 2, value: 1 },
    { special: 'chaos_bonus', chaosBonus: 4, value: 2 },
    { special: 'chaos_bonus', chaosBonus: 6, value: 3 },
    { special: 'counter_mastery', value: 3 },
    { special: 'defense_shred', shredAmount: 1, value: 2 },
    { special: 'defense_shred', shredAmount: 2, value: 3 },
    { special: 'double_strike', value: 4 },
    { special: 'triple_strike', value: 5 },
    { special: 'ignore_defense', value: 5 },
    { special: 'knockback', value: 2 },
    { special: 'lifesteal', lifestealAmount: 1, value: 2 },
    { special: 'lifesteal', lifestealAmount: 2, value: 3 },
    { special: 'lifesteal', lifestealAmount: 3, value: 4 },
    { special: 'charge', chargeBonus: 4, value: 2 },
    { special: 'charge', chargeBonus: 6, value: 3 },
    { special: 'charge', chargeBonus: 8, value: 4 },
    { special: 'charge', chargeMultiplier: 2, value: 5 },
    { special: 'channel', channelBonus: 3, channelDamage: 1, value: 1 },
    { special: 'channel', channelBonus: 5, channelDamage: 3, value: 2 },
    { special: 'channel', channelBonus: 8, channelDamage: 5, value: 3 },
    { special: 'reverberate', chainCount: 3, chainBonus: 2, value: 4 },
    { special: 'riposte', riposteDamage: 1, value: 2 },
    { special: 'riposte', riposteDamage: 2, value: 3 },
    { special: 'riposte', riposteDamage: 3, value: 4 },
    { special: 'sweep', sweepCount: 2, value: 2 },
    { special: 'sweep', sweepCount: 3, value: 3 },
    { special: 'sweep', sweepCount: 5, value: 4 },
    { special: 'stun', stunBonus: 20, value: 2 },
    { special: 'stun', stunBonus: 30, value: 3 },
    { special: 'stun', stunBonus: 40, value: 4 },
    { special: 'free_action', value: 4 },
];

const RANGED_EFFECTS = [
    { special: 'armor_pierce', pierceAmount: 2, value: 2 },
    { special: 'armor_pierce', pierceAmount: 4, value: 3 },
    { special: 'aether_siphon', siphonAmount: 1, value: 2 },
    { special: 'aether_siphon', siphonAmount: 2, value: 3 },
    { special: 'burn', burnDamage: 2, value: 2 },
    { special: 'burn', burnDamage: 3, value: 3 },
    { special: 'burn', burnDamage: 5, value: 4 },
    { special: 'chain', chainCount: 2, value: 3 },
    { special: 'chain', chainCount: 3, value: 4 },
    { special: 'chain', chainCount: 5, value: 5 },
    { special: 'chaos_bonus', chaosBonus: 2, value: 1 },
    { special: 'chaos_bonus', chaosBonus: 4, value: 2 },
    { special: 'chaos_bonus', chaosBonus: 6, value: 3 },
    { special: 'defense_shred', shredAmount: 1, value: 2 },
    { special: 'defense_shred', shredAmount: 2, value: 3 },
    { special: 'double_shot', value: 4 },
    { special: 'triple_shot', value: 5 },
    { special: 'free_ranged', value: 5 },
    { special: 'ignore_defense', value: 5 },
    { special: 'knockback', value: 2 },
    { special: 'lifesteal', lifestealAmount: 1, value: 2 },
    { special: 'lifesteal', lifestealAmount: 2, value: 3 },
    { special: 'lifesteal', lifestealAmount: 3, value: 4 },
    { special: 'piercing', value: 4 },
    { special: 'channel', channelBonus: 5, channelDamage: 1, value: 1 },
    { special: 'channel', channelBonus: 8, channelDamage: 3, value: 2 },
    { special: 'channel', channelBonus: 13, channelDamage: 5, value: 3 },
    { special: 'sniper', sniperBonus: 2, value: 2 },
    { special: 'sniper', sniperBonus: 4, value: 3 },
    { special: 'sniper', sniperBonus: 8, value: 4 },
    { special: 'splash', splashDamage: 2, value: 4 },
];

// Shared by armour and artifacts, so both roll dodge at the same sizes and values
const DODGE_BONUS_EFFECTS = [
    { special: 'dodge_bonus', dodgeBonus: 10, value: 2 },
    { special: 'dodge_bonus', dodgeBonus: 20, value: 3 },
    { special: 'dodge_bonus', dodgeBonus: 30, value: 4 },
];

const ARMOR_EFFECTS = [
    { special: 'burning_aura', burnAuraDamage: 2, value: 2 },
    { special: 'burning_aura', burnAuraDamage: 5, value: 4 },
    { special: 'counter_deflect', counterDeflect: 50, value: 2 },
    { special: 'counter_deflect', counterDeflect: 70, value: 3 },
    { special: 'counter_deflect', counterDeflect: 90, value: 4 },
    ...DODGE_BONUS_EFFECTS,
    { special: 'heal_on_kill', healOnKill: 5, value: 3 },
    { special: 'heal_on_kill', healOnKill: 8, value: 4 },
    { special: 'high_def_mp_penalty', defBonus: 5, mpPenalty: 1, value: 3 },
    { special: 'last_stand', lastStandBonus: 4, value: 3 },
    { special: 'last_stand', lastStandBonus: 6, value: 4 },
    { special: 'momentum', momentumBonus: 1, value: 2 },
    { special: 'momentum', momentumBonus: 2, value: 3 },
    { special: 'momentum', momentumBonus: 3, value: 4 },
    { special: 'ranged_defense', rangedDefenseBonus: 2, value: 2 },
    { special: 'ranged_defense', rangedDefenseBonus: 4, value: 3 },
    { special: 'ranged_immune', value: 5 },
    { special: 'thorns', thornsPercent: 50, value: 3 },
    { special: 'thorns', thornsPercent: 100, value: 4 },
    { special: 'wall_of_steel', wallBonus: 2, value: 2 },
    { special: 'wall_of_steel', wallBonus: 4, value: 3 },
    { special: 'wall_of_steel', wallBonus: 6, value: 4 },
];

const PASSIVE_EFFECTS = [
    { special: 'aether_bonus', aetherBonus: 10, value: 2 },
    { special: 'aether_bonus', aetherBonus: 20, value: 3 },
    { special: 'aether_regen', aetherRegen: 1, value: 2 },
    { special: 'aether_regen', aetherRegen: 2, value: 3 },
    { special: 'aether_regen', aetherRegen: 3, value: 4 },
    { special: 'aether_discount', aetherDiscount: 1, value: 2 },
    { special: 'aether_discount', aetherDiscount: 2, value: 3 },
    { special: 'aether_discount', aetherDiscount: 3, value: 4 },
    { special: 'aether_signet', aetherSignetDamage: 3, aetherSignetCost: 3, value: 2 },
    { special: 'aether_signet', aetherSignetDamage: 5, aetherSignetCost: 5, value: 3 },
    { special: 'blink_ring', blinkRange: 4, blinkBonus: 2, value: 4 },
    { special: 'breach_jewel', breachBonus: 4, value: 2 },
    { special: 'breach_jewel', breachBonus: 6, value: 3 },
    { special: 'chaos_attune', chaosAttuneMight: 2, chaosAttuneDef: 2, value: 2 },
    { special: 'chaos_attune', chaosAttuneMight: 4, chaosAttuneDef: 3, value: 3 },
    { special: 'chaos_circlet', value: 3 },
    { special: 'chaos_defense', chaosDefenseBonus: 2, value: 1 },
    { special: 'chaos_defense', chaosDefenseBonus: 4, value: 2 },
    { special: 'disengage', value: 3 },
    { special: 'heal', healPerTurn: 1, value: 2 },
    { special: 'heal', healPerTurn: 2, value: 3 },
    { special: 'heal', healPerTurn: 3, value: 4 },
    { special: 'hp_bonus', hpBonus: 10, value: 2 },
    { special: 'hp_bonus', hpBonus: 20, value: 3 },
    { special: 'mp_bonus', mpBonus: 2, value: 3 },
    { special: 'mp_bonus', mpBonus: 4, value: 4 },
    { special: 'opportunist', value: 3 },
    { special: 'ranger_defense', rangerBonus: 1, value: 2 },
    { special: 'ranger_defense', rangerBonus: 2, value: 3 },
    { special: 'ranger_defense', rangerBonus: 4, value: 4 },
    { special: 'reveal_maw', value: 2 },
    { special: 'revive', reviveHp: 1, reviveAether: 1, value: 4 },
    { special: 'revive', reviveHp: 2, reviveAether: 2, value: 5 },
    { special: 'soul_harvest', soulHarvestXP: 2, value: 2 },
    { special: 'soul_harvest', soulHarvestXP: 4, value: 3 },
    { special: 'strider', value: 3 },
    { special: 'threat_shroud', value: 3 },
    { special: 'vigor_bonus', vigorBonus: 3, value: 2 },
    { special: 'vigor_bonus', vigorBonus: 6, value: 3 },
    { special: 'vigor_bonus', vigorBonus: 12, value: 4 },
    { special: 'vision_bonus', visionBonus: 2, value: 2 },
    { special: 'vision_bonus', visionBonus: 4, value: 3 },
    { special: 'wraith_immune', value: 3 },
];

const ARMOR_OR_PASSIVE = [...ARMOR_EFFECTS, ...PASSIVE_EFFECTS];
const ARTIFACT_EFFECTS = [...PASSIVE_EFFECTS, ...DODGE_BONUS_EFFECTS];

// Rolls a random magic item and registers it in ALL_EQUIPMENT. The pools above
// are the data; this class holds the rules that draw from them.
class MagicItems {
    // Row 0 of a tier table is level 2; a level above the table's top (or below
    // its bottom) clamps to the nearest row.
    static TIER_MIN = 2;

    // category -> the method that rolls an item of that category.
    static ROLLERS = {
        melee: id => MagicItems.rollMelee(id),
        ranged: id => MagicItems.rollRanged(id),
        armor: id => MagicItems.rollArmor(id),
        artifact: id => MagicItems.rollArtifact(id),
    };

    // An item of a random category.
    static roll() {
        return MagicItems.rollCategory(Rando.choice(Object.keys(MagicItems.ROLLERS)));
    }

    static rollCategory(category) {
        const roller = MagicItems.ROLLERS[category];
        if (!roller) throw new Error('rollCategory: unknown category ' + category);
        const id = `magic_${Object.keys(ALL_EQUIPMENT).length}`;
        const item = roller(id);
        ALL_EQUIPMENT[id] = item;
        return item;
    }

    static rollMelee(id) {
        const { value, ...effect } = Rando.choice(MELEE_EFFECTS);
        let damage = Rando.int(...MAGIC_DAMAGE);
        // d6: 1-3 normal, 4-5 strong (+MELEE_STRONG_BONUS dmg), 6 heavy (all MP, 2x dmg); 0 MP comes only from free_action
        const variant = Rando.int(1, 6);
        const heavy = variant === 6;
        const strong = variant === 4 || variant === 5;
        if (heavy) damage *= 2;
        if (strong) damage += MELEE_STRONG_BONUS;
        const name = MagicItems.rollName(MagicItems.tierWords(MELEE_ITEMS, damage), EFFECT_NAMING[effect.special]);
        const price = (damage + 1) * 60 * value;
        const item = { id, name, type: 'melee', slot: EQUIP_SLOT.WEAPON, damage, range: 0, price, magical: true, ...effect };
        if (heavy) item.mpCost = 'all';
        return item;
    }

    static rollRanged(id) {
        const { value, ...effect } = Rando.choice(RANGED_EFFECTS);
        let damage = Rando.int(...MAGIC_DAMAGE);
        const range = Rando.int(...MAGIC_RANGE);
        // d6: 1-4 normal (2 MP), 5 fast (1 MP), 6 heavy (all MP, 2x dmg, 2x AE)
        const variant = Rando.int(1, 6);
        const heavy = variant === 6;
        const fast = variant === 5;
        if (heavy) damage *= 2;
        const name = MagicItems.rollName(MagicItems.tierWords(RANGED_ITEMS, damage), EFFECT_NAMING[effect.special]);
        const price = (damage + range + 1) * 30 * value;
        const item = { id, name, type: 'ranged', slot: EQUIP_SLOT.WEAPON, damage, range, price, magical: true, ...effect };
        if (heavy) { item.mpCost = 'all'; item.aetherCost = 2; }
        else if (fast) item.mpCost = 1;
        else item.mpCost = 2;
        return item;
    }

    static rollArmor(id) {
        const { value, ...effect } = Rando.choice(ARMOR_OR_PASSIVE);
        const defense = Rando.int(...MAGIC_DEFENSE);
        const name = MagicItems.rollName(MagicItems.tierWords(ARMOR_ITEMS, defense), EFFECT_NAMING[effect.special]);
        const price = (defense + 1) * 60 * value;
        return { id, name, slot: EQUIP_SLOT.ARMOR, defense, price, magical: true, ...effect };
    }

    static rollArtifact(id) {
        const { value, ...effect } = Rando.choice(ARTIFACT_EFFECTS);
        const name = MagicItems.rollName(ARTIFACT_ITEMS, EFFECT_NAMING[effect.special]);
        const price = (Rando.int(0, 100) + Rando.int(0, 100)) * value;
        return { id, name, slot: EQUIP_SLOT.ARTIFACT, price, magical: true, ...effect };
    }

    static tierWords(table, level) {
        const i = Math.max(0, Math.min(level - MagicItems.TIER_MIN, table.length - 1));
        return table[i];
    }

    static pickVerbing(naming) {
        return Rando.bool(0.5) ? Rando.choice(VERBING_GENERAL) : Rando.choice(naming.v);
    }

    static pickArchetype(naming) {
        return Rando.bool(0.5) ? Rando.choice(ARCHETYPES_GENERAL) : Rando.choice(naming.a);
    }

    static rollName(itemWords, naming) {
        const pattern = Rando.int(0, 5);
        const mode = Rando.choice(MODES);
        const item = Rando.choice(itemWords);
        switch (pattern) {
            case 0: return `${mode} ${item}`;
            case 1: return `${MagicItems.pickVerbing(naming)} ${item}`;
            case 2: return `${MagicItems.pickArchetype(naming)}'s ${item}`;
            case 3: return `${mode}${Rando.choice(VERBERS)}`;
            case 4: return `${mode}${Rando.choice(VERBS)} ${item}`;
            case 5: return Rando.bool(0.5)
                ? `${item} of the ${mode}`
                : `${item} of the ${MagicItems.pickArchetype(naming)}`;
        }
    }
}
