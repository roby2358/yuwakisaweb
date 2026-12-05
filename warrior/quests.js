'use strict';
// quests.js — the quest system's state and arithmetic: renown, the standing
// offer slots of every haven and village, the one active quest, and the level
// curves. Reference: docs/ONTOLOGY.md. The numbers are at the top of this file.
//
// Loaded before index.js and never reaches into its state: a Quests instance
// receives `questCtx` (built in index.js, like actionCtx), which exposes the
// live world, enemy manager, player and turn through getters.
//
// The templates are here: Clear (Cleanse, Relieve, Cull), the rules that find
// or make a target around a settlement and tell when the area is clear,
// Haul (Deliver, Courier), a walk to another settlement, and Fetch (Fetch,
// Gather, Rescue), out to marked hexes and back to the giver; and questTimeout, the
// turn limit every quest carries. Everything that needs a quest's behaviour
// goes through questTemplate(id), never an if on the id. The Quests class runs
// a quest's life: a settlement's 'random' slots become offers when they are read
// there (offersAt), an offer is accepted (accept), and the active quest is
// completed and paid (checkQuest), given up (abandon) or lapses (checkTimeout).
// It writes no log line and opens no dialog: each of those returns what
// happened, and index.js says it.

// Enemy AI
const QUEST_LEVEL_MAX = 10;          // lowest is 0
const RENOWN_FLOOR = -1;             // points; reads as renown level -1
const SLOTS_BY_POI = { [POI.HAVEN]: 3, [POI.VILLAGE]: 2 };
const SLOT_RANDOM_CHANCE = 0.17;     // a rolled slot is 'random', else 'none'
const OFFER_TURNS = [45, 75];        // how long a slot keeps its state; ranges, so slots drift apart
const RANDOM_TURNS = [45, 75];
const NONE_TURNS = [15, 25];
const WORDING_RANGE = 1000;          // an offer's wording is 0..this-1, wrapped to the brief's variants

// The boost a windfall adds to an offer's reward level; weights are percentages.
const WINDFALL_BOOSTS = [
    { item: 0, weight: 62 },
    { item: 1, weight: 20 },
    { item: 2, weight: 10 },
    { item: 3, weight: 5 },
    { item: 4, weight: 2 },
    { item: 5, weight: 1 },
];

// Enemy AI
const LOW_REACH = 10;                // hexes of reach at levels 0 and 1
const POI_SPAN = POI_MIN_DIST + 1;   // hexes of reach per level, from level 2
const MAP_REACH_LEVEL = 9;           // from here reach is unlimited
const CLEANSE_RADIUS = 3;            // matches SHATTER_RADIUS and SETTLEMENT_REWARD_RADIUS
const RELIEVE_RADIUS = 3;
const CULL_RADIUS = 5;
const CLEANSE_HEX_BASE = 4;
const CLEANSE_CHAOS_SHARE = 0.5;     // of the threat budget
const THREAT_BASE = 6;               // summed attack at level 0
const THREAT_GROWTH = 1.4;           // per level
const GOLD_BASE = 10;
const GOLD_POWER = 1.5;
const ITEM_CHANCE_PER_LEVEL = 0.04;
const QUESTS_PER_LEVEL = 3;          // sets RENOWN_FOR_LEVEL
const TIMEOUT_TRAVEL_FACTOR = 10;
const TIMEOUT_BASE = 50;
const TIGHT_TRAVEL_FACTOR = 2;       // Courier
const TIGHT_BASE = 5;
const TIGHT_GOLD_FACTOR = 1.5;
const FETCH_MIN_REACH_SHARE = 0.5;   // a pickup lies from this share of the reach out to the reach
const FETCH_GUARD_SHARES = [0, 0.5, 1];   // of the threat budget; one is drawn per offer, never shown
const FETCH_GUARD_RADIUS = 2;        // hexes around a pickup its guard is spawned in
const GATHER_BASE = 2;               // pickups of a level 0 Gather
const GATHER_LEVELS_PER_ITEM = 2;    // quest levels per pickup more
const RESCUE_GUARD_SHARES = [0.5, 1];     // of the threat budget; a Rescue is never unguarded
const RESCUE_RADIUS = 2;             // hexes around a stranded party that must hold no enemy before it will come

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
        if (level < 2) return LOW_REACH;
        return level * POI_SPAN;
    },
    threatBudget(level) { return Math.round(THREAT_BASE * Math.pow(THREAT_GROWTH, level)); },
    peakTier(level) { return Math.min(NUM_CREATURE_TIERS - 1, level + 1); },
    cleanseHexes(level) { return CLEANSE_HEX_BASE + level; },
    // How many pickups a Gather has.
    gatherCount(level) { return GATHER_BASE + Math.floor(level / GATHER_LEVELS_PER_ITEM); },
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

// ---- Quest data and template dispatch (docs/ONTOLOGY.md §1 "QuestDef") ----
// QUEST_DEFS: id -> { id, nameKey, briefKey, goalKey, template, sources, params,
//   timeout: { travelFactor, base }, goldFactor, tagKey, countKey }
// (briefKey: the offer's brief, which takes {anchor}, the anchor settlement
// named; goalKey: the journal's goal line, which takes {base}, the same name,
// and the template's goalFacts; timeout: what the travel turns are multiplied
// by and what is added (questTimeout); goldFactor: what the reward gold is multiplied by;
// tagKey: the text key of the tag beside the quest's name, null for none;
// countKey: the text key of the words that open the offer card's distance
// line with the count of the hexes the quest leads out to, as {n}, null for a
// card that names no count).
// QUEST_TEMPLATES: template name -> {
//   identify(gctx, def, poi, level): { anchor: {q, r}, anchorPoiId, needsSetup }, or
//     null when the settlement `poi` has nothing to offer; changes nothing on the map
//     (a template may add fields of its own to the offer: Fetch's pickups and guard)
//   identifyAt(gctx, def, offer): the same for a standing offer, on its own
//     anchor and no other, with whatever accept adds to the offer to make the
//     quest; null when its target is gone and there is no room for one
//   setup(gctx, quest): puts the quest's target on the map
//   advance(gctx, quest): records what the warrior has just done toward the goal
//     (a pickup taken) and returns a log line for each thing, [{ key, vars }]
//   goalMet(gctx, quest): bool, a live condition on the world and the quest
//   goalKey(quest): the text key of the journal's goal line as things stand
//   goalFacts(gctx, quest): the live numbers that line shows beside the
//     anchor, as its text vars
//   rangeHexes(quest): how many hexes around each marked hex the goal watches,
//     0 when it is the hex alone
//   markHexes(quest): the hexes the active quest sends the warrior to next: the
//     map marks each and the journal measures to the nearest
//   figureHexes(quest): the hexes the map draws a figure on (someone waiting
//     there), where the hex is visible or revealed
//   destinations(offer): the hexes the quest leads out to from its source: the
//     timeout is measured to the farthest by path, the card to the farthest by distance
//   tripLegs: how many times that path is walked (1 one way, 2 out and back) }
// gctx is questCtx: the live world, enemy manager (em), player, victory and turn, and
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
// turns its route takes at full MP (the path to its farthest destination, walked
// tripLegs times), plus a base.
function questTimeout(gctx, quest, source) {
    const template = questTemplate(quest.questId);
    const costs = gctx.pathCosts(source);
    const legCosts = template.destinations(quest).map(hex => costs.get(hexKey(hex.q, hex.r)));
    if (legCosts.includes(undefined)) throw new Error('no route from settlement ' + source.id + ' to where ' + quest.questId + ' leads');
    const travel = Math.ceil(template.tripLegs * Math.max(...legCosts) / PLAYER_MP);
    const { travelFactor, base } = QUEST_DEFS[quest.questId].timeout;
    return travelFactor * travel + base;
}

const SETTLEMENT_POI_TYPES = [POI.HAVEN, POI.VILLAGE];

// Where a quest offered at the settlement `poi` may be anchored: the settlements
// of these types within reach(level) of it that the warrior can walk to from
// it, itself included.
function settlementsInReach(gctx, poi, types, level) {
    const reach = QUEST_CURVES.reach(level);
    const costs = gctx.pathCosts(poi);
    return gctx.world.pois.filter(base =>
        types.includes(base.type) && hexDistance(base.q, base.r, poi.q, poi.r) <= reach && costs.has(hexKey(base.q, base.r)));
}

// What identify returns for a quest anchored on this settlement.
function anchoredOn(base, needsSetup) {
    return { anchor: { q: base.q, r: base.r }, anchorPoiId: base.id, needsSetup };
}

// Whether the warrior stands on this hex.
function warriorOn(gctx, hex) {
    return gctx.player.q === hex.q && gctx.player.r === hex.r;
}

// What a template whose quest is about its anchor hex alone gives: the anchor is
// the one hex it marks and leads to, its goal line is the def's, and nothing is
// recorded along the way.
const ANCHOR_ONLY = {
    advance(gctx, quest) { return []; },
    goalKey(quest) { return QUEST_DEFS[quest.questId].goalKey; },
    markHexes(quest) { return [quest.anchor]; },
    figureHexes(quest) { return []; },
    destinations(offer) { return [offer.anchor]; },
    tripLegs: 1,
};

// The spawn weights of wildlife around the level's peak tier.
function questWildlifeWeights(gctx, level) {
    return spawnTierWeights(gctx.em.creatureDefs, QUEST_CURVES.peakTier(level));
}

// ---- Clear template (docs/ONTOLOGY.md §4 "Clear template") ----
// The goal: nothing that passes the def's filter is left within its radius of
// the anchor settlement. A filter is one of CLEAR_FILTERS:
//   matches(gctx, anchor, radius, level): the things that stand against the goal
//   hasRoom(gctx, anchor, radius): setup could put at least one there
//   setup(gctx, anchor, radius, level): puts a level's worth of them there

// The world's hexes within radius of the anchor.
function questHexesAround(gctx, anchor, radius) {
    return hexesInRange(anchor.q, anchor.r, radius)
        .map(coord => gctx.world.getHex(coord.q, coord.r))
        .filter(hex => hex !== undefined);
}

// The hexes within radius of the anchor that setup could shatter.
function questShatterableHexes(gctx, anchor, radius) {
    return questHexesAround(gctx, anchor, radius).filter(hex => gctx.world.canShatter(hex));
}

// The hexes within radius of the anchor setup could put an enemy on. Never a
// haven or village hex: a settlement stays a refuge.
function questFreeHexes(gctx, anchor, radius) {
    return gctx.em.freeHexesAround(gctx.world, anchor.q, anchor.r, radius, gctx.player)
        .filter(h => !gctx.world.isSettlementHex(h));
}

// A filter over enemies. counts(def, level) says whether an enemy of that def
// stands against the goal; setup spawns wildlife around the level's peak tier,
// only of defs that count, at the full threat budget, the way a ruin search
// fills its radius.
function enemyClearFilter(counts) {
    return {
        matches(gctx, anchor, radius, level) {
            return gctx.em.enemies.filter(e =>
                hexDistance(e.q, e.r, anchor.q, anchor.r) <= radius && counts(gctx.em.getDef(e.type), level));
        },
        hasRoom(gctx, anchor, radius) {
            return questFreeHexes(gctx, anchor, radius).length > 0;
        },
        setup(gctx, anchor, radius, level) {
            const weights = questWildlifeWeights(gctx, level).filter(w => counts(gctx.em.creatureDefs[w.item], level));
            gctx.em.spawnToThreat(() => Rando.weighted(weights), questFreeHexes(gctx, anchor, radius), QUEST_CURVES.threatBudget(level));
        },
    };
}

const CLEAR_FILTERS = {
    // Cleanse: shattered hexes (a distressed hex is no target). Setup shatters
    // some and leaves chaos among them; WRAITH_CAP is not applied.
    shattered: {
        matches(gctx, anchor, radius, level) {
            return questHexesAround(gctx, anchor, radius).filter(hex => UNSHATTERED_VERSION[hex.terrain] !== undefined);
        },
        hasRoom(gctx, anchor, radius) {
            return questShatterableHexes(gctx, anchor, radius).length > 0;
        },
        setup(gctx, anchor, radius, level) {
            const shatterable = Rando.shuffle(questShatterableHexes(gctx, anchor, radius));
            for (const hex of shatterable.slice(0, QUEST_CURVES.cleanseHexes(level))) gctx.world.shatterHex(hex);
            gctx.em.spawnToThreat(() => Rando.choice(CHAOS_SPAWN_POOL), questFreeHexes(gctx, anchor, radius),
                QUEST_CURVES.threatBudget(level) * CLEANSE_CHAOS_SHARE);
        },
    },
    // Relieve: any enemy at all.
    enemies: enemyClearFilter(() => true),
    // Cull: wildlife at or above the level's peak tier.
    peakWildlife: enemyClearFilter((def, level) => !def.chaosSpawned && def.tier >= QUEST_CURVES.peakTier(level)),
};

// What still stands against a clear quest's goal: its def's matches around the anchor.
function clearRemaining(gctx, quest) {
    const { filter, radius } = QUEST_DEFS[quest.questId].params;
    return filter.matches(gctx, quest.anchor, radius, quest.level);
}

// A clear quest of this def and level anchored on this settlement: matches
// already there, else room for setup to put some there, else null.
function clearPlanAt(gctx, def, base, level) {
    const { filter, radius } = def.params;
    if (filter.matches(gctx, base, radius, level).length > 0) return anchoredOn(base, false);
    if (filter.hasRoom(gctx, base, radius)) return anchoredOn(base, true);
    return null;
}

QUEST_TEMPLATES.clear = {
    ...ANCHOR_ONLY,

    // A settlement of a type the def anchors on, within reach of `poi` and a
    // walk from it (itself included): one that already has matches if any does,
    // else one where setup has room.
    identify(gctx, def, poi, level) {
        const plans = settlementsInReach(gctx, poi, def.params.anchors, level)
            .map(base => clearPlanAt(gctx, def, base, level))
            .filter(plan => plan !== null);
        const withTarget = plans.filter(plan => !plan.needsSetup);
        if (withTarget.length > 0) return Rando.choice(withTarget);
        if (plans.length > 0) return Rando.choice(plans);
        return null;
    },

    // The offer's own settlement, looked at again.
    identifyAt(gctx, def, offer) {
        return clearPlanAt(gctx, def, gctx.world.poiById(offer.anchorPoiId), offer.level);
    },

    setup(gctx, quest) {
        const { filter, radius } = QUEST_DEFS[quest.questId].params;
        filter.setup(gctx, quest.anchor, radius, quest.level);
    },

    // Live: it does not remember what setup made. Later arrivals count against
    // it, and anything that empties the area meets it.
    goalMet(gctx, quest) {
        return clearRemaining(gctx, quest).length === 0;
    },

    // {n}: how many are left.
    goalFacts(gctx, quest) {
        return { n: clearRemaining(gctx, quest).length };
    },
    rangeHexes(quest) { return QUEST_DEFS[quest.questId].params.radius; },
};

QUEST_DEFS.cleanse = { id: 'cleanse', nameKey: 'quest_cleanse', briefKey: 'quest_brief_cleanse', goalKey: 'quest_goal_cleanse', template: 'clear',
    sources: SETTLEMENT_POI_TYPES, timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null, countKey: null,
    params: { filter: CLEAR_FILTERS.shattered, radius: CLEANSE_RADIUS, anchors: SETTLEMENT_POI_TYPES } };
QUEST_DEFS.relieve = { id: 'relieve', nameKey: 'quest_relieve', briefKey: 'quest_brief_relieve', goalKey: 'quest_goal_relieve', template: 'clear',
    sources: SETTLEMENT_POI_TYPES, timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null, countKey: null,
    params: { filter: CLEAR_FILTERS.enemies, radius: RELIEVE_RADIUS, anchors: SETTLEMENT_POI_TYPES } };
QUEST_DEFS.cull = { id: 'cull', nameKey: 'quest_cull', briefKey: 'quest_brief_cull', goalKey: 'quest_goal_cull', template: 'clear',
    sources: [POI.VILLAGE], timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null, countKey: null,
    params: { filter: CLEAR_FILTERS.peakWildlife, radius: CULL_RADIUS, anchors: [POI.VILLAGE] } };

// ---- Haul template (docs/ONTOLOGY.md §4 "Haul template") ----
// The goal: the warrior stands on the dropoff hex, another settlement within
// reach of the source.
QUEST_TEMPLATES.haul = {
    ...ANCHOR_ONLY,

    // A random haven or village within reach of `poi` and a walk from it, never
    // `poi` itself.
    identify(gctx, def, poi, level) {
        const dropoffs = settlementsInReach(gctx, poi, SETTLEMENT_POI_TYPES, level).filter(base => base.id !== poi.id);
        if (dropoffs.length === 0) return null;
        return anchoredOn(Rando.choice(dropoffs), false);
    },

    // A dropoff is always there to deliver to.
    identifyAt(gctx, def, offer) {
        return anchoredOn(gctx.world.poiById(offer.anchorPoiId), false);
    },

    // Nothing to put on the map: the parcel is implied by the active quest.
    setup(gctx, quest) {},

    goalMet(gctx, quest) {
        return warriorOn(gctx, quest.anchor);
    },

    // Nothing to count: the goal line names the dropoff and no more.
    goalFacts(gctx, quest) { return {}; },
    rangeHexes(quest) { return 0; },
};

QUEST_DEFS.deliver = { id: 'deliver', nameKey: 'quest_deliver', briefKey: 'quest_brief_deliver', goalKey: 'quest_goal_deliver', template: 'haul',
    sources: SETTLEMENT_POI_TYPES, timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null, countKey: null, params: {} };
QUEST_DEFS.courier = { ...QUEST_DEFS.deliver, id: 'courier', nameKey: 'quest_courier', briefKey: 'quest_brief_courier',
    timeout: TIGHT_TIMEOUT, goldFactor: TIGHT_GOLD_FACTOR, tagKey: 'quest_tag_tight' };

// ---- Fetch template (docs/ONTOLOGY.md §4 "Fetch template") ----
// The goal: every pickup, a marked hex within reach of the giver, has been
// stepped on, and the warrior is back on the giver's hex. The anchor is the
// giver. A def's params:
//   pickupCount(level): how many pickups the quest has
//   guardShares: the shares of the threat budget the guard is drawn from
//   guardMinDistance: the guard is spawned no nearer a pickup than this (0: its
//     own hex may hold one; 1: the hex is left free for the warrior to step on)
//   clearRadius: a pickup is taken only with no enemy within this many hexes of
//     it (0: stepping on the hex is enough, since no enemy shares the warrior's hex)
//   goalCount(gctx, quest): the {n} of the goal line while a pickup is left
//   figures(quest): the hexes the map draws a figure on
//   returnKey: the goal line once every pickup is taken; takenKey: the log line
//     of a pickup taken; blockedKey: the log line of a pickup stepped on with an
//     enemy within the clear radius, said at most once a turn (null where the
//     clear radius is 0 and that cannot happen)

// A hex a pickup may lie on: passable, no POI, no prize, and a walk from the
// giver (`costs`: the path costs from the giver).
function fetchPickupUsable(gctx, hex, costs) {
    return gctx.world.isPassable(hex) && !hex.poi && !(hex.goldDeposit > 0) && !hex.skillGem && !hex.magicItem
        && costs.has(hexKey(hex.q, hex.r));
}

// How far from the giver a pickup of this level lies: { min, max } in hexes.
// Unlimited reach counts as MAP_REACH_LEVEL x POI_SPAN for the lower bound.
function fetchDistanceBounds(level) {
    const reach = QUEST_CURVES.reach(level);
    const nominal = reach === Infinity ? MAP_REACH_LEVEL * POI_SPAN : reach;
    return { min: FETCH_MIN_REACH_SHARE * nominal, max: reach };
}

// The pickups of an active quest not yet taken.
function fetchPickupsLeft(quest) {
    return quest.pickups.filter((pickup, i) => !quest.taken[i]);
}

// The enemies within radius of a hex.
function fetchEnemiesNear(gctx, hex, radius) {
    return gctx.em.enemies.filter(e => hexDistance(e.q, e.r, hex.q, hex.r) <= radius);
}

// How many enemies stand within the def's clear radius of a pickup not yet
// taken: what keeps a Rescue's party where it is.
function fetchEnemiesInTheWay(gctx, quest) {
    const { clearRadius } = QUEST_DEFS[quest.questId].params;
    return gctx.em.enemies.filter(e => fetchPickupsLeft(quest).some(pickup => hexDistance(e.q, e.r, pickup.q, pickup.r) <= clearRadius)).length;
}

QUEST_TEMPLATES.fetch = {
    // Pickups drawn among the usable hexes in the level's band around `poi`,
    // and the guard share, rolled here once and never shown. Null when the band
    // has too few hexes.
    identify(gctx, def, poi, level) {
        const { min, max } = fetchDistanceBounds(level);
        const costs = gctx.pathCosts(poi);
        const hexes = [...costs.keys()].map(key => gctx.world.hexes.get(key)).filter(hex => {
            const distance = hexDistance(hex.q, hex.r, poi.q, poi.r);
            return distance >= min && distance <= max && fetchPickupUsable(gctx, hex, costs);
        });
        const count = def.params.pickupCount(level);
        if (hexes.length < count) return null;
        const pickups = Rando.shuffle(hexes).slice(0, count).map(hex => ({ q: hex.q, r: hex.r }));
        const guard = Rando.choice(def.params.guardShares);
        return { ...anchoredOn(poi, guard > 0), pickups, guard };
    },

    // The offer's own pickups, looked at again: null when one is no longer
    // usable. Accept gets the quest's `taken` from here, one flag per pickup,
    // and `blockedTurn`, the turn its blocked line was last said (null: never).
    identifyAt(gctx, def, offer) {
        const giver = gctx.world.poiById(offer.anchorPoiId);
        const costs = gctx.pathCosts(giver);
        if (!offer.pickups.every(pickup => fetchPickupUsable(gctx, gctx.world.getHex(pickup.q, pickup.r), costs))) return null;
        return { ...anchoredOn(giver, offer.guard > 0), taken: offer.pickups.map(() => false), blockedTurn: null };
    },

    // Wildlife around the level's peak tier near each pickup, the guard's share
    // of the threat budget split over the pickups, at least one creature each,
    // none nearer the pickup than the def's guardMinDistance.
    setup(gctx, quest) {
        const { guardMinDistance } = QUEST_DEFS[quest.questId].params;
        const weights = questWildlifeWeights(gctx, quest.level);
        const budget = QUEST_CURVES.threatBudget(quest.level) * quest.guard / quest.pickups.length;
        for (const pickup of quest.pickups) {
            const hexes = questFreeHexes(gctx, pickup, FETCH_GUARD_RADIUS)
                .filter(h => hexDistance(h.q, h.r, pickup.q, pickup.r) >= guardMinDistance);
            gctx.em.spawnToThreat(() => Rando.weighted(weights), hexes, budget);
        }
    },

    // The warrior on a pickup hex not yet taken takes it, where no enemy stands
    // within the def's clear radius; where one does, the def's blocked line is
    // said instead, once a turn at most.
    advance(gctx, quest) {
        const { clearRadius, takenKey, blockedKey } = QUEST_DEFS[quest.questId].params;
        const lines = [];
        quest.pickups.forEach((pickup, i) => {
            if (quest.taken[i] || !warriorOn(gctx, pickup)) return;
            if (fetchEnemiesNear(gctx, pickup, clearRadius).length > 0) {
                if (quest.blockedTurn === gctx.turn) return;
                quest.blockedTurn = gctx.turn;
                lines.push({ key: blockedKey, vars: {} });
                return;
            }
            quest.taken[i] = true;
            lines.push({ key: takenKey, vars: {} });
        });
        return lines;
    },

    goalMet(gctx, quest) {
        return fetchPickupsLeft(quest).length === 0 && warriorOn(gctx, quest.anchor);
    },

    // The def's goal line while a pickup is left, then its return line.
    goalKey(quest) {
        const def = QUEST_DEFS[quest.questId];
        return fetchPickupsLeft(quest).length > 0 ? def.goalKey : def.params.returnKey;
    },

    // {n}: the def's count while a pickup is left (the pickups left, or for a
    // Rescue the enemies in the way); nothing once the line reads "return to".
    goalFacts(gctx, quest) {
        return fetchPickupsLeft(quest).length > 0 ? { n: QUEST_DEFS[quest.questId].params.goalCount(gctx, quest) } : {};
    },

    // A pickup is watched to the def's clear radius; the giver's hex stands alone.
    rangeHexes(quest) {
        return fetchPickupsLeft(quest).length > 0 ? QUEST_DEFS[quest.questId].params.clearRadius : 0;
    },

    // Every pickup not yet taken, then the giver.
    markHexes(quest) {
        const left = fetchPickupsLeft(quest);
        return left.length > 0 ? left : [quest.anchor];
    },

    figureHexes(quest) { return QUEST_DEFS[quest.questId].params.figures(quest); },

    destinations(offer) { return offer.pickups; },
    tripLegs: 2,
};

QUEST_DEFS.fetch = { id: 'fetch', nameKey: 'quest_fetch', briefKey: 'quest_brief_fetch', goalKey: 'quest_goal_fetch', template: 'fetch',
    sources: SETTLEMENT_POI_TYPES, timeout: NORMAL_TIMEOUT, goldFactor: 1, tagKey: null, countKey: null,
    params: { pickupCount: level => 1, guardShares: FETCH_GUARD_SHARES, guardMinDistance: 0, clearRadius: 0,
        goalCount: (gctx, quest) => fetchPickupsLeft(quest).length, figures: quest => [],
        returnKey: 'quest_goal_fetch_return', takenKey: 'log_quest_fetch_taken', blockedKey: null } };
// Gather: a Fetch with more pickups as the level rises, taken in any order; its
// card names how many.
QUEST_DEFS.gather = { ...QUEST_DEFS.fetch, id: 'gather', nameKey: 'quest_gather', briefKey: 'quest_brief_gather', goalKey: 'quest_goal_gather',
    countKey: 'quest_card_gather_count',
    params: { ...QUEST_DEFS.fetch.params, pickupCount: QUEST_CURVES.gatherCount,
        returnKey: 'quest_goal_gather_return', takenKey: 'log_quest_gather_taken' } };
// Rescue: a Fetch whose pickup is a stranded party. It always has a guard, which
// leaves the party's own hex free; the party is taken only with no enemy within
// RESCUE_RADIUS, the goal line counts the enemies in the way, and the map draws
// a figure on the hex until it is taken. The party is no entity: nothing can
// harm it and no enemy sees it.
QUEST_DEFS.rescue = { ...QUEST_DEFS.fetch, id: 'rescue', nameKey: 'quest_rescue', briefKey: 'quest_brief_rescue', goalKey: 'quest_goal_rescue',
    params: { ...QUEST_DEFS.fetch.params, guardShares: RESCUE_GUARD_SHARES, guardMinDistance: 1, clearRadius: RESCUE_RADIUS,
        goalCount: fetchEnemiesInTheWay, figures: fetchPickupsLeft,
        returnKey: 'quest_goal_rescue_return', takenKey: 'log_quest_rescue_taken', blockedKey: 'log_quest_rescue_blocked' } };

// ---- Rewards (docs/ONTOLOGY.md §4 "Complete", "Abandon and timeout") ----
// What completing an offer or a quest pays, at its reward level: the one
// source for what an offer card shows and what complete() pays. magicItem says
// whether a magic item comes with it; which item is rolled on completion.
function questRewards(offer) {
    const L = offer.rewardLevel;
    return {
        gold: Math.round(QUEST_CURVES.rewardGold(L) * QUEST_DEFS[offer.questId].goldFactor),
        renown: QUEST_CURVES.rewardRenown(L),
        sp: QUEST_CURVES.rewardSP(L),
        magicItem: offer.magicItem,
    };
}

// The renown an abandon or a lapse costs: the reward renown of the quest's
// real level, whatever a windfall added to its rewards.
function questAbandonCost(offer) {
    return QUEST_CURVES.rewardRenown(offer.level);
}

// ---- The generator (docs/ONTOLOGY.md §4 "Working out an offer", "Windfall") ----
// Makes the offers: which quest levels a warrior is offered, which of them can be
// taken, and one offer for a settlement. It reads the world through gctx and
// changes nothing on the map.
class QuestGenerator {
    constructor(gctx) {
        this.gctx = gctx;
    }

    // The quest levels a warrior of renown level R is offered: R and one either
    // side, clamped to 0..QUEST_LEVEL_MAX, duplicates dropped, ascending.
    static offerLevels(R) {
        const clamped = [R - 1, R, R + 1].map(level => Math.max(0, Math.min(QUEST_LEVEL_MAX, level)));
        return [...new Set(clamped)];
    }

    // An offer of this level can be accepted at renown level R. The level above is
    // shown but locked, and a warrior at -1 can still take level 0.
    static offerAcceptable(level, R) {
        return level <= Math.max(0, R);
    }

    // What a windfall adds to an offer's reward level: usually 0.
    static windfallBoost() {
        return Rando.weighted(WINDFALL_BOOSTS);
    }

    // One offer for the settlement `poi`, at a level drawn from `levels`: the
    // first quest, in random order, that the settlement may offer, that
    // identifies a target, and that no standing offer (`standing`, the offers
    // the settlement already holds) has on the same anchor. Null when there is
    // none. The reward level, the wording and whether a magic item comes with it
    // are rolled here, once, and kept.
    workOutOffer(poi, levels, standing) {
        const level = Rando.choice(levels);
        const defs = Object.values(QUEST_DEFS).filter(def => def.sources.includes(poi.type));
        for (const def of Rando.shuffle(defs)) {
            const found = questTemplate(def.id).identify(this.gctx, def, poi, level);
            if (!found) continue;
            if (standing.some(o => o.questId === def.id && o.anchorPoiId === found.anchorPoiId)) continue;
            const rewardLevel = level + QuestGenerator.windfallBoost();
            return { questId: def.id, level, rewardLevel, wording: Rando.int(0, WORDING_RANGE - 1),
                magicItem: Rando.bool(QUEST_CURVES.rewardItemChance(rewardLevel)), ...found };
        }
        return null;
    }
}

// The refusal accept() gives when an offer's target is gone and none can be set up.
const WHY_QUEST_WITHDRAWN = 'why_quest_withdrawn';

class Quests {
    constructor(gctx) {
        this.gctx = gctx;
        this.generator = new QuestGenerator(gctx);
        this.renown = 0;
        this.slots = new Map();   // poi id -> Slot[] ({ state, expiresTurn, offer? })
        this.active = null;       // the one accepted Quest
    }

    // New game: every haven and village gets its slots, each rolled.
    dealSlots() {
        this.slots = new Map(this.gctx.world.pois
            .filter(poi => poi.type in SLOTS_BY_POI)
            .map(poi => [poi.id, Array.from({ length: SLOTS_BY_POI[poi.type] }, () => this.rollSlot({}))]));
    }

    slotsAt(poi) { return this.slots.get(poi.id); }
    allSlots() { return [...this.slots.values()].flat(); }

    // Puts a slot in a state, with that state's fresh, hidden expiry.
    enterSlotState(slot, state) {
        const [min, max] = SLOT_TURNS[state];
        slot.state = state;
        slot.expiresTurn = this.gctx.turn + Rando.int(min, max);
    }

    // Rolls a slot to one of the two placeholders; whatever offer it held is
    // gone. Returns the slot.
    rollSlot(slot) {
        this.enterSlotState(slot, Rando.bool(SLOT_RANDOM_CHANCE) ? SLOT_STATE.RANDOM : SLOT_STATE.NONE);
        delete slot.offer;
        return slot;
    }

    // An accepted or withdrawn offer leaves its slot empty ('none') for a spell,
    // so a new quest does not follow it at once. Returns the slot.
    emptySlot(slot) {
        this.enterSlotState(slot, SLOT_STATE.NONE);
        delete slot.offer;
        return slot;
    }

    // On turn advance: every slot whose time has come is rolled again.
    expireSlots() {
        this.allSlots()
            .filter(slot => slot.expiresTurn <= this.gctx.turn)
            .forEach(slot => this.rollSlot(slot));
    }

    // -1 below 0 points, else the highest level whose threshold is met.
    renownLevel() {
        if (this.renown < 0) return -1;
        let level = 0;
        while (level < QUEST_LEVEL_MAX && QUEST_CURVES.RENOWN_FOR_LEVEL(level + 1) <= this.renown) level++;
        return level;
    }

    // The next renown level and the points still needed to reach it:
    // { level, points }, or null at the top level. Below 0 points it counts to level 0.
    renownNextLevel() {
        const level = this.renownLevel();
        if (level >= QUEST_LEVEL_MAX) return null;
        return { level: level + 1, points: QUEST_CURVES.RENOWN_FOR_LEVEL(level + 1) - this.renown };
    }

    // Adds (or, negative, takes) renown points; never below RENOWN_FLOOR.
    addRenown(points) {
        this.renown = Math.max(RENOWN_FLOOR, this.renown + points);
    }

    offerLevels() { return QuestGenerator.offerLevels(this.renownLevel()); }
    canAccept(level) { return QuestGenerator.offerAcceptable(level, this.renownLevel()); }

    // The warrior is on the POI's hex.
    isAt(poi) { return warriorOn(this.gctx, poi); }

    // ---- Offers (docs/ONTOLOGY.md §4 "Opening the offer panel", "Working out an offer") ----

    // The offers of the settlement the warrior is at: its slots in state
    // 'offer', after every 'random' slot has become a concrete offer, or 'none'
    // where nothing can be offered. Changes nothing on the map.
    offersAt(poi) {
        if (!this.isAt(poi)) throw new Error('offers are read only at the settlement');
        const slots = this.slotsAt(poi);
        for (const slot of slots.filter(s => s.state === SLOT_STATE.RANDOM)) {
            const standing = slots.filter(s => s.state === SLOT_STATE.OFFER).map(s => s.offer);
            const offer = this.generator.workOutOffer(poi, this.offerLevels(), standing);
            this.enterSlotState(slot, offer ? SLOT_STATE.OFFER : SLOT_STATE.NONE);
            if (offer) slot.offer = offer;
        }
        return slots.filter(s => s.state === SLOT_STATE.OFFER);
    }

    // ---- Accept (docs/ONTOLOGY.md §4 "Accept") ----

    // Why this settlement's offer cannot be accepted now: a text key, or null when it can.
    whyNotAccept(poi, offer) {
        if (!this.isAt(poi)) return 'why_quest_not_here';
        if (this.active) return 'why_quest_active';
        if (!this.canAccept(offer.level)) return 'why_quest_locked';
        return null;
    }

    // Accepts the offer in a slot of the settlement `poi`. Returns { accepted:
    // true, quest, turns } (turns: its timeout from now), or { accepted: false,
    // why: text key, offer }. The target is identified again at the anchor: an
    // offer with no target left and no room to set one up is withdrawn, its
    // slot emptied.
    accept(poi, slot) {
        if (!this.slotsAt(poi).includes(slot)) throw new Error('accept on a slot that is not one of settlement ' + poi.id);
        if (slot.state !== SLOT_STATE.OFFER) throw new Error('accept on a slot in state ' + slot.state);
        const offer = slot.offer;
        const why = this.whyNotAccept(poi, offer);
        if (why) return { accepted: false, why, offer };

        const gctx = this.gctx;
        const template = questTemplate(offer.questId);
        const found = template.identifyAt(gctx, QUEST_DEFS[offer.questId], offer);
        if (!found) {
            this.emptySlot(slot);
            return { accepted: false, why: WHY_QUEST_WITHDRAWN, offer };
        }

        const quest = { ...offer, ...found, sourcePoiId: poi.id };
        if (quest.needsSetup) template.setup(gctx, quest);
        const turns = questTimeout(gctx, quest, poi);
        quest.timeoutTurn = gctx.turn + turns;
        this.active = quest;
        this.emptySlot(slot);
        return { accepted: true, quest, turns };
    }

    // ---- The active quest (docs/ONTOLOGY.md §4 "Checking the goal", "Complete", "Abandon and timeout") ----

    // After every player action and on turn advance, before the goal check:
    // what the warrior has just done toward the active quest's goal is recorded.
    // Returns a log line for each thing, [{ key, vars }]; none with no quest.
    advance() {
        if (!this.active) return [];
        return questTemplate(this.active.questId).advance(this.gctx, this.active);
    }

    // After every player action and on turn advance: a met goal completes the
    // quest. Returns what complete() paid, or null.
    checkQuest() {
        if (!this.active) return null;
        if (!questTemplate(this.active.questId).goalMet(this.gctx, this.active)) return null;
        return this.complete();
    }

    // Pays the active quest's rewards at its reward level, where the warrior
    // is, and clears it. Returns what was paid: { quest, gold, renown, sp, item }
    // (item null unless the quest carries a magic item; which item is rolled here).
    complete() {
        if (!this.active) throw new Error('complete with no active quest');
        const quest = this.active;
        const { player, victory } = this.gctx;
        const { gold, renown, sp, magicItem } = questRewards(quest);
        const item = magicItem ? MagicItems.roll() : null;
        player.gold += gold;
        victory.goldCollected += gold;
        this.addRenown(renown);
        player.gainSP(sp);
        if (item) player.inventory.push(item.id);
        this.active = null;
        return { quest, gold, renown, sp, item };
    }

    // The player gives the active quest up.
    abandon() {
        if (!this.active) throw new Error('abandon with no active quest');
        return this.forfeit();
    }

    // On turn advance, after checkQuest: a quest whose time has run out lapses.
    // Returns what forfeit() gives, or null.
    checkTimeout() {
        if (!this.active || this.gctx.turn < this.active.timeoutTurn) return null;
        return this.forfeit();
    }

    // The active quest ends unmet: renown falls by the reward renown of its
    // real level, held at the floor, and nothing on the map is touched. Returns
    // { quest, renownLost }, the points actually lost.
    forfeit() {
        const quest = this.active;
        const before = this.renown;
        this.addRenown(-questAbandonCost(quest));
        this.active = null;
        return { quest, renownLost: before - this.renown };
    }

    toJSON() {
        return { renown: this.renown, slots: [...this.slots], active: this.active };
    }

    static fromJSON(data, gctx) {
        const quests = new Quests(gctx);
        quests.renown = data.renown;
        quests.slots = new Map(data.slots);
        quests.active = data.active;
        return quests;
    }
}
