'use strict';
// config.js — Game constants and data definitions
// Legacy hand-crafted items retired from play — kept sentimentally in origitems.js.
// import { ORIG_WEAPONS, ORIG_ARMORS, ORIG_DEVICES } from './origitems.js';

const HEX_SIZE = 24;

const TERRAIN = {
    EDGE: 0,        // the impassable rim of the map
    SPACE: 1,
    NEBULA: 2,
    STAR: 4,
    DEBRIS: 5,
    // Prize hexes — lighter-tinted "special" versions of the base terrain.
    SPECIAL_SPACE: 6,
    SPECIAL_STAR: 7,
    SPECIAL_NEBULA: 8,
    SHATTERED_SPACE: 9,
    SHATTERED_NEBULA: 10,
    SHATTERED_STAR: 11,
    SHATTERED_DEBRIS: 12,
    DISTRESSED_SPACE: 13,
    DISTRESSED_NEBULA: 14,
    DISTRESSED_STAR: 15,
    DISTRESSED_DEBRIS: 16,
    DERELICTS: 17,
    RIFT: 18,
    MAW: 19
};

function isChaosTerrain(t) { return t >= TERRAIN.SHATTERED_SPACE && t <= TERRAIN.DISTRESSED_DEBRIS; }

const RANGER_TERRAIN = [
    TERRAIN.STAR, TERRAIN.NEBULA, TERRAIN.DEBRIS,
    TERRAIN.SPECIAL_STAR, TERRAIN.SPECIAL_NEBULA,
    TERRAIN.SHATTERED_STAR, TERRAIN.DISTRESSED_STAR,
    TERRAIN.SHATTERED_NEBULA, TERRAIN.DISTRESSED_NEBULA,
    TERRAIN.SHATTERED_DEBRIS, TERRAIN.DISTRESSED_DEBRIS,
    TERRAIN.DERELICTS
];

const SELL_PRICE_RATIO = 0.4;

const TERRAIN_NAMES = {
    [TERRAIN.EDGE]: 'Sector Edge',
    [TERRAIN.SPACE]: 'Open Space',
    [TERRAIN.NEBULA]: 'Nebula',
    [TERRAIN.STAR]: 'Star',
    [TERRAIN.DEBRIS]: 'Debris Field',
    [TERRAIN.SPECIAL_SPACE]: 'Glittering Drift',
    [TERRAIN.SPECIAL_STAR]: 'Jewel Star',
    [TERRAIN.SPECIAL_NEBULA]: 'Radiant Veil',
    [TERRAIN.SHATTERED_SPACE]: 'Shattered Space',
    [TERRAIN.SHATTERED_NEBULA]: 'Shattered Nebula',
    [TERRAIN.SHATTERED_STAR]: 'Shattered Star',
    [TERRAIN.SHATTERED_DEBRIS]: 'Shattered Debris',
    [TERRAIN.DISTRESSED_SPACE]: 'Distressed Space',
    [TERRAIN.DISTRESSED_NEBULA]: 'Distressed Nebula',
    [TERRAIN.DISTRESSED_STAR]: 'Distressed Star',
    [TERRAIN.DISTRESSED_DEBRIS]: 'Distressed Debris',
    [TERRAIN.DERELICTS]: 'Derelict',
    [TERRAIN.RIFT]: 'Rift',
    [TERRAIN.MAW]: 'Maw'
};

const MOVEMENT_COST = {
    [TERRAIN.EDGE]: Infinity,
    [TERRAIN.SPACE]: 1,
    [TERRAIN.NEBULA]: 2,
    [TERRAIN.STAR]: 2,
    [TERRAIN.DEBRIS]: 2,
    [TERRAIN.SPECIAL_SPACE]: 1,
    [TERRAIN.SPECIAL_STAR]: 2,
    [TERRAIN.SPECIAL_NEBULA]: 2,
    [TERRAIN.SHATTERED_SPACE]: 2,
    [TERRAIN.SHATTERED_NEBULA]: 3,
    [TERRAIN.SHATTERED_STAR]: 3,
    [TERRAIN.SHATTERED_DEBRIS]: 3,
    [TERRAIN.DISTRESSED_SPACE]: 1,
    [TERRAIN.DISTRESSED_NEBULA]: 2,
    [TERRAIN.DISTRESSED_STAR]: 2,
    [TERRAIN.DISTRESSED_DEBRIS]: 2,
    [TERRAIN.DERELICTS]: 2,
    // Chaos rifts are impassable terrain — the RIFT_GUARDIAN spawns onto one
    // as the "door," but once any unit (guardian included) steps off it can
    // never path back. Sealed via Restore, they revert to NEBULA.
    [TERRAIN.RIFT]: Infinity,
    [TERRAIN.MAW]: Infinity
};

// Shattered <-> normal terrain lookups
const SHATTERED_VERSION = {
    [TERRAIN.SPACE]: TERRAIN.SHATTERED_SPACE,
    [TERRAIN.NEBULA]: TERRAIN.SHATTERED_NEBULA,
    [TERRAIN.STAR]: TERRAIN.SHATTERED_STAR,
    [TERRAIN.DEBRIS]: TERRAIN.SHATTERED_DEBRIS
};

const UNSHATTERED_VERSION = {
    [TERRAIN.SHATTERED_SPACE]: TERRAIN.SPACE,
    [TERRAIN.SHATTERED_NEBULA]: TERRAIN.NEBULA,
    [TERRAIN.SHATTERED_STAR]: TERRAIN.STAR,
    [TERRAIN.SHATTERED_DEBRIS]: TERRAIN.DEBRIS
};

const DISTRESSED_VERSION = {
    [TERRAIN.SPACE]: TERRAIN.DISTRESSED_SPACE,
    [TERRAIN.NEBULA]: TERRAIN.DISTRESSED_NEBULA,
    [TERRAIN.STAR]: TERRAIN.DISTRESSED_STAR,
    [TERRAIN.DEBRIS]: TERRAIN.DISTRESSED_DEBRIS
};

const UNDISTRESSED_VERSION = {
    [TERRAIN.DISTRESSED_SPACE]: TERRAIN.SPACE,
    [TERRAIN.DISTRESSED_NEBULA]: TERRAIN.NEBULA,
    [TERRAIN.DISTRESSED_STAR]: TERRAIN.STAR,
    [TERRAIN.DISTRESSED_DEBRIS]: TERRAIN.DEBRIS
};

// +1 defense on a star hex (including shattered and distressed)
const TERRAIN_DEFENSE_BONUS = {
    [TERRAIN.STAR]: 1,
    [TERRAIN.SPECIAL_STAR]: 1,
    [TERRAIN.SHATTERED_STAR]: 1,
    [TERRAIN.DISTRESSED_STAR]: 1
};

// +1 longrange range on nebula (including shattered and distressed)
const TERRAIN_RANGE_BONUS = {
    [TERRAIN.NEBULA]: 1,
    [TERRAIN.SPECIAL_NEBULA]: 1,
    [TERRAIN.SHATTERED_NEBULA]: 1,
    [TERRAIN.DISTRESSED_NEBULA]: 1,
    [TERRAIN.DERELICTS]: 1
};

const POD_ICONS = ['\u{1F4E6}', '\u{1F6E2}', '\u{1F50B}', '\u{1F9F0}'];   // crate, drum, cell, toolbox

const PLAYER_MP = 4;
const MAP_COLS = 100;
const MAP_ROWS = 100;
const BASE_VISION = 6;


// ---- Player defaults ----
const STARTING_STATS = { assault: 3, tracking: 3, reactor: 2, hull: 3 };
const STAT_POINTS_PER_LEVEL = 3;
const MAX_EVADE = 90;
const MAX_STUN_CHANCE = 90;
const STUN_DIVISOR_PRIMARY = 40;
const STUN_DIVISOR_OTHER = 60;

// HP = 50 + hull * 10
function maxHP(hull) { return 50 + hull * 10; }
// Energy = 5 + reactor * 2
function maxEnergy(reactor) { return 5 + reactor * 2; }

// ---- XP curve: 50 * level^1.8 rounded to nearest 10 ----
function xpForLevel(level) {
    return Math.round(50 * Math.pow(level, 1.8) / 10) * 10;
}

// ---- POI types ----
const POI = {
    STARBASE: 'starbase',
    OUTPOST: 'outpost',
    DERELICT: 'derelict',
    RIFT: 'rift',
    MAW: 'maw',
    HERMITAGE: 'hermitage',
    BEACON: 'beacon',
    PLATFORM_BUILD: 'platform_build',
    PLATFORM: 'platform'
};

const POI_DEFENSE_BONUS = {
    [POI.STARBASE]: 3,
    [POI.OUTPOST]: 2,
    [POI.PLATFORM]: 3
};

const POI_RANGE_BONUS = {
    [POI.PLATFORM]: 2
};

const POI_SYMBOLS = {
    [POI.STARBASE]: '\u{1F6F0}', // 🛰 station
    [POI.OUTPOST]: '\u{1FA90}', // 🪐 a settled world
    [POI.DERELICT]: '\u2699',    // ⚙ wreckage
    [POI.RIFT]: '\u058D',  // ֍ swirl
    [POI.MAW]: '\u2738',     // ✸ pulsing star
    [POI.HERMITAGE]: '\u{1F4E1}', // 📡 the hermit's dish
    [POI.BEACON]: '\u{1F4A0}', // 💠 data beacon
    [POI.PLATFORM_BUILD]: '\u{1F6A7}', // 🚧 construction sign
    [POI.PLATFORM]: '\u265C'  // ♜ black rook
};

const POI_COLORS = {
    [POI.STARBASE]: '#4fc3f7',
    [POI.OUTPOST]: '#ffb74d',
    [POI.DERELICT]: '#b0bec5',
    [POI.RIFT]: '#e040fb',
    [POI.MAW]: '#ff1744',
    [POI.HERMITAGE]: '#b0bec5',
    [POI.BEACON]: '#d8c690',
    [POI.PLATFORM_BUILD]: '#ffb74d',
    [POI.PLATFORM]: '#fff'
};

// ---- Enemy types ----
const ENEMY_TYPE = {
    VOID_STALKER: 'void_stalker',
    RIFT_CRAWLER: 'rift_crawler',
    FLUX_LANCER: 'flux_lancer',
    PHASE_WRAITH: 'phase_wraith',
    DRUDGE: 'drudge',
    BRUTE: 'brute',
    RIFT_GUARDIAN: 'rift_guardian',
    UNRAVELER: 'unraveler'
};

const ENEMY_DEFS = {
    [ENEMY_TYPE.VOID_STALKER]: {
        name: 'Void Stalker', label: 'V', hp: 15, attack: 5, longrangeAttack: 4, defense: 1,
        speed: 2, detectRange: 5, xp: 15, credits: 2, behavior: 'chase',
        range: 3, chaosSpawned: true
    },
    [ENEMY_TYPE.RIFT_CRAWLER]: {
        name: 'Rift Crawler', label: 'C', hp: 30, attack: 8, defense: 4,
        speed: 1, detectRange: 3, xp: 30, credits: 4, behavior: 'chase',
        chaosSpawned: true
    },
    [ENEMY_TYPE.FLUX_LANCER]: {
        name: 'Flux Lancer', label: 'A', hp: 12, attack: 6, longrangeAttack: 6, defense: 1,
        speed: 1, detectRange: 5, xp: 20, credits: 3, behavior: 'kite',
        range: 4, chaosSpawned: true
    },
    [ENEMY_TYPE.PHASE_WRAITH]: {
        name: 'Phase Wraith', label: 'W', hp: 10, attack: 5, defense: 1,
        speed: 2, detectRange: 4, aggroRange: 30, xp: 25, credits: 3, behavior: 'teleport',
        teleportRange: 3, teleportChance: 0.3, chaosSpawned: true
    },
    [ENEMY_TYPE.DRUDGE]: {
        name: 'Drudge', label: 'D', hp: 6, attack: 2, defense: 0,
        speed: 1, detectRange: 4, xp: 8, credits: 1, behavior: 'chase',
        chaosSpawned: true
    },
    [ENEMY_TYPE.BRUTE]: {
        name: 'Brute', label: 'B', hp: 20, attack: 7, longrangeAttack: 6, defense: 1,
        speed: 1, detectRange: 4, xp: 25, credits: 3, behavior: 'chase',
        range: 3, chaosSpawned: true
    },
    [ENEMY_TYPE.RIFT_GUARDIAN]: {
        name: 'Rift Guardian', label: 'G', hp: 50, attack: 10, longrangeAttack: 8, defense: 5,
        speed: 1, detectRange: 6, xp: 80, credits: 10, behavior: 'guard',
        range: 5, guardRadius: 2, chaosSpawned: true
    },
    [ENEMY_TYPE.UNRAVELER]: {
        name: 'The Unraveler', label: '\u{1F480}', hp: 100, attack: 12, longrangeAttack: 6, defense: 6,
        speed: 1, detectRange: 6, xp: 200, credits: 0, behavior: 'boss',
        range: 6, chaosSpawned: true
    }
};

// An enemy counts as longrange iff it has reach — range > 0 — mirroring
// weaponIsLongrange. Every longrange def carries longrangeAttack, the strength of its
// shot (see enemyLongrangeAttack). The token draw marks these so the threat reads at a glance.
function enemyIsLongrange(def) {
    return def.range > 0;
}

// ---- Tunable numbers ----
// One source per number; ONTOLOGY.md's Numbers table lists each by these names.
// A two-element array is an inclusive [min, max] range for Rando.int.

// Map generation
const HEIGHTMAP_SIZE = 129;          // diamond-square grid side (2^n + 1)
const HEIGHTMAP_ROUGHNESS = 0.55;
const SPACE_PCT = 0.85;              // density percentile below which a hex is open space; nebula above
const STAR_SHARE = 0.10;           // of interior hexes
const DEBRIS_SHARE = 0.02;
const DEBRIS_MIN = 2;
const PRIZE_SHARE = 0.01;            // of interior hexes, split across the three prize terrains
const PRIZE_WEIGHTS = { credits: 7, datacore: 2, xenotechItem: 1 };
const PRIZE_CREDITS = [10, 20];
const MAP_ATTEMPTS = 20;
const POI_MIN_DIST = 10;
const STARBASE_COUNT = [4, 6];
const OUTPOST_COUNT = [8, 12];
const DERELICT_COUNT = [12, 20];
const RIFT_COUNT = [6, 8];
const STARBASE_XENOTECH_STOCK = [2, 3];
const STARBASE_STANDARD_STOCK = [2, 3];
const OUTPOST_STOCK = [2, 3];

// Player
const LEVEL_CAP = 10;
const HULL_PER_DEFENSE = 3;         // effective hull per +1 defense
const ASSAULT_PER_DEFENSE = 5;
const EVADE_PER_TRACKING = 2;          // evade % per point of Tracking
const EVADE_MP_DIVISOR = 2;          // a 'half' MP cost (the Evade skill) spends floor(current MP / this)
const REND_HP_COST_OFFSET = 4;       // Dimensional Rend's full HP cost is its effectStrength minus this
const LONGRANGE_POINTBLANK_DIVISOR = 4;      // a longrange weapon fired pointblank deals damage / this
const RIPOSTE_DIVISOR = 2;           // a riposte reply rolls full strength, then divides by this
const STARTING_SP = 5;
const MAX_SP = 50;
const SKILL_SAFE_RADIUS = 2;         // non-combat skills need no enemy this close
const SIGNAL_TRAWL_OFFERS = 3;
const PLAYER_REGEN = 1;              // HP per turn
const ENGAGED_MP_DIVISOR = 2;
const NEAR_DEATH_FRACTION = 0.10;
const SETTLEMENT_MOVE_COST = 1;

// Hermitages, outposts, shops, loot
const HERMITAGE_GIFT_CHANCE = 0.02;
const HERMITAGE_REROLL_CHANCE = 0.02;
const HERMITAGE_REST_HP_FRACTION = 0.25;
const HERMITAGE_REST_EN_FRACTION = 0.5;
const OUTPOST_REST_FRACTION = 0.5;
const OUTPOST_POD_CHANCE = 0.25;
const POD_CREDITS = [1, 3];
const POD_HEAL_DIVISOR = 10;        // picking up a pod repairs maxHP / this
const SHOP_NEW_ITEM_CHANCE = 0.03;
const XENOTECH_DAMAGE = [2, 6];
const XENOTECH_RANGE = [3, 5];
const XENOTECH_DEFENSE = [2, 6];
const KILL_CREDITS = [1, 5];
const OPPORTUNIST_CHANCE = 0.25;
const CHAOS_DROP_STANDARD = [0, 3];
const CHAOS_DROP_XENOTECH_CHANCE = 0.10;
const DERELICT_LOOT_CREDITS = [5, 20];
const RIFT_LOOT_CREDITS = [50, 100];
const DATACORE_DROP_RADIUS = 5;
const SETTLEMENT_REWARD_RADIUS = 3;

// Derelicts
const DERELICT_CLEAR_RADIUS = 2;
const DERELICT_THREAT_PER_LEVEL = 10;
const DERELICT_RESTIR_CHANCE = 0.10;

// Restore, sealing, corruption
const RESTORE_BASE_RANGE = 1;
const RESTORE_LEVELS_PER_RANGE = 3;
const RESTORE_CREDITS_CHANCE = 0.16;
const RESTORE_XP_PER_HEX = 3;
const RIFT_SEAL_CHANCE = 0.40;
const MAW_SEAL_CHANCE = 0.20;
const MAW_BEACON_RADIUS = 3;
const SHATTER_CHANCE = 0.02;
const SHATTER_RADIUS = 3;
const CORRUPT_DEFENSE = 2;
const CORRUPT_ATTACK = 3;
const CORRUPT_REGEN = 1;
const MAW_PROXIMITY_FRACTION = 0.5;  // of mawMaxDist
const MAW_PROXIMITY_ATTACK = 20;     // bonus at the Maw itself
const MAW_PROXIMITY_DEFENSE = 10;
const MAW_PROXIMITY_HP = 20;

// Fauna
const CREATURE_ATTACK_BASE = 3;      // tier attack = base * 10^(tier / span)
const CREATURE_ATTACK_SPAN = 11;
const CREATURE_DETECT_BASE = 4;
const CREATURE_DETECT_MAX = 7;
const CREATURE_AGGRO_MIN = 3;
const CREATURE_XP_PER_ATTACK = 2;
const CREATURE_HP_PER_ATTACK = 4;
const LONGRANGE_CREATURE_ATTACK_RATIO = 0.75;
const LONGRANGE_CREATURE_HP_PER_ATTACK = 2.5;
const LONGRANGE_CREATURE_HP_MIN = 4;
const MONSTER_ATTACK = 20;           // tier attack at which fauna behaves as a monster
const DERELICT_WARDEN_ATTACK = 30;
const SPAWN_TIER_SIGMA = 2;
const FAUNA_THREAT_CAP = 1000;
const FAUNA_SPAWN_CHANCE = 0.20;
const SPAWN_SAFE_DISTANCE = 6;
const PACK_RADIUS = 2;

// Chaos
const INITIAL_STALKERS = { dice: 2, sides: 4 };
const INITIAL_LANCERS = { dice: 1, sides: 3 };
const INITIAL_SAFE_DISTANCE = 5;
const RIFT_CRAWLERS = [1, 2];
const RIFT_CRAWLER_RADIUS = 2;
const CHAOS_THREAT_CAP = 500;
const CHAOS_SPAWN_CHANCE = 0.5;
// Drawn uniformly, so repeats are the weights; the wraith is dropped at WRAITH_CAP.
const CHAOS_SPAWN_POOL = [
    ENEMY_TYPE.FLUX_LANCER, ENEMY_TYPE.FLUX_LANCER,
    ENEMY_TYPE.VOID_STALKER,
    ENEMY_TYPE.RIFT_CRAWLER,
    ENEMY_TYPE.PHASE_WRAITH,
    ENEMY_TYPE.DRUDGE,
    ENEMY_TYPE.BRUTE
];
const WRAITH_CAP = 10;
const GUARDIAN_RESPAWN_CHANCE = 0.3;
const GUARDIAN_PRESENCE_RADIUS = 3;
const UNRAVELER_LEASH = 11;

// Enemy AI
const STAR_STEALTH = 2;            // aggro lost while the player sits in a star's glare
const ALERT_RADIUS = 5;              // an alerted fight this close sees through star glare and a threat shroud
const ALARM_RADIUS = 2;
const HUNT_COLD_RADIUS = 3;
const FAUNA_WANDER_CHANCE = 0.3;
const WANDER_CHANCE = 0.5;
const GUARDIAN_WANDER_CHANCE = 0.5;
const MONSTER_LURK_RADIUS = 2;
const DERELICT_PATROL_RADIUS = 2;
const DERELICT_PATROL_CHANCE = 0.3;
const SETTLEMENT_HUNT_FACTOR = 2;    // x the enemy's own range (no shroud, no glare)
const KITE_FIRE_CHANCE = 0.5;
const KITE_MIN_DIST = 2;
const KITE_MAX_DIST = 3;
const SWARM_ALLIES = 5;
const SWARM_RADIUS = 3;
const SWARM_WEIGHTS = [20, 10, 5, 5];  // by nearness: nearest settlement first

// ---- Equipment ----
const EQUIP_SLOT = { WEAPON: 'weapon', ARMOR: 'armor', DEVICE: 'device' };

// Standard weapons
const WEAPONS = [
    { id: 'worn_pulse_gun', name: 'Worn Pulse Gun', type: 'pointblank', damage: 1, range: 0, special: null, price: 0, tier: 0, xenotech: false },
    { id: 'scrap_launcher', name: 'Scrap Launcher', type: 'longrange', damage: 1, range: 2, special: null, price: 0, tier: 0, xenotech: false },
    { id: 'light_railgun', name: 'Light Railgun', type: 'longrange', damage: 1, range: 2, special: null, price: 5, tier: 1, xenotech: false },
    { id: 'pulse_cannon', name: 'Pulse Cannon', type: 'pointblank', damage: 2, range: 0, special: null, price: 12, tier: 1, xenotech: false },
    { id: 'autocannon', name: 'Autocannon', type: 'pointblank', damage: 2, range: 0, special: null, price: 12, tier: 1, xenotech: false },
    { id: 'missile_rack', name: 'Missile Rack', type: 'longrange', damage: 2, range: 2, special: null, price: 12, tier: 1, xenotech: false },
    { id: 'plasma_cannon', name: 'Plasma Cannon', type: 'pointblank', damage: 3, range: 0, special: null, price: 25, tier: 2, xenotech: false },
    { id: 'railgun', name: 'Railgun', type: 'longrange', damage: 3, range: 3, special: null, price: 25, tier: 2, xenotech: false },
    { id: 'mass_driver', name: 'Mass Driver', type: 'pointblank', damage: 4, range: 0, special: null, price: 45, tier: 3, xenotech: false },
    { id: 'fusion_cannon', name: 'Fusion Cannon', type: 'pointblank', damage: 4, range: 0, special: null, price: 45, tier: 3, xenotech: false },
    { id: 'torpedo_tube', name: 'Torpedo Tube', type: 'longrange', damage: 4, range: 3, special: null, price: 45, tier: 3, xenotech: false },
    { id: 'plasma_battery', name: 'Plasma Battery', type: 'pointblank', damage: 5, range: 0, special: null, price: 70, tier: 4, xenotech: false },
    { id: 'siege_pulsor', name: 'Siege Pulsor', type: 'longrange', damage: 5, range: 4, special: null, price: 70, tier: 4, xenotech: false }
];

// A weapon counts as longrange iff it has reach — range > 0. This (not the `type`
// field) is the single source of truth for pointblank-vs-longrange behavior, so any
// weapon granted range, xenotech or otherwise, fires and flows as a long gun.
function weaponIsLongrange(wep) {
    return !!(wep && wep.range > 0);
}

// Standard armor
const ARMORS = [
    { id: 'patched_plating', name: 'Patched Plating', defense: 1, special: null, price: 0, tier: 0, xenotech: false },
    { id: 'alloy_plating', name: 'Alloy Plating', defense: 2, special: null, price: 15, tier: 1, xenotech: false },
    { id: 'composite_plating', name: 'Composite Plating', defense: 3, special: null, price: 30, tier: 2, xenotech: false },
    { id: 'reactive_armor', name: 'Reactive Armor', defense: 4, special: null, price: 50, tier: 3, xenotech: false },
    { id: 'neutronium_plate', name: 'Neutronium Plate', defense: 5, special: null, price: 75, tier: 4, xenotech: false }
];

// No static devices — all devices are xenotech and randomly generated
const DEVICES = [];

// All equipment in one lookup (generated items get registered here too)
const ALL_EQUIPMENT = {};

function resetEquipment() {
    for (const key of Object.keys(ALL_EQUIPMENT)) delete ALL_EQUIPMENT[key];
    for (const w of WEAPONS) ALL_EQUIPMENT[w.id] = { ...w, slot: EQUIP_SLOT.WEAPON };
    for (const a of ARMORS) ALL_EQUIPMENT[a.id] = { ...a, slot: EQUIP_SLOT.ARMOR };
    // Legacy hand-crafted items — retired from play, kept sentimentally in origitems.js.
    // for (const w of ORIG_WEAPONS) if (w.xenotech) ALL_EQUIPMENT[w.id] = { ...w, slot: EQUIP_SLOT.WEAPON };
    // for (const a of ORIG_ARMORS) if (a.xenotech) ALL_EQUIPMENT[a.id] = { ...a, slot: EQUIP_SLOT.ARMOR };
    // for (const a of ORIG_DEVICES) ALL_EQUIPMENT[a.id] = { ...a, slot: EQUIP_SLOT.DEVICE };
}
resetEquipment();

const STANDARD_ITEMS = [...WEAPONS, ...ARMORS];

// ---- Random Xenotech Item Generation ----

const MODES = [
    'Ion', 'Arc', 'Astral', 'Blast', 'Blink', 'Plasma', 'Chaos', 'Dusk',
    'Ember', 'Flux', 'Gale', 'Comet', 'Tachyon', 'Nova', 'Null', 'Phase', 'Pulse',
    'Rift', 'Quasar', 'Dust', 'Sol', 'Star', 'Stasis', 'Storm', 'Pulsar',
    'Umbra', 'Void', 'Wrath', 'Nebula'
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
    'Technomancer', 'Wanderer', 'Oracle', 'Wraith', 'Xenarch'
];
// Noun tables run from 2 to 6 damage (weapons) or defense (armor), one row each:
// a 6-damage gun is a Powercannon, 5-defense armor is Plate. The top row absorbs
// anything above 6 — heavy weapons double their damage past the end of the table.
const COMMON_POINTBLANK = [
    ['Blaster', 'Pulse Gun', 'Repeater', 'Light Lance'],
    ['Autocannon', 'Scattergun', 'Flak Gun', 'Plasma Gun', 'Ripper', 'Bolter', 'Lance', 'Ion Lance'],
    ['Slipcannon', 'Mass Driver', 'Ion Cannon', 'Shock Cannon', 'Fusion Gun', 'Shock Lance'],
    ['Great Cannon', 'Ion Battery', 'High Disruptor', 'Blazecannon', 'Sun Cannon', 'Maul Driver', 'High Lance', 'Sun Lance'],
    ['Powercannon', 'Rift Battery', 'Star Cannon', 'Worldbreaker', 'Godcannon', 'Astral Battery', 'Star Lance', 'Godlance']
];
const OTHER_POINTBLANK = [
    ['Stinger', 'Spitter', 'Popgun'],
    ['Shredder', 'Scorcher', 'Burner'],
    ['Vulcan', 'Flailgun', 'Mauler'],
    ['Scythe Array', 'Wrackgun', 'Render'],
    ['Scythe Array', 'Wrackgun', 'Render']
];
// Common nouns are listed three times so they roll roughly three times as often as the rest.
const POINTBLANK_ITEMS = COMMON_POINTBLANK.map((c, i) => [...c, ...c, ...c, ...OTHER_POINTBLANK[i]]);

// A lance is a point-blank gun; the long-range pool says Beam where a lance would fit.
const COMMON_LONGRANGE = [
    ['Light Railgun', 'Needler', 'Darter', 'Micro-Missile'],
    ['Railgun', 'Bolt Launcher', 'Carbine Beam', 'Hexlauncher', 'Coil Launcher', 'Missile Rack', 'Scatter Beam'],
    ['Long Beam', 'Beam Cannon', 'Rail Rifle', 'Launcher', 'Torpedo Tube', 'Boltcaster', 'Flechette Rail'],
    ['Great Beam', 'Coilgun', 'Hexthrower', 'Storm Beam', 'Graviton Launcher', 'Tachyon Beam', 'Siege Rail'],
    ['Siege Pulsor', 'Great Rail', 'Nova Torpedo', 'Dragonmaw', 'Void Beam', 'Worldpiercer'],
];
const OTHER_LONGRANGE = [
    ['Slinger', 'Caster', 'Light Pulsor', 'Burster'],
    ['Javelin Rack', 'Pulsor', 'Twin Pulsor', 'Burst Rail'],
    ['Arbalest', 'Rod Launcher', 'Heavy Pulsor', 'Burst Launcher'],
    ['Emitter', 'Accelerator', 'Great Pulsor', 'Storm Burster'],
    ['Emitter', 'Accelerator', 'Star Pulsor', 'Nova Burster']
];
const LONGRANGE_ITEMS = COMMON_LONGRANGE.map((c, i) => [...c, ...c, ...c, ...OTHER_LONGRANGE[i]]);
const ARMOR_ITEMS = [
    ['Plating', 'Skin', 'Sheath', 'Weave', 'Cladding', 'Wrap', 'Shell'],
    ['Shield', 'Cuirass', 'Mesh', 'Screen', 'Baffle'],
    ['Aegis', 'Bulwark', 'Harness', 'Lattice', 'Scale', 'Barrier', 'Bastion'],
    ['Plate', 'Carapace', 'Mantle', 'Frame', 'Husk', 'Membrane'],
    ['Rig', 'Exo-Hull', 'Battle Plate', 'Null Hull', 'Phase Plate']
];
const DEVICE_ITEMS = [
    'Anchor', 'Antenna', 'Array', 'Capacitor', 'Coil', 'Compass', 'Core', 'Crystal',
    'Drive', 'Emitter', 'Gyro', 'Injector', 'Jewel', 'Lantern', 'Lens', 'Matrix',
    'Node', 'Prism', 'Relay', 'Scanner', 'Shroud', 'Sigil', 'Signet', 'Stone',
    'Talisman', 'Thruster', 'Transponder', 'Vane', 'Veil'
];

// Effect-specific naming: first verb is unique to each effect (a thematic signature),
// remaining two are drawn from the shared pool. Vivid adjectives and -ing forms both fine.
const EFFECT_NAMING = {
    armor_pierce:      { v: ['Cleaving', 'Rending', 'Piercing'],     a: ['Slayer', 'Warden', 'Operator'] },
    energy_siphon:     { v: ['Draining', 'Weeping', 'Withering'],    a: ['Oracle', 'Technomancer', 'Seer'] },
    burn:              { v: ['Igniting', 'Searing', 'Burning'],      a: ['Zealot', 'Oracle', 'Xenarch'] },
    chain:             { v: ['Arcing', 'Shrieking', 'Flickering'],   a: ['Technomancer', 'Operator', 'Starpilot'] },
    chaos_bonus:       { v: ['Maddening', 'Shielding', 'Sundering'],   a: ['Sentinel', 'Warden', 'Zealot'] },
    counter_mastery:   { v: ['Vigilant', 'Shielding', 'Piercing'],     a: ['Warden', 'Sentinel', 'Slayer'] },
    counter_deflect:   { v: ['Parrying', 'Deflecting', 'Shielding'],   a: ['Sentinel', 'Warden', 'Slayer'] },
    defense_shred:     { v: ['Shredding', 'Sundering', 'Rending'],   a: ['Surgeon', 'Operator', 'Slayer'] },
    double_strike:     { v: ['Twinning', 'Flickering', 'Blazing'],   a: ['Replicant', 'Slayer', 'Pilot'] },
    triple_strike:     { v: ['Trebling', 'Flickering', 'Shrieking'], a: ['Replicant', 'Slayer', 'Zealot'] },
    ignore_defense:    { v: ['Phasing', 'Piercing', 'Sundering'],    a: ['Xenarch', 'Surgeon', 'Technomancer'] },
    knockback:         { v: ['Hurling', 'Sundering', 'Shrieking'],   a: ['Warden', 'Sentinel', 'Slayer'] },
    lifesteal:         { v: ['Transfusioning', 'Thirsting', 'Weeping'], a: ['Wraith', 'Oracle', 'Surgeon'] },
    charge:            { v: ['Slashing', 'Sundering', 'Shrieking'],  a: ['Slayer', 'Pilot', 'Wayfarer'] },
    channel:           { v: ['Kicking', 'Shrieking', 'Searing'],     a: ['Zealot', 'Slayer', 'Xenarch'] },
    reverberate:       { v: ['Echoing', 'Shrieking', 'Sundering'],   a: ['Technomancer', 'Xenarch', 'Operator'] },
    riposte:           { v: ['Riposting', 'Shielding', 'Piercing'],    a: ['Warden', 'Sentinel', 'Slayer'] },
    double_shot:       { v: ['Volleying', 'Flickering', 'Blazing'],  a: ['Replicant', 'Ranger', 'Starpilot'] },
    triple_shot:       { v: ['Storming', 'Shrieking', 'Blazing'],    a: ['Replicant', 'Starpilot', 'Zealot'] },
    free_longrange:       { v: ['Loosing', 'Flickering', 'Shielding'],    a: ['Navigator', 'Seer', 'Wanderer'] },
    free_action:       { v: ['Quickening', 'Flickering', 'Soaring'], a: ['Wanderer', 'Wayfarer', 'Pilot'] },
    piercing:          { v: ['Piercing', 'Rending', 'Sundering'],    a: ['Ranger', 'Scout', 'Slayer'] },
    sniper:            { v: ['Sniping', 'Shielding', 'Searing'],       a: ['Ranger', 'Scout', 'Starpilot'] },
    splash:            { v: ['Bursting', 'Blazing', 'Shrieking'],    a: ['Operator', 'Technomancer', 'Xenarch'] },
    stun:              { v: ['Concussing', 'Stunning', 'Crushing'],  a: ['Sentinel', 'Slayer', 'Warden'] },
    broadside:             { v: ['Sweeping', 'Crashing', 'Reaping'],     a: ['Slayer', 'Warden', 'Sentinel'] },
    burning_aura:      { v: ['Smouldering', 'Blazing', 'Burning'],   a: ['Zealot', 'Oracle', 'Xenarch'] },
    evade_bonus:       { v: ['Slipping', 'Flickering', 'Vanishing'], a: ['Scout', 'Wanderer', 'Wraith'] },
    heal_on_kill:      { v: ['Devouring', 'Thirsting', 'Rending'],   a: ['Slayer', 'Wraith', 'Surgeon'] },
    high_def_mp_penalty: { v: ['Lumbering', 'Shielding', 'Sundering'], a: ['Sentinel', 'Warden', 'Xenarch'] },
    last_stand:        { v: ['Defiant', 'Shielding', 'Shrieking'],     a: ['Sentinel', 'Zealot', 'Warden'] },
    momentum:          { v: ['Crushing', 'Streaming', 'Overbearing'], a: ['Wraith', 'Navigator', 'Wayfarer'] },
    longrange_defense:    { v: ['Deflecting', 'Shielding', 'Flickering'], a: ['Sentinel', 'Warden', 'Technomancer'] },
    longrange_immune:     { v: ['Mirrored', 'Shielding', 'Flickering'],   a: ['Sentinel', 'Warden', 'Technomancer'] },
    thorns:            { v: ['Bristling', 'Piercing', 'Rending'],    a: ['Sentinel', 'Warden', 'Xenarch'] },
    wall_of_steel:     { v: ['Stalwart', 'Shielding', 'Sundering'],    a: ['Sentinel', 'Warden', 'Slayer'] },
    energy_bonus:      { v: ['Brimming', 'Flickering', 'Glowing'],   a: ['Seer', 'Technomancer', 'Oracle'] },
    energy_discount:   { v: ['Sparing', 'Whispering', 'Flickering'], a: ['Seer', 'Oracle', 'Navigator'] },
    energy_regen:      { v: ['Welling', 'Whispering', 'Flickering'], a: ['Seer', 'Oracle', 'Navigator'] },
    energy_signet:     { v: ['Anointing', 'Blazing', 'Searing'],     a: ['Technomancer', 'Xenarch', 'Zealot'] },
    blink_ring:        { v: ['Blinking', 'Flickering', 'Shifting'],  a: ['Navigator', 'Pilot', 'Wraith'] },
    rift_jewel:      { v: ['Sealing', 'Blazing', 'Shielding'],       a: ['Sentinel', 'Warden', 'Zealot'] },
    chaos_attune:      { v: ['Resonant', 'Withering', 'Warping'],    a: ['Oracle', 'Xenarch', 'Wanderer'] },
    chaos_circlet:     { v: ['Twisting', 'Withering', 'Flickering'], a: ['Oracle', 'Xenarch', 'Wanderer'] },
    chaos_defense:     { v: ['Sheltering', 'Shielding', 'Withering'],  a: ['Sentinel', 'Warden', 'Zealot'] },
    disengage:         { v: ['Stepping', 'Flickering', 'Drifting'],  a: ['Scout', 'Wanderer', 'Ranger'] },
    displacement_immune: { v: ['Anchored', 'Shielding', 'Sundering'],  a: ['Sentinel', 'Warden', 'Navigator'] },
    heal:              { v: ['Mending', 'Soothing', 'Shielding'],      a: ['Surgeon', 'Seer', 'Wanderer'] },
    hp_bonus:          { v: ['Hardy', 'Shielding', 'Blazing'],         a: ['Warden', 'Sentinel', 'Zealot'] },
    mp_bonus:          { v: ['Striding', 'Flickering', 'Blazing'],   a: ['Wanderer', 'Wayfarer', 'Scout'] },
    opportunist:       { v: ['Stalking', 'Flickering', 'Thirsting'], a: ['Scout', 'Ranger', 'Operator'] },
    ranger_defense:    { v: ['Camouflaged', 'Shielding', 'Flickering'], a: ['Ranger', 'Scout', 'Wanderer'] },
    reveal_maw:        { v: ['Scrying', 'Piercing', 'Flickering'],   a: ['Seer', 'Navigator', 'Scout'] },
    revive:            { v: ['Resurrecting', 'Renewing', 'Shielding'], a: ['Surgeon', 'Seer', 'Wanderer'] },
    soul_harvest:      { v: ['Reaping', 'Thirsting', 'Withering'],   a: ['Wraith', 'Oracle', 'Slayer'] },
    strider:           { v: ['Coursing', 'Flickering', 'Blazing'],   a: ['Wanderer', 'Wayfarer', 'Ranger'] },
    threat_shroud:     { v: ['Cloaking', 'Veiling', 'Flickering'],   a: ['Scout', 'Wraith', 'Wanderer'] },
    hull_bonus:       { v: ['Thriving', 'Hardy', 'Shielding'],        a: ['Warden', 'Sentinel', 'Surgeon'] },
    vision_bonus:      { v: ['Watching', 'Piercing', 'Flickering'],  a: ['Seer', 'Scout', 'Navigator'] },
    wraith_immune:     { v: ['Hallowed', 'Shielding', 'Blazing'],      a: ['Sentinel', 'Warden', 'Technomancer'] },
};

// Effect pools — pure stat data, naming handled by EFFECT_NAMING
const POINTBLANK_EFFECTS = [
    { special: 'armor_pierce', pierceAmount: 2, value: 2 },
    { special: 'armor_pierce', pierceAmount: 4, value: 3 },
    { special: 'energy_siphon', siphonAmount: 1, value: 2 },
    { special: 'energy_siphon', siphonAmount: 2, value: 3 },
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
    { special: 'broadside', broadsideCount: 2, value: 2 },
    { special: 'broadside', broadsideCount: 3, value: 3 },
    { special: 'broadside', broadsideCount: 5, value: 4 },
    { special: 'stun', stunBonus: 20, value: 2 },
    { special: 'stun', stunBonus: 30, value: 3 },
    { special: 'stun', stunBonus: 40, value: 4 },
    { special: 'free_action', value: 4 },
];

const LONGRANGE_EFFECTS = [
    { special: 'armor_pierce', pierceAmount: 2, value: 2 },
    { special: 'armor_pierce', pierceAmount: 4, value: 3 },
    { special: 'energy_siphon', siphonAmount: 1, value: 2 },
    { special: 'energy_siphon', siphonAmount: 2, value: 3 },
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
    { special: 'free_longrange', value: 5 },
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
    { special: 'free_action', value: 5 },
];

// Shared by armour and devices, so both roll evade at the same sizes and values
const EVADE_BONUS_EFFECTS = [
    { special: 'evade_bonus', evadeBonus: 10, value: 2 },
    { special: 'evade_bonus', evadeBonus: 20, value: 3 },
    { special: 'evade_bonus', evadeBonus: 30, value: 4 },
];

// Stealth: enemy aggro range lost to the wearer. Armor or device; worn on both,
// the larger applies (Player.threatShroud).
const THREAT_SHROUD_EFFECTS = [
    { special: 'threat_shroud', shroudReduction: 4, value: 3 },
    { special: 'threat_shroud', shroudReduction: 5, value: 4 },
    { special: 'threat_shroud', shroudReduction: 6, value: 5 },
];

const ARMOR_EFFECTS = [
    { special: 'burning_aura', burnAuraDamage: 2, value: 2 },
    { special: 'burning_aura', burnAuraDamage: 5, value: 4 },
    { special: 'counter_deflect', counterDeflect: 50, value: 2 },
    { special: 'counter_deflect', counterDeflect: 70, value: 3 },
    { special: 'counter_deflect', counterDeflect: 90, value: 4 },
    ...EVADE_BONUS_EFFECTS,
    { special: 'heal_on_kill', healOnKill: 5, value: 3 },
    { special: 'heal_on_kill', healOnKill: 8, value: 4 },
    { special: 'high_def_mp_penalty', defBonus: 5, mpPenalty: 1, value: 3 },
    { special: 'last_stand', lastStandBonus: 4, value: 3 },
    { special: 'last_stand', lastStandBonus: 6, value: 4 },
    { special: 'momentum', momentumBonus: 1, value: 2 },
    { special: 'momentum', momentumBonus: 2, value: 3 },
    { special: 'momentum', momentumBonus: 3, value: 4 },
    { special: 'longrange_defense', longrangeDefenseBonus: 2, value: 2 },
    { special: 'longrange_defense', longrangeDefenseBonus: 4, value: 3 },
    { special: 'longrange_immune', value: 5 },
    ...THREAT_SHROUD_EFFECTS,
    { special: 'thorns', thornsPercent: 50, value: 3 },
    { special: 'thorns', thornsPercent: 100, value: 4 },
    { special: 'wall_of_steel', wallBonus: 2, value: 2 },
    { special: 'wall_of_steel', wallBonus: 4, value: 3 },
    { special: 'wall_of_steel', wallBonus: 6, value: 4 },
];

const PASSIVE_EFFECTS = [
    { special: 'energy_bonus', energyBonus: 10, value: 2 },
    { special: 'energy_bonus', energyBonus: 20, value: 3 },
    { special: 'energy_regen', energyRegen: 1, value: 2 },
    { special: 'energy_regen', energyRegen: 2, value: 3 },
    { special: 'energy_regen', energyRegen: 3, value: 4 },
    { special: 'energy_discount', energyDiscount: 1, value: 2 },
    { special: 'energy_discount', energyDiscount: 2, value: 3 },
    { special: 'energy_discount', energyDiscount: 3, value: 4 },
    { special: 'energy_signet', energySignetDamage: 3, energySignetCost: 3, value: 2 },
    { special: 'energy_signet', energySignetDamage: 5, energySignetCost: 5, value: 3 },
    { special: 'blink_ring', blinkRange: 4, blinkBonus: 2, value: 4 },
    { special: 'rift_jewel', riftBonus: 4, value: 2 },
    { special: 'rift_jewel', riftBonus: 6, value: 3 },
    { special: 'chaos_attune', chaosAttuneAssault: 2, chaosAttuneDef: 2, value: 2 },
    { special: 'chaos_attune', chaosAttuneAssault: 4, chaosAttuneDef: 3, value: 3 },
    { special: 'chaos_circlet', value: 3 },
    { special: 'chaos_defense', chaosDefenseBonus: 2, value: 1 },
    { special: 'chaos_defense', chaosDefenseBonus: 4, value: 2 },
    { special: 'disengage', value: 3 },
    { special: 'displacement_immune', value: 2 },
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
    { special: 'revive', reviveHp: 1, reviveEnergy: 1, value: 4 },
    { special: 'revive', reviveHp: 2, reviveEnergy: 2, value: 5 },
    { special: 'soul_harvest', soulHarvestXP: 2, value: 2 },
    { special: 'soul_harvest', soulHarvestXP: 4, value: 3 },
    { special: 'strider', value: 3 },
    ...THREAT_SHROUD_EFFECTS,
    { special: 'hull_bonus', hullBonus: 3, value: 2 },
    { special: 'hull_bonus', hullBonus: 6, value: 3 },
    { special: 'hull_bonus', hullBonus: 12, value: 4 },
    { special: 'vision_bonus', visionBonus: 2, value: 2 },
    { special: 'vision_bonus', visionBonus: 4, value: 3 },
    { special: 'wraith_immune', value: 3 },
];

const ARMOR_OR_PASSIVE = [...ARMOR_EFFECTS, ...PASSIVE_EFFECTS];
const DEVICE_EFFECTS = [...PASSIVE_EFFECTS, ...EVADE_BONUS_EFFECTS];

function _pickVerbing(naming) {
    return Rando.bool(0.5) ? Rando.choice(VERBING_GENERAL) : Rando.choice(naming.v);
}

function _pickArchetype(naming) {
    return Rando.bool(0.5) ? Rando.choice(ARCHETYPES_GENERAL) : Rando.choice(naming.a);
}

// Nouns for an item of this damage/defense. Row 0 is level 2; anything above the
// table's top level (or below its bottom) clamps to the nearest row.
const TIER_MIN = 2;

function _tierWords(table, level) {
    const i = Math.max(0, Math.min(level - TIER_MIN, table.length - 1));
    return table[i];
}

function _rollName(itemWords, naming) {
    const pattern = Rando.int(0, 5);
    const mode = Rando.choice(MODES);
    const item = Rando.choice(itemWords);
    switch (pattern) {
        case 0: return `${mode} ${item}`;
        case 1: return `${_pickVerbing(naming)} ${item}`;
        case 2: return `${_pickArchetype(naming)}'s ${item}`;
        case 3: return `${mode}${Rando.choice(VERBERS)}`;
        case 4: return `${mode}${Rando.choice(VERBS)} ${item}`;
        case 5: return Rando.bool(0.5)
            ? `${item} of the ${mode}`
            : `${item} of the ${_pickArchetype(naming)}`;
    }
}

function rollXenotechItem(category) {
    if (!category) category = Rando.choice(['pointblank', 'longrange', 'armor', 'device']);

    const id = `xenotech_${Object.keys(ALL_EQUIPMENT).length}`;
    let item;

    switch (category) {
        case 'pointblank': {
            const { value, ...effect } = Rando.choice(POINTBLANK_EFFECTS);
            let damage = Rando.int(...XENOTECH_DAMAGE);
            // d6: 1-3 normal, 4-5 fast (0 MP), 6 heavy (all MP, 2x dmg)
            const variant = Rando.int(1, 6);
            const heavy = variant === 6;
            const fast = variant === 4 || variant === 5;
            if (heavy) damage *= 2;
            const name = _rollName(_tierWords(POINTBLANK_ITEMS, damage), EFFECT_NAMING[effect.special]);
            const price = (damage + 1) * 60 * value;
            item = { id, name, type: 'pointblank', slot: EQUIP_SLOT.WEAPON, damage, range: 0, price, xenotech: true, ...effect };
            if (heavy) item.mpCost = 'all';
            else if (fast) item.mpCost = 0;
            break;
        }
        case 'longrange': {
            const { value, ...effect } = Rando.choice(LONGRANGE_EFFECTS);
            let damage = Rando.int(...XENOTECH_DAMAGE);
            const range = Rando.int(...XENOTECH_RANGE);
            // d6: 1-4 normal (2 MP), 5 fast (1 MP), 6 heavy (all MP, 2x dmg, 2x EN)
            const variant = Rando.int(1, 6);
            const heavy = variant === 6;
            const fast = variant === 5;
            if (heavy) damage *= 2;
            const name = _rollName(_tierWords(LONGRANGE_ITEMS, damage), EFFECT_NAMING[effect.special]);
            const price = (damage + range + 1) * 30 * value;
            item = { id, name, type: 'longrange', slot: EQUIP_SLOT.WEAPON, damage, range, price, xenotech: true, ...effect };
            if (heavy) { item.mpCost = 'all'; item.energyCost = 2; }
            else if (fast) item.mpCost = 1;
            else item.mpCost = 2;
            break;
        }
        case 'armor': {
            const { value, ...effect } = Rando.choice(ARMOR_OR_PASSIVE);
            const defense = Rando.int(...XENOTECH_DEFENSE);
            const name = _rollName(_tierWords(ARMOR_ITEMS, defense), EFFECT_NAMING[effect.special]);
            const price = (defense + 1) * 60 * value;
            item = { id, name, slot: EQUIP_SLOT.ARMOR, defense, price, xenotech: true, ...effect };
            break;
        }
        case 'device': {
            const { value, ...effect } = Rando.choice(DEVICE_EFFECTS);
            const name = _rollName(DEVICE_ITEMS, EFFECT_NAMING[effect.special]);
            const price = (Rando.int(0, 100) + Rando.int(0, 100)) * value;
            item = { id, name, slot: EQUIP_SLOT.DEVICE, price, xenotech: true, ...effect };
            break;
        }
    }

    ALL_EQUIPMENT[id] = item;
    return item;
}

// ---- Skills ----
const SKILL_TARGET = {
    SELF: 'self',
    POINTBLANK: 'pointblank',       // must be adjacent
    POINTBLANK_EXECUTE: 'pointblank_execute', // adjacent + enemy below 50% HP
    LONGRANGE: 'longrange',     // pick enemy within range
    LONGRANGE_AOE: 'longrange_aoe', // pick any visible hex within range (damages area)
    AOE_SELF: 'aoe_self', // centered on self
    TELEPORT: 'teleport',  // pick any visible hex in range
    TELEPORT_REVEALED: 'teleport_revealed', // pick any revealed hex in range
};

const SKILL_USAGE = {
    PRISTINE: 'pristine',       // no enemies within 2, non-shattered hex
    NON_COMBAT: 'non_combat',   // no enemies within 2
    ANYTIME: 'anytime'          // no restrictions
};

const SKILLS = {
    // ---- Combat skills (anytime) ----
    restore: {
        id: 'restore', name: 'Restore', cost: 0, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.NON_COMBAT,
        desc: 'Restore shattered terrain and attempt to seal rifts. Gain 1 EN per hex restored.', panelInvoke: true, minLevel: 0
    },
    void_strike: {
        id: 'void_strike', name: 'Void Strike', cost: 1, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['effectStrength'], tiers: [[5], [6], [8], [9], [10]],
        desc: 'Point-blank: weapon + Assault + Reactor. No return fire.', minLevel: 1
    },
    broadside: {
        id: 'broadside', name: 'Broadside', cost: 3, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['hitCount'], tiers: [[3], [3], [4], [4], [5]],
        desc: 'Point-blank: hit the target, then more adjacent enemies. No return fire.', minLevel: 2
    },
    stun_blow: {
        id: 'stun_blow', name: 'Stun', cost: 3, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['effectStrength'], tiers: [[50], [60], [70], [85], [100]],
        desc: 'Point-blank shot with a bonus stun chance. No return fire.', minLevel: 2
    },
    phase_step: {
        id: 'phase_step', name: 'Phase Step', cost: 1, mpCost: 0, target: SKILL_TARGET.TELEPORT, usage: SKILL_USAGE.ANYTIME,
        scales: ['range'], tiers: [[2], [3], [4], [5], [6]], desc: 'Micro-jump to a visible hex nearby.', minLevel: 2
    },
    afterburner: {
        id: 'afterburner', name: 'Afterburner', cost: 2, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[1], [2], [4], [6], [8]], desc: 'Gain bonus MP this turn. Once per turn.', minLevel: 2
    },
    evade: {
        id: 'evade', name: 'Evade', cost: 0, mpCost: 'half', target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[20], [30], [40], [50], [60]],
        desc: 'Spend half your current MP (rounded down) to raise your evasion until your next turn. Once per turn.', minLevel: 2
    },
    cosmic_bolt: {
        id: 'cosmic_bolt', name: 'Cosmic Bolt', cost: 3, target: SKILL_TARGET.LONGRANGE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[8, 4], [10, 4], [12, 5], [14, 5], [16, 6]], desc: 'Long-range bolt; damage scales with Reactor.', minLevel: 2
    },
    shockwave: {
        id: 'shockwave', name: 'Shockwave', cost: 2, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[4, 2], [6, 2], [8, 2], [10, 3], [12, 3]], desc: 'AoE around you; scales with Assault and pushes each enemy back a hex.', minLevel: 2
    },
    siphon_strike: {
        id: 'siphon_strike', name: 'Siphon Strike', cost: 2, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['effectStrength'], tiers: [[5], [6], [8], [9], [10]],
        desc: 'Point-blank: weapon + Assault. Repair HP equal to damage dealt. No return fire.', minLevel: 2
    },
    piercing_shot: {
        id: 'piercing_shot', name: 'Penetrating Shot', cost: 2, target: SKILL_TARGET.LONGRANGE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'longrange', range: 4, scales: ['baseDamage'], tiers: [[6], [8], [10], [12], [14]], desc: 'Long-range shot that ignores defense; scales with Tracking.', minLevel: 2
    },
    warp_shield: {
        id: 'warp_shield', name: 'Warp Shield', cost: 5, mpCost: 1, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        duration: 1, scales: ['effectStrength'], tiers: [[5], [6], [8], [9], [10]],
        desc: 'Chance to block all enemy damage for one turn.', minLevel: 4
    },
    reflect: {
        id: 'reflect', name: 'Reflect', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        duration: 1, takePercent: 10, reflectPercent: 90, scales: ['effectStrength'], tiers: [[4], [5], [7], [8], [9]],
        desc: 'Next enemy turn (point-blank hits only): a chance to take 10% (min 1) and reflect 90% (min 1); otherwise you take full damage.',
        minLevel: 4
    },
    channel: {
        id: 'channel', name: 'Reroute Power', cost: 0, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[4], [4], [4], [4], [4]], // freeAttune: locked at rank 1, kept flat at 4 HP/EN
        desc: 'Burn HP for EN, up to filling EN or half current HP. Min 1 EN — the hull pays for it.',
        core: true, panelInvoke: true, freeAttune: true,
        minLevel: 2
    },
    rift_pulse: {
        id: 'rift_pulse', name: 'Rift Pulse', cost: 3, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[5, 2], [7, 2], [9, 2], [11, 3], [13, 3]], desc: 'AoE around you; scales with Reactor.', minLevel: 4
    },
    arc_cascade: {
        id: 'arc_cascade', name: 'Arc Cascade', cost: 3, target: SKILL_TARGET.LONGRANGE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', range: 3, scales: ['baseDamage', 'hitCount', 'effectStrength'], tiers: [[6, 2, 2], [8, 2, 2], [10, 3, 2], [12, 3, 3], [14, 4, 3]],
        desc: 'Long-range bolt; chains to nearby enemies for full damage. Scales with Reactor.', minLevel: 4
    },
    scorch: {
        id: 'scorch', name: 'Scorch', cost: 1, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['effectStrength'], tiers: [[6], [8], [10], [12], [14]], desc: 'Point-blank shot; the target burns next turn. No return fire.', minLevel: 4
    },
    repair_drones: {
        id: 'repair_drones', name: 'Repair Drones', cost: 2, mpCost: 1, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[10], [14], [18], [22], [26]], desc: 'Repair your hull; scales with Hull. Costs 1 MP.', minLevel: 2
    },
    gravity_well: {
        id: 'gravity_well', name: 'Gravity Well', cost: 3, mpCost: 1, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['range'], tiers: [[5], [5], [6], [6], [7]], desc: 'Pull nearby enemies one hex closer.', minLevel: 6
    },
    shredding_volley: {
        id: 'shredding_volley', name: 'Shredding Volley', cost: 2, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['effectStrength'], tiers: [[3], [4], [5], [6], [7]], desc: 'Point-blank volley that permanently shreds enemy defense. No return fire.', minLevel: 6
    },
    meteor: {
        id: 'meteor', name: 'Meteor', cost: 4, target: SKILL_TARGET.LONGRANGE_AOE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range', 'effectStrength'], tiers: [[8, 4, 1], [10, 4, 1], [12, 5, 1], [14, 5, 2], [16, 6, 2]], desc: 'Strike a target hex and all enemies in its blast; scales with Reactor.', minLevel: 6
    },
    dimensional_rend: {
        id: 'dimensional_rend', name: 'Dimensional Rend', cost: 0, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['effectStrength'], tiers: [[5], [8], [10], [12], [15]],
        desc: 'Point-blank: weapon + Hull, drawn from your own HP. No return fire.', minLevel: 8
    },
    execute: {
        id: 'execute', name: 'Kill Shot', cost: 3, target: SKILL_TARGET.POINTBLANK_EXECUTE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'pointblank', scales: ['effectStrength'], tiers: [[20], [28], [35], [43], [50]],
        desc: 'Point-blank: weapon + Assault. Only targets enemies below 50% HP.', minLevel: 8
    },
    ricochet: {
        id: 'ricochet', name: 'Ricochet', cost: 3, target: SKILL_TARGET.LONGRANGE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'longrange', range: 4, baseDamage: 5,
        scales: ['effectStrength', 'hitCount'], tiers: [[3, 2], [3, 3], [4, 3], [4, 4], [5, 5]],
        desc: 'Long-range shot that bounces to nearby enemies; scales with Tracking.', minLevel: 8
    },
    starfall: {
        id: 'starfall', name: 'Starfall', cost: 5, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[15, 3], [18, 3], [21, 3], [24, 4], [28, 4]], desc: 'Wide AoE around you; scales heavily with Reactor.', minLevel: 10
    },
    void_salvo: {
        id: 'void_salvo', name: 'Void Salvo', cost: 4, target: SKILL_TARGET.LONGRANGE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'longrange', range: 3, scales: ['baseDamage', 'hitCount'], tiers: [[5, 3], [6, 3], [7, 4], [8, 4], [10, 5]], desc: 'Fire a volley at one target; each shot scales with Tracking.', minLevel: 10
    },
    emergency_jump: {
        id: 'emergency_jump', name: 'Emergency Jump', cost: 5, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        desc: 'Jump to the nearest starbase.', panelInvoke: true, minLevel: 10
    },
    // ---- Non-combat skills ----
    ram_scoop: {
        id: 'ram_scoop', name: 'Ram Scoop', cost: 0, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range', 'effectStrength'], tiers: [[1, 2], [2, 3], [3, 4], [4, 4], [5, 5]],
        desc: 'Draw Energy from clean space in range — more clean hexes, more EN.', panelInvoke: true, minLevel: 2
    },
    deepscan: {
        id: 'deepscan', name: 'Deepscan', cost: 2, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.NON_COMBAT,
        scales: ['range'], tiers: [[12], [14], [16], [18], [20]], desc: 'Reveal all hexes around you.', panelInvoke: true, minLevel: 2
    },
    prospect: {
        id: 'prospect', name: 'Prospect', cost: 1, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range'], tiers: [[8], [9], [10], [11], [12]], desc: 'Reveal nearby cargo caches. 20% chance to turn up a new one.', panelInvoke: true, minLevel: 4
    },
    salvage: {
        id: 'salvage', name: 'Salvage', cost: 0, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range'], tiers: [[1], [1], [2], [2], [3]], desc: 'Restore nearby shattered hexes and leave cargo on each.', panelInvoke: true, minLevel: 4
    },
    signal_trawl: {
        id: 'signal_trawl', name: 'Signal Trawl', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['effectStrength'], tiers: [[5], [9], [13], [16], [20]],
        desc: 'Trawl the bands: a chance to learn a new skill.', panelInvoke: true, minLevel: 6
    },
    jump_drive: {
        id: 'jump_drive', name: 'Jump Drive', cost: 3, target: SKILL_TARGET.TELEPORT_REVEALED, usage: SKILL_USAGE.NON_COMBAT,
        core: true, scales: ['range'], tiers: [[6], [8], [10], [12], [14]], desc: 'Jump to any revealed hex nearby.', panelInvoke: true, minLevel: 2
    },
    threat_scan: {
        id: 'threat_scan', name: 'Threat Scan', cost: 4, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.NON_COMBAT,
        desc: 'Show enemy threat heatmap over entire map. Press Space/click to dismiss.', panelInvoke: true, minLevel: 8
    },
    field_repairs: {
        id: 'field_repairs', name: 'Field Repairs', cost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['effectStrength'], tiers: [[4], [4], [3], [3], [2]],
        desc: 'Power down and patch up on the spot: restore a fraction of HP/EN. Must be non-POI terrain, neither shattered nor distressed.', panelInvoke: true, minLevel: 8
    },
    // ---- Special combat skills ----
    loot: {
        id: 'loot', name: 'Shakedown', cost: 0, target: SKILL_TARGET.POINTBLANK, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[8], [14], [19], [25], [30]],
        desc: "Take credits from an adjacent enemy instead of dealing damage.", minLevel: 2
    },
    starbase_barrage: {
        id: 'starbase_barrage', name: "Starbase Barrage", cost: 3, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[20, 3], [24, 3], [28, 3], [32, 4], [36, 4]], desc: "Powerful AoE around you. Only usable at a starbase or outpost.", minLevel: 6
    },
    // ---- Peaceful skills ----
    ion_burst: {
        id: 'ion_burst', name: 'Ion Burst', cost: 2, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', energyPerHit: 3, scales: ['baseDamage', 'range'], tiers: [[3, 2], [4, 2], [5, 2], [6, 3], [7, 3]],
        desc: 'AoE around you; gain EN per enemy hit.', minLevel: 4
    },
    leech_burst: {
        id: 'leech_burst', name: 'Leech Burst', cost: 2, mpCost: 2, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        hpPerHit: 2, scales: ['baseDamage', 'range'], tiers: [[3, 2], [4, 2], [5, 2], [6, 3], [7, 3]],
        desc: 'AoE around you; repair HP per enemy hit.', minLevel: 4
    },
    supply_drop: {
        id: 'supply_drop', name: 'Supply Drop', cost: 4, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range'], tiers: [[2], [2], [3], [3], [4]], desc: 'Call in supply pods (1-3cr each) on nearby healthy hexes.', panelInvoke: true, minLevel: 4
    },
    // ---- Shop-only skills (not in random skill pools) ----
    starchart: {
        id: 'starchart', name: 'Star Charts', cost: 2, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        shopPrice: 2000, shopOnly: true, scales: ['range'], tiers: [[38], [66], [94], [122], [150]],
        desc: 'Reveal POI locations within range.', minLevel: 4
    },
    respec: {
        id: 'respec', name: 'Reconfigure', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        core: true, panelInvoke: true,
        desc: 'Refund all spent stat points and reallocate them. Requires clean hex, no enemies.', minLevel: 2
    },
    retrain: {
        id: 'retrain', name: 'Retrain', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        core: true, panelInvoke: true,
        desc: 'Open the Train panel to reallocate your skill points. Requires clean hex, no enemies.', minLevel: 2
    },
    platform: {
        id: 'platform', name: 'Commission Platform', cost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        shopPrice: 1000, creditsCost: 1000, shopOnly: true,
        desc: 'Spend 1000cr to commission a platform on this hex. A starbase or outpost must be in sight.', minLevel: 0
    },
    // Picked up only from the beacon the Maw leaves behind. Filtered out of all random/learn pools.
    return: {
        id: 'return', name: 'RETURN', cost: 4, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        beaconOnly: true, panelInvoke: true, freeAttune: true,
        desc: 'End your journey and tally your final score. Requires a peaceful, unshattered hex.', minLevel: 0
    }
};

// A tiered skill carries `scales` (the axis field names) and `tiers` (one tuple
// per rank, 1..SKILL_MAX_RANK). Rank R reads tiers[R-1], whose values are zipped
// onto the named axes. "Just do it" skills carry neither and never scale.
const SKILL_MAX_RANK = 5;

// Resolve a skill def to its concrete effect at `rank`. Untiered skills return
// unchanged (same object, identity preserved). Tiered skills overlay this rank's
// tuple onto the named axes, leaving all unscaled fields (cost, range fallbacks,
// energyPerHit, …) to pass through from the base def.
function effectiveSkill(skill, rank) {
    if (!skill || !skill.tiers) return skill;
    const tuple = skill.tiers[rank - 1];
    const scaled = {};
    skill.scales.forEach((axis, i) => { scaled[axis] = tuple[i]; });
    return { ...skill, ...scaled };
}
