'use strict';
// quests.js — the quest system's state and arithmetic: renown, the standing
// offer slots of every haven and village, the one active quest, and the level
// curves. Reference: docs/ONTOLOGY.md. The numbers are in config.js.
//
// Loaded before index.js and never reaches into its state: a Quests instance
// receives `questCtx` (built in index.js, like actionCtx), which exposes the
// live world and turn through getters.
//
// No quest templates yet: nothing here works out an offer, accepts one or
// pays a reward. Slots are dealt, rolled and expired; `active` is kept and saved.

const SLOT_STATE = { NONE: 'none', RANDOM: 'random', OFFER: 'offer' };
// How long a slot lasts from the moment it enters a state.
const SLOT_TURNS = { [SLOT_STATE.NONE]: NONE_TURNS, [SLOT_STATE.RANDOM]: RANDOM_TURNS, [SLOT_STATE.OFFER]: OFFER_TURNS };

// ---- Curves (docs/ONTOLOGY.md §4 "Curves") ----
// The difficulty curves take a quest's level; the reward curves take its
// reward level (level + windfall boost), which may pass QUEST_LEVEL_MAX.
const QUEST_CURVES = {
    // Hexes from the source a quest may be anchored; Infinity is the whole map.
    reach(level) {
        if (level >= MAP_REACH_LEVEL) return Infinity;
        if (level < 2) return BASE_VISION;
        return level * POI_SPAN;
    },
    threatBudget(level) { return Math.round(THREAT_BASE * Math.pow(THREAT_GROWTH, level)); },
    peakTier(level) { return Math.min(NUM_CREATURE_TIERS - 1, level + 1); },
    cleanseHexes(level) { return CLEANSE_HEX_BASE + level; },
    rewardGold(rewardLevel) { return Math.round(GOLD_BASE * Math.pow(rewardLevel + 1, GOLD_POWER)); },
    rewardRenown(rewardLevel) { return (rewardLevel + 1) * (rewardLevel + 1); },
    rewardSP(rewardLevel) { return Math.round(Math.sqrt(rewardLevel + 1)); },
    rewardItemChance(rewardLevel) { return ITEM_CHANCE_PER_LEVEL * (rewardLevel + 1); },
    // Renown points at which renown level R begins: QUESTS_PER_LEVEL quests'
    // worth of every level below it.
    RENOWN_FOR_LEVEL(R) {
        let points = 0;
        for (let k = 0; k < R; k++) points += QUEST_CURVES.rewardRenown(k);
        return QUESTS_PER_LEVEL * points;
    },
};

// The quest levels a warrior of renown level R is offered: R and one either
// side, clamped to 0..QUEST_LEVEL_MAX, duplicates dropped, ascending.
function offerLevels(R) {
    const clamped = [R - 1, R, R + 1].map(level => Math.max(0, Math.min(QUEST_LEVEL_MAX, level)));
    return [...new Set(clamped)];
}

// An offer of this level can be accepted at renown level R. The level above is
// shown but locked, and a warrior at -1 can still take level 0.
function offerAcceptable(level, R) {
    return level <= Math.max(0, R);
}

// What a windfall adds to an offer's reward level: usually 0.
function windfallBoost() {
    return Rando.weighted(WINDFALL_BOOSTS);
}

class Quests {
    constructor(ctx) {
        this.ctx = ctx;
        this.renown = 0;
        this.slots = new Map();   // poi id -> Slot[] ({ state, expiresTurn, offer? })
        this.active = null;       // the one accepted Quest
    }

    // New game: every haven and village gets its slots, each rolled.
    dealSlots() {
        this.slots = new Map(this.ctx.world.pois
            .filter(poi => poi.type in SLOTS_BY_POI)
            .map(poi => [poi.id, Array.from({ length: SLOTS_BY_POI[poi.type] }, () => this.rollSlot({}))]));
    }

    slotsAt(poi) { return this.slots.get(poi.id); }
    allSlots() { return [...this.slots.values()].flat(); }

    // Puts a slot in a state, with that state's fresh, hidden expiry.
    enterSlotState(slot, state) {
        const [min, max] = SLOT_TURNS[state];
        slot.state = state;
        slot.expiresTurn = this.ctx.turn + Rando.int(min, max);
    }

    // Rolls a slot to one of the two placeholders; whatever offer it held is
    // gone. Returns the slot.
    rollSlot(slot) {
        this.enterSlotState(slot, Rando.bool(SLOT_RANDOM_CHANCE) ? SLOT_STATE.RANDOM : SLOT_STATE.NONE);
        delete slot.offer;
        return slot;
    }

    // On turn advance: every slot whose time has come is rolled again.
    expireSlots() {
        this.allSlots()
            .filter(slot => slot.expiresTurn <= this.ctx.turn)
            .forEach(slot => this.rollSlot(slot));
    }

    // -1 below 0 points, else the highest level whose threshold is met.
    renownLevel() {
        if (this.renown < 0) return -1;
        let level = 0;
        while (level < QUEST_LEVEL_MAX && QUEST_CURVES.RENOWN_FOR_LEVEL(level + 1) <= this.renown) level++;
        return level;
    }

    // Adds (or, negative, takes) renown points; never below RENOWN_FLOOR.
    addRenown(points) {
        this.renown = Math.max(RENOWN_FLOOR, this.renown + points);
    }

    offerLevels() { return offerLevels(this.renownLevel()); }
    canAccept(level) { return offerAcceptable(level, this.renownLevel()); }

    toJSON() {
        return { renown: this.renown, slots: [...this.slots], active: this.active };
    }

    static fromJSON(data, ctx) {
        const quests = new Quests(ctx);
        quests.renown = data.renown;
        quests.slots = new Map(data.slots);
        quests.active = data.active;
        return quests;
    }
}
