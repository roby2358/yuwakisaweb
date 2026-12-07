'use strict';
// Player action classes — extracted from index.js so the core game logic
// (move / melee / ranged / skill / move-and-attack) can be exercised
// independently of the rendering and input layer.
//
// Each Action subclass takes a gctx in its constructor. The gctx must provide:
//   live state (live refs via getters):
//     player, world, em, victory, sound, reachable
//   combat callbacks (stay in index.js):
//     dealDamageToEnemy, dealDamageToPlayer, killEnemy, gainXP,
//     enemyDefense, enemyMeleeAttack
//   orchestration callbacks:
//     logCombat, refreshVision, checkHexEntry, centerOn,
//     closeBreach, endGame, offerSettlementReward,
//     showDialog, showOnceDialog, showSkillChoiceDialog, showLevelUpDialog
//   selection / movement helpers:
//     deselectPlayer, refreshSelectionAfterAction, playerMoveCost
//   module-level state setters:
//     setCombatAlerted, setThreatOverlay
//   misc:
//     playerTerrain   (function returning current hex terrain)


// ================================================================
// Pure helpers — no gctx needed
// ================================================================

// MP cost tiers: 0 (free), 1 (natural melee), 2 (ranged), 'all' (zeroes MP),
// 'half' (skills only: floor(current MP / DODGE_MP_DIVISOR)).
// 'free_action' magical affix forces 0 regardless of weapon type.

// Player
const DODGE_MP_DIVISOR = 2;          // a 'half' MP cost (the Dodge skill) spends floor(current MP / this)
const TENTHS_MULT_DIVISOR = 10;      // Siphon Strike's, Execute's and Execute Loot's multiplier is their effectStrength over this
const RANK_MULT_DIVISOR = 5;         // Void Strike's and Dimensional Rend's weapon multiplier is their effectStrength over this
const REND_HP_COST_OFFSET = 4;       // Dimensional Rend's full HP cost is its effectStrength minus this

// Restore, sealing, corruption
const RESTORE_GOLD_CHANCE = 0.16;
const RESTORE_XP_PER_HEX = 3;
const BREACH_SEAL_CHANCE = 0.40;
const MAW_SEAL_CHANCE = 0.20;

function weaponMpCost(wep) {
    if (!wep) return 1;
    if (wep.special === 'free_action') return 0;
    if (wep.mpCost !== undefined) return wep.mpCost;
    return weaponIsRanged(wep) ? 2 : 1;
}

function skillMpCost(skill) {
    return skill.mpCost === undefined ? 'all' : skill.mpCost;
}

// True when the held weapon's type matches a weapon-flow skill's class, so the
// skill flows through it (affixes, range, MP floor). Neutral skills (no
// weaponClass), 'direct' skills (fire from nothing — no weapon leveraged), and
// type mismatches never match — those act as-is.
function skillWeaponMatches(player, skill) {
    const cls = skill.weaponClass;
    const wep = player.weapon();
    if (!wep) return false;
    if (cls === 'ranged') return weaponIsRanged(wep);
    if (cls === 'melee') return !weaponIsRanged(wep);
    return false;
}

// Weapon-flow skills pay max(skill MP, weapon MP) when a matching weapon is
// held; neutral skills and mismatches pay the skill's own MP. 'all' stays 'all'
// and 'half' stays 'half' (no weapon-class skill uses it).
function effectiveSkillMpCost(player, skill) {
    const base = skillMpCost(skill);
    if (base === 'all' || !skillWeaponMatches(player, skill)) return base;
    return Math.max(base, weaponMpCost(player.weapon()));
}

function mpLabel(cost) {
    if (cost === 'all') return say('mp_all', {});
    if (cost === 'half') return say('mp_half', {});
    return say('mp_n', { n: cost });
}

function skillMpLabel(skill) {
    return mpLabel(skillMpCost(skill));
}

// The raw aether a magical ranged weapon's shot costs, apart from any skill: 1, 2 for a heavy one, and nothing for
// a mundane weapon or one whose affix pays for the shot (free_ranged, channel, aether_siphon: a siphon bow
// nets its +AE per hit with no tax).
const UNTAXED_SHOT_SPECIALS = ['free_ranged', 'channel', 'aether_siphon'];
function weaponShotAetherCost(wep) {
    if (!wep.magical || UNTAXED_SHOT_SPECIALS.includes(wep.special)) return 0;
    return wep.aetherCost || 1;
}

function effectiveAetherCost(player, skill) {
    const cost = skill.cost - player.sumEquipped('aether_discount', 'aetherDiscount');
    return Math.max(0, cost);
}

function skillCostLabel(skill, player) {
    return say('skill_cost', { ae: effectiveAetherCost(player, skill), mp: mpLabel(effectiveSkillMpCost(player, skill)) });
}

// Weapon damage a weapon-flow skill adds: the held weapon's damage only when
// its type matches the skill's class; otherwise the skill acts unarmed (1).
function matchedWeaponDamage(player, skill) {
    return skillWeaponMatches(player, skill) ? player.weapon().damage : 1;
}

// Dimensional Rend's full HP cost at the rank-resolved skill `e`. The handler and
// the preview in index.js both read it here.
function rendHpCost(e) {
    return e.effectStrength - REND_HP_COST_OFFSET;
}

// One formula per skill with a damage or heal number, keyed by skill id: the
// pre-roll amount of a SINGLE hit on ONE target, from the rank-resolved skill
// `e`, the player's stats `s` and `w`, the matched weapon damage (see
// matchedWeaponDamage). Each execute*() takes its base amount from here (via
// SkillAction.baseAmount) and then applies its own rolls, multi-hit, area and
// riders; the skill previews in index.js read the same entries.
const mightWeaponFormula = (e, s, w) => w + s.might;
const SKILL_FORMULAS = {
    // Flat: base damage + a stat.
    cosmic_bolt:      (e, s) => e.baseDamage + s.warding,
    shockwave:        (e, s) => e.baseDamage + s.might,
    piercing_shot:    (e, s) => e.baseDamage + s.reflex,
    breach_pulse:     (e, s) => e.baseDamage + s.warding,
    chain_lightning:  (e, s) => e.baseDamage + s.warding,
    meteor:           (e, s) => e.baseDamage + s.warding,
    firestorm:        (e, s) => e.baseDamage + s.might,         // the burn each enemy in the blast takes
    starfall:         (e, s) => e.baseDamage + s.warding * 2,
    void_salvo:       (e, s) => e.baseDamage + s.reflex,
    ricochet:         (e, s) => e.baseDamage + s.reflex,
    lifedrain_blast:  (e, s) => e.baseDamage + s.vigor,
    aether_blast:     (e, s) => e.baseDamage + Math.floor(s.warding / 2),
    havens_light:     (e, s) => e.baseDamage + s.warding,
    // Weapon-scaling melee.
    void_strike:      (e, s, w) => Math.round((w + s.might + s.warding) * e.effectStrength / RANK_MULT_DIVISOR),
    siphon_strike:    (e, s, w) => Math.round((w + s.might) * e.effectStrength / TENTHS_MULT_DIVISOR),
    execute:          (e, s, w) => Math.round((w + s.might) * e.effectStrength / TENTHS_MULT_DIVISOR),
    dimensional_rend: (e, s, w) => Math.round(w * e.effectStrength / RANK_MULT_DIVISOR) + s.vigor,
    sweep:            mightWeaponFormula,
    stun_blow:        mightWeaponFormula,
    immolate:         mightWeaponFormula,
    sundering_blow:   mightWeaponFormula,
    // Heal.
    mending_light:    (e, s) => e.effectStrength + s.vigor * 3,
};

// Push target one hex away from source along the closest hex direction.
function knockbackHex(fromQ, fromR, targetQ, targetR) {
    const dq = targetQ - fromQ, dr = targetR - fromR;
    const dirs = [
        { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
        { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }
    ];
    let best = dirs[0], bestDot = -Infinity;
    for (const d of dirs) {
        const dot = d.q * dq + d.r * dr;
        if (dot > bestDot) { bestDot = dot; best = d; }
    }
    return { q: targetQ + best.q, r: targetR + best.r };
}

// ================================================================
// Action base — gctx is injected; shared combat helpers live here.
// ================================================================

class Action {
    constructor(gctx) { this.gctx = gctx; }

    execute() { throw new Error('Action.execute() must be implemented'); }

    spendMP(cost) {
        const player = this.gctx.player;
        if (cost === 'all') player.mp = 0;
        else if (cost === 'half') player.mp -= Math.floor(player.mp / DODGE_MP_DIVISOR);
        else player.mp = Math.max(0, player.mp - cost);
    }

    spendWeaponMP() {
        this.spendMP(weaponMpCost(this.gctx.player.weapon()));
    }

    // Adjusted base damage from equipment passives (Breach Jewel, Aether Signet,
    // Chaos Attune). Mutates player.aether for Aether Signet.
    applyEquipmentBonusDamage(baseDmg) {
        const { player, world, logCombat, playerTerrain } = this.gctx;
        let dmg = baseDmg;
        const breachBonus = player.sumEquipped('breach_jewel', 'breachBonus');
        if (breachBonus) {
            const near = world.pois.some(p => (p.type === POI.BREACH || p.type === POI.MAW) && hexDistance(player.q, player.r, p.q, p.r) <= 3);
            if (near) { dmg += breachBonus; logCombat(say('log_breach_jewel', { n: breachBonus }), 'log-info'); }
        }
        const signet = player.equipped('aether_signet');
        if (signet && player.aether >= player.maxAether()) {
            dmg += signet.aetherSignetDamage;
            player.aether -= signet.aetherSignetCost;
            logCombat(say('log_aether_signet', { n: signet.aetherSignetDamage }), 'log-info');
        }
        if (isChaosTerrain(playerTerrain())) dmg += player.sumEquipped('chaos_attune', 'chaosAttuneMight');
        return dmg;
    }

    // Runs before the damage calc. Shred mutates enemy.defReduction in place
    // so the current hit benefits; pierce is returned as a per-hit modifier
    // the caller merges into the dealDamageToEnemy opts.
    applyPreHitEffects(wep, enemy) {
        if (!wep) return {};
        if (wep.special === 'defense_shred') {
            enemy.defReduction = (enemy.defReduction || 0) + wep.shredAmount;
            this.gctx.logCombat(say('log_shreds', { n: wep.shredAmount }), 'log-info');
        }
        if (wep.special === 'armor_pierce') return { pierceAmount: wep.pierceAmount };
        return {};
    }

    // Apply weapon on-hit effects after a strike. Lifesteal/siphon/channel fire
    // regardless of kill; burn/knockback only mark the enemy if it's still alive.
    applyOnHitEffects(wep, enemy) {
        if (!wep) return;
        const { player, em, world, logCombat, endGame } = this.gctx;

        if (wep.special === 'lifesteal') {
            const heal = wep.lifestealAmount;
            player.hp = Math.min(player.maxHP(), player.hp + heal);
            logCombat(say('log_lifesteal', { n: heal }), 'log-heal');
        }
        if (wep.special === 'aether_siphon') {
            player.aether = Math.min(player.maxAether(), player.aether + wep.siphonAmount);
            logCombat(say('log_siphon_ae', { n: wep.siphonAmount }), 'log-info');
        }
        if (wep.special === 'channel') {
            player.hp -= wep.channelDamage;
            logCombat(say('log_channel_self', { n: wep.channelDamage }), 'log-dmg');
            if (player.hp <= 0) { player.hp = 0; endGame(false); }
        }

        if (enemy.hp <= 0) return;

        if (wep.special === 'burn') {
            enemy.burnDamage = (enemy.burnDamage || 0) + wep.burnDamage;
            logCombat(say('log_burning', { name: em.getDef(enemy.type).name }), 'log-dmg');
        }
        if (wep.special === 'knockback') {
            const dest = knockbackHex(player.q, player.r, enemy.q, enemy.r);
            const hex = world.getHex(dest.q, dest.r);
            const occupied = em.enemies.some(e => e.q === dest.q && e.r === dest.r);
            if (hex && world.isPassable(hex) && !occupied && !(dest.q === player.q && dest.r === player.r)) {
                enemy.q = dest.q;
                enemy.r = dest.r;
                logCombat(say('log_knocked_back', {}), 'log-info');
            }
        }
    }

    // Nearest enemy within bounceRange of (q,r) that isn't in hitSet, else null.
    nearestUnhit(q, r, bounceRange, hitSet) {
        const { em } = this.gctx;
        let closest = null, closestDist = Infinity;
        for (const enemy of em.enemies) {
            if (hitSet.has(enemy)) continue;
            const d = hexDistance(q, r, enemy.q, enemy.r);
            if (d <= bounceRange && d < closestDist) { closestDist = d; closest = enemy; }
        }
        return closest;
    }

    // --- Multi-target affix traversal (shared by damage strikes and Loot) ---

    // Ordered enemies a bounce affix reaches: hop from `primary` to the nearest
    // not-yet-seen enemy within `bounceRange`, up to `bounceCount` hops.
    chainTargets(primary, bounceCount, bounceRange) {
        const seen = new Set([primary]);
        const targets = [];
        let q = primary.q, r = primary.r;
        for (let i = 0; i < bounceCount; i++) {
            const next = this.nearestUnhit(q, r, bounceRange, seen);
            if (!next) break;
            seen.add(next);
            targets.push(next);
            q = next.q; r = next.r;
        }
        return targets;
    }

    // Enemies on hexes adjacent to (q, r), excluding `exclude`.
    adjacentEnemies(q, r, exclude) {
        const { em } = this.gctx;
        const result = [];
        for (const n of hexNeighbors(q, r)) {
            const adj = em.enemies.find(e => e.q === n.q && e.r === n.r && e !== exclude);
            if (adj) result.push(adj);
        }
        return result;
    }

    // The extra enemies a melee multi-target affix reaches from `primary`.
    // One targeting dispatch shared by WeaponStrike (damage) and Loot (theft).
    meleeAffixTargets(weapon, primary) {
        if (weapon.special === 'chain' || weapon.special === 'reverberate') return this.chainTargets(primary, weapon.chainCount, 2);
        if (weapon.special === 'sweep') return this.adjacentEnemies(this.gctx.player.q, this.gctx.player.r, primary).slice(0, weapon.sweepCount);
        return [];
    }

    // Bounce damage hex-to-hex with raw (no bellCurve) damage minus flat
    // defense. Per-jump bonus stacks each hop. Used by Chain Lightning, where
    // the skill's primary roll already happened. Weapon chain/reverberate now
    // route through WeaponStrike/RangedStrike and don't use this helper.
    chainBounceRaw(skillName, dmg, startQ, startR, bounceCount, bounceRange, hitSet, perJumpBonus, stunBucket) {
        const { em, sound, logCombat, killEnemy, enemyDefense, rollPlayerStun } = this.gctx;
        let curQ = startQ, curR = startR;
        for (let i = 0; i < bounceCount; i++) {
            dmg += perJumpBonus;
            const closest = this.nearestUnhit(curQ, curR, bounceRange, hitSet);
            if (!closest) break;
            hitSet.add(closest);
            const closestDef = em.getDef(closest.type);
            const eDef = enemyDefense(closest, closestDef);
            const actualDmg = Math.max(1, dmg - eDef);
            closest.hp -= actualDmg;
            logCombat(say('log_chain_hit', { source: skillName, dmg: actualDmg, name: closestDef.name }), 'log-dmg');
            sound.hitEnemy();
            rollPlayerStun(closest, dmg, stunBucket, 0);
            if (closest.hp <= 0) killEnemy(closest, {});
            curQ = closest.q; curR = closest.r;
        }
    }

    pushEnemyAway(enemy, fromQ, fromR) {
        const { player, world, em } = this.gctx;
        const dest = knockbackHex(fromQ, fromR, enemy.q, enemy.r);
        const hex = world.getHex(dest.q, dest.r);
        const occupied = em.enemies.some(e => e !== enemy && e.q === dest.q && e.r === dest.r);
        if (hex && world.isPassable(hex) && !occupied && !(dest.q === player.q && dest.r === player.r)) {
            enemy.q = dest.q;
            enemy.r = dest.r;
        }
    }

}

// Base for weapon-driven strikes. Two-phase: Phase 1 collects all targets
// (primary + affix-driven secondaries) into entries. Phase 2 applies each
// entry uniformly — pre-hit, N damage hits, post-hit — so post-hit effects
// (burn, lifesteal, knockback, shred) fire on every target the strike
// touches, not just the primary. Subclasses define affix-specific target
// collection. Options: { hitCount, suppressWeaponMulti, bypassDefense, ignorePercent (the share of the target's defense a skill ignores) }.
class Strike {
    constructor(action, baseDmg, sourceName, stunBucket, options) {
        this.action = action;
        this.gctx = action.gctx;
        this.baseDmg = baseDmg;
        this.sourceName = sourceName;
        this.stunBucket = stunBucket;
        this.options = options || {};
        this.hitTargets = new Set();
    }

    apply(enemy) {
        this.primary = enemy;
        this.wep = this.gctx.player.weapon();
        // Affixes apply only when the weapon's type matches this strike's class.
        this.matched = this.weaponMatches();
        this.totalDealt = 0;
        this.setupDamage();
        for (const entry of this.collectTargets()) this.applyEntry(entry);
        return this.primaryResult;
    }

    // Override per subclass: whether the held weapon's type matches this
    // strike's class (melee/ranged). Base = false (neutral, no weapon flow).
    weaponMatches() { return false; }

    setupDamage() {
        this.dmg = this.action.applyEquipmentBonusDamage(this.baseDmg);
    }

    collectTargets() {
        const entries = [this.primaryEntry()];
        if (this.matched && !this.options.suppressWeaponMulti) this.appendWeaponAffixes(entries);
        if (this.options.skillChain) this.appendSkillChain(entries);
        if (this.options.skillSweep) this.appendSweep(entries, this.options.skillSweep);
        return entries;
    }

    primaryEntry() {
        return {
            target: this.primary,
            hitCount: this.options.hitCount ?? (this.matched ? this.weaponPrimaryHitCount() : 1),
            label: this.sourceName,
            dmg: this.dmg
        };
    }

    secondaryEntry(target, label) {
        return { target, hitCount: 1, label, dmg: this.dmg };
    }

    appendSkillChain(entries) {
        const sc = this.options.skillChain;
        this.appendChain(entries, sc.label, sc.bounceCount, sc.bounceRange, sc.perJumpBonus || 0);
    }

    // Sweep: strike up to `count` enemies ringing the player. Primary target is
    // excluded by the neighbor lookup, so primary + count = count+1 total. Shared
    // by the weapon `sweep` affix and the Sweep skill.
    appendSweep(entries, count) {
        const { player } = this.gctx;
        let remaining = count;
        for (const adj of this.neighborEnemiesOf(player.q, player.r)) {
            if (remaining <= 0) break;
            entries.push(this.secondaryEntry(adj, say('src_sweep', {})));
            remaining--;
        }
    }

    // Override per subclass: returns primary-hit count from weapon affix.
    weaponPrimaryHitCount() { return 1; }

    // Override per subclass: push affix-driven secondaries onto entries.
    appendWeaponAffixes(entries) {}

    // Whether this strike bypasses enemy defense: a skill that says so, or a matching weapon with the
    // ignore_defense affix (melee and ranged alike).
    ignoreDefense() {
        return Boolean(this.options.bypassDefense) || (this.matched && this.wep.special === 'ignore_defense');
    }

    applyEntry(entry) {
        if (this.hitTargets.has(entry.target)) return;
        this.hitTargets.add(entry.target);
        if (this.options.skillShred) {
            entry.target.defReduction = (entry.target.defReduction || 0) + this.options.skillShred;
            this.gctx.logCombat(say('log_sundered', { n: this.options.skillShred }), 'log-info');
        }
        const opts = this.buildOpts(entry.target);
        const result = this.deliverDamage(entry, opts);
        this.action.applyOnHitEffects(this.matched ? this.wep : null, entry.target);
        if (this.options.skillBurn && entry.target.hp > 0) {
            entry.target.burnDamage = (entry.target.burnDamage || 0) + this.options.skillBurn;
            this.gctx.logCombat(say('log_burning', { name: this.gctx.em.getDef(entry.target.type).name }), 'log-dmg');
        }
        if (entry.target === this.primary) this.primaryResult = result;
    }

    buildOpts(target) {
        const opts = { stunBucket: this.stunBucket, ...this.action.applyPreHitEffects(this.matched ? this.wep : null, target) };
        if (this.ignoreDefense()) opts.ignoreDefense = true;
        if (this.options.ignorePercent) opts.ignorePercent = this.options.ignorePercent;
        if (this.options.skillStun) opts.stunBonus = this.options.skillStun;
        return opts;
    }

    deliverDamage(entry, opts) {
        const { dealDamageToEnemy } = this.gctx;
        const numbered = entry.hitCount > 1;
        let result = null;
        for (let i = 1; i <= entry.hitCount; i++) {
            if (entry.target.hp <= 0) break;
            const label = numbered ? say('src_numbered', { label: entry.label, n: i }) : entry.label;
            result = dealDamageToEnemy(entry.target, entry.dmg, label, opts);
            this.totalDealt += result.dealt;
        }
        return result;
    }

    // Public: apply a single ad-hoc secondary hit on a target. Reuses the same
    // pre/post effect chain so callers can extend a strike beyond its affixes.
    hitSecondary(target, label) {
        this.applyEntry(this.secondaryEntry(target, label));
    }

    // Helper: enemies adjacent to a hex, excluding the primary target. Used by
    // splash (around the target) and sweep (around the player).
    neighborEnemiesOf(q, r) {
        return this.action.adjacentEnemies(q, r, this.primary);
    }

    neighborEnemies() { return this.neighborEnemiesOf(this.primary.q, this.primary.r); }

    // Helper: trace and append a chain bounce sequence. Each bounce becomes
    // its own entry with optional per-jump damage bonus (reverberate).
    appendChain(entries, label, bounceCount, bounceRange, perJumpBonus) {
        let dmg = this.dmg;
        for (const target of this.action.chainTargets(this.primary, bounceCount, bounceRange)) {
            dmg += perJumpBonus;
            entries.push({ target, hitCount: 1, label: say('src_bounce', { label }), dmg });
        }
    }
}

// Per-affix text key for the secondary entries a melee multi-target affix spawns.
const MELEE_AFFIX_LABEL = { chain: 'src_chain_bounce', reverberate: 'src_reverberate_bounce', sweep: 'src_sweep' };

// Melee weapon strike: chain/reverberate, sweep, double/triple_strike.
class WeaponStrike extends Strike {
    weaponMatches() { return !!(this.wep && !weaponIsRanged(this.wep)); }

    weaponPrimaryHitCount() {
        if (this.wep.special === 'double_strike') return 2;
        if (this.wep.special === 'triple_strike') return 3;
        return 1;
    }

    appendWeaponAffixes(entries) {
        const targets = this.action.meleeAffixTargets(this.wep, this.primary);
        if (targets.length === 0) return;
        const label = say(MELEE_AFFIX_LABEL[this.wep.special], {});
        const perJump = this.wep.special === 'reverberate' ? this.wep.chainBonus : 0;
        let dmg = this.dmg;
        for (const target of targets) {
            dmg += perJump;
            entries.push({ target, hitCount: 1, label, dmg });
        }
    }
}

// Ranged weapon strike: chain/reverberate, splash, piercing line, double/
// triple_shot, sniper at max range. Sniper
// adds to primary damage during setup so it rides on every entry's dmg.
class RangedStrike extends Strike {
    weaponMatches() { return !!(this.wep && weaponIsRanged(this.wep)); }

    setupDamage() {
        const { player, logCombat } = this.gctx;
        this.dist = hexDistance(player.q, player.r, this.primary.q, this.primary.r);
        let dmg = this.action.applyEquipmentBonusDamage(this.baseDmg);
        if (this.matched && this.wep.special === 'sniper' && this.dist >= this.wep.range) {
            dmg += this.wep.sniperBonus;
            logCombat(say('log_sniper', { n: this.wep.sniperBonus }), 'log-info');
        }
        this.dmg = dmg;
    }

    weaponPrimaryHitCount() {
        if (this.wep.special === 'double_shot') return 2;
        if (this.wep.special === 'triple_shot') return 3;
        return 1;
    }

    appendWeaponAffixes(entries) {
        if (this.wep.special === 'chain') {
            this.appendChain(entries, say('src_chain', {}), this.wep.chainCount, 2, 0);
        } else if (this.wep.special === 'reverberate') {
            this.appendChain(entries, say('src_reverberate', {}), this.wep.chainCount, 2, this.wep.chainBonus);
        } else if (this.wep.special === 'splash') {
            for (const adj of this.neighborEnemies()) entries.push(this.secondaryEntry(adj, say('src_splash', {})));
        } else if (this.wep.special === 'piercing') {
            this.appendPiercingLine(entries);
        }
    }

    // Piercing affix: walk past primary in the same direction, hex by hex,
    // until we hit one more enemy or run out of range / hit a mountain.
    appendPiercingLine(entries) {
        const { em, world, player } = this.gctx;
        const kb = knockbackHex(player.q, player.r, this.primary.q, this.primary.r);
        const dq = kb.q - this.primary.q, dr = kb.r - this.primary.r;
        for (let i = 1; i <= this.wep.range - this.dist; i++) {
            const pq = this.primary.q + dq * i, pr = this.primary.r + dr * i;
            const target = em.enemies.find(e => e.q === pq && e.r === pr);
            if (target) {
                entries.push(this.secondaryEntry(target, say('src_pierce', {})));
                return;
            }
            const hex = world.getHex(pq, pr);
            if (!hex || hex.terrain === TERRAIN.MOUNTAIN) return;
        }
    }
}

// ================================================================
// MoveAction — walk to a hex (cost pre-resolved by caller)
// ================================================================

class MoveAction extends Action {
    constructor(gctx, q, r, cost) {
        super(gctx);
        this.q = q;
        this.r = r;
        this.cost = cost;
    }

    execute() {
        const { player, victory, sound, refreshVision, checkHexEntry, deselectPlayer } = this.gctx;
        victory.distanceTraveled += hexDistance(player.q, player.r, this.q, this.r);
        player.q = this.q;
        player.r = this.r;
        player.mp -= this.cost;
        player.movedThisTurn = true;
        sound.tick();
        player.hexesMovedThisTurn += this.cost;
        refreshVision();
        checkHexEntry();
        deselectPlayer();
    }
}

// ================================================================
// MeleeAction — strike an adjacent enemy. Includes weapon MP spend.
// Returns { killed }.
// ================================================================

class MeleeAction extends Action {
    constructor(gctx, enemy) {
        super(gctx);
        this.enemy = enemy;
    }

    execute() {
        const gctx = this.gctx;
        const { player, em, dealDamageToPlayer, enemyMeleeAttack } = gctx;
        gctx.setCombatAlerted(true);
        const enemy = this.enemy;

        const baseDmg = player.meleeDamage(em.getDef(enemy.type).chaosSpawned);
        const { killed } = new WeaponStrike(this, baseDmg, say('src_melee', {}), 'primary').apply(enemy);

        if (!killed && !enemy.stunnedNextTurn) {
            const def = em.getDef(enemy.type);
            let counterDmg = enemyMeleeAttack(enemy, def);
            const deflect = player.equipped('counter_deflect');
            if (deflect) counterDmg = Math.floor(counterDmg * (100 - deflect.counterDeflect) / 100);
            dealDamageToPlayer(counterDmg, say('src_counters', { name: def.name }), { attacker: enemy });
        }

        this.spendWeaponMP();
        return { killed };
    }
}

// ================================================================
// RangedAction — fire weapon at distant enemy. Includes weapon MP spend
// and the per-shot aether tax for magical ranged weapons.
// ================================================================

class RangedAction extends Action {
    constructor(gctx, targetQ, targetR) {
        super(gctx);
        this.targetQ = targetQ;
        this.targetR = targetR;
    }

    execute() {
        const gctx = this.gctx;
        const { player, em, refreshSelectionAfterAction } = gctx;
        gctx.setCombatAlerted(true);

        const enemy = em.enemies.find(e => e.q === this.targetQ && e.r === this.targetR);
        if (!enemy) return;
        const dist = hexDistance(player.q, player.r, this.targetQ, this.targetR);
        const baseDmg = player.rangedDamage(dist, em.getDef(enemy.type).chaosSpawned);

        new RangedStrike(this, baseDmg, say('src_ranged', {}), 'other').apply(enemy);

        // Magical ranged costs 1 aether by default; heavy variant doubles it (weaponShotAetherCost).
        const wep = player.weapon();
        if (wep) player.aether = Math.max(0, player.aether - weaponShotAetherCost(wep));
        this.spendWeaponMP();
        refreshSelectionAfterAction();
    }
}

// ================================================================
// MoveAndAttackAction — composite: walk into range and strike.
// Handles the Blink Ring magical-teleport variant up front, otherwise
// finds the cheapest adjacent hex via the caller-supplied `reachable` map.
// ================================================================

class MoveAndAttackAction extends Action {
    constructor(gctx, enemyQ, enemyR) {
        super(gctx);
        this.enemyQ = enemyQ;
        this.enemyR = enemyR;
    }

    execute() {
        const gctx = this.gctx;
        const { player, world, em, logCombat, refreshVision, checkHexEntry, refreshSelectionAfterAction, playerMoveCost, reachable } = gctx;
        const enemy = em.enemies.find(e => e.q === this.enemyQ && e.r === this.enemyR);
        if (!enemy) return;

        // Blink Ring branch: teleport adjacent and swing with bonus might.
        const blink = player.equipped('blink_ring');
        if (blink) {
            const dist = hexDistance(player.q, player.r, this.enemyQ, this.enemyR);
            if (dist > 1 && dist <= blink.blinkRange) {
                const adj = hexNeighbors(this.enemyQ, this.enemyR).filter(n => {
                    const h = world.getHex(n.q, n.r);
                    if (!h || !world.isPassable(h)) return false;
                    if (em.enemies.some(e => e.q === n.q && e.r === n.r)) return false;
                    return true;
                });
                if (adj.length > 0) {
                    const dest = Rando.choice(adj);
                    player.q = dest.q;
                    player.r = dest.r;
                    player.movedThisTurn = true;
                    refreshVision();
                    logCombat(say('log_blink', {}), 'log-info');
                    const origMight = player.stats.might;
                    player.stats.might += blink.blinkBonus;
                    const { killed } = new MeleeAction(gctx, enemy).execute();
                    player.stats.might = origMight;
                    if (killed) {
                        const hex = world.getHex(this.enemyQ, this.enemyR);
                        if (hex && world.isPassable(hex)) {
                            player.q = this.enemyQ; player.r = this.enemyR;
                            refreshVision();
                            checkHexEntry();
                        }
                    }
                    refreshSelectionAfterAction();
                    return;
                }
            }
        }

        // Find cheapest adjacent hex via reachability
        let bestHex = null, bestCost = Infinity;
        if (hexDistance(player.q, player.r, this.enemyQ, this.enemyR) === 1) {
            bestHex = { q: player.q, r: player.r };
            bestCost = 0;
        } else {
            for (const n of hexNeighbors(this.enemyQ, this.enemyR)) {
                const cost = reachable ? reachable.get(hexKey(n.q, n.r)) : undefined;
                if (cost !== undefined && cost < bestCost) { bestCost = cost; bestHex = n; }
            }
        }
        if (!bestHex) return;

        if (bestCost > 0) {
            player.q = bestHex.q;
            player.r = bestHex.r;
            player.mp -= bestCost;
            player.movedThisTurn = true;
            player.hexesMovedThisTurn += bestCost;
            refreshVision();
        }

        const { killed } = new MeleeAction(gctx, enemy).execute();
        if (killed) {
            const hex = world.getHex(this.enemyQ, this.enemyR);
            if (hex && world.isPassable(hex)) {
                const moveCost = playerMoveCost(hex);
                if (player.mp >= moveCost) {
                    player.q = this.enemyQ;
                    player.r = this.enemyR;
                    player.mp -= moveCost;
                    refreshVision();
                    checkHexEntry();
                }
            }
        }

        refreshSelectionAfterAction();
    }
}

// ================================================================
// SkillAction — dispatches to per-skill handler functions.
// Skill-specific helpers (abort, AoE, restoration) live here as methods.
// Handler signature: (action) => false | undefined; return false to skip
// the MP spend (early-exit aborts, or persistent overlays like Ground Weeps).
// ================================================================

class SkillAction extends Action {
    constructor(gctx, skillId, targetQ, targetR) {
        super(gctx);
        this.skillId = skillId;
        // Resolve to this skill's current tier so every handler reads scaled
        // values (damage, range, counts) through action.skill transparently.
        this.skill = effectiveSkill(SKILLS[skillId], gctx.player.rankOf(skillId));
        this.targetQ = targetQ;
        this.targetR = targetR;
    }

    execute() {
        const gctx = this.gctx;
        const { player, logCombat } = gctx;
        if (!this.skill) return;
        const cost = effectiveAetherCost(player, this.skill);
        if (player.aether < cost) { logCombat(say('log_not_enough_aether', {}), 'log-info'); return; }

        const handler = SKILL_HANDLERS[this.skillId];
        if (!handler) return;

        this.aetherSpent = cost;
        player.aether -= cost;
        gctx.setCombatAlerted(true);

        const result = handler(this);
        if (result !== false) this.spendMP(effectiveSkillMpCost(player, this.skill));
    }

    // This skill's SKILL_FORMULAS amount at its current rank, stats and weapon.
    baseAmount() {
        const { player } = this.gctx;
        return SKILL_FORMULAS[this.skillId](this.skill, player.stats, matchedWeaponDamage(player, this.skill));
    }

    abortSkill(message) {
        if (message) this.gctx.logCombat(message, 'log-info');
        return false;
    }

    abortSkillWithRefund(message) {
        if (message) this.gctx.logCombat(message, 'log-info');
        this.gctx.player.aether += this.aetherSpent || 0;
        return false;
    }

    applyAoeDamage(skillName, dmg, range, stunBucket) {
        const { player, em, dealDamageToEnemy } = this.gctx;
        for (const h of hexesInRange(player.q, player.r, range)) {
            const enemy = em.enemyAt(h.q, h.r);
            if (enemy) dealDamageToEnemy(enemy, dmg, skillName, { stunBucket });
        }
    }

    applyAoeDamageAt(skillName, dmg, centerQ, centerR, range, stunBucket) {
        const { em, dealDamageToEnemy } = this.gctx;
        for (const h of hexesInRange(centerQ, centerR, range)) {
            const enemy = em.enemyAt(h.q, h.r);
            if (enemy) dealDamageToEnemy(enemy, dmg, skillName, { stunBucket });
        }
    }

    // Set every living enemy within `radius` of the centre burning for `burn` (paid by tickBurns).
    applyBurnAt(burn, centerQ, centerR, radius) {
        const { em, logCombat } = this.gctx;
        for (const h of hexesInRange(centerQ, centerR, radius)) {
            const enemy = em.enemyAt(h.q, h.r);
            if (!enemy || enemy.hp <= 0) continue;
            enemy.burnDamage = (enemy.burnDamage || 0) + burn;
            logCombat(say('log_burning', { name: em.getDef(enemy.type).name }), 'log-dmg');
        }
    }

    // Restore shattered hexes; decrement nearby shatteredCount; revert distressed
    // hexes whose count dropped to 0; distress restored hexes still near shatters.
    // Shared by Restore and Salvage.
    restoreShatteredHexes(hexes) {
        const { world } = this.gctx;
        for (const hex of hexes) {
            hex.terrain = UNSHATTERED_VERSION[hex.terrain];
        }
        for (const hex of hexes) {
            for (const coord of hexesInRange(hex.q, hex.r, SHATTER_RADIUS)) {
                const h = world.getHex(coord.q, coord.r);
                if (h) h.shatteredCount = Math.max(0, h.shatteredCount - 1);
            }
        }
        const checked = new Set();
        for (const hex of hexes) {
            for (const coord of hexesInRange(hex.q, hex.r, SHATTER_RADIUS)) {
                const key = hexKey(coord.q, coord.r);
                if (checked.has(key)) continue;
                checked.add(key);
                const h = world.getHex(coord.q, coord.r);
                if (!h) continue;
                if (h.shatteredCount === 0 && UNDISTRESSED_VERSION[h.terrain] !== undefined) {
                    h.terrain = UNDISTRESSED_VERSION[h.terrain];
                }
            }
            if (hex.shatteredCount > 0 && DISTRESSED_VERSION[hex.terrain] !== undefined) {
                hex.terrain = DISTRESSED_VERSION[hex.terrain];
            }
        }
    }
}

// ================================================================
// Skill handlers — one function per skill. Receive the SkillAction
// instance; access game state via action.gctx and the skill via action.skill.
// ================================================================

// ---- Combat skills (anytime) ----

function executeRestore(action) {
    const { player, world, em, victory, logCombat, gainXP, closeBreach, offerSettlementReward, showDialog, showOnceDialog } = action.gctx;
    const skill = action.skill;
    const range = RESTORE_BASE_RANGE + Math.floor(player.level / RESTORE_LEVELS_PER_RANGE);
    const shatteredHexes = hexesInRange(player.q, player.r, range)
        .map(h => world.getHex(h.q, h.r))
        .filter(h => h && UNSHATTERED_VERSION[h.terrain] !== undefined);
    const unravelerAlive = em.enemies.find(e => e.type === ENEMY_TYPE.UNRAVELER);
    const openBreach = world.pois.find(p => p.type === POI.BREACH && !p.closed);
    const breachInRange = world.pois.find(p =>
        (p.type === POI.BREACH || (p.type === POI.MAW && !unravelerAlive && !openBreach)) &&
        p.guardianDefeated && !p.closed &&
        hexDistance(player.q, player.r, p.q, p.r) <= range
    );
    const mawInRange = world.pois.find(p =>
        p.type === POI.MAW && !p.closed &&
        hexDistance(player.q, player.r, p.q, p.r) <= range
    );
    if (mawInRange && unravelerAlive) {
        showOnceDialog('mawBlockedByUnraveler', say('title_maw_resists', {}),
            say('maw_resists', {}),
            [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
    } else if (mawInRange && openBreach) {
        for (const p of world.pois) {
            if (p.type === POI.BREACH && !p.closed) world.revealed.add(hexKey(p.q, p.r));
        }
        showOnceDialog('mawBlockedByBreaches', say('title_maw_hungers', {}),
            say('maw_hungers', {}),
            [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
    }
    if (shatteredHexes.length === 0 && !breachInRange) {
        return action.abortSkill(say('log_no_shattered_in_range', {}));
    }
    action.restoreShatteredHexes(shatteredHexes);
    const ae = Math.min(player.maxAether() - player.aether, shatteredHexes.length);
    player.aether += ae;
    let goldFound = 0;
    for (let i = 0; i < shatteredHexes.length; i++) {
        if (Rando.bool(RESTORE_GOLD_CHANCE)) goldFound++;
    }
    if (goldFound > 0) { player.gold += goldFound; victory.goldCollected += goldFound; }
    victory.hexesRestored += shatteredHexes.length;
    if (shatteredHexes.length > 0) {
        gainXP(shatteredHexes.length * RESTORE_XP_PER_HEX);
        const hexes = sayCount(shatteredHexes.length, { one: 'word_hex', many: 'word_hexes' }, {});
        const msg = goldFound > 0
            ? say('log_restored_gold', { n: shatteredHexes.length, hexes, ae, gold: goldFound })
            : say('log_restored', { n: shatteredHexes.length, hexes, ae });
        logCombat(msg, 'log-heal');
        offerSettlementReward(shatteredHexes);
    }
    if (breachInRange) {
        const chance = breachInRange.type === POI.MAW ? MAW_SEAL_CHANCE : BREACH_SEAL_CHANCE;
        if (Rando.bool(chance)) {
            closeBreach(breachInRange);
        } else {
            showDialog(say('title_restore', {}), say('restore_failed', {}), [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
        }
    }
}

function executeVoidStrike(action) {
    const { em } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    new WeaponStrike(action, action.baseAmount(), say('src_void_strike', {}), 'primary').apply(enemy);
}

function executePhaseStep(action) {
    const { player, refreshVision, checkHexEntry, logCombat } = action.gctx;
    player.q = action.targetQ;
    player.r = action.targetR;
    player.phaseStepUsedThisTurn = true;
    refreshVision();
    logCombat(say('log_phase_step', {}), 'log-info');
    checkHexEntry();
}

function executeWaterSkip(action) {
    const { player, refreshVision, checkHexEntry, logCombat } = action.gctx;
    player.q = action.targetQ;
    player.r = action.targetR;
    refreshVision();
    logCombat(say('log_water_skip', {}), 'log-info');
    checkHexEntry();
}

function executeMountainSkip(action) {
    const { player, refreshVision, checkHexEntry, logCombat } = action.gctx;
    player.q = action.targetQ;
    player.r = action.targetR;
    refreshVision();
    logCombat(say('log_mountain_skip', {}), 'log-info');
    checkHexEntry();
}

function executeCosmicBolt(action) {
    const { em, dealDamageToEnemy } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    dealDamageToEnemy(enemy, action.baseAmount(), say('src_cosmic_bolt', {}), { stunBucket: 'other' });
}

function executeShockwave(action) {
    const { player, em, logCombat, dealDamageToEnemy } = action.gctx;
    const skill = action.skill;
    const dmg = action.baseAmount();
    const survivors = [];
    for (const h of hexesInRange(player.q, player.r, skill.range)) {
        const enemy = em.enemyAt(h.q, h.r);
        if (!enemy) continue;
        dealDamageToEnemy(enemy, dmg, say('src_shockwave', {}), { stunBucket: 'primary' });
        if (enemy.hp > 0) survivors.push(enemy);
    }
    for (const enemy of survivors) action.pushEnemyAway(enemy, player.q, player.r);
    logCombat(say('log_shockwave', {}), 'log-info');
}

function executeSiphonStrike(action) {
    const { player, em, logCombat } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    const strike = new WeaponStrike(action, action.baseAmount(), say('src_siphon_strike', {}), 'primary');
    strike.apply(enemy);
    if (strike.totalDealt > 0) {
        player.hp = Math.min(player.maxHP(), player.hp + strike.totalDealt);
        logCombat(say('log_siphon_hp', { n: strike.totalDealt }), 'log-heal');
    }
}

function executePiercingShot(action) {
    const { em } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    new RangedStrike(action, action.baseAmount(), say('src_penetrating_shot', {}), 'other', { ignorePercent: action.skill.ignorePercent }).apply(enemy);
}

function executeWarpShield(action) {
    const { player, logCombat } = action.gctx;
    player.warpShieldTurns = action.skill.duration;
    logCombat(say('log_warp_shield', {}), 'log-info');
}

function executeReflect(action) {
    const { player, logCombat } = action.gctx;
    player.reflectTurns = action.skill.duration;
    logCombat(say('log_reflect', {}), 'log-info');
}

function executeChannel(action) {
    const { player, logCombat } = action.gctx;
    const aeDeficit = player.maxAether() - player.aether;
    if (aeDeficit <= 0) {
        logCombat(say('log_channel_full', {}), 'log-info');
        return;
    }
    const ratio = action.skill.effectStrength;
    const hpLost = Math.min(aeDeficit * ratio, Math.floor(player.hp / 2));
    const aeGain = Math.max(1, Math.floor(hpLost / ratio));
    player.hp -= hpLost;
    player.aether = Math.min(player.maxAether(), player.aether + aeGain);
    logCombat(say('log_channel', { hp: hpLost, ae: aeGain }), 'log-info');
}

function executeBreachPulse(action) {
    action.applyAoeDamage(say('src_breach_pulse', {}), action.baseAmount(), action.skill.range, 'other');
}

function executeChainLightning(action) {
    const { em, dealDamageToEnemy } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    const skill = action.skill;
    const dmg = action.baseAmount();
    const label = say('src_chain_lightning', {});
    dealDamageToEnemy(enemy, dmg, label, { stunBucket: 'other' });
    action.chainBounceRaw(label, dmg, action.targetQ, action.targetR, skill.hitCount, skill.effectStrength, new Set([enemy]), 0, 'other');
}

// Melee weapon skill: weapon + Might to the targeted enemy, carrying one
// strike option (burn/shred/sweep/stun). Skills never provoke counters.
function mightWeaponSkill(action, label, options) {
    const { em } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    new WeaponStrike(action, action.baseAmount(), label, 'primary', options).apply(enemy);
}

function executeImmolate(action) {
    mightWeaponSkill(action, say('src_immolate', {}), { skillBurn: action.skill.effectStrength });
}

function executeSweep(action) {
    mightWeaponSkill(action, say('src_sweep', {}), { skillSweep: action.skill.hitCount });
}

function executeStunBlow(action) {
    mightWeaponSkill(action, say('src_stun', {}), { skillStun: action.skill.effectStrength });
}

function executeMendingLight(action) {
    const { player, logCombat } = action.gctx;
    const heal = action.baseAmount();
    player.hp = Math.min(player.maxHP(), player.hp + heal);
    logCombat(say('log_healed', { n: heal }), 'log-heal');
}

function executeSprint(action) {
    const { player, logCombat } = action.gctx;
    const bonus = action.skill.effectStrength;
    player.mp += bonus;
    player.sprintUsedThisTurn = true;
    logCombat(say('log_sprint', { n: bonus }), 'log-info');
}

function executeDodge(action) {
    const { player, logCombat } = action.gctx;
    player.dodgeSkillBonus = action.skill.effectStrength;
    logCombat(say('log_dodge_raised', { n: player.dodgeSkillBonus }), 'log-info');
}

function executeGravityWell(action) {
    const { player, world, em, logCombat } = action.gctx;
    for (const h of hexesInRange(player.q, player.r, action.skill.range)) {
        const enemy = em.enemyAt(h.q, h.r);
        if (!enemy) continue;
        let closest = null, closestDist = Infinity;
        for (const n of hexNeighbors(enemy.q, enemy.r)) {
            const d = hexDistance(n.q, n.r, player.q, player.r);
            const hex = world.getHex(n.q, n.r);
            if (!hex || !world.isPassable(hex)) continue;
            if (em.enemies.some(e2 => e2 !== enemy && e2.q === n.q && e2.r === n.r)) continue;
            if (n.q === player.q && n.r === player.r) continue;
            if (d < closestDist) { closestDist = d; closest = n; }
        }
        if (closest) { enemy.q = closest.q; enemy.r = closest.r; }
    }
    logCombat(say('log_gravity_well', {}), 'log-info');
}

function executeSunderingBlow(action) {
    mightWeaponSkill(action, say('src_shredding_blow', {}), { skillShred: action.skill.effectStrength });
}

function executeMeteor(action) {
    const { logCombat } = action.gctx;
    action.applyAoeDamageAt(say('src_meteor', {}), action.baseAmount(), action.targetQ, action.targetR, action.skill.effectStrength, 'other');
    logCombat(say('log_meteor', {}), 'log-info');
}

function executeFirestorm(action) {
    action.applyBurnAt(action.baseAmount(), action.targetQ, action.targetR, action.skill.effectStrength);
    action.gctx.logCombat(say('log_firestorm', {}), 'log-info');
}

function executeDimensionalRend(action) {
    const { player, em, logCombat } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    // Never below 1 HP: a player short of the full cost pays down to 1 HP and the
    // whole strike scales by the share paid. checkSkillUsage blocks the cast at 1 HP.
    const hpCost = rendHpCost(action.skill);
    const paid = Math.min(hpCost, player.hp - 1);
    if (paid <= 0) return false;
    player.hp -= paid;
    logCombat(say('log_rend_cost', { n: paid }), 'log-dmg');
    const share = paid / hpCost;
    if (share < 1) logCombat(say('log_rend_weakened', { pct: Math.round(100 * share) }), 'log-info');
    new WeaponStrike(action, Math.round(action.baseAmount() * share), say('src_dimensional_rend', {}), 'other').apply(enemy);
}

function executeExecute(action) {
    const { em } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    new WeaponStrike(action, action.baseAmount(), say('src_execute', {}), 'primary').apply(enemy);
}

function executeRicochet(action) {
    const { em } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    const skill = action.skill;
    const dmg = action.baseAmount();
    const label = say('src_ricochet', {});
    new RangedStrike(action, dmg, label, 'other', {
        suppressWeaponMulti: true,
        skillChain: { label, bounceCount: skill.hitCount, bounceRange: skill.effectStrength }
    }).apply(enemy);
}

function executeStarfall(action) {
    action.applyAoeDamage(say('src_starfall', {}), action.baseAmount(), action.skill.range, 'other');
}

function executeVoidSalvo(action) {
    const { em } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    new RangedStrike(action, action.baseAmount(), say('src_salvo', {}), 'other', { hitCount: action.skill.hitCount, suppressWeaponMulti: true }).apply(enemy);
}

function executeRecall(action) {
    const { player, world, refreshVision, centerOn, logCombat } = action.gctx;
    const havens = world.havens();
    if (havens.length === 0) return action.abortSkillWithRefund(say('log_no_havens', {}));
    // Stable cycle order: clockwise around the havens' centroid, so repeated Recalls
    // from a haven walk the whole ring in visual order. Screen y points down, so an
    // ascending atan2 is clockwise on screen. The set never changes mid-run, making
    // the order consistent across casts.
    const pts = havens.map(h => ({ h, ...hexToPixel(h.q, h.r) }));
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const cycle = pts
        .sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx))
        .map(p => p.h);
    const onIdx = cycle.findIndex(h => h.q === player.q && h.r === player.r);
    let dest;
    if (onIdx >= 0) {
        // Already standing on a haven — advance to the next one in the cycle.
        dest = cycle[(onIdx + 1) % cycle.length];
    } else {
        // Otherwise teleport to the nearest haven.
        let nearestDist = Infinity;
        for (const h of cycle) {
            const d = hexDistance(player.q, player.r, h.q, h.r);
            if (d < nearestDist) { nearestDist = d; dest = h; }
        }
    }
    player.q = dest.q;
    player.r = dest.r;
    refreshVision();
    centerOn({ q: player.q, r: player.r });
    logCombat(say('log_recall', {}), 'log-info');
}

// ---- Non-combat skills ----

function executeAetherTap(action) {
    const { player, world, logCombat } = action.gctx;
    let cleanCount = 0;
    for (const h of hexesInRange(player.q, player.r, action.skill.range)) {
        const hex = world.getHex(h.q, h.r);
        if (!hex) continue;
        const isWaterOrMountain = hex.terrain === TERRAIN.WATER || hex.terrain === TERRAIN.MOUNTAIN;
        if (!isWaterOrMountain) {
            if (!world.isPassable(hex)) continue;
            if (UNSHATTERED_VERSION[hex.terrain] !== undefined) continue;
            if (UNDISTRESSED_VERSION[hex.terrain] !== undefined) continue;
        }
        cleanCount++;
    }
    const aeGain = Math.ceil(cleanCount / action.skill.effectStrength);
    player.aether = Math.min(player.maxAether(), player.aether + aeGain);
    logCombat(say('log_aether_tap', { ae: aeGain, n: cleanCount }), 'log-info');
}

function executeFarsight(action) {
    const { player, world, logCombat } = action.gctx;
    const farRange = action.skill.range || 12;
    for (const h of hexesInRange(player.q, player.r, farRange)) {
        const key = hexKey(h.q, h.r);
        if (world.hexes.has(key)) {
            world.revealed.add(key);
            world.visible.add(key);
        }
    }
    logCombat(say('log_farsight', {}), 'log-info');
}

function executeProspect(action) {
    const { player, world, logCombat } = action.gctx;
    let revealed = 0;
    for (const h of hexesInRange(player.q, player.r, action.skill.range)) {
        const hex = world.getHex(h.q, h.r);
        if (hex && hex.goldDeposit > 0) {
            const key = hexKey(h.q, h.r);
            if (!world.revealed.has(key)) revealed++;
            world.revealed.add(key);
        }
    }
    if (Rando.bool(0.2)) {
        const candidates = hexesInRange(player.q, player.r, 4)
            .map(h => world.getHex(h.q, h.r))
            .filter(h => h && world.isPassable(h) && h.goldDeposit === 0);
        if (candidates.length > 0) {
            const target = Rando.choice(candidates);
            target.goldDeposit = 10;
            world.revealed.add(hexKey(target.q, target.r));
            logCombat(say('log_struck_gold', {}), 'log-gold');
        }
    }
    logCombat(sayCount(revealed, { none: 'log_prospect_none', one: 'log_prospect_one', many: 'log_prospect_many' }, {}),
        revealed > 0 ? 'log-gold' : 'log-info');
}

function executeCommune(action) {
    const { player, world, logCombat } = action.gctx;
    const range = action.skill.range;
    let poiCount = 0;
    for (const poi of world.pois) {
        if (hexDistance(player.q, player.r, poi.q, poi.r) > range) continue;
        const key = hexKey(poi.q, poi.r);
        if (!world.revealed.has(key)) poiCount++;
        world.revealed.add(key);
    }
    logCombat(sayCount(poiCount, { none: 'log_commune_none', one: 'log_commune_one', many: 'log_commune_many' }, {}), 'log-info');
}

function executeSalvage(action) {
    const { player, world, logCombat } = action.gctx;
    const salvageHexes = hexesInRange(player.q, player.r, action.skill.range)
        .map(h => world.getHex(h.q, h.r))
        .filter(h => h && UNSHATTERED_VERSION[h.terrain] !== undefined);
    if (salvageHexes.length === 0) {
        return action.abortSkill(say('log_no_salvage', {}));
    }
    action.restoreShatteredHexes(salvageHexes);
    let totalGold = 0;
    for (const hex of salvageHexes) {
        const gold = Rando.int(1, 10);
        hex.goldDeposit = (hex.goldDeposit || 0) + gold;
        totalGold += gold;
    }
    const hexes = sayCount(salvageHexes.length, { one: 'word_hex', many: 'word_hexes' }, {});
    logCombat(say('log_salvage', { n: salvageHexes.length, hexes, gold: totalGold }), 'log-gold');
}

function executeSkillSeek(action) {
    const { player, logCombat, showSkillChoiceDialog } = action.gctx;
    const chance = action.skill.effectStrength / 100;
    if (Rando.bool(chance)) {
        logCombat(say('log_insight', {}), 'log-info');
        setTimeout(() => showSkillChoiceDialog(), 300);
    } else {
        logCombat(say('log_insight_fail', {}), 'log-info');
    }
}

function executeSpiritWalk(action) {
    const { player, refreshVision, checkHexEntry, logCombat } = action.gctx;
    player.q = action.targetQ;
    player.r = action.targetR;
    refreshVision();
    logCombat(say('log_spirit_walk', {}), 'log-info');
    checkHexEntry();
}

// Threat overlay persists until dismissed; turn stays alive (no MP spent),
// and the skill can be re-used after dismiss.
function executeGroundWeeps(action) {
    const { world, em, logCombat, enemyMeleeAttack, setThreatOverlay, player } = action.gctx;
    const overlay = new Map();
    for (const [key, hex] of world.hexes) {
        if (hex.isEdge) continue;
        let threat = 0;
        for (const enemy of em.enemies) {
            const d = hexDistance(hex.q, hex.r, enemy.q, enemy.r);
            if (d <= 3) {
                const def = em.getDef(enemy.type);
                threat += enemyMeleeAttack(enemy, def) * (4 - d) / 3;
            }
        }
        if (threat > 0) overlay.set(key, threat);
    }
    setThreatOverlay(overlay);
    logCombat(say('log_ground_weeps', {}), 'log-info');
    return false;
}

function executeRespec(action) {
    const { player, logCombat, showLevelUpDialog } = action.gctx;
    let refund = 0;
    for (const s of STAT_NAMES) {
        refund += player.stats[s] - STARTING_STATS[s];
        player.stats[s] = STARTING_STATS[s];
    }
    player.statPoints += refund;
    player.hp = Math.min(player.hp, player.maxHP());
    player.aether = Math.min(player.aether, player.maxAether());
    logCombat(say('log_renew', { n: refund }), 'log-info');
    setTimeout(() => showLevelUpDialog(0), 100);
}

// Open the Train panel anywhere, mirroring the haven training flow. The dialog's
// own Done button ends the turn (player.mp = 0), so this skips the automatic MP
// spend by returning false — the AE cost was already paid in SkillAction.execute.
function executeRetrain(action) {
    setTimeout(() => action.gctx.showTrainDialog(), 100);
    return false;
}

function executeSanctuary(action) {
    const { player, world } = action.gctx;
    if (world.poiAt(player.q, player.r)) {
        return action.abortSkillWithRefund(say('log_sanctify_blocked', {}));
    }
    if (UNDISTRESSED_VERSION[world.getHex(player.q, player.r).terrain] !== undefined) {
        return action.abortSkillWithRefund(say('log_sanctuary_distressed', {}));
    }
    // Conjure the village, rest, and end turn — all in one cast (handled in index.js
    // so it can pop the dialog and reuse the village rest flow).
    action.gctx.invokeSanctuary();
}

// ---- Special combat skills ----

function executeLoot(action) {
    const { player, em, victory, logCombat } = action.gctx;
    const enemy = em.enemyAt(action.targetQ, action.targetR);
    if (!enemy) return;
    // Chain/sweep weapon affixes extend the grab to nearby enemies,
    // each robbed for up to its own might (same roll as the primary target).
    const targets = [enemy, ...action.meleeAffixTargets(player.weapon(), enemy)];
    const mult = action.skill.effectStrength / TENTHS_MULT_DIVISOR;
    let total = 0;
    for (const target of targets) {
        const goldStolen = Rando.int(0, Math.floor(em.getDef(target.type).attack * mult));
        player.gold += goldStolen;
        victory.goldCollected += goldStolen;
        total += goldStolen;
    }
    logCombat(sayCount(targets.length, { one: 'log_looted', many: 'log_looted_many' }, { gold: total }), 'log-gold');
}

function executeHavensLight(action) {
    const { player, world, em, logCombat, dealDamageToEnemy } = action.gctx;
    const skill = action.skill;
    const poi = world.poiAt(player.q, player.r);
    if (!poi || (poi.type !== POI.HAVEN && poi.type !== POI.VILLAGE)) {
        return action.abortSkillWithRefund(say('log_need_settlement', {}));
    }
    const dmg = action.baseAmount();
    let hitCount = 0;
    for (const h of hexesInRange(player.q, player.r, skill.range)) {
        const enemy = em.enemyAt(h.q, h.r);
        if (!enemy) continue;
        dealDamageToEnemy(enemy, dmg, say('src_havens_light', {}), { stunBucket: 'other' });
        hitCount++;
    }
    logCombat(say('log_havens_light', { n: hitCount }), 'log-info');
}

// ---- Peaceful skills ----

function executeAetherBlast(action) {
    const { player, em, logCombat } = action.gctx;
    const skill = action.skill;
    let hits = 0;
    for (const h of hexesInRange(player.q, player.r, skill.range)) {
        if (em.enemyAt(h.q, h.r)) hits++;
    }
    action.applyAoeDamage(say('src_aether_blast', {}), action.baseAmount(), skill.range, 'other');
    if (hits > 0) {
        const gained = hits * skill.aetherPerHit;
        player.aether = Math.min(player.maxAether(), player.aether + gained);
        logCombat(say('log_ae_per_hit', { n: gained, hits }), 'log-info');
    }
}

function executeLifedrainBlast(action) {
    const { player, em, logCombat } = action.gctx;
    const skill = action.skill;
    let hits = 0;
    for (const h of hexesInRange(player.q, player.r, skill.range)) {
        if (em.enemyAt(h.q, h.r)) hits++;
    }
    action.applyAoeDamage(say('src_lifedrain_blast', {}), action.baseAmount(), skill.range, 'primary');
    if (hits > 0) {
        const healed = hits * skill.hpPerHit;
        player.hp = Math.min(player.maxHP(), player.hp + healed);
        logCombat(say('log_hp_per_hit', { n: healed, hits }), 'log-heal');
    }
}

function executeGarrison(action) {
    const { player, world, logCombat } = action.gctx;
    const skill = action.skill;
    if (player.gold < skill.goldCost) {
        return action.abortSkillWithRefund(say('log_garrison_gold', { gold: skill.goldCost }));
    }
    if (world.poiAt(player.q, player.r)) {
        return action.abortSkillWithRefund(say('log_garrison_poi', {}));
    }
    const hex = world.getHex(player.q, player.r);
    if (!hex || !world.isPassable(hex)) {
        return action.abortSkillWithRefund(say('log_garrison_here', {}));
    }
    const hasNearbySettlement = world.pois.some(p =>
        (p.type === POI.HAVEN || p.type === POI.VILLAGE) && world.visible.has(hexKey(p.q, p.r))
    );
    if (!hasNearbySettlement) {
        return action.abortSkillWithRefund(say('log_garrison_sight', {}));
    }
    player.gold -= skill.goldCost;
    world.addPoi(hex, POI.GARRISON_BUILD, {});
    logCombat(say('log_garrison_commissioned', {}), 'log-info');
}

function executeBountifulHarvest(action) {
    const { player, world, logCombat } = action.gctx;
    let crops = 0;
    for (const h of hexesInRange(player.q, player.r, action.skill.range)) {
        const hex = world.getHex(h.q, h.r);
        if (!hex || !world.isPassable(hex) || hex.goldDeposit > 0) continue;
        if (UNSHATTERED_VERSION[hex.terrain] !== undefined) continue;
        if (UNDISTRESSED_VERSION[hex.terrain] !== undefined) continue;
        hex.goldDeposit = Rando.int(1, 3);
        hex.crop = Rando.choice(CROP_ICONS);
        crops++;
    }
    logCombat(sayCount(crops, { none: 'log_harvest_none', one: 'log_harvest_one', many: 'log_harvest_many' }, {}),
        crops > 0 ? 'log-gold' : 'log-info');
}

const SKILL_HANDLERS = {
    restore: executeRestore,
    void_strike: executeVoidStrike,
    phase_step: executePhaseStep,
    water_skip: executeWaterSkip,
    mountain_skip: executeMountainSkip,
    cosmic_bolt: executeCosmicBolt,
    shockwave: executeShockwave,
    siphon_strike: executeSiphonStrike,
    piercing_shot: executePiercingShot,
    warp_shield: executeWarpShield,
    reflect: executeReflect,
    channel: executeChannel,
    breach_pulse: executeBreachPulse,
    chain_lightning: executeChainLightning,
    immolate: executeImmolate,
    sweep: executeSweep,
    stun_blow: executeStunBlow,
    mending_light: executeMendingLight,
    sprint: executeSprint,
    dodge: executeDodge,
    gravity_well: executeGravityWell,
    sundering_blow: executeSunderingBlow,
    meteor: executeMeteor,
    firestorm: executeFirestorm,
    dimensional_rend: executeDimensionalRend,
    execute: executeExecute,
    ricochet: executeRicochet,
    starfall: executeStarfall,
    void_salvo: executeVoidSalvo,
    recall: executeRecall,
    aether_tap: executeAetherTap,
    farsight: executeFarsight,
    prospect: executeProspect,
    commune: executeCommune,
    salvage: executeSalvage,
    skill_seek: executeSkillSeek,
    spirit_walk: executeSpiritWalk,
    ground_weeps: executeGroundWeeps,
    respec: executeRespec,
    retrain: executeRetrain,
    sanctuary: executeSanctuary,
    loot: executeLoot,
    havens_light: executeHavensLight,
    aether_blast: executeAetherBlast,
    lifedrain_blast: executeLifedrainBlast,
    bountiful_harvest: executeBountifulHarvest,
    garrison: executeGarrison,
};
