'use strict';
// skills.js — the skill defs (SKILLS), their target and usage kinds, ranks and
// effectiveSkill, and SkillLibrary, the per-run deal of those skills. Loaded after
// config.js.

// ---- Skills ----
const SKILL_TARGET = {
    SELF: 'self',
    MELEE: 'melee',       // must be adjacent
    MELEE_EXECUTE: 'melee_execute', // adjacent + enemy below 50% HP
    RANGED: 'ranged',     // pick enemy within range
    RANGED_AOE: 'ranged_aoe', // pick any visible hex within range (damages area)
    AOE_SELF: 'aoe_self', // centered on self
    TELEPORT: 'teleport',  // pick any visible hex in range
    TELEPORT_REVEALED: 'teleport_revealed', // pick any revealed hex in range
    WATER_SKIP: 'water_skip', // land->water, water->water, or water->land
    MOUNTAIN_SKIP: 'mountain_skip' // land->mountain, mountain->mountain, or mountain->land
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
        desc: 'Restore shattered terrain and attempt to seal breaches. Gain 1 AE per hex restored.', panelInvoke: true, minLevel: 0
    },
    void_strike: {
        id: 'void_strike', name: 'Void Strike', cost: 1, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['effectStrength'], tiers: [[5], [6], [8], [9], [10]],
        desc: 'Melee: weapon + Might + Warding. No counter-attack.', minLevel: 1
    },
    sweep: {
        id: 'sweep', name: 'Sweep', cost: 3, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['hitCount'], tiers: [[3], [3], [4], [4], [5]],
        desc: 'Melee: hit the target, then more adjacent enemies. No counter.', minLevel: 2
    },
    stun_blow: {
        id: 'stun_blow', name: 'Stun', cost: 3, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['effectStrength'], tiers: [[50], [60], [70], [85], [100]],
        desc: 'Melee strike with a bonus stun chance. No counter.', minLevel: 2
    },
    phase_step: {
        id: 'phase_step', name: 'Phase Step', cost: 1, mpCost: 0, target: SKILL_TARGET.TELEPORT, usage: SKILL_USAGE.ANYTIME,
        scales: ['range'], tiers: [[2], [3], [4], [5], [6]], desc: 'Teleport to a visible hex nearby.', minLevel: 2
    },
    water_skip: {
        id: 'water_skip', name: 'Water Skip', cost: 3, mpCost: 1, target: SKILL_TARGET.WATER_SKIP, usage: SKILL_USAGE.ANYTIME,
        core: true, scales: ['range'], tiers: [[4], [4], [5], [5], [6]], desc: 'Skip to a nearby water hex. From water, may skip to water or land.', minLevel: 2
    },
    mountain_skip: {
        id: 'mountain_skip', name: 'Mountain Skip', cost: 3, mpCost: 1, target: SKILL_TARGET.MOUNTAIN_SKIP, usage: SKILL_USAGE.ANYTIME,
        core: true, scales: ['range'], tiers: [[4], [4], [5], [5], [6]], desc: 'Skip to a nearby mountain hex. From mountain, may skip to mountain or land.', minLevel: 2
    },
    sprint: {
        id: 'sprint', name: 'Sprint', cost: 2, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[1], [2], [4], [6], [8]], desc: 'Gain bonus MP this turn. Once per turn.', minLevel: 2
    },
    dodge: {
        id: 'dodge', name: 'Dodge', cost: 0, mpCost: 'half', target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[20], [30], [40], [50], [60]],
        desc: 'Spend half your current MP (rounded down) to raise your dodge until your next turn. Once per turn.', minLevel: 2
    },
    cosmic_bolt: {
        id: 'cosmic_bolt', name: 'Cosmic Bolt', cost: 3, target: SKILL_TARGET.RANGED, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[8, 4], [10, 4], [12, 5], [14, 5], [16, 6]], desc: 'Ranged bolt; damage scales with Warding.', minLevel: 2
    },
    shockwave: {
        id: 'shockwave', name: 'Shockwave', cost: 2, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[4, 2], [6, 2], [8, 2], [10, 3], [12, 3]], desc: 'AoE around you; scales with Might and pushes each enemy back a hex.', minLevel: 2
    },
    siphon_strike: {
        id: 'siphon_strike', name: 'Siphon Strike', cost: 2, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['effectStrength'], tiers: [[5], [6], [8], [9], [10]],
        desc: 'Melee: weapon + Might. Heal HP equal to damage dealt. No counter.', minLevel: 2
    },
    piercing_shot: {
        id: 'piercing_shot', name: 'Penetrating Shot', cost: 2, target: SKILL_TARGET.RANGED, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'ranged', range: 4, scales: ['baseDamage', 'ignorePercent'], tiers: [[6, 50], [8, 62], [10, 75], [12, 88], [14, 100]], desc: 'Ranged shot that ignores part of the target\'s defense (all of it at rank 5); scales with Reflex.', minLevel: 2
    },
    warp_shield: {
        id: 'warp_shield', name: 'Warp Shield', cost: 5, mpCost: 1, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        duration: 1, scales: ['effectStrength'], tiers: [[5], [6], [8], [9], [10]],
        desc: 'Chance to block all enemy damage for one turn.', minLevel: 4
    },
    reflect: {
        id: 'reflect', name: 'Reflect', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        duration: 1, takePercent: 10, reflectPercent: 90, scales: ['effectStrength'], tiers: [[4], [5], [7], [8], [9]],
        desc: 'Next enemy turn (melee only): a chance to take 10% (min 1) and reflect 90% (min 1); otherwise you eat full damage.',
        minLevel: 4
    },
    channel: {
        id: 'channel', name: 'Channel Aether', cost: 0, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[4], [4], [4], [4], [4]], // freeAttune: locked at rank 1, kept flat at 4 HP/AE
        desc: 'Burn HP for AE, up to filling AE or half current HP. Min 1 AE — blood from a stone.',
        core: true, panelInvoke: true, freeAttune: true,
        minLevel: 2
    },
    breach_pulse: {
        id: 'breach_pulse', name: 'Breach Pulse', cost: 3, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[5, 2], [7, 2], [9, 2], [11, 3], [13, 3]], desc: 'AoE around you; scales with Warding.', minLevel: 4
    },
    chain_lightning: {
        id: 'chain_lightning', name: 'Chain Lightning', cost: 3, target: SKILL_TARGET.RANGED, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', range: 3, scales: ['baseDamage', 'hitCount', 'effectStrength'], tiers: [[6, 2, 2], [8, 2, 2], [10, 3, 2], [12, 3, 3], [14, 4, 3]],
        desc: 'Ranged bolt; chains to nearby enemies for full damage. Scales with Warding.', minLevel: 4
    },
    immolate: {
        id: 'immolate', name: 'Immolate', cost: 1, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['effectStrength'], tiers: [[6], [8], [10], [12], [14]], desc: 'Melee strike; the target burns next turn. No counter.', minLevel: 4
    },
    mending_light: {
        id: 'mending_light', name: 'Mending Light', cost: 2, mpCost: 1, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[10], [14], [18], [22], [26]], desc: 'Heal yourself; scales with Vigor. Costs 1 MP.', minLevel: 2
    },
    gravity_well: {
        id: 'gravity_well', name: 'Gravity Well', cost: 3, mpCost: 1, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        scales: ['range'], tiers: [[5], [5], [6], [6], [7]], desc: 'Pull nearby enemies one hex closer.', minLevel: 6
    },
    sundering_blow: {
        id: 'sundering_blow', name: 'Shredding Blow', cost: 2, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['effectStrength'], tiers: [[3], [4], [5], [6], [7]], desc: 'Melee strike that permanently shreds enemy defense. No counter.', minLevel: 6
    },
    meteor: {
        id: 'meteor', name: 'Meteor', cost: 4, target: SKILL_TARGET.RANGED_AOE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range', 'effectStrength'], tiers: [[8, 4, 1], [10, 4, 1], [12, 5, 1], [14, 5, 2], [16, 6, 2]], desc: 'Strike a target hex and all enemies in its blast; scales with Warding.', minLevel: 6
    },
    firestorm: {
        id: 'firestorm', name: 'Firestorm', cost: 4, mpCost: 2, target: SKILL_TARGET.RANGED_AOE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range', 'effectStrength'], tiers: [[1, 4, 1], [2, 4, 2], [5, 4, 2], [7, 4, 3], [10, 4, 3]],
        desc: 'Set a target hex and all enemies in its blast burning; scales with Might.', minLevel: 7
    },
    dimensional_rend: {
        id: 'dimensional_rend', name: 'Dimensional Rend', cost: 0, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['effectStrength'], tiers: [[5], [8], [10], [12], [15]],
        desc: 'Melee: weapon + Vigor, drawn from your own HP. No counter.', minLevel: 8
    },
    execute: {
        id: 'execute', name: 'Execute', cost: 3, target: SKILL_TARGET.MELEE_EXECUTE, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'melee', scales: ['effectStrength'], tiers: [[20], [28], [35], [43], [50]],
        desc: 'Melee: weapon + Might. Only targets enemies below 50% HP.', minLevel: 8
    },
    ricochet: {
        id: 'ricochet', name: 'Ricochet', cost: 3, target: SKILL_TARGET.RANGED, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'ranged', range: 4, baseDamage: 5,
        scales: ['effectStrength', 'hitCount'], tiers: [[3, 2], [3, 3], [4, 3], [4, 4], [5, 5]],
        desc: 'Ranged shot that bounces to nearby enemies; scales with Reflex.', minLevel: 8
    },
    starfall: {
        id: 'starfall', name: 'Starfall', cost: 5, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[15, 3], [18, 3], [21, 3], [24, 4], [28, 4]], desc: 'Wide AoE around you; scales heavily with Warding.', minLevel: 10
    },
    void_salvo: {
        id: 'void_salvo', name: 'Void Salvo', cost: 4, target: SKILL_TARGET.RANGED, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'ranged', range: 3, scales: ['baseDamage', 'hitCount'], tiers: [[5, 3], [6, 3], [7, 4], [8, 4], [10, 5]], desc: 'Fire a volley at one target; each shot scales with Reflex.', minLevel: 10
    },
    recall: {
        id: 'recall', name: 'Recall', cost: 5, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.ANYTIME,
        desc: 'Teleport to nearest haven.', panelInvoke: true, minLevel: 10
    },
    // ---- Non-combat skills ----
    aether_tap: {
        id: 'aether_tap', name: 'Aether Tap', cost: 0, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range', 'effectStrength'], tiers: [[1, 2], [2, 3], [3, 4], [4, 4], [5, 5]],
        desc: 'Draw Aether from clean land, water, and mountains in range — more clean hexes, more AE.', panelInvoke: true, minLevel: 2
    },
    farsight: {
        id: 'farsight', name: 'Farsight', cost: 2, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.NON_COMBAT,
        scales: ['range'], tiers: [[12], [14], [16], [18], [20]], desc: 'Reveal all hexes around you.', panelInvoke: true, minLevel: 2
    },
    prospect: {
        id: 'prospect', name: 'Prospect', cost: 1, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range'], tiers: [[8], [9], [10], [11], [12]], desc: 'Reveal nearby gold hexes. 20% chance to discover a gold deposit.', panelInvoke: true, minLevel: 4
    },
    salvage: {
        id: 'salvage', name: 'Salvage', cost: 0, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range'], tiers: [[1], [1], [2], [2], [3]], desc: 'Restore nearby shattered hexes and reveal gold.', panelInvoke: true, minLevel: 4
    },
    skill_seek: {
        id: 'skill_seek', name: 'Skill Seek', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['effectStrength'], tiers: [[5], [9], [13], [16], [20]],
        desc: 'Meditate: a chance to learn a new skill.', panelInvoke: true, minLevel: 6
    },
    spirit_walk: {
        id: 'spirit_walk', name: 'Spirit Walk', cost: 3, target: SKILL_TARGET.TELEPORT_REVEALED, usage: SKILL_USAGE.NON_COMBAT,
        core: true, scales: ['range'], tiers: [[6], [8], [10], [12], [14]], desc: 'Teleport to any revealed hex nearby.', panelInvoke: true, minLevel: 2
    },
    ground_weeps: {
        id: 'ground_weeps', name: 'Ground Weeps', cost: 4, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.NON_COMBAT,
        desc: 'Show enemy threat heatmap over entire map. Press Space/click to dismiss.', panelInvoke: true, minLevel: 8
    },
    sanctuary: {
        id: 'sanctuary', name: 'Sanctuary', cost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['effectStrength'], tiers: [[4], [4], [3], [3], [2]],
        desc: 'Conjure a fleeting village and rest at once: heal a fraction of HP/AE. Must be non-POI terrain, neither shattered nor distressed.', panelInvoke: true, minLevel: 8
    },
    // ---- Special combat skills ----
    loot: {
        id: 'loot', name: 'Loot', cost: 0, target: SKILL_TARGET.MELEE, usage: SKILL_USAGE.ANYTIME,
        scales: ['effectStrength'], tiers: [[8], [14], [19], [25], [30]],
        desc: "Take gold from an adjacent enemy instead of dealing damage.", minLevel: 2
    },
    havens_light: {
        id: 'havens_light', name: "Haven's Light", cost: 3, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', scales: ['baseDamage', 'range'], tiers: [[20, 3], [24, 3], [28, 3], [32, 4], [36, 4]], desc: "Powerful AoE around you. Only usable at a haven or village.", minLevel: 6
    },
    // ---- Peaceful skills ----
    aether_blast: {
        id: 'aether_blast', name: 'Aether Blast', cost: 2, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        weaponClass: 'direct', aetherPerHit: 3, scales: ['baseDamage', 'range'], tiers: [[3, 2], [4, 2], [5, 2], [6, 3], [7, 3]],
        desc: 'AoE around you; gain AE per enemy hit.', minLevel: 4
    },
    lifedrain_blast: {
        id: 'lifedrain_blast', name: 'Lifedrain Blast', cost: 2, mpCost: 2, target: SKILL_TARGET.AOE_SELF, usage: SKILL_USAGE.ANYTIME,
        hpPerHit: 2, scales: ['baseDamage', 'range'], tiers: [[3, 2], [4, 2], [5, 2], [6, 3], [7, 3]],
        desc: 'AoE around you; heal HP per enemy hit.', minLevel: 4
    },
    bountiful_harvest: {
        id: 'bountiful_harvest', name: 'Bountiful Harvest', cost: 4, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scales: ['range'], tiers: [[2], [2], [3], [3], [4]], desc: 'Sprout crops (1-3g each) on nearby healthy hexes.', panelInvoke: true, minLevel: 4
    },
    // ---- Shop-only skills (not in random skill pools) ----
    commune: {
        id: 'commune', name: 'Commune', cost: 2, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        shopPrice: 2000, shopOnly: true, scales: ['range'], tiers: [[38], [66], [94], [122], [150]],
        desc: 'Reveal POI locations within range.', minLevel: 4
    },
    respec: {
        id: 'respec', name: 'Renew', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        core: true, panelInvoke: true,
        desc: 'Refund all spent stat points and reallocate them. Requires clean hex, no enemies.', minLevel: 2
    },
    retrain: {
        id: 'retrain', name: 'Retrain', cost: 3, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        core: true, panelInvoke: true,
        desc: 'Open the Train panel to reallocate your skill points. Requires clean hex, no enemies.', minLevel: 2
    },
    garrison: {
        id: 'garrison', name: 'Commission Garrison', cost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        shopPrice: 1000, goldCost: 1000, shopOnly: true,
        desc: 'Spend 1000g to commission a garrison on this hex. A haven or village must be in sight.', minLevel: 0
    },
    // Picked up only from the scroll the Maw leaves behind. Filtered out of all random/learn pools.
    return: {
        id: 'return', name: 'RETURN', cost: 4, mpCost: 0, target: SKILL_TARGET.SELF, usage: SKILL_USAGE.PRISTINE,
        scrollOnly: true, panelInvoke: true, freeAttune: true,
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
// aetherPerHit, …) to pass through from the base def.
function effectiveSkill(skill, rank) {
    if (!skill || !skill.tiers) return skill;
    const tuple = skill.tiers[rank - 1];
    const scaled = {};
    skill.scales.forEach((axis, i) => { scaled[axis] = tuple[i]; });
    return { ...skill, ...scaled };
}

// ---- SkillLibrary ----
// SkillLibrary: the single authority for how skills are
// discovered, so no skill can ever be awarded twice.
//
// Skills fall into groups (flags in the SKILLS table):
//   - core     : core: true. Channel Aether, the crossing skills (Spirit Walk,
//                Mountain Skip, Water Skip) and the meta skills (Renew, Retrain).
//                Never held out or dealt; each rides exactly one scroll near the
//                start (placeCoreScrolls), and that scroll is the only way to get
//                it. Channel's scroll is always the nearest, within
//                CHANNEL_SCROLL_RADIUS; the rest (NEAR_CORE_SKILLS) lie past it,
//                within NEAR_CORE_SCROLL_RADIUS.
//   - fixed    : shopOnly (Magicsmith only), scrollOnly (RETURN, from the Maw's
//                dropped scroll), and the starting skill the player already knows.
//   - optional : every other skill. Each run deals them: SKILL_HELD_OUT_FRACTION
//                (rounded down) are held out and can't be obtained by any channel;
//                of the rest, STORY_SCROLL_SKILLS are bound to story scrolls
//                scattered over the map (taken) and the remainder are learnable.
//                Each of the HUT_COUNT Wise Man's Huts is dealt a distinct
//                learnable skill, so with 36 optional skills (18 appearing, 6 on
//                scrolls) every skill in play sits somewhere on the map.
//
// The dynamic channel (Skill Seek) draws from poolSkills: the obtainable
// skills (optional, unlearned, not taken, not held out) within the player's
// level. Each Wise Man's Hut's standing assignment is dealt from the obtainable
// skills (distinct while they last), and its HUT_REROLL_CHANCE rerolls draw
// from them too, any level, so huts and Skill Seek only ever give optional
// skills. taken and heldOut are the
// per-run state that persists; everything else derives from SKILLS and the
// learned set.

const SKILL_HELD_OUT_FRACTION = 0.5;
const STORY_SCROLL_SKILLS = 6;
const CHANNEL_SCROLL_RADIUS = 11;
const NEAR_CORE_SCROLL_RADIUS = 50;   // half the 100-wide map
// The core skills whose scrolls lie past Channel Aether's.
const NEAR_CORE_SKILLS = Object.values(SKILLS).filter(s => s.core && s.id !== 'channel').map(s => s.id);

class SkillLibrary {
    constructor() {
        this.taken = new Set();
        this.heldOut = new Set();
    }

    isHeldOut(id) { return this.heldOut.has(id); }
    isOptional(s) { return !s.core && !s.shopOnly && !s.scrollOnly; }

    // Optional skills appearing this run and not bound to a scroll or learned,
    // any level: what a Wise Man's Hut is dealt and rerolls, and (within level)
    // Skill Seek's pool. Never core (core skills come only from their scrolls).
    obtainable(learned) {
        return Object.values(SKILLS).filter(s =>
            this.isOptional(s) && !this.taken.has(s.id) && !this.isHeldOut(s.id) &&
            !learned.has(s.id));
    }

    // Skills Skill Seek may grant: the obtainable ones within the player's level.
    poolSkills(learned, level) {
        return this.obtainable(learned).filter(s => s.minLevel <= level);
    }

    // Shop-exclusive skills the player hasn't bought yet.
    shopSkills(learned) {
        return Object.values(SKILLS).filter(s => s.shopOnly && !learned.has(s.id));
    }

    // One-time partition at new game. Shuffles the optional skills the player
    // doesn't know yet: the back part is held out, the front part appears. The
    // first STORY_SCROLL_SKILLS appearing skills go to `storyScrolls` (marked
    // taken); a scroll left unfilled (fewer appearing skills than scrolls) keeps
    // poi.skill === null, and the caller removes it. `huts` get the learnable
    // optional skills, shuffled and handed out in order, so each hut's skill is
    // distinct; spare huts (more huts than learnable skills) get a random repeat
    // (null if none is learnable), and extra skills stay learnable through Skill
    // Seek and hut rerolls.
    deal(storyScrolls, huts, learned) {
        const optional = Rando.shuffle(Object.values(SKILLS)
            .filter(s => this.isOptional(s) && !learned.has(s.id)).map(s => s.id));
        const appearing = optional.length - Math.floor(optional.length * SKILL_HELD_OUT_FRACTION);
        this.heldOut = new Set(optional.slice(appearing));
        const dealt = optional.slice(0, Math.min(STORY_SCROLL_SKILLS, appearing, storyScrolls.length));
        this.taken = new Set(dealt);
        dealt.forEach((id, i) => { storyScrolls[i].skill = id; });
        const pool = Rando.shuffle(this.obtainable(learned).map(s => s.id));
        huts.forEach((hut, i) => {
            hut.skill = i < pool.length ? pool[i] : Rando.choice(pool);
        });
    }

    // Places one scroll per core skill, reachable on foot from (q, r): Channel
    // Aether within CHANNEL_SCROLL_RADIUS, each of NEAR_CORE_SKILLS farther than
    // that and within NEAR_CORE_SCROLL_RADIUS, so Channel's is always the nearest.
    // Returns the placed scroll POIs (a skill with nowhere to fit gets none).
    placeCoreScrolls(world, q, r) {
        const dist = h => hexDistance(h.q, h.r, q, r);
        const scrolls = [world.placeScroll('channel', q, r, h => dist(h) <= CHANNEL_SCROLL_RADIUS)];
        for (const id of NEAR_CORE_SKILLS)
            scrolls.push(world.placeScroll(id, q, r,
                h => dist(h) > CHANNEL_SCROLL_RADIUS && dist(h) <= NEAR_CORE_SCROLL_RADIUS));
        return scrolls.filter(s => s !== null);
    }

    // An obtainable skill, any level, or null. Used by the Wise Man's hut
    // when its assigned skill is already known.
    rerollHutSkill(learned) {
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
