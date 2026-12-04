'use strict';
// missions/missions.js — the mission system's core: reputation, the standing
// offer slots of every starbase and outpost, the one active mission, and the
// level curves. Reference: missions/ONTOLOGY.md.
//
// Loaded before index.js and never reaches into its state: a Missions instance
// receives `missionCtx` (built in index.js, like actionCtx), which exposes the
// live world, enemy manager, player, victory and turn through getters, the
// ship's pathCost and the combat log (logCombat).
//
// Both templates are here: Clear (Clean, Relieve, Cull) and Haul (Deliver,
// Courier). Everything that needs a mission's behaviour goes through missionTemplate(id),
// never an if on the id. The Missions class runs the lifecycle: working out a
// base's offers, accept, the goal check, complete, abandon and timeout.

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
// The two timeouts a mission def may carry.
const NORMAL_TIMEOUT = { travelFactor: TIMEOUT_TRAVEL_FACTOR, base: TIMEOUT_BASE };
const TIGHT_TIMEOUT = { travelFactor: TIGHT_TRAVEL_FACTOR, base: TIGHT_BASE };

// An offer's wording is a whole number from 0 up to this, not included: which
// variant of its brief it reads as (sayVariant wraps it to the brief's count).
const WORDING_RANGE = 1000;

const SLOT_STATE = { NONE: 'none', RANDOM: 'random', OFFER: 'offer' };
// How long a slot lasts from the moment it enters a state.
const SLOT_TURNS = { [SLOT_STATE.NONE]: NONE_TURNS, [SLOT_STATE.RANDOM]: RANDOM_TURNS, [SLOT_STATE.OFFER]: OFFER_TURNS };

// ---- Mission data and template dispatch ----
// MISSION_DEFS: id -> { id, nameKey, briefKey, goalKey, template, sources, params,
//   timeout: { travelFactor, base }, creditsFactor, tagKey }
// (briefKey: the offer card's brief, which takes {anchor}, the anchor base named;
// goalKey: the mission panel's goal line, which takes {base}, the same name, and
// the template's goalFacts; timeout: what missionTimeout multiplies the travel
// turns by and adds; creditsFactor: what the reward credits are multiplied by;
// tagKey: the text key of the tag beside the mission's name, null for none).
// MISSION_TEMPLATES: template name -> {
//   identify(ctx, def, poi, level): { anchor: {q, r}, anchorPoiId, needsSetup }, or
//     null when the base `poi` has nothing to offer; changes nothing on the map
//   identifyAt(ctx, def, base, level): the same for a mission anchored on `base`
//     and no other, or null when there is no target there and no room for one
//   setup(ctx, mission): puts the mission's target on the map
//   goalMet(ctx, mission): bool, a live condition on the world
//   goalFacts(ctx, mission): the live numbers the def's goal line (goalKey)
//     shows beside the anchor, as its text vars }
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
    const { travelFactor, base } = MISSION_DEFS[mission.missionId].timeout;
    return travelFactor * travel + base;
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
        const plans = basesInReach(ctx, poi, def.params.anchors, level)
            .map(base => MISSION_TEMPLATES.clear.identifyAt(ctx, def, base, level))
            .filter(plan => plan !== null);
        const withTarget = plans.filter(plan => !plan.needsSetup);
        if (withTarget.length > 0) return Rando.choice(withTarget);
        if (plans.length > 0) return Rando.choice(plans);
        return null;
    },

    // Matches already at this base, else room for setup to put some there.
    identifyAt(ctx, def, base, level) {
        const { filter, radius } = def.params;
        if (filter.matches(ctx, base, radius, level).length > 0) return anchoredOn(base, false);
        if (filter.hasRoom(ctx, base, radius)) return anchoredOn(base, true);
        return null;
    },

    setup(ctx, mission) {
        const { filter, radius } = MISSION_DEFS[mission.missionId].params;
        filter.setup(ctx, mission.anchor, radius, mission.level);
    },

    // What still stands against the goal: the def's matches around the anchor.
    remaining(ctx, mission) {
        const { filter, radius } = MISSION_DEFS[mission.missionId].params;
        return filter.matches(ctx, mission.anchor, radius, mission.level);
    },

    // Live: it does not remember what setup made. Later arrivals count against
    // it, and anything that empties the area meets it.
    goalMet(ctx, mission) {
        return MISSION_TEMPLATES.clear.remaining(ctx, mission).length === 0;
    },

    // {n}: how many are left.
    goalFacts(ctx, mission) {
        return { n: MISSION_TEMPLATES.clear.remaining(ctx, mission).length };
    },
};

MISSION_DEFS.clean = { id: 'clean', nameKey: 'mission_clean', briefKey: 'mission_brief_clean', goalKey: 'mission_goal_clean', template: 'clear', sources: BASE_POI_TYPES,
    timeout: NORMAL_TIMEOUT, creditsFactor: 1, tagKey: null,
    params: { filter: CLEAR_FILTERS.shattered, radius: CLEAN_RADIUS, anchors: BASE_POI_TYPES } };
MISSION_DEFS.relieve = { id: 'relieve', nameKey: 'mission_relieve', briefKey: 'mission_brief_relieve', goalKey: 'mission_goal_relieve', template: 'clear', sources: BASE_POI_TYPES,
    timeout: NORMAL_TIMEOUT, creditsFactor: 1, tagKey: null,
    params: { filter: CLEAR_FILTERS.enemies, radius: RELIEVE_RADIUS, anchors: BASE_POI_TYPES } };
MISSION_DEFS.cull = { id: 'cull', nameKey: 'mission_cull', briefKey: 'mission_brief_cull', goalKey: 'mission_goal_cull', template: 'clear', sources: [POI.OUTPOST],
    timeout: NORMAL_TIMEOUT, creditsFactor: 1, tagKey: null,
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

    // A dropoff is always there to deliver to.
    identifyAt(ctx, def, base, level) {
        return anchoredOn(base, false);
    },

    // Nothing to put on the map: the cargo is implied by the active mission.
    setup(ctx, mission) {},

    goalMet(ctx, mission) {
        return ctx.player.q === mission.anchor.q && ctx.player.r === mission.anchor.r;
    },

    // Nothing to count: the goal line names the dropoff and no more.
    goalFacts(ctx, mission) { return {}; },
};

MISSION_DEFS.deliver = { id: 'deliver', nameKey: 'mission_deliver', briefKey: 'mission_brief_deliver', goalKey: 'mission_goal_deliver', template: 'haul', sources: BASE_POI_TYPES,
    timeout: NORMAL_TIMEOUT, creditsFactor: 1, tagKey: null, params: {} };
MISSION_DEFS.courier = { ...MISSION_DEFS.deliver, id: 'courier', nameKey: 'mission_courier', briefKey: 'mission_brief_courier',
    timeout: TIGHT_TIMEOUT, creditsFactor: TIGHT_CREDITS_FACTOR, tagKey: 'mission_card_tight' };

const missionName = mission => say(MISSION_DEFS[mission.missionId].nameKey, {});

// The base a mission or an offer is anchored on.
const missionAnchorPoi = (world, offer) => world.poiById(offer.anchorPoiId);
// The base an accepted mission came from.
const missionSourcePoi = (world, mission) => world.poiById(mission.sourcePoiId);

// The text of a reason whyNotAccept or accept gave for an offer, filled from
// the offer (why_mission_locked names the level it needs).
const missionRefusalText = (why, offer) => say(why, textVarsFrom(why, offer));

// What a mission or an offer pays on completion, at its reward level:
// { credits, reputation, sp, xenotech }; xenotech says whether a xenotech item
// comes with it, rolled when the offer was made. The def's creditsFactor scales the credits.
function missionRewards(offer) {
    const L = offer.rewardLevel;
    const { creditsFactor } = MISSION_DEFS[offer.missionId];
    return {
        credits: Math.round(MISSION_CURVES.rewardCredits(L) * creditsFactor),
        reputation: MISSION_CURVES.rewardReputation(L),
        sp: MISSION_CURVES.rewardSP(L),
        xenotech: offer.xenotech,
    };
}

// The reputation an abandon or a lapse costs: the reward reputation of the
// mission's real level, whatever a windfall added to its rewards.
function missionAbandonCost(offer) {
    return MISSION_CURVES.rewardReputation(offer.level);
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

    isDocked(poi) { return this.ctx.player.q === poi.q && this.ctx.player.r === poi.r; }

    // ---- Offers (missions/ONTOLOGY.md §4 "Opening the offer panel", "Working out an offer") ----

    // The offers of the base the ship is docked at: its slots in state 'offer',
    // after every 'random' slot has become a concrete offer, or 'none' where
    // nothing can be offered. Changes nothing on the map.
    offersAt(poi) {
        if (!this.isDocked(poi)) throw new Error('offers are read only while docked at the base');
        const slots = this.slotsAt(poi);
        for (const slot of slots.filter(s => s.state === SLOT_STATE.RANDOM)) {
            const offer = this.workOutOffer(poi);
            this.enterSlotState(slot, offer ? SLOT_STATE.OFFER : SLOT_STATE.NONE);
            if (offer) slot.offer = offer;
        }
        return slots.filter(s => s.state === SLOT_STATE.OFFER);
    }

    // One offer for this base at a level drawn from those the ship is offered:
    // the first mission, in random order, that the base may offer, that
    // identifies a target, and that no standing offer here already has on the
    // same anchor. Null when there is none. The offer draws its wording and
    // rolls for its xenotech item (at the reward level's chance) here, once, and
    // keeps both; the accepted mission carries them on.
    workOutOffer(poi) {
        const level = Rando.choice(this.offerLevels());
        const standing = this.slotsAt(poi).filter(s => s.state === SLOT_STATE.OFFER).map(s => s.offer);
        const defs = Object.values(MISSION_DEFS).filter(def => def.sources.includes(poi.type));
        for (const def of Rando.shuffle(defs)) {
            const found = missionTemplate(def.id).identify(this.ctx, def, poi, level);
            if (!found) continue;
            if (standing.some(o => o.missionId === def.id && o.anchorPoiId === found.anchorPoiId)) continue;
            const rewardLevel = level + windfallBoost();
            return { missionId: def.id, level, rewardLevel, wording: Rando.int(0, WORDING_RANGE - 1),
                xenotech: Rando.bool(MISSION_CURVES.rewardXenotechChance(rewardLevel)), ...found };
        }
        return null;
    }

    // ---- Accept (missions/ONTOLOGY.md §4 "Accept") ----

    // Why this base's offer cannot be accepted now: a text key, or null when it can.
    whyNotAccept(poi, offer) {
        if (!this.isDocked(poi)) return 'why_mission_not_docked';
        if (this.active) return 'why_mission_active';
        if (!this.canAccept(offer.level)) return 'why_mission_locked';
        return null;
    }

    // Accepts the offer in a slot of the base `poi`. Returns { accepted: true,
    // mission }, or { accepted: false, why: text key }. The target is identified
    // again: an offer with no target left and no room to set one up is withdrawn.
    accept(poi, slot) {
        if (!this.slotsAt(poi).includes(slot)) throw new Error('accept on a slot that is not one of base ' + poi.id);
        if (slot.state !== SLOT_STATE.OFFER) throw new Error('accept on a slot in state ' + slot.state);
        const offer = slot.offer;
        const why = this.whyNotAccept(poi, offer);
        if (why) return { accepted: false, why };

        const ctx = this.ctx;
        const template = missionTemplate(offer.missionId);
        const found = template.identifyAt(ctx, MISSION_DEFS[offer.missionId], missionAnchorPoi(ctx.world, offer), offer.level);
        if (!found) {
            this.rollSlot(slot);
            ctx.logCombat(say('why_mission_withdrawn', {}), 'log-info');
            return { accepted: false, why: 'why_mission_withdrawn' };
        }

        const mission = { ...offer, ...found, sourcePoiId: poi.id };
        if (mission.needsSetup) template.setup(ctx, mission);
        const turns = missionTimeout(ctx, mission, poi);
        mission.timeoutTurn = ctx.turn + turns;
        this.active = mission;
        this.rollSlot(slot);
        ctx.logCombat(say('log_mission_accepted', { mission: missionName(mission), level: mission.level, turns }), 'log-info');
        return { accepted: true, mission };
    }

    // ---- The active mission (missions/ONTOLOGY.md §4 "Checking the goal", "Complete", "Abandon and timeout") ----

    // After every player action and on turn advance: a met goal completes the
    // mission. Returns what complete() paid, or null.
    checkMission() {
        if (!this.active) return null;
        if (!missionTemplate(this.active.missionId).goalMet(this.ctx, this.active)) return null;
        return this.complete();
    }

    // Pays the active mission's rewards at its reward level, where the ship is,
    // and clears it. Returns { mission, credits, reputation, sp, item } (item
    // null unless the offer carried a xenotech item; which item is rolled here).
    complete() {
        const mission = this.active;
        const { player, victory } = this.ctx;
        const { credits, reputation, sp, xenotech } = missionRewards(mission);
        const reward = { mission, credits, reputation, sp, item: xenotech ? rollXenotechItem() : null };
        player.credits += reward.credits;
        victory.creditsCollected += reward.credits;
        this.addReputation(reward.reputation);
        player.gainSP(reward.sp);
        this.active = null;
        this.ctx.logCombat(say('log_mission_completed', { mission: missionName(mission), credits: reward.credits,
            reputation: reward.reputation, sp: reward.sp }), 'log-credits');
        if (reward.item) {
            player.inventory.push(reward.item.id);
            this.ctx.logCombat(say('found_xenotech_item', { item: reward.item.name }), 'log-credits');
        }
        return reward;
    }

    // The player gives the active mission up.
    abandon() {
        if (!this.active) throw new Error('abandon with no active mission');
        return this.forfeit('log_mission_abandoned');
    }

    // On turn advance, after checkMission: a mission whose time has run out lapses.
    checkTimeout() {
        if (!this.active || this.ctx.turn < this.active.timeoutTurn) return null;
        return this.forfeit('log_mission_lapsed');
    }

    // The active mission ends unmet: reputation falls by the reward reputation
    // of its real level (held at the floor) and nothing on the map is touched.
    // Returns { mission, reputationLost }, the points actually lost.
    forfeit(logKey) {
        const mission = this.active;
        const before = this.reputation;
        this.addReputation(-missionAbandonCost(mission));
        this.active = null;
        const reputationLost = before - this.reputation;
        this.ctx.logCombat(say(logKey, { mission: missionName(mission), reputation: reputationLost }), 'log-info');
        return { mission, reputationLost };
    }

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
