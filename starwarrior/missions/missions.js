'use strict';
// missions/missions.js — the mission system's core: reputation, the standing
// offer slots of every starbase and outpost, the one active mission, and the
// level curves. Reference: missions/ONTOLOGY.md.
//
// Loaded before index.js and never reaches into its state: a Missions instance
// receives `missionCtx` (built in index.js, like actionCtx), which exposes the
// live world, enemy manager, player and turn through getters.
//
// Both templates are here: Clear (Clean, Relieve, Cull) and Haul (Deliver,
// Courier). Everything that needs a mission's behaviour goes through missionTemplate(id),
// never an if on the id. Nothing offers or accepts a mission yet.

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
// MISSION_DEFS: id -> { id, template, sources, params, tight } (the panels add
// nameKey and briefKey with their text).
// MISSION_TEMPLATES: template name -> {
//   identify(ctx, def, poi, level): { anchor: {q, r}, anchorPoiId, needsSetup }, or
//     null when the base `poi` has nothing to offer; changes nothing on the map
//   setup(ctx, mission): puts the mission's target on the map
//   goalMet(ctx, mission): bool, a live condition on the world }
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

// ---- Timeout (missions/ONTOLOGY.md §4 "Timeout") ----
// Turns a mission accepted at the base `source` may run: a multiple of the
// turns its route takes at full MP, plus a base. ctx.pathCost is the movement
// cost of the ship's best route, undefined when there is none.
function missionTimeout(ctx, mission, source) {
    const cost = ctx.pathCost(source, mission.anchor);
    if (cost === undefined) throw new Error('no route from base ' + source.id + ' to the anchor of ' + mission.missionId);
    const travel = Math.ceil(cost / PLAYER_MP);
    if (MISSION_DEFS[mission.missionId].tight) return TIGHT_TRAVEL_FACTOR * travel + TIGHT_BASE;
    return TIMEOUT_TRAVEL_FACTOR * travel + TIMEOUT_BASE;
}

const BASE_POI_TYPES = [POI.STARBASE, POI.OUTPOST];

// The bases of these types within reach(level) of the base `poi`, itself included.
function basesInReach(ctx, poi, types, level) {
    const reach = MISSION_CURVES.reach(level);
    return ctx.world.pois.filter(base =>
        types.includes(base.type) && hexDistance(base.q, base.r, poi.q, poi.r) <= reach);
}

// What identify returns for a mission anchored on this base.
function anchoredOn(base, needsSetup) {
    return { anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup };
}

// ---- Clear template (missions/ONTOLOGY.md §4 "Clear template") ----
// The goal: nothing that passes the def's filter is left within its radius of
// the anchor base. A filter is one of CLEAR_FILTERS:
//   matches(ctx, anchor, radius, level): the things that stand against the goal
//   hasRoom(ctx, anchor, radius): setup could put at least one there
//   setup(ctx, anchor, radius, level): puts a level's worth of them there

// The world's hexes within radius of the anchor.
function hexesAround(ctx, anchor, radius) {
    return hexesInRange(anchor.q, anchor.r, radius)
        .map(coord => ctx.world.getHex(coord.q, coord.r))
        .filter(hex => hex !== undefined);
}

function enemiesAround(ctx, anchor, radius) {
    return ctx.em.enemies.filter(e => hexDistance(e.q, e.r, anchor.q, anchor.r) <= radius);
}

// A filter over enemies. counts(def, level) says whether an enemy of that def
// stands against the goal; setup spawns fauna around the level's peak tier,
// only of defs that count, the way a derelict search fills its radius
// (freeHexesAround and spawnToThreat are in enemies.js).
function enemyClearFilter(counts) {
    return {
        matches(ctx, anchor, radius, level) {
            return enemiesAround(ctx, anchor, radius).filter(e => counts(ctx.em.getDef(e.type), level));
        },
        hasRoom(ctx, anchor, radius) {
            return freeHexesAround(ctx, anchor, radius).length > 0;
        },
        setup(ctx, anchor, radius, level) {
            const defs = ctx.em.creatureDefs;
            const weights = spawnTierWeights(defs, MISSION_CURVES.peakTier(level)).filter(w => counts(defs[w.item], level));
            spawnToThreat(ctx, anchor, radius, MISSION_CURVES.threatBudget(level), () => Rando.weighted(weights));
        },
    };
}

const CLEAR_FILTERS = {
    // Clean: shattered hexes. Setup shatters some and leaves chaos among them.
    shattered: {
        matches(ctx, anchor, radius, level) {
            return hexesAround(ctx, anchor, radius).filter(hex => UNSHATTERED_VERSION[hex.terrain] !== undefined);
        },
        hasRoom(ctx, anchor, radius) {
            return hexesAround(ctx, anchor, radius).some(hex => ctx.world.canShatter(hex));
        },
        setup(ctx, anchor, radius, level) {
            const canShatter = hexesAround(ctx, anchor, radius).filter(hex => ctx.world.canShatter(hex));
            for (const hex of Rando.shuffle(canShatter).slice(0, MISSION_CURVES.cleanHexes(level))) ctx.world.shatterHex(hex);
            spawnToThreat(ctx, anchor, radius, MISSION_CURVES.threatBudget(level) * CLEAN_CHAOS_SHARE,
                () => Rando.choice(CHAOS_SPAWN_POOL));
        },
    },
    // Relieve: any enemy at all.
    enemies: enemyClearFilter(() => true),
    // Cull: fauna at or above the level's peak tier.
    peakFauna: enemyClearFilter((def, level) => !def.chaosSpawned && def.tier >= MISSION_CURVES.peakTier(level)),
};

MISSION_TEMPLATES.clear = {
    // A base of a type the def anchors on, within reach of `poi` (itself included):
    // one that already has matches if any does, else one where setup has room.
    identify(ctx, def, poi, level) {
        const { filter, radius, anchors } = def.params;
        const bases = basesInReach(ctx, poi, anchors, level);
        const withTarget = bases.filter(base => filter.matches(ctx, base, radius, level).length > 0);
        if (withTarget.length > 0) return anchoredOn(Rando.choice(withTarget), false);
        const withRoom = bases.filter(base => filter.hasRoom(ctx, base, radius));
        if (withRoom.length > 0) return anchoredOn(Rando.choice(withRoom), true);
        return null;
    },

    setup(ctx, mission) {
        const { filter, radius } = MISSION_DEFS[mission.missionId].params;
        filter.setup(ctx, mission.anchor, radius, mission.level);
    },

    // Live: it does not remember what setup made. Later arrivals count against
    // it, and anything that empties the area meets it.
    goalMet(ctx, mission) {
        const { filter, radius } = MISSION_DEFS[mission.missionId].params;
        return filter.matches(ctx, mission.anchor, radius, mission.level).length === 0;
    },
};

MISSION_DEFS.clean = { id: 'clean', template: 'clear', sources: BASE_POI_TYPES, tight: false,
    params: { filter: CLEAR_FILTERS.shattered, radius: CLEAN_RADIUS, anchors: BASE_POI_TYPES } };
MISSION_DEFS.relieve = { id: 'relieve', template: 'clear', sources: BASE_POI_TYPES, tight: false,
    params: { filter: CLEAR_FILTERS.enemies, radius: RELIEVE_RADIUS, anchors: BASE_POI_TYPES } };
MISSION_DEFS.cull = { id: 'cull', template: 'clear', sources: [POI.OUTPOST], tight: false,
    params: { filter: CLEAR_FILTERS.peakFauna, radius: CULL_RADIUS, anchors: [POI.OUTPOST] } };

// ---- Haul template (missions/ONTOLOGY.md §4 "Haul template") ----
// The goal: the ship is on the dropoff hex, another base within reach of the source.
MISSION_TEMPLATES.haul = {
    // A random starbase or outpost within reach of `poi`, never `poi` itself.
    identify(ctx, def, poi, level) {
        const dropoffs = basesInReach(ctx, poi, BASE_POI_TYPES, level).filter(base => base.id !== poi.id);
        if (dropoffs.length === 0) return null;
        return anchoredOn(Rando.choice(dropoffs), false);
    },

    // Nothing to put on the map: the cargo is implied by the active mission.
    setup(ctx, mission) {},

    goalMet(ctx, mission) {
        return ctx.player.q === mission.anchor.q && ctx.player.r === mission.anchor.r;
    },
};

MISSION_DEFS.deliver = { id: 'deliver', template: 'haul', sources: BASE_POI_TYPES, tight: false, params: {} };
MISSION_DEFS.courier = { ...MISSION_DEFS.deliver, id: 'courier', tight: true };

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
