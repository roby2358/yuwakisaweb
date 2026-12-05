'use strict';
// quests.js — the quest system's state and arithmetic: renown, the standing
// offer slots of every haven and village, the one active quest, and the level
// curves. Reference: docs/ONTOLOGY.md. The numbers are in config.js.
//
// Loaded before index.js and never reaches into its state: a Quests instance
// receives `questCtx` (built in index.js, like actionCtx), which exposes the
// live world, enemy manager, player and turn through getters.
//
// Both templates are here: Clear (Cleanse, Relieve, Cull), the rules that find
// or make a target around a settlement and tell when the area is clear, and
// Haul (Deliver, Courier), a walk to another settlement; and questTimeout, the
// turn limit every quest carries. Everything that needs a quest's behaviour
// goes through questTemplate(id), never an if on the id. Nothing calls the
// templates or the timeout yet: nothing here works out an offer, accepts one or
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

// ---- Quest data and template dispatch (docs/ONTOLOGY.md §1 "QuestDef") ----
// QUEST_DEFS: id -> { id, nameKey, briefKey, goalKey, template, sources, params,
//   timeout: { travelFactor, base }, goldFactor, tagKey }
// (briefKey: the offer's brief, which takes {anchor}, the anchor settlement
// named; goalKey: the journal's goal line, which takes {base}, the same name,
// and the template's goalFacts; timeout: what the travel turns are multiplied
// by and what is added (questTimeout); goldFactor: what the reward gold is multiplied by;
// tagKey: the text key of the tag beside the quest's name, null for none).
// QUEST_TEMPLATES: template name -> {
//   identify(ctx, def, poi, level): { anchor: {q, r}, anchorPoiId, needsSetup }, or
//     null when the settlement `poi` has nothing to offer; changes nothing on the map
//   identifyAt(ctx, def, base, level): the same for a quest anchored on `base`
//     and no other, or null when there is no target there and no room for one
//   setup(ctx, quest): puts the quest's target on the map
//   goalMet(ctx, quest): bool, a live condition on the world
//   goalFacts(ctx, quest): the live numbers the def's goal line (goalKey)
//     shows beside the anchor, as its text vars }
// ctx is questCtx: the live world, enemy manager (em), player and turn, and
// pathCosts(from), one search from a hex: a Map of hexKey -> the warrior's
// movement cost over the best walking route there, enemies ignored. It holds 0
// for the hex itself and no entry for a hex no route reaches.
const QUEST_DEFS = {};
const QUEST_TEMPLATES = {};

// The behaviour of a quest: its def's template. Throws on an unknown id or template.
function questTemplate(questId) {
    const def = QUEST_DEFS[questId];
    if (!def) throw new Error('unknown quest: ' + questId);
    const template = QUEST_TEMPLATES[def.template];
    if (!template) throw new Error('unknown quest template: ' + def.template);
    return template;
}

// The two timeouts a quest def may carry.
const NORMAL_TIMEOUT = { travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE };
const TIGHT_TIMEOUT = { travelFactor: TIGHT_TRAVEL_FACTOR, base: TIGHT_BASE };

// ---- Timeout (docs/ONTOLOGY.md §4 "Timeout") ----
// Turns a quest accepted at the settlement `source` may run: a multiple of the
// turns its route takes at full MP, plus a base.
function questTimeout(ctx, quest, source) {
    const cost = ctx.pathCosts(source).get(hexKey(quest.anchor.q, quest.anchor.r));
    if (cost === undefined) throw new Error('no route from settlement ' + source.id + ' to the anchor of ' + quest.questId);
    const travel = Math.ceil(cost / PLAYER_MP);
    const { travelFactor, base } = QUEST_DEFS[quest.questId].timeout;
    return travelFactor * travel + base;
}

const SETTLEMENT_POI_TYPES = [POI.HAVEN, POI.VILLAGE];

// Where a quest offered at the settlement `poi` may be anchored: the settlements
// of these types within reach(level) of it that the warrior can walk to from
// it, itself included.
function settlementsInReach(ctx, poi, types, level) {
    const reach = QUEST_CURVES.reach(level);
    const costs = ctx.pathCosts(poi);
    return ctx.world.pois.filter(base =>
        types.includes(base.type) && hexDistance(base.q, base.r, poi.q, poi.r) <= reach && costs.has(hexKey(base.q, base.r)));
}

// What identify returns for a quest anchored on this settlement.
function anchoredOn(base, needsSetup) {
    return { anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup };
}

// ---- Clear template (docs/ONTOLOGY.md §4 "Clear template") ----
// The goal: nothing that passes the def's filter is left within its radius of
// the anchor settlement. A filter is one of CLEAR_FILTERS:
//   matches(ctx, anchor, radius, level): the things that stand against the goal
//   hasRoom(ctx, anchor, radius): setup could put at least one there
//   setup(ctx, anchor, radius, level): puts a level's worth of them there

// The world's hexes within radius of the anchor.
function questHexesAround(ctx, anchor, radius) {
    return hexesInRange(anchor.q, anchor.r, radius)
        .map(coord => ctx.world.getHex(coord.q, coord.r))
        .filter(hex => hex !== undefined);
}

// The hexes within radius of the anchor that setup could shatter.
function questShatterableHexes(ctx, anchor, radius) {
    return questHexesAround(ctx, anchor, radius).filter(hex => ctx.world.canShatter(hex));
}

// The hexes within radius of the anchor setup could put an enemy on. Never a
// haven or village hex: a settlement stays a refuge.
function questFreeHexes(ctx, anchor, radius) {
    return ctx.em.freeHexesAround(ctx.world, anchor.q, anchor.r, radius, ctx.player)
        .filter(h => !ctx.world.isSettlementHex(h));
}

// A filter over enemies. counts(def, level) says whether an enemy of that def
// stands against the goal; setup spawns wildlife around the level's peak tier,
// only of defs that count, at the full threat budget, the way a ruin search
// fills its radius.
function enemyClearFilter(counts) {
    return {
        matches(ctx, anchor, radius, level) {
            return ctx.em.enemies.filter(e =>
                hexDistance(e.q, e.r, anchor.q, anchor.r) <= radius && counts(ctx.em.getDef(e.type), level));
        },
        hasRoom(ctx, anchor, radius) {
            return questFreeHexes(ctx, anchor, radius).length > 0;
        },
        setup(ctx, anchor, radius, level) {
            const defs = ctx.em.creatureDefs;
            const weights = spawnTierWeights(defs, QUEST_CURVES.peakTier(level)).filter(w => counts(defs[w.item], level));
            ctx.em.spawnToThreat(() => Rando.weighted(weights), questFreeHexes(ctx, anchor, radius), QUEST_CURVES.threatBudget(level));
        },
    };
}

const CLEAR_FILTERS = {
    // Cleanse: shattered hexes (a distressed hex is no target). Setup shatters
    // some and leaves chaos among them; WRAITH_CAP is not applied.
    shattered: {
        matches(ctx, anchor, radius, level) {
            return questHexesAround(ctx, anchor, radius).filter(hex => UNSHATTERED_VERSION[hex.terrain] !== undefined);
        },
        hasRoom(ctx, anchor, radius) {
            return questShatterableHexes(ctx, anchor, radius).length > 0;
        },
        setup(ctx, anchor, radius, level) {
            const shatterable = Rando.shuffle(questShatterableHexes(ctx, anchor, radius));
            for (const hex of shatterable.slice(0, QUEST_CURVES.cleanseHexes(level))) ctx.world.shatterHex(hex);
            ctx.em.spawnToThreat(() => Rando.choice(CHAOS_SPAWN_POOL), questFreeHexes(ctx, anchor, radius),
                QUEST_CURVES.threatBudget(level) * CLEANSE_CHAOS_SHARE);
        },
    },
    // Relieve: any enemy at all.
    enemies: enemyClearFilter(() => true),
    // Cull: wildlife at or above the level's peak tier.
    peakWildlife: enemyClearFilter((def, level) => !def.chaosSpawned && def.tier >= QUEST_CURVES.peakTier(level)),
};

// What still stands against a clear quest's goal: its def's matches around the anchor.
function clearRemaining(ctx, quest) {
    const { filter, radius } = QUEST_DEFS[quest.questId].params;
    return filter.matches(ctx, quest.anchor, radius, quest.level);
}

QUEST_TEMPLATES.clear = {
    // A settlement of a type the def anchors on, within reach of `poi` and a
    // walk from it (itself included): one that already has matches if any does,
    // else one where setup has room.
    identify(ctx, def, poi, level) {
        const plans = settlementsInReach(ctx, poi, def.params.anchors, level)
            .map(base => QUEST_TEMPLATES.clear.identifyAt(ctx, def, base, level))
            .filter(plan => plan !== null);
        const withTarget = plans.filter(plan => !plan.needsSetup);
        if (withTarget.length > 0) return Rando.choice(withTarget);
        if (plans.length > 0) return Rando.choice(plans);
        return null;
    },

    // Matches already at this settlement, else room for setup to put some there.
    identifyAt(ctx, def, base, level) {
        const { filter, radius } = def.params;
        if (filter.matches(ctx, base, radius, level).length > 0) return anchoredOn(base, false);
        if (filter.hasRoom(ctx, base, radius)) return anchoredOn(base, true);
        return null;
    },

    setup(ctx, quest) {
        const { filter, radius } = QUEST_DEFS[quest.questId].params;
        filter.setup(ctx, quest.anchor, radius, quest.level);
    },

    // Live: it does not remember what setup made. Later arrivals count against
    // it, and anything that empties the area meets it.
    goalMet(ctx, quest) {
        return clearRemaining(ctx, quest).length === 0;
    },

    // {n}: how many are left.
    goalFacts(ctx, quest) {
        return { n: clearRemaining(ctx, quest).length };
    },
};

QUEST_DEFS.cleanse = { id: 'cleanse', nameKey: 'quest_cleanse', briefKey: 'quest_brief_cleanse', goalKey: 'quest_goal_cleanse', template: 'clear',
    sources: SETTLEMENT_POI_TYPES, timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null,
    params: { filter: CLEAR_FILTERS.shattered, radius: CLEANSE_RADIUS, anchors: SETTLEMENT_POI_TYPES } };
QUEST_DEFS.relieve = { id: 'relieve', nameKey: 'quest_relieve', briefKey: 'quest_brief_relieve', goalKey: 'quest_goal_relieve', template: 'clear',
    sources: SETTLEMENT_POI_TYPES, timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null,
    params: { filter: CLEAR_FILTERS.enemies, radius: RELIEVE_RADIUS, anchors: SETTLEMENT_POI_TYPES } };
QUEST_DEFS.cull = { id: 'cull', nameKey: 'quest_cull', briefKey: 'quest_brief_cull', goalKey: 'quest_goal_cull', template: 'clear',
    sources: [POI.VILLAGE], timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null,
    params: { filter: CLEAR_FILTERS.peakWildlife, radius: CULL_RADIUS, anchors: [POI.VILLAGE] } };

// ---- Haul template (docs/ONTOLOGY.md §4 "Haul template") ----
// The goal: the warrior stands on the dropoff hex, another settlement within
// reach of the source.
QUEST_TEMPLATES.haul = {
    // A random haven or village within reach of `poi` and a walk from it, never
    // `poi` itself.
    identify(ctx, def, poi, level) {
        const dropoffs = settlementsInReach(ctx, poi, SETTLEMENT_POI_TYPES, level).filter(base => base.id !== poi.id);
        if (dropoffs.length === 0) return null;
        return anchoredOn(Rando.choice(dropoffs), false);
    },

    // A dropoff is always there to deliver to.
    identifyAt(ctx, def, base, level) {
        return anchoredOn(base, false);
    },

    // Nothing to put on the map: the parcel is implied by the active quest.
    setup(ctx, quest) {},

    goalMet(ctx, quest) {
        return ctx.player.q === quest.anchor.q && ctx.player.r === quest.anchor.r;
    },

    // Nothing to count: the goal line names the dropoff and no more.
    goalFacts(ctx, quest) { return {}; },
};

QUEST_DEFS.deliver = { id: 'deliver', nameKey: 'quest_deliver', briefKey: 'quest_brief_deliver', goalKey: 'quest_goal_deliver', template: 'haul',
    sources: SETTLEMENT_POI_TYPES, timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null, params: {} };
QUEST_DEFS.courier = { ...QUEST_DEFS.deliver, id: 'courier', nameKey: 'quest_courier', briefKey: 'quest_brief_courier',
    timeout: TIGHT_TIMEOUT, goldFactor: TIGHT_GOLD_FACTOR, tagKey: 'quest_tag_tight' };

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
