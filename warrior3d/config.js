'use strict';
// config.js — Game constants and data definitions
// Legacy hand-crafted items retired from play — kept sentimentally in origitems.js.
// import { ORIG_WEAPONS, ORIG_ARMORS, ORIG_ARTIFACTS } from './origitems.js';

const HEX_SIZE = 24;

const TERRAIN = {
    WATER: 0,
    PLAINS: 1,
    HILLS: 2,
    MOUNTAIN: 3,
    FOREST: 4,
    QUARRY: 5,
    // Prize hexes — lighter-tinted "special" versions of the base terrain.
    SPECIAL_PLAINS: 6,
    SPECIAL_FOREST: 7,
    SPECIAL_HILLS: 8,
    SHATTERED_PLAINS: 9,
    SHATTERED_HILLS: 10,
    SHATTERED_FOREST: 11,
    SHATTERED_QUARRY: 12,
    DISTRESSED_PLAINS: 13,
    DISTRESSED_HILLS: 14,
    DISTRESSED_FOREST: 15,
    DISTRESSED_QUARRY: 16,
    RUINS: 17,
    BREACH: 18,
    MAW: 19
};

function isChaosTerrain(t) { return t >= TERRAIN.SHATTERED_PLAINS && t <= TERRAIN.DISTRESSED_QUARRY; }

const MOVEMENT_COST = {
    [TERRAIN.WATER]: Infinity,
    [TERRAIN.PLAINS]: 1,
    [TERRAIN.HILLS]: 2,
    [TERRAIN.MOUNTAIN]: Infinity,
    [TERRAIN.FOREST]: 2,
    [TERRAIN.QUARRY]: 2,
    [TERRAIN.SPECIAL_PLAINS]: 1,
    [TERRAIN.SPECIAL_FOREST]: 2,
    [TERRAIN.SPECIAL_HILLS]: 2,
    [TERRAIN.SHATTERED_PLAINS]: 2,
    [TERRAIN.SHATTERED_HILLS]: 3,
    [TERRAIN.SHATTERED_FOREST]: 3,
    [TERRAIN.SHATTERED_QUARRY]: 3,
    [TERRAIN.DISTRESSED_PLAINS]: 1,
    [TERRAIN.DISTRESSED_HILLS]: 2,
    [TERRAIN.DISTRESSED_FOREST]: 2,
    [TERRAIN.DISTRESSED_QUARRY]: 2,
    [TERRAIN.RUINS]: 2,
    // Chaos rifts are impassable terrain — the BREACH_GUARDIAN spawns onto one
    // as the "door," but once any unit (guardian included) steps off it can
    // never path back. Sealed via Restore, they revert to HILLS.
    [TERRAIN.BREACH]: Infinity,
    [TERRAIN.MAW]: Infinity
};

const UNSHATTERED_VERSION = {
    [TERRAIN.SHATTERED_PLAINS]: TERRAIN.PLAINS,
    [TERRAIN.SHATTERED_HILLS]: TERRAIN.HILLS,
    [TERRAIN.SHATTERED_FOREST]: TERRAIN.FOREST,
    [TERRAIN.SHATTERED_QUARRY]: TERRAIN.QUARRY
};

const DISTRESSED_VERSION = {
    [TERRAIN.PLAINS]: TERRAIN.DISTRESSED_PLAINS,
    [TERRAIN.HILLS]: TERRAIN.DISTRESSED_HILLS,
    [TERRAIN.FOREST]: TERRAIN.DISTRESSED_FOREST,
    [TERRAIN.QUARRY]: TERRAIN.DISTRESSED_QUARRY
};

const UNDISTRESSED_VERSION = {
    [TERRAIN.DISTRESSED_PLAINS]: TERRAIN.PLAINS,
    [TERRAIN.DISTRESSED_HILLS]: TERRAIN.HILLS,
    [TERRAIN.DISTRESSED_FOREST]: TERRAIN.FOREST,
    [TERRAIN.DISTRESSED_QUARRY]: TERRAIN.QUARRY
};

const CROP_ICONS = ['\u{1F33D}', '\u{1F345}', '\u{1F346}', '\u{1F955}', '\u{1F952}', '\u{1F33F}', '\u{1FAD1}', '\u{1F33E}'];

const PLAYER_MP = 4;
const SKILL_SLOTS = 5;               // the HUD skill hotbar (keys 1-N); must match the .skill-slot count in index.html
const MAP_COLS = 100;
const MAP_ROWS = 100;

// ---- Player defaults ----
const STARTING_STATS = { might: 3, reflex: 3, warding: 2, vigor: 3 };
const STAT_NAMES = Object.keys(STARTING_STATS);

// HP = 50 + vigor * 10
function maxHP(vigor) { return 50 + vigor * 10; }
// Aether = 5 + warding * 2

// ---- POI types ----
const POI = {
    HAVEN: 'haven',
    VILLAGE: 'village',
    RUIN: 'ruin',
    BREACH: 'breach',
    MAW: 'maw',
    HUT: 'hut',
    SCROLL: 'scroll',
    GARRISON_BUILD: 'garrison_build',
    GARRISON: 'garrison'
};

const POI_SYMBOLS = {
    [POI.HAVEN]: '\u{1F3F0}', // 🏰 castle
    [POI.VILLAGE]: '\u{1F3E1}', // 🏡 house with garden
    [POI.RUIN]: '\u26EB',    // ⛫ castle ruins
    [POI.BREACH]: '\u058D',  // ֍ swirl
    [POI.MAW]: '\u2738',     // ✸ pulsing star
    [POI.HUT]: '\u2302',     // ⌂ house
    [POI.SCROLL]: '\u{1F4DC}', // 📜 scroll
    [POI.GARRISON_BUILD]: '\u{1F6A7}', // 🚧 construction sign
    [POI.GARRISON]: '\u265C'  // ♜ black rook
};

// ---- Enemy types ----
const ENEMY_TYPE = {
    VOID_STALKER: 'void_stalker',
    BREACH_CRAWLER: 'breach_crawler',
    FLUX_ARCHER: 'flux_archer',
    PHASE_WRAITH: 'phase_wraith',
    DRUDGE: 'drudge',
    BRUTE: 'brute',
    BREACH_GUARDIAN: 'breach_guardian',
    UNRAVELER: 'unraveler'
};

// An enemy counts as ranged iff it has reach — range > 0 — mirroring
// weaponIsRanged. Every ranged def carries rangedAttack, the strength of its
// shot (see enemyRangedAttack). The token draw marks these so the threat reads at a glance.
function enemyIsRanged(def) {
    return def.range > 0;
}

// ---- Tunable numbers ----
// One source per number; ONTOLOGY.md's Numbers table lists each by these names.
// A two-element array is an inclusive [min, max] range for Rando.int.

// Map generation
const POI_MIN_DIST = 10;

// Player
const MAX_SP = 50;                   // most SP that can be applied to skills; SP owned has no ceiling

// Huts, villages, shops, loot
// Per-settlement text keys and the gold a restored settlement offers, keyed by POI type (read by the
// engine's reward, the settlement dialogs and the quest views).
const SETTLEMENTS = {
    [POI.HAVEN]:   { titleKey: 'title_haven',   nameKey: 'word_haven',   gratitudeKey: 'gratitude_haven',   rewardKey: 'log_reward_haven',   reward: [5, 20] },
    [POI.VILLAGE]: { titleKey: 'title_village', nameKey: 'word_village', gratitudeKey: 'gratitude_village', rewardKey: 'log_reward_village', reward: [1, 10] }
};

// Restore, sealing, corruption
const RESTORE_BASE_RANGE = 1;
const RESTORE_LEVELS_PER_RANGE = 3;
const SHATTER_RADIUS = 3;

// Chaos
// Drawn uniformly, so repeats are the weights; the wraith is dropped at WRAITH_CAP.
const CHAOS_SPAWN_POOL = [
    ENEMY_TYPE.FLUX_ARCHER, ENEMY_TYPE.FLUX_ARCHER,
    ENEMY_TYPE.VOID_STALKER,
    ENEMY_TYPE.BREACH_CRAWLER,
    ENEMY_TYPE.PHASE_WRAITH,
    ENEMY_TYPE.DRUDGE,
    ENEMY_TYPE.BRUTE
];
const WRAITH_CAP = 10;

// Quests (docs/ONTOLOGY.md §6; all first guesses)

// ---- Equipment ----
const EQUIP_SLOT = { WEAPON: 'weapon', ARMOR: 'armor', ARTIFACT: 'artifact' };

// Non-magical weapons
const WEAPONS = [
    { id: 'rusty_blade', name: 'Rusty Blade', type: 'melee', damage: 1, range: 0, special: null, price: 0, tier: 0, magical: false },
    { id: 'stick_bow', name: 'Stick Bow', type: 'ranged', damage: 1, range: 2, special: null, price: 0, tier: 0, magical: false },
    { id: 'short_bow', name: 'Short Bow', type: 'ranged', damage: 1, range: 2, special: null, price: 5, tier: 1, magical: false },
    { id: 'iron_sword', name: 'Iron Sword', type: 'melee', damage: 2, range: 0, special: null, price: 12, tier: 1, magical: false },
    { id: 'spear', name: 'Spear', type: 'melee', damage: 2, range: 0, special: null, price: 12, tier: 1, magical: false },
    { id: 'hunting_bow', name: 'Hunting Bow', type: 'ranged', damage: 2, range: 2, special: null, price: 12, tier: 1, magical: false },
    { id: 'battle_axe', name: 'Battle Axe', type: 'melee', damage: 3, range: 0, special: null, price: 25, tier: 2, magical: false },
    { id: 'crossbow', name: 'Crossbow', type: 'ranged', damage: 3, range: 3, special: null, price: 25, tier: 2, magical: false },
    { id: 'warhammer', name: 'Warhammer', type: 'melee', damage: 4, range: 0, special: null, price: 45, tier: 3, magical: false },
    { id: 'blade_spear', name: 'Blade Spear', type: 'melee', damage: 4, range: 0, special: null, price: 45, tier: 3, magical: false },
    { id: 'war_bow', name: 'War Bow', type: 'ranged', damage: 4, range: 3, special: null, price: 45, tier: 3, magical: false },
    { id: 'greatsword', name: 'Greatsword', type: 'melee', damage: 5, range: 0, special: null, price: 70, tier: 4, magical: false },
    { id: 'great_bow', name: 'Great Bow', type: 'ranged', damage: 5, range: 4, special: null, price: 70, tier: 4, magical: false }
];

// A weapon counts as ranged iff it has reach — range > 0. This (not the `type`
// field) is the single source of truth for melee-vs-ranged behavior, so any
// weapon granted range, magical or otherwise, fires and flows as a bow.
function weaponIsRanged(wep) {
    return !!(wep && wep.range > 0);
}

// Non-magical armor
const ARMORS = [
    { id: 'worn_leather', name: 'Worn Leather', defense: 1, special: null, price: 0, tier: 0, magical: false },
    { id: 'leather_armor', name: 'Leather Armor', defense: 2, special: null, price: 15, tier: 1, magical: false },
    { id: 'chain_mail', name: 'Chain Mail', defense: 3, special: null, price: 30, tier: 2, magical: false },
    { id: 'scale_armor', name: 'Scale Armor', defense: 4, special: null, price: 50, tier: 3, magical: false },
    { id: 'plate_armor', name: 'Plate Armor', defense: 5, special: null, price: 75, tier: 4, magical: false }
];

// No static artifacts — all artifacts are magical and randomly generated
const ARTIFACTS = [];

// All equipment in one lookup (generated items get registered here too)
const ALL_EQUIPMENT = {};

function resetEquipment() {
    for (const key of Object.keys(ALL_EQUIPMENT)) delete ALL_EQUIPMENT[key];
    for (const w of WEAPONS) ALL_EQUIPMENT[w.id] = { ...w, slot: EQUIP_SLOT.WEAPON };
    for (const a of ARMORS) ALL_EQUIPMENT[a.id] = { ...a, slot: EQUIP_SLOT.ARMOR };
    // Legacy hand-crafted items — retired from play, kept sentimentally in origitems.js.
    // for (const w of ORIG_WEAPONS) if (w.magical) ALL_EQUIPMENT[w.id] = { ...w, slot: EQUIP_SLOT.WEAPON };
    // for (const a of ORIG_ARMORS) if (a.magical) ALL_EQUIPMENT[a.id] = { ...a, slot: EQUIP_SLOT.ARMOR };
    // for (const a of ORIG_ARTIFACTS) ALL_EQUIPMENT[a.id] = { ...a, slot: EQUIP_SLOT.ARTIFACT };
}
resetEquipment();

const NON_MAGICAL_ITEMS = [...WEAPONS, ...ARMORS];
