'use strict';
// missions/missions.js — the mission system's core: reputation, the standing
// offer slots of every starbase and outpost, the one active mission, and the
// level curves. Reference: missions/ONTOLOGY.md.
//
// Loaded before index.js and never reaches into its state: a Missions instance
// receives `missionCtx` (built in index.js, like actionCtx), which exposes the
// live world, enemy manager, player and turn through getters.
//
// No mission is playable yet. MISSION_DEFS and MISSION_TEMPLATES are empty; the
// Clear and Haul templates add their entries, and everything that needs a
// mission's behaviour goes through missionTemplate(id), never an if on the id.

// ---- Numbers (missions/ONTOLOGY.md §6; all first guesses) ----
const MISSION_LEVEL_MAX = 10;          // lowest is 0
const REPUTATION_FLOOR = -1;           // points; reads as reputation level -1
const SLOTS_BY_POI = { [POI.STARBASE]: 3, [POI.OUTPOST]: 2 };
const SLOT_RANDOM_CHANCE = 0.5;        // a rolled slot is 'random', else 'none'
// How long a slot keeps its state, in turns [min, max]: ranges, so slots drift apart.
const OFFER_TURNS = [45, 75];
const RANDOM_TURNS = [45, 75];
const NONE_TURNS = [15, 25];
// The boost a windfall adds to an offer's reward level; weights are percentages.
const WINDFALL_BOOSTS = [
    { item: 0, weight: 62 },
    { item: 1, weight: 20 },
    { item: 2, weight: 10 },
    { item: 3, weight: 5 },
    { item: 4, weight: 2 },
    { item: 5, weight: 1 },
];
const POI_SPAN = POI_MIN_DIST + 1;     // hexes of reach per level, from level 2
const MAP_REACH_LEVEL = 9;             // from here reach is unlimited
const CLEAN_RADIUS = 3;                // matches SHATTER_RADIUS
const RELIEVE_RADIUS = 3;
const CULL_RADIUS = 5;
const CLEAN_HEX_BASE = 4;
const CLEAN_CHAOS_SHARE = 0.5;         // of the threat budget
const THREAT_BASE = 6;                 // Σattack at level 0
const THREAT_GROWTH = 1.4;             // per level
const CREDITS_BASE = 10;
const CREDITS_POWER = 1.5;
const XENOTECH_CHANCE_PER_LEVEL = 0.04;
const MISSIONS_PER_LEVEL = 3;          // sets REPUTATION_FOR_LEVEL
const TIMEOUT_TRAVEL_FACTOR = 10;
const TIMEOUT_BASE = 50;
const TIGHT_TRAVEL_FACTOR = 2;         // Courier
const TIGHT_BASE = 5;
const TIGHT_CREDITS_FACTOR = 1.5;

const SLOT_STATE = { NONE: 'none', RANDOM: 'random', OFFER: 'offer' };
// How long a freshly rolled slot lasts, by the placeholder it rolled to.
const SLOT_ROLL_TURNS = { [SLOT_STATE.NONE]: NONE_TURNS, [SLOT_STATE.RANDOM]: RANDOM_TURNS };

// ---- Mission data and template dispatch ----
// MISSION_DEFS: id -> { id, nameKey, briefKey, template, sources, params, tight }.
// MISSION_TEMPLATES: template name -> { identify, setup, goalMet }.
const MISSION_DEFS = {};
const MISSION_TEMPLATES = {};

// The behaviour of a mission: its def's template. Throws on an unknown id or template.
function missionTemplate(missionId) {
    const def = MISSION_DEFS[missionId];
    if (!def) throw new Error('unknown mission: ' + missionId);
    const template = MISSION_TEMPLATES[def.template];
    if (!template) throw new Error('unknown mission template: ' + def.template);
    return template;
}

// ---- Curves (missions/ONTOLOGY.md §4 "Curves") ----
// The difficulty curves take a mission's level; the reward curves take its
// reward level (level + windfall boost), which may pass MISSION_LEVEL_MAX.
const MISSION_CURVES = {
    // Hexes from the source a mission may be anchored; Infinity is the whole map.
    reach(level) {
        if (level >= MAP_REACH_LEVEL) return Infinity;
        if (level < 2) return BASE_VISION;
        return level * POI_SPAN;
    },
    threatBudget(level) { return Math.round(THREAT_BASE * Math.pow(THREAT_GROWTH, level)); },
    peakTier(level) { return Math.min(NUM_CREATURE_TIERS - 1, level + 1); },
    cleanHexes(level) { return CLEAN_HEX_BASE + level; },
    rewardCredits(rewardLevel) { return Math.round(CREDITS_BASE * Math.pow(rewardLevel + 1, CREDITS_POWER)); },
    rewardReputation(rewardLevel) { return (rewardLevel + 1) * (rewardLevel + 1); },
    rewardSP(rewardLevel) { return Math.round(Math.sqrt(rewardLevel + 1)); },
    rewardXenotechChance(rewardLevel) { return XENOTECH_CHANCE_PER_LEVEL * (rewardLevel + 1); },
    // Reputation points at which reputation level R begins: MISSIONS_PER_LEVEL
    // missions' worth of every level below it.
    REPUTATION_FOR_LEVEL(R) {
        let points = 0;
        for (let k = 0; k < R; k++) points += MISSION_CURVES.rewardReputation(k);
        return MISSIONS_PER_LEVEL * points;
    },
};

// The mission levels a ship of reputation level R is offered: R and one either
// side, clamped to 0..MISSION_LEVEL_MAX, duplicates dropped, ascending.
function offerLevels(R) {
    const clamped = [R - 1, R, R + 1].map(level => Math.max(0, Math.min(MISSION_LEVEL_MAX, level)));
    return [...new Set(clamped)];
}

// An offer of this level can be accepted at reputation level R. The level above
// is shown but locked, and a ship at -1 can still take level 0.
function offerAcceptable(level, R) {
    return level <= Math.max(0, R);
}

// What a windfall adds to an offer's reward level: usually 0.
function windfallBoost() {
    return Rando.weighted(WINDFALL_BOOSTS);
}

class Missions {
    constructor(ctx) {
        this.ctx = ctx;
        this.reputation = 0;
        this.slots = new Map();   // poi id -> Slot[] ({ state, expiresTurn, offer? })
        this.active = null;       // the one accepted Mission
    }

    // New game: every starbase and outpost gets its slots, each rolled.
    dealSlots() {
        this.slots = new Map(this.ctx.world.pois
            .filter(poi => poi.type in SLOTS_BY_POI)
            .map(poi => [poi.id, Array.from({ length: SLOTS_BY_POI[poi.type] }, () => this.rollSlot({}))]));
    }

    slotsAt(poi) { return this.slots.get(poi.id); }

    // Rolls a slot to one of the two placeholders with a fresh, hidden expiry;
    // whatever offer it held is gone. Returns the slot.
    rollSlot(slot) {
        slot.state = Rando.bool(SLOT_RANDOM_CHANCE) ? SLOT_STATE.RANDOM : SLOT_STATE.NONE;
        const [min, max] = SLOT_ROLL_TURNS[slot.state];
        slot.expiresTurn = this.ctx.turn + Rando.int(min, max);
        delete slot.offer;
        return slot;
    }

    // On turn advance: every slot whose time has come is rolled again.
    expireSlots() {
        for (const slots of this.slots.values())
            for (const slot of slots)
                if (slot.expiresTurn <= this.ctx.turn) this.rollSlot(slot);
    }

    // -1 in disgrace (below 0 points), else the highest level whose threshold is met.
    reputationLevel() {
        if (this.reputation < 0) return -1;
        let level = 0;
        while (level < MISSION_LEVEL_MAX && MISSION_CURVES.REPUTATION_FOR_LEVEL(level + 1) <= this.reputation) level++;
        return level;
    }

    // Adds (or, negative, takes) reputation points; never below REPUTATION_FLOOR.
    addReputation(points) {
        this.reputation = Math.max(REPUTATION_FLOOR, this.reputation + points);
    }

    offerLevels() { return offerLevels(this.reputationLevel()); }
    canAccept(level) { return offerAcceptable(level, this.reputationLevel()); }

    toJSON() {
        return { reputation: this.reputation, slots: [...this.slots], active: this.active };
    }

    static fromJSON(data, ctx) {
        const missions = new Missions(ctx);
        missions.reputation = data.reputation;
        missions.slots = new Map(data.slots);
        missions.active = data.active;
        return missions;
    }
}
