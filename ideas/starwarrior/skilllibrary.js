'use strict';
// skilllibrary.js — SkillLibrary: the single authority for how skills are
// discovered, so no skill can ever be awarded twice.
//
// Skills fall into groups (flags in the SKILLS table):
//   - core     : core: true. Reroute Power, Jump Drive and the meta
//                skills (Reconfigure, Retrain).
//                Never held out or dealt; each rides exactly one beacon near the
//                start (placeCoreBeacons), and that beacon is the only way to get
//                it. Channel's beacon is always the nearest, within
//                CHANNEL_BEACON_RADIUS; the rest (NEAR_CORE_SKILLS) lie past it,
//                within NEAR_CORE_BEACON_RADIUS.
//   - fixed    : shopOnly (Broker only), beaconOnly (RETURN, from the Maw's
//                dropped beacon), and the starting skill the player already knows.
//   - optional : every other skill. Each run deals them: SKILL_HELD_OUT_FRACTION
//                (rounded down) are held out and can't be obtained by any channel;
//                of the rest, STORY_BEACON_SKILLS are bound to story beacons
//                scattered over the map (taken) and the remainder are learnable.
//                Each of the HERMITAGE_COUNT Hermitages is dealt a distinct
//                learnable skill, so with 36 optional skills (18 appearing, 6 on
//                beacons) every skill in play sits somewhere on the map.
//
// The dynamic channel (Signal Trawl) draws from poolSkills: the obtainable
// skills (optional, unlearned, not taken, not held out) within the player's
// level. Each Hermitage's standing assignment is dealt from the obtainable
// skills (distinct while they last), and its HERMITAGE_REROLL_CHANCE rerolls draw
// from them too, any level, so hermitages and Signal Trawl only ever give optional
// skills. taken and heldOut are the
// per-run state that persists; everything else derives from SKILLS and the
// learned set.

const SKILL_HELD_OUT_FRACTION = 0.5;
const STORY_BEACON_SKILLS = 6;
const CHANNEL_BEACON_RADIUS = 11;
const NEAR_CORE_BEACON_RADIUS = 50;   // half the 100-wide map
// The core skills whose beacons lie past Reroute Power's.
const NEAR_CORE_SKILLS = Object.values(SKILLS).filter(s => s.core && s.id !== 'channel').map(s => s.id);

class SkillLibrary {
    constructor() {
        this.taken = new Set();
        this.heldOut = new Set();
    }

    isHeldOut(id) { return this.heldOut.has(id); }
    isOptional(s) { return !s.core && !s.shopOnly && !s.beaconOnly; }

    // Optional skills appearing this run and not bound to a beacon or learned,
    // any level: what a Hermitage is dealt and rerolls, and (within level)
    // Signal Trawl's pool. Never core (core skills come only from their beacons).
    obtainable(learned) {
        return Object.values(SKILLS).filter(s =>
            this.isOptional(s) && !this.taken.has(s.id) && !this.isHeldOut(s.id) &&
            !learned.has(s.id));
    }

    // Skills Signal Trawl may grant: the obtainable ones within the player's level.
    poolSkills(learned, level) {
        return this.obtainable(learned).filter(s => s.minLevel <= level);
    }

    // Shop-exclusive skills the player hasn't bought yet.
    shopSkills(learned) {
        return Object.values(SKILLS).filter(s => s.shopOnly && !learned.has(s.id));
    }

    // One-time partition at new game. Shuffles the optional skills the player
    // doesn't know yet: the back part is held out, the front part appears. The
    // first STORY_BEACON_SKILLS appearing skills go to `storyBeacons` (marked
    // taken); a beacon left unfilled (fewer appearing skills than beacons) keeps
    // poi.skill === null, and the caller removes it. `hermitages` get the learnable
    // optional skills, shuffled and handed out in order, so each hermitage's skill is
    // distinct; spare hermitages (more hermitages than learnable skills) get a random repeat
    // (null if none is learnable), and extra skills stay learnable through Skill
    // Seek and hermitage rerolls.
    deal(storyBeacons, hermitages, learned) {
        const optional = Rando.shuffle(Object.values(SKILLS)
            .filter(s => this.isOptional(s) && !learned.has(s.id)).map(s => s.id));
        const appearing = optional.length - Math.floor(optional.length * SKILL_HELD_OUT_FRACTION);
        this.heldOut = new Set(optional.slice(appearing));
        const dealt = optional.slice(0, Math.min(STORY_BEACON_SKILLS, appearing, storyBeacons.length));
        this.taken = new Set(dealt);
        dealt.forEach((id, i) => { storyBeacons[i].skill = id; });
        const pool = Rando.shuffle(this.obtainable(learned).map(s => s.id));
        hermitages.forEach((hermitage, i) => {
            hermitage.skill = i < pool.length ? pool[i] : Rando.choice(pool);
        });
    }

    // Places one beacon per core skill, reachable from (q, r): Channel
    // Energy within CHANNEL_BEACON_RADIUS, each of NEAR_CORE_SKILLS farther than
    // that and within NEAR_CORE_BEACON_RADIUS, so Channel's is always the nearest.
    // Returns the placed beacon POIs (a skill with nowhere to fit gets none).
    placeCoreBeacons(world, q, r) {
        const dist = h => hexDistance(h.q, h.r, q, r);
        const beacons = [world.placeBeacon('channel', q, r, h => dist(h) <= CHANNEL_BEACON_RADIUS)];
        for (const id of NEAR_CORE_SKILLS)
            beacons.push(world.placeBeacon(id, q, r,
                h => dist(h) > CHANNEL_BEACON_RADIUS && dist(h) <= NEAR_CORE_BEACON_RADIUS));
        return beacons.filter(s => s !== null);
    }

    // An obtainable skill, any level, or null. Used by the Hermit's hermitage
    // when its assigned skill is already known.
    rerollHermitageSkill(learned) {
        const pool = this.obtainable(learned);
        return pool.length ? Rando.choice(pool).id : null;
    }

    toJSON() {
        return { taken: [...this.taken], heldOut: [...this.heldOut] };
    }

    static fromJSON(data) {
        const lib = new SkillLibrary();
        lib.taken = new Set(data.taken);
        lib.heldOut = new Set(data.heldOut);
        return lib;
    }
}
