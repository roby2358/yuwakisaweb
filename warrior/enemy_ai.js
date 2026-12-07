'use strict';
// enemy_ai.js — Per-behavior enemy AI classes and round orchestration.
//
// One AI subclass per enemy behavior bucket; aiFor(behavior) picks the AI.
// Adding a new class of enemy means writing a new AI subclass and adding
// one entry to BEHAVIOR_AI — no changes to runEnemyAiPhase needed.
//
// The gctx passed to runEnemyAiPhase must supply (mirrors actions.js pattern):
//   state (live getters):    player, world, em, victory, sound
//   predicates (functions):  combatAlerted, isGameOver, playerInForest, playerTerrain
//   combat math (functions): enemyMeleeAttack, enemyRangedAttack, enemyDefense,
//                            enemyEffectiveMaxHp, enemyOnCorruptedTerrain
//   side-effects (callbacks): dealDamageToPlayer, killEnemy, gainXP,
//                             logCombat, damageFloat, render, animDelay, tickGarrisons,
//                             advanceTurn


// ================================================================
// Maw distance field — owned here because spawn weighting and chaos
// scaling both key off it. Index.js reads via the exports below.
// ================================================================

// Player
const RIPOSTE_DIVISOR = 2;           // a riposte reply rolls full strength, then divides by this
const PLAYER_REGEN = 1;              // HP per turn

// Restore, sealing, corruption
const SHATTER_CHANCE = 0.02;
const CORRUPT_REGEN = 1;
const MAW_PROXIMITY_FRACTION = 0.5;  // of mawMaxDist
const MAW_PROXIMITY_ATTACK = 20;     // bonus at the Maw itself
const MAW_PROXIMITY_DEFENSE = 10;
const MAW_PROXIMITY_HP = 20;

// Chaos
const CHAOS_MIGHT_CAP = 500;
const CHAOS_SPAWN_CHANCE = 0.5;
const GUARDIAN_RESPAWN_CHANCE = 0.3;
const GUARDIAN_PRESENCE_RADIUS = 3;
const UNRAVELER_LEASH = 11;

// Enemy AI
const FOREST_STEALTH = 2;            // aggro lost while the player stands in forest
const THREAT_SHROUD_REDUCTION = 2;
const ALERT_RADIUS = 5;              // an alerted fight this close ignores forest stealth
const ALARM_RADIUS = 2;
const HUNT_COLD_RADIUS = 3;
const WILDLIFE_WANDER_CHANCE = 0.3;
const WANDER_CHANCE = 0.5;
const GUARDIAN_WANDER_CHANCE = 0.5;
const MONSTER_LURK_RADIUS = 2;
const RUIN_PATROL_RADIUS = 2;
const RUIN_PATROL_CHANCE = 0.3;
const SETTLEMENT_HUNT_FACTOR = 2;    // x aggro
const KITE_FIRE_CHANCE = 0.5;
const KITE_MIN_DIST = 2;
const KITE_MAX_DIST = 3;
const SWARM_ALLIES = 5;
const SWARM_RADIUS = 3;
const SWARM_WEIGHTS = [20, 10, 5, 5];  // by nearness: nearest settlement first

let mawDistances = null;
let mawMaxDist = 1;

function computeMawDistances(world) {
    const maw = world.pois.find(p => p.type === POI.MAW);
    if (!maw) { mawDistances = new Map(); mawMaxDist = 1; return; }
    const mawHex = world.getHex(maw.q, maw.r);
    mawDistances = bfsHexes(mawHex, world.hexes, hex => {
        const c = MOVEMENT_COST[hex.terrain];
        return c === undefined ? Infinity : c;
    }, Infinity);
    mawMaxDist = 1;
    for (const cost of mawDistances.values()) {
        if (cost > mawMaxDist) mawMaxDist = cost;
    }
}

// Peak creature tier at a hex: ramps linearly from NUM_CREATURE_TIERS-1 at the Maw
// to 0 at the far edge. Hexes disconnected from the Maw default to peak 0 (easiest).
function mawDistancePeak(q, r) {
    if (!mawDistances || mawMaxDist <= 0) return 0;
    const dist = mawDistances.get(hexKey(q, r));
    if (dist === undefined) return 0;
    const t = Math.min(1, dist / mawMaxDist);
    return (NUM_CREATURE_TIERS - 1) * (1 - t);
}

function mawProximityBonus(q, r) {
    if (!mawDistances) return { attack: 0, defense: 0, hp: 0 };
    const dist = mawDistances.get(hexKey(q, r));
    if (dist === undefined) return { attack: 0, defense: 0, hp: 0 };
    const threshold = mawMaxDist * MAW_PROXIMITY_FRACTION;
    if (dist > threshold) return { attack: 0, defense: 0, hp: 0 };
    const t = 1 - dist / threshold;
    return {
        attack: Math.round(MAW_PROXIMITY_ATTACK * t),
        defense: Math.round(MAW_PROXIMITY_DEFENSE * t),
        hp: Math.round(MAW_PROXIMITY_HP * t)
    };
}

// Spawn picker: closer to the Maw → tougher creatures, packs scale to player attack.
// Pack size: bellCurve(playerAttack) / creature.attack — strong creatures spawn alone,
// weak ones swarm.
function pickSpawnPack(q, r, player, em) {
    const peak = mawDistancePeak(q, r);
    const type = Rando.weighted(spawnTierWeights(em.creatureDefs, peak));
    const def = em.getDef(type);
    const playerAttack = player.meleeDamage(false);
    const roll = Rando.bellCurve(playerAttack);
    const packSize = Math.max(1, Math.ceil(roll / def.attack));
    return { type, packSize };
}

// ================================================================
// Melee replies — what the player's gear does back to an enemy that
// has just meleed them on its own turn (EnemyAI.doEnemyMelee). One
// entry per item special, run in order while both sides still stand.
// Every reply is a strike of weapon + Might: an entry says only how
// strong its strike is (`strength`, from the full-strength roll and
// the item carrying the special) and what it logs. runMeleeReply does
// the rest. A new reply effect is a new entry here; no call site changes.
// ================================================================

const MELEE_REPLIES = [
    {
        // Counter Mastery: a full-strength strike back.
        special: 'counter_mastery',
        strength(rolled, item) { return rolled; },
        logLine(dmg) { return say('log_counter_mastery', { dmg }); },
    },
    {
        // Riposte: the lighter sibling, half a strike plus the weapon's riposteDamage.
        special: 'riposte',
        strength(rolled, item) { return Math.floor(rolled / RIPOSTE_DIVISOR) + item.riposteDamage; },
        logLine(dmg) { return say('log_riposte', { dmg }); },
    },
];

// One reply strike: roll weapon + Might, let the reply set its strength, take
// off the enemy's defense (never below 1 damage) and kill the enemy at 0 HP.
// `item` is the equipped item that carries the reply's special.
function runMeleeReply(reply, item, enemy, def, gctx) {
    const { player } = gctx;
    const pWep = player.weapon();
    const rolled = Rando.bellCurve((pWep ? pWep.damage : 1) + player.stats.might);
    const actualDmg = Math.max(1, reply.strength(rolled, item) - gctx.enemyDefense(enemy, def));
    enemy.hp -= actualDmg;
    gctx.logCombat(reply.logLine(actualDmg), 'log-dmg');
    gctx.sound.hitEnemy();
    if (enemy.hp <= 0) gctx.killEnemy(enemy, {});
}

// ================================================================
// EnemyAI base — shared helpers for all per-enemy turn handlers.
// Subclasses override takeTurn(enemy, def, occupied, gctx).
// ================================================================

class EnemyAI {
    async takeTurn(enemy, def, occupied, gctx) {
        throw new Error('EnemyAI.takeTurn() not implemented');
    }

    enemyIsVisible(enemy, prevKey, gctx) {
        const world = gctx.world;
        const fogVisible = world.visible.has(prevKey) || world.visible.has(hexKey(enemy.q, enemy.r));
        // Only animate moves the player can actually see on screen — fog-visible
        // but off-screen units (e.g. revealed by the chaos compass) shouldn't
        // each cost an animation frame.
        return fogVisible && gctx.onScreen(enemy.q, enemy.r);
    }

    async animateMove(enemy, prevKey, gctx) {
        if (!this.enemyIsVisible(enemy, prevKey, gctx)) return;
        await gctx.animDelay(80);
        gctx.render();
    }

    // Forest stealth: drop aggro range by FOREST_STEALTH unless the player has
    // already alerted combat (and is within ALERT_RADIUS).
    forestModifiedAggro(enemy, aggro, gctx) {
        if (!gctx.playerInForest()) return aggro;
        const dist = hexDistance(enemy.q, enemy.r, gctx.player.q, gctx.player.r);
        if (gctx.combatAlerted() && dist <= ALERT_RADIUS) return aggro;
        return Math.max(1, aggro - FOREST_STEALTH);
    }

    baseAggro(def, gctx) {
        let aggro = def.aggroRange;
        if (gctx.player.equipped('threat_shroud')) aggro = Math.max(1, aggro - THREAT_SHROUD_REDUCTION);
        return aggro;
    }

    enemyCanRangedAttack(enemy, def, dist, gctx) {
        return enemyIsRanged(def) && dist > 1 && dist <= def.range
            && gctx.world.hasLOS(enemy, gctx.player);
    }

    doEnemyRanged(enemy, def, gctx) {
        gctx.dealDamageToPlayer(gctx.enemyRangedAttack(enemy, def), say('src_enemy_ranged', { name: def.name }), { attacker: enemy, isRanged: true });
    }

    // The one place an enemy's melee attack lands on the player during the enemy
    // phase: the hit, then each reply the player's gear grants (MELEE_REPLIES).
    // A reply needs both sides standing, so the chain stops once either falls.
    doEnemyMelee(enemy, def, gctx) {
        const { player } = gctx;
        gctx.dealDamageToPlayer(gctx.enemyMeleeAttack(enemy, def), def.name, { attacker: enemy });
        for (const reply of MELEE_REPLIES) {
            if (player.hp <= 0 || enemy.hp <= 0) return;
            const item = player.equipped(reply.special);
            if (item) runMeleeReply(reply, item, enemy, def, gctx);
        }
    }

    // Standard "see player → chase and melee" used by wildlife/monster/guardian.
    // A ranged creature with a clear shot holds its ground and fires instead.
    // Returns true if the enemy spent its turn aggro-chasing.
    async tryAggroChase(enemy, def, aggro, occupied, gctx) {
        const { player, em, world } = gctx;
        const dist = hexDistance(enemy.q, enemy.r, player.q, player.r);
        if (dist > aggro) return false;
        this.soundAlarm(enemy, gctx);
        if (this.enemyCanRangedAttack(enemy, def, dist, gctx)) {
            this.doEnemyRanged(enemy, def, gctx);
            await gctx.animDelay(150); gctx.render();
            return true;
        }
        const prevKey = hexKey(enemy.q, enemy.r);
        em.moveWildlifeToward(enemy, player.q, player.r, occupied, player.q, player.r, world);
        if (this.enemyIsVisible(enemy, prevKey, gctx)) { await gctx.animDelay(80); gctx.render(); }
        if (hexDistance(enemy.q, enemy.r, player.q, player.r) === 1) {
            this.doEnemyMelee(enemy, def, gctx);
            await gctx.animDelay(150); gctx.render();
        }
        return true;
    }

    // Sound the alarm: lock the player's hex as this enemy's target and rouse
    // every enemy within ALARM_RADIUS (single hop) to the same hex. Roused enemies hunt
    // the last-known spot even outside their own aggro range. Guardians ignore
    // the target (they never call tryHuntTarget) but can still raise it.
    soundAlarm(enemy, gctx) {
        const { player, em } = gctx;
        enemy.targetQ = player.q;
        enemy.targetR = player.r;
        for (const other of em.enemies) {
            if (other === enemy) continue;
            if (hexDistance(other.q, other.r, enemy.q, enemy.r) > ALARM_RADIUS) continue;
            other.targetQ = player.q;
            other.targetR = player.r;
        }
    }

    // Hunt a target hex set by an alarm (or a swarm). March toward it via A*;
    // once within HUNT_COLD_RADIUS the trail goes cold and the target clears, so the enemy
    // reverts to its idle behavior. Returns true if it acted.
    tryHuntTarget(enemy, occupied, gctx) {
        if (enemy.targetQ == null) return false;
        const { em, world } = gctx;
        if (hexDistance(enemy.q, enemy.r, enemy.targetQ, enemy.targetR) <= HUNT_COLD_RADIUS) {
            enemy.targetQ = null;
            enemy.targetR = null;
            return false;
        }
        em.moveEnemyToward(enemy, enemy.targetQ, enemy.targetR, occupied, world);
        return true;
    }

    nearestPoiOfType(q, r, types, gctx) {
        const set = new Set(types);
        let best = null;
        for (const poi of gctx.world.pois) {
            if (!set.has(poi.type)) continue;
            const d = hexDistance(q, r, poi.q, poi.r);
            if (!best || d < best.dist) best = { poi, dist: d };
        }
        return best;
    }

    nearestSettlement(q, r, gctx) {
        return this.nearestPoiOfType(q, r, [POI.HAVEN, POI.VILLAGE], gctx);
    }
}

// ================================================================
// WildlifeAI — see player, run at player; otherwise wander.
// ================================================================

class WildlifeAI extends EnemyAI {
    async takeTurn(enemy, def, occupied, gctx) {
        const aggro = this.forestModifiedAggro(enemy, this.baseAggro(def, gctx), gctx);
        if (await this.tryAggroChase(enemy, def, aggro, occupied, gctx)) return;
        const prevKey = hexKey(enemy.q, enemy.r);
        if (this.tryHuntTarget(enemy, occupied, gctx)) { await this.animateMove(enemy, prevKey, gctx); return; }
        if (Rando.bool(WILDLIFE_WANDER_CHANCE)) {
            const { em, player, world } = gctx;
            em.wanderWildlife(enemy, occupied, player.q, player.r, world);
        }
    }
}

// ================================================================
// MonsterAI — wildlife with a settlement-hunting drive.
// Lurks near a settlement (≤2), hunts within aggro*2, else wanders.
// ================================================================

class MonsterAI extends EnemyAI {
    async takeTurn(enemy, def, occupied, gctx) {
        const aggro = this.forestModifiedAggro(enemy, this.baseAggro(def, gctx), gctx);
        if (await this.tryAggroChase(enemy, def, aggro, occupied, gctx)) return;

        const { player, em, world } = gctx;
        const prevKey = hexKey(enemy.q, enemy.r);
        if (this.tryHuntTarget(enemy, occupied, gctx)) { await this.animateMove(enemy, prevKey, gctx); return; }
        const settle = this.nearestSettlement(enemy.q, enemy.r, gctx);

        if (settle && settle.dist <= MONSTER_LURK_RADIUS) {
            em.wanderWildlife(enemy, occupied, player.q, player.r, world);
            await this.animateMove(enemy, prevKey, gctx);
            return;
        }
        if (settle && settle.dist <= aggro * SETTLEMENT_HUNT_FACTOR) {
            em.moveWildlifeToward(enemy, settle.poi.q, settle.poi.r, occupied, player.q, player.r, world);
            await this.animateMove(enemy, prevKey, gctx);
            return;
        }
        em.wanderWildlife(enemy, occupied, player.q, player.r, world);
        await this.animateMove(enemy, prevKey, gctx);
    }
}

// ================================================================
// RuinsGuardianAI — patrols within 2 of a ruin, returns from further out.
// ================================================================

class RuinsGuardianAI extends EnemyAI {
    async takeTurn(enemy, def, occupied, gctx) {
        const aggro = this.forestModifiedAggro(enemy, this.baseAggro(def, gctx), gctx);
        if (await this.tryAggroChase(enemy, def, aggro, occupied, gctx)) return;

        const { player, em, world } = gctx;
        const prevKey = hexKey(enemy.q, enemy.r);
        const ruin = this.nearestPoiOfType(enemy.q, enemy.r, [POI.RUIN], gctx);

        if (ruin && ruin.dist <= RUIN_PATROL_RADIUS) {
            if (Rando.bool(RUIN_PATROL_CHANCE)) {
                this.patrolAroundPoi(enemy, occupied, ruin.poi, gctx);
                await this.animateMove(enemy, prevKey, gctx);
            }
            return;
        }
        if (ruin && ruin.dist <= aggro * SETTLEMENT_HUNT_FACTOR) {
            em.moveWildlifeToward(enemy, ruin.poi.q, ruin.poi.r, occupied, player.q, player.r, world);
            await this.animateMove(enemy, prevKey, gctx);
            return;
        }
        if (Rando.bool(GUARDIAN_WANDER_CHANCE)) {
            em.wanderWildlife(enemy, occupied, player.q, player.r, world);
            await this.animateMove(enemy, prevKey, gctx);
        }
    }

    patrolAroundPoi(enemy, occupied, poi, gctx) {
        const { em, player, world } = gctx;
        const valid = em.validAdjacentMoves(enemy, occupied, true, player.q, player.r, world)
            .filter(n => !(n.q === poi.q && n.r === poi.r));
        if (valid.length > 0) em.moveEnemyToNearest(enemy, [Rando.choice(valid)], occupied);
    }
}

// ================================================================
// ChaosAI — corrupt-spawn behavior. Heals on corrupted terrain, can
// teleport (wraiths), swarms toward settlements when allied, multi-step
// movement, ranged attacks, boss spawning, terrain shatter.
//
// Internal def.behavior keys ('chase', 'kite', 'guard', 'boss', 'teleport')
// dispatch through moveEnemyStep and enemyAttacks. They share enough that
// keeping them in one class beats four trivial subclasses.
// ================================================================

class ChaosAI extends EnemyAI {
    async takeTurn(enemy, def, occupied, gctx) {
        const { player, world } = gctx;

        // Heal on corrupted terrain
        const effMax = gctx.enemyEffectiveMaxHp(enemy);
        if (gctx.enemyOnCorruptedTerrain(enemy, def) && enemy.hp < effMax) {
            enemy.hp = Math.min(effMax, enemy.hp + CORRUPT_REGEN);
        }

        const dist = hexDistance(enemy.q, enemy.r, player.q, player.r);
        let aggro = this.baseAggro(def, gctx);

        // Forest stealth: wraiths lose track entirely, others lose FOREST_STEALTH aggro.
        const inForest = gctx.playerInForest();
        if (inForest && !(gctx.combatAlerted() && dist <= ALERT_RADIUS)) {
            if (def.behavior === 'teleport') aggro = 0;
            else aggro = Math.max(1, aggro - FOREST_STEALTH);
        }
        const prevKey = hexKey(enemy.q, enemy.r);

        // Phase Wraith teleport (blocked by wraith_immune)
        if (def.behavior === 'teleport' && dist <= aggro && !player.equipped('wraith_immune')
            && Rando.bool(def.teleportChance)) {
            await this.tryTeleport(enemy, def, occupied, prevKey, gctx);
        }

        // Aggro check comes first: a detected player rouses the swarm and
        // overrides the swarm march. Guards camp their breach but still raise
        // the alarm.
        const isAggro = dist <= aggro;
        if (isAggro) this.soundAlarm(enemy, gctx);

        // Movement priority: aggro chase > hunt last-known target > swarm > wander.
        // Aggro chase and a guard's camp logic both flow through moveEnemyStep;
        // guards never hunt a roaming target or swarm.
        const isGuard = def.behavior === 'guard';
        const speed = def.speed || 1;
        let moved = !isGuard && !isAggro &&
            (this.tryHuntTarget(enemy, occupied, gctx) || this.trySwarmTrigger(enemy, occupied, gctx));
        if (!moved) {
            for (let step = 0; step < speed; step++) {
                if (this.moveEnemyStep(enemy, def, dist, aggro, occupied, gctx)) moved = true;
            }
        }
        if (moved && this.enemyIsVisible(enemy, prevKey, gctx)) { await gctx.animDelay(80); gctx.render(); }

        const newDist = hexDistance(enemy.q, enemy.r, player.q, player.r);
        const attacked = this.enemyAttacks(enemy, def, newDist, gctx);
        if (attacked) { await gctx.animDelay(150); gctx.render(); }

        this.tryTerrainShatter(enemy, def, gctx);
    }

    async tryTeleport(enemy, def, occupied, prevKey, gctx) {
        const { player, world } = gctx;
        const valid = hexesInRange(player.q, player.r, def.teleportRange).filter(t => {
            const k = hexKey(t.q, t.r);
            const h = world.getHex(t.q, t.r);
            if (!h || !world.isPassable(h) || occupied.has(k)) return false;
            if (t.q === player.q && t.r === player.r) return false;
            const poi = world.poiAt(t.q, t.r);
            if (poi && (poi.type === POI.HAVEN || poi.type === POI.VILLAGE)) return false;
            return true;
        });
        if (valid.length === 0) return;
        occupied.delete(hexKey(enemy.q, enemy.r));
        const dest = Rando.choice(valid);
        enemy.q = dest.q; enemy.r = dest.r;
        occupied.add(hexKey(enemy.q, enemy.r));
        if (this.enemyIsVisible(enemy, prevKey, gctx)) { await gctx.animDelay(100); gctx.render(); }
    }

    moveEnemyStep(enemy, def, dist, aggro, occupied, gctx) {
        const { player, em, world } = gctx;
        if (def.behavior === 'guard') {
            if (hexDistance(enemy.q, enemy.r, enemy.homeQ, enemy.homeR) > def.guardRadius) {
                em.moveEnemyToward(enemy, enemy.homeQ, enemy.homeR, occupied, world);
                return true;
            }
            if (dist <= aggro) {
                const next = em.getNextStepToward(enemy, player.q, player.r, occupied, world);
                if (next && hexDistance(next.q, next.r, enemy.homeQ, enemy.homeR) <= def.guardRadius) {
                    occupied.delete(hexKey(enemy.q, enemy.r));
                    enemy.q = next.q; enemy.r = next.r;
                    occupied.add(hexKey(enemy.q, enemy.r));
                    return true;
                }
            }
            return false;
        }
        if (def.behavior === 'kite') {
            if (dist <= aggro) {
                if (dist < KITE_MIN_DIST) em.moveEnemyAway(enemy, player.q, player.r, occupied, player.q, player.r, world);
                else if (dist > KITE_MAX_DIST) em.moveEnemyToward(enemy, player.q, player.r, occupied, world);
                return true;
            }
            if (Rando.bool(WANDER_CHANCE)) { em.wanderEnemy(enemy, occupied, player.q, player.r, world); return true; }
            return false;
        }
        if (def.behavior === 'boss') {
            if (dist <= aggro) { em.moveEnemyToward(enemy, player.q, player.r, occupied, world); return true; }
            return false;
        }
        if (def.behavior !== 'chase' && def.behavior !== 'teleport') throw new Error('No movement for behavior: ' + def.behavior);
        if (dist <= aggro) {
            em.moveEnemyToward(enemy, player.q, player.r, occupied, world);
            return true;
        }
        if (Rando.bool(WANDER_CHANCE)) {
            em.wanderEnemy(enemy, occupied, player.q, player.r, world);
            return true;
        }
        return false;
    }

    enemyAttacks(enemy, def, newDist, gctx) {
        if (def.behavior === 'kite') {
            if (Rando.bool(KITE_FIRE_CHANCE) && this.enemyCanRangedAttack(enemy, def, newDist, gctx)) {
                this.doEnemyRanged(enemy, def, gctx);
                return true;
            }
            return false;
        }
        if (newDist === 1) {
            this.doEnemyMelee(enemy, def, gctx);
            return true;
        }
        const firesAtRange = def.behavior === 'guard' || def.behavior === 'boss';
        if (firesAtRange && this.enemyCanRangedAttack(enemy, def, newDist, gctx)) {
            this.doEnemyRanged(enemy, def, gctx);
            return true;
        }
        return false;
    }

    tryTerrainShatter(enemy, def, gctx) {
        if (!def.chaosSpawned || !Rando.bool(SHATTER_CHANCE)) return;
        const { world } = gctx;
        const eHex = world.getHex(enemy.q, enemy.r);
        if (!eHex) return;
        if (world.canShatter(eHex)) world.shatterHex(eHex);
    }

    pickSwarmTarget(enemy, gctx) {
        const settlements = gctx.world.pois
            .filter(p => p.type === POI.HAVEN || p.type === POI.VILLAGE)
            .map(p => ({ poi: p, dist: hexDistance(enemy.q, enemy.r, p.q, p.r) }))
            .sort((a, b) => a.dist - b.dist);
        if (settlements.length === 0) return null;
        const weighted = settlements.slice(0, SWARM_WEIGHTS.length)
            .map((s, i) => ({ item: s.poi, weight: SWARM_WEIGHTS[i] }));
        return Rando.weighted(weighted);
    }

    // Swarm trigger: when SWARM_ALLIES+ chaos allies cluster within SWARM_RADIUS, pick a settlement
    // to march on and set it as the target. The march itself is handled by
    // tryHuntTarget, which shares the targetQ/R field with the alarm. The
    // Unraveler swarms too — it marches at the head of its spawn.
    trySwarmTrigger(enemy, occupied, gctx) {
        const { em } = gctx;
        const nearbyAllies = em.enemies.filter(e =>
            e !== enemy &&
            hexDistance(e.q, e.r, enemy.q, enemy.r) <= SWARM_RADIUS &&
            em.getDef(e.type)?.chaosSpawned
        ).length;
        if (nearbyAllies < SWARM_ALLIES) return false;
        const target = this.pickSwarmTarget(enemy, gctx);
        if (!target) return false;
        enemy.targetQ = target.q;
        enemy.targetR = target.r;
        return this.tryHuntTarget(enemy, occupied, gctx);
    }
}

// ================================================================
// Registry. Add a new AI here when introducing a new enemy class.
// `chaos` is the catch-all (chase/kite/guard/boss/teleport).
// ================================================================

const wildlifeAI = new WildlifeAI();
const monsterAI = new MonsterAI();
const ruinsGuardianAI = new RuinsGuardianAI();
const chaosAI = new ChaosAI();

const BEHAVIOR_AI = {
    chase: chaosAI,
    kite: chaosAI,
    guard: chaosAI,
    boss: chaosAI,
    teleport: chaosAI,
    wildlife: wildlifeAI,
    monster: monsterAI,
    'ruins-guardian': ruinsGuardianAI,
};

function aiFor(behavior) {
    const ai = BEHAVIOR_AI[behavior];
    if (!ai) throw new Error('No AI for behavior: ' + behavior);
    return ai;
}

// ================================================================
// Round orchestrator. Player regen → burn ticks → per-enemy AI →
// guardian respawn → chaos breach spawn → wildlife spawn → garrisons
// → turn advance. Behavior preserved 1:1 from the index.js original.
// ================================================================

function buildOccupiedSet(player, em) {
    const occupied = new Set(em.enemies.map(e => hexKey(e.q, e.r)));
    occupied.add(hexKey(player.q, player.r));
    return occupied;
}

function regenPlayerAtPhaseStart(gctx) {
    const { player, logCombat } = gctx;
    player.hp = Math.min(player.maxHP(), player.hp + PLAYER_REGEN);

    const healAmt = player.sumEquipped('heal', 'healPerTurn');
    if (healAmt) player.hp = Math.min(player.maxHP(), player.hp + healAmt);
    const reviveItem = player.equipped('revive');
    if (reviveItem) {
        player.hp = Math.min(player.maxHP(), player.hp + reviveItem.reviveHp);
        player.aether = Math.min(player.maxAether(), player.aether + reviveItem.reviveAether);
    }
    const aeAmt = player.sumEquipped('aether_regen', 'aetherRegen');
    if (aeAmt) player.aether = Math.min(player.maxAether(), player.aether + aeAmt);
    const chaosCirclet = player.equipped('chaos_circlet');
    if (chaosCirclet && isChaosTerrain(gctx.playerTerrain())) {
        player.aether = Math.min(player.maxAether(), player.aether + 1);
        logCombat(say('log_chaos_circlet', {}), 'log-info');
    }
}

function tickBurns(gctx) {
    const { em, killEnemy, logCombat, damageFloat } = gctx;
    for (const enemy of [...em.enemies]) {
        if (!enemy.burnDamage || enemy.burnDamage <= 0) continue;
        const bDef = em.getDef(enemy.type);
        enemy.hp -= enemy.burnDamage;
        damageFloat(enemy.q, enemy.r, enemy.burnDamage, 'enemy');
        logCombat(say('log_burn', { dmg: enemy.burnDamage, name: bDef.name }), 'log-dmg');
        enemy.burnDamage = 0;
        if (enemy.hp <= 0) killEnemy(enemy, {});
    }
}

// What a chaos source may spawn: CHAOS_SPAWN_POOL, minus the wraith once WRAITH_CAP
// of them are on the map.
function chaosSpawnPool(em) {
    const wraithCount = em.enemies.filter(e => e.type === ENEMY_TYPE.PHASE_WRAITH).length;
    return wraithCount >= WRAITH_CAP
        ? CHAOS_SPAWN_POOL.filter(t => t !== ENEMY_TYPE.PHASE_WRAITH)
        : CHAOS_SPAWN_POOL;
}

// Where a chaos spawn lands: the nearest free passable hex to (q, r), never (q, r) itself.
// Searches outward one ring at a time over passable hexes (occupied ones are walked
// through), picks at random among the free hexes of the first ring that has any, and
// returns null once a ring is empty (nothing further can be reached).
function nearestFreeHex(q, r, occupied, world) {
    const stepCost = hex => world.isPassable(hex) ? 1 : Infinity;
    for (let radius = 1; ; radius++) {
        const costs = bfsHexes({ q, r }, world.hexes, stepCost, radius);
        const ring = [...costs].filter(([, cost]) => cost === radius).map(([key]) => key);
        if (ring.length === 0) return null;
        const free = ring.filter(key => !occupied.has(key));
        if (free.length > 0) return parseHexKey(Rando.choice(free));
    }
}

function respawnGuardians(occupied, gctx) {
    const { world, em } = gctx;
    for (const poi of world.pois) {
        if (poi.type !== POI.BREACH && poi.type !== POI.MAW) continue;
        if (poi.closed) continue;
        // Skip Maw while the Unraveler is alive AND nearby — guardians only pour
        // forth if the Unraveler has been displaced (beyond UNRAVELER_LEASH).
        if (poi.type === POI.MAW) {
            const unraveler = em.enemies.find(e => e.type === ENEMY_TYPE.UNRAVELER);
            if (unraveler && hexDistance(unraveler.q, unraveler.r, poi.q, poi.r) <= UNRAVELER_LEASH) continue;
        }
        const hasGuardian = em.enemies.some(e =>
            e.type === ENEMY_TYPE.BREACH_GUARDIAN && hexDistance(poi.q, poi.r, e.q, e.r) <= GUARDIAN_PRESENCE_RADIUS
        );
        if (hasGuardian) continue;
        if (!Rando.bool(GUARDIAN_RESPAWN_CHANCE)) continue;
        if (occupied.has(hexKey(poi.q, poi.r))) continue;
        const g = em.spawn(ENEMY_TYPE.BREACH_GUARDIAN, poi.q, poi.r, poi.q, poi.r);
        if (!g) continue;
        poi.guardianId = g.id;
        poi.guardianDefeated = false;
        occupied.add(hexKey(poi.q, poi.r));
    }
}

// The places a turn's chaos spawn can come from, each with equal weight: every open
// breach, the Maw until it is sealed, and the original Unraveler (the re-formed one,
// noSpawn, is not a source). A source says where the search for a free hex starts
// (q, r), the home its spawn gets given the hex it lands on (homeOf: the breach, or
// that hex itself for no home), whether it stops at CHAOS_MIGHT_CAP (capped) and the
// log line its spawn prints (logKey, null: silent).
function chaosSpawnSources(world, em) {
    const breaches = world.pois
        .filter(poi => poi.type === POI.BREACH && !poi.closed)
        .map(poi => ({ q: poi.q, r: poi.r, homeOf: () => poi, capped: true, logKey: null }));
    const maws = world.pois
        .filter(poi => poi.type === POI.MAW && !poi.closed)
        .map(poi => ({ q: poi.q, r: poi.r, homeOf: spot => spot, capped: true, logKey: null }));
    const unravelers = em.enemies
        .filter(e => e.type === ENEMY_TYPE.UNRAVELER && !e.noSpawn)
        .map(e => ({ q: e.q, r: e.r, homeOf: spot => spot, capped: false, logKey: 'log_unraveler_spawns' }));
    return [...breaches, ...maws, ...unravelers];
}

// One roll a turn; a success spawns one pool enemy at one source drawn uniformly.
// Capped sources stay in the draw at CHAOS_MIGHT_CAP: landing on one then spawns nothing.
function spawnChaos(occupied, gctx) {
    const { world, em, logCombat } = gctx;
    const sources = chaosSpawnSources(world, em);
    if (sources.length === 0) return;
    if (!Rando.bool(CHAOS_SPAWN_CHANCE)) return;
    const source = Rando.choice(sources);
    if (source.capped && em.chaosMight() >= CHAOS_MIGHT_CAP) return;
    const spot = nearestFreeHex(source.q, source.r, occupied, world);
    if (!spot) return;
    const type = Rando.choice(chaosSpawnPool(em));
    const home = source.homeOf(spot);
    em.spawn(type, spot.q, spot.r, home.q, home.r);
    occupied.add(hexKey(spot.q, spot.r));
    if (source.logKey) logCombat(say(source.logKey, { name: em.getDef(type).name }), 'log-info');
}

async function runEnemyAiPhase(gctx) {
    regenPlayerAtPhaseStart(gctx);
    tickBurns(gctx);

    const occupied = buildOccupiedSet(gctx.player, gctx.em);

    for (const enemy of [...gctx.em.enemies]) {
        if (gctx.isGameOver()) break;
        const def = gctx.em.getDef(enemy.type);
        if (!def) continue;
        if (enemy.stunnedNextTurn) {
            enemy.stunnedNextTurn = false;
            continue;
        }
        gctx.enemyActing(enemy);
        await aiFor(def.behavior).takeTurn(enemy, def, occupied, gctx);
    }

    if (gctx.isGameOver()) return;

    if (gctx.player.warpShieldTurns > 0) gctx.player.warpShieldTurns--;
    if (gctx.player.reflectTurns > 0) gctx.player.reflectTurns--;

    respawnGuardians(occupied, gctx);
    spawnChaos(occupied, gctx);

    // Wildlife population maintenance
    gctx.em.spawnWildlife(gctx.world, gctx.player.q, gctx.player.r,
        (q, r) => pickSpawnPack(q, r, gctx.player, gctx.em));

    gctx.tickGarrisons();
    gctx.advanceTurn();
}
