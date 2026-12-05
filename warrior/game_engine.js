// The rules of the game, independent of how it is shown: damage and defense,
// stun, kills and their drops, experience and levels, and the item rules (what
// is carried, what sells for). It holds the run's `GameState` and acts on it, and
// reaches the display only through `ui`, which index.js supplies:
//   log(msg, cls)                a combat log line
//   sound                        the Sound object (hitEnemy, killEnemy, ...)
//   damageFloat(q, r, n, who)    a rising damage number; who is 'enemy' or 'player'
//   hitFlash(q, r)               the impact star
//   showDialog(title, body, buttons)
//   levelUp(spGained)            the level-up dialog
//   endGame(won)                 the end screen
//   trySpawnSkillGem(q, r), offerSettlementReward(hexes)
// A test passes a stub `ui` and plays the rules with no display.

const MAX_STUN_CHANCE = 90;
const STUN_DIVISOR_PRIMARY = 40;
const STUN_DIVISOR_OTHER = 60;
const STAT_POINTS_PER_LEVEL = 3;
const SELL_PRICE_RATIO = 0.4;
const KILL_GOLD = [1, 5];
const OPPORTUNIST_CHANCE = 0.25;
const CHAOS_DROP_MUNDANE = [0, 3];
const CHAOS_DROP_MAGIC_CHANCE = 0.10;
const CORRUPT_DEFENSE = 2;
const CORRUPT_ATTACK = 3;

const POI_DEFENSE_BONUS = {
    [POI.HAVEN]: 3,
    [POI.VILLAGE]: 2,
    [POI.GARRISON]: 3
};

class GameEngine {
    static LEVEL_CAP = 10;

    // XP curve: 50 * level^1.8 rounded to nearest 10
    static xpForLevel(level) {
        return Math.round(50 * Math.pow(level, 1.8) / 10) * 10;
    }

    constructor(state, ui) {
        this.state = state;
        this.ui = ui;
    }

    playerTerrain() { return this.state.world.getHex(this.state.player.q, this.state.player.r)?.terrain; }

    playerInForest() { const t = this.playerTerrain(); return t === TERRAIN.FOREST || t === TERRAIN.DISTRESSED_FOREST; }

    playerPoiDefense() { const poi = this.state.world.poiAt(this.state.player.q, this.state.player.r); return poi ? (POI_DEFENSE_BONUS[poi.type] || 0) : 0; }

    playerDefense() { return this.state.player.defense(this.playerTerrain()) + this.playerPoiDefense(); }

    enemyOnCorruptedTerrain(enemy, def) {
        if (!def.chaosSpawned) return false;
        const hex = this.state.world.getHex(enemy.q, enemy.r);
        return hex && (UNSHATTERED_VERSION[hex.terrain] !== undefined || UNDISTRESSED_VERSION[hex.terrain] !== undefined);
    }

    enemyEffectiveMaxHp(enemy) {
        const bonus = mawProximityBonus(enemy.q, enemy.r);
        return enemy.maxHp + bonus.hp;
    }

    enemyDefense(enemy, def) {
        let d = def.defense + mawProximityBonus(enemy.q, enemy.r).defense;
        if (enemy.defReduction) d = Math.max(0, d - enemy.defReduction);
        if (this.enemyOnCorruptedTerrain(enemy, def)) d += CORRUPT_DEFENSE;
        return d;
    }

    enemyMeleeAttack(enemy, def) {
        let atk = def.attack + mawProximityBonus(enemy.q, enemy.r).attack;
        if (this.enemyOnCorruptedTerrain(enemy, def)) atk += CORRUPT_ATTACK;
        return atk;
    }

    enemyRangedAttack(enemy, def) {
        let atk = def.rangedAttack + mawProximityBonus(enemy.q, enemy.r).attack;
        if (this.enemyOnCorruptedTerrain(enemy, def)) atk += CORRUPT_ATTACK;
        return atk;
    }

    dealDamageToEnemy(enemy, damage, source, opts) {
        const def = this.state.em.getDef(enemy.type);
        const rolled = Rando.bellCurve(damage);
        let eDef = opts.ignoreDefense ? 0 : this.enemyDefense(enemy, def);
        if (opts.pierceAmount) eDef = Math.max(0, eDef - opts.pierceAmount);
        const dealt = Math.max(1, rolled - eDef);
        enemy.hp -= dealt;
        this.state.victory.damageDealt += dealt;
        this.ui.log(say('log_dmg_to_enemy', { source, dmg: dealt, name: def.name }), 'log-dmg');
        this.ui.sound.hitEnemy();
        this.ui.damageFloat(enemy.q, enemy.r, dealt, 'enemy');
        this.ui.hitFlash(enemy.q, enemy.r);
        const stunned = this.rollPlayerStun(enemy, rolled, opts.stunBucket, opts.stunBonus || 0);
        const killed = enemy.hp <= 0;
        if (killed) this.killEnemy(enemy, {});
        return { dealt, killed, stunned };
    }

    // One stun roll per enemy per player turn (enemy.stunRolledThisTurn gates this).
    // bucket: 'primary' = melee/Might-coded (damage/40 + melee weapon stun affix),
    //         'other'   = ranged/Reflex/Warding (damage/60, no weapon bonus).
    // bonusPct: flat skill-driven addition to the chance (e.g. Stun skill = +50).
    // Falsy bucket = no stun roll. Cap 90%. Dead enemies skip.
    rollPlayerStun(enemy, rolledDmg, bucket, bonusPct) {
        if (!bucket || !enemy || enemy.hp <= 0 || enemy.stunRolledThisTurn) return false;
        enemy.stunRolledThisTurn = true;
        const divisor = bucket === 'primary' ? STUN_DIVISOR_PRIMARY : STUN_DIVISOR_OTHER;
        let pct = rolledDmg / divisor * 100;
        if (bucket === 'primary') {
            const wep = this.state.player.weapon();
            if (wep && wep.special === 'stun') pct += wep.stunBonus;
        }
        pct += bonusPct;
        pct = Math.min(pct, MAX_STUN_CHANCE);
        if (Rando.bool(pct / 100)) {
            enemy.stunnedNextTurn = true;
            this.ui.log(say('log_stunned', {}), 'log-info');
            return true;
        }
        return false;
    }

    dealDamageToPlayer(damage, source, opts) {
        if (opts.isRanged && this.state.player.equipped('ranged_immune')) {
            this.ui.log(say('log_ranged_negated', {}), 'log-info');
            return { dealt: 0, avoided: true };
        }
        if (this.state.player.warpShieldTurns > 0) {
            const ws = effectiveSkill(SKILLS.warp_shield, this.state.player.rankOf('warp_shield'));
            if (Rando.bool(ws.effectStrength / 10)) {
                this.ui.log(say('log_warp_absorbed', {}), 'log-info');
                return { dealt: 0, avoided: true };
            }
            this.ui.log(say('log_warp_flickers', {}), 'log-info');
        }
        if (Rando.bool(this.state.player.dodge() / 100)) {
            this.ui.log(say('log_dodged', {}), 'log-info');
            return { dealt: 0, avoided: true };
        }
        const rolled = Rando.bellCurve(damage);
        let defense = this.playerDefense();
        if (opts.isRanged) defense += this.state.player.sumEquipped('ranged_defense', 'rangedDefenseBonus');
        let dealt = Math.max(1, rolled - defense);
        let reflected = 0;
        if (this.state.player.reflectTurns > 0 && opts.attacker && !opts.isRanged) {
            const r = effectiveSkill(SKILLS.reflect, this.state.player.rankOf('reflect'));
            if (Rando.bool(r.effectStrength / 10)) {
                reflected = Math.max(1, Math.round(dealt * r.reflectPercent / 100));
                dealt = Math.max(1, Math.round(dealt * r.takePercent / 100));
            } else {
                this.ui.log(say('log_reflect_fails', {}), 'log-info');
            }
        }
        this.state.player.hp -= dealt;
        this.state.victory.damageTaken += dealt;
        this.ui.log(say('log_dmg_to_you', { source, dmg: dealt }), 'log-dmg');
        this.ui.sound.hitPlayer();
        this.ui.damageFloat(this.state.player.q, this.state.player.r, dealt, 'player');
        this.ui.hitFlash(this.state.player.q, this.state.player.r);
        if (reflected > 0) {
            opts.attacker.hp -= reflected;
            this.ui.log(say('log_reflect_hit', { dmg: reflected, name: this.state.em.getDef(opts.attacker.type).name }), 'log-dmg');
            this.ui.sound.hitEnemy();
            if (opts.attacker.hp <= 0) this.killEnemy(opts.attacker, {});
        }

        if (opts.attacker && !opts.isRanged && opts.attacker.hp > 0) {
            const thornsItem = this.state.player.equipped('thorns');
            if (thornsItem) {
                const thornDmg = Math.round(dealt * thornsItem.thornsPercent / 100);
                opts.attacker.hp -= thornDmg;
                this.ui.log(say('log_thorns', { dmg: thornDmg, name: this.state.em.getDef(opts.attacker.type).name }), 'log-dmg');
                this.ui.sound.hitEnemy();
                if (opts.attacker.hp <= 0) this.killEnemy(opts.attacker, {});
            }
            const burnAura = this.state.player.equipped('burning_aura');
            if (burnAura) {
                for (const n of hexNeighbors(this.state.player.q, this.state.player.r)) {
                    const adj = this.state.em.enemies.find(e => e.q === n.q && e.r === n.r);
                    if (adj) {
                        adj.burnDamage = (adj.burnDamage || 0) + burnAura.burnAuraDamage;
                        this.ui.log(say('log_burning_aura', { name: this.state.em.getDef(adj.type).name }), 'log-dmg');
                    }
                }
            }
        }
        if (this.state.player.hp <= 0) { this.state.player.hp = 0; this.ui.endGame(false); }
        return { dealt, avoided: false };
    }

    killEnemy(enemy, opts) {
        const def = this.state.em.getDef(enemy.type);
        this.state.em.remove(enemy);
        // Unraveler hunt: first kill respawns it in place of a random chaos unit
        if (enemy.type === ENEMY_TYPE.UNRAVELER) {
            const chaosTargets = this.state.em.enemies.filter(e => this.state.em.getDef(e.type)?.chaosSpawned);
            if (chaosTargets.length > 0) {
                const target = Rando.choice(chaosTargets);
                const tq = target.q, tr = target.r;
                this.state.em.remove(target);
                const respawned = this.state.em.spawn(ENEMY_TYPE.UNRAVELER, tq, tr, tq, tr);
                if (respawned) {
                    respawned.noSpawn = true;
                    const maw = this.state.world.pois.find(p => p.type === POI.MAW);
                    if (maw) maw.guardianId = respawned.id;
                    this.ui.log(say('log_unraveler_reforms', {}), 'log-dmg');
                }
                this.gainXP(def.xp);
                this.ui.sound.killEnemy();
                this.ui.showDialog(say('title_unraveler', {}), say('unraveler_jumped', {}), [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
                return;
            }
            this.ui.showDialog(say('title_unraveler_vanquished', {}), say('unraveler_vanquished', {}), [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
            this.ui.sound.victory(2);
        }
        this.state.victory.enemiesDefeated++;
        if (enemy.type === ENEMY_TYPE.BREACH_GUARDIAN) {
            this.state.victory.guardiansDefeated++;
            this.ui.sound.victory();
        } else if (enemy.type !== ENEMY_TYPE.UNRAVELER) {
            this.ui.sound.killEnemy();
        }
        if (opts.byGarrison) this.state.victory.garrisonKills++;
        const goldGain = Rando.int(...KILL_GOLD) + (def.gold || 0);
        this.state.player.gold += goldGain;
        this.state.victory.goldCollected += goldGain;
        this.ui.log(say('log_defeated', { name: def.name }), 'log-info');
        this.ui.log(say('log_gold', { gold: goldGain }), 'log-gold');
        if (def.chaosSpawned) {
            this.state.player.aether = Math.min(this.state.player.maxAether(), this.state.player.aether + 1);
            this.ui.log(say('log_one_ae', {}), 'log-info');
        }
        // Heal on kill
        const healKill = this.state.player.equipped('heal_on_kill');
        if (healKill) {
            this.state.player.hp = Math.min(this.state.player.maxHP(), this.state.player.hp + healKill.healOnKill);
            this.ui.log(say('log_heal_on_kill', { n: healKill.healOnKill }), 'log-heal');
        }
        this.gainXP(def.xp);
        // Soul Harvest: bonus XP on kill
        const soulXP = this.state.player.sumEquipped('soul_harvest', 'soulHarvestXP');
        if (soulXP) {
            this.gainXP(soulXP);
            this.ui.log(say('log_soul_harvest', { n: soulXP }), 'log-xp');
        }
        // Opportunist: chance for bonus gold on kill
        if (this.state.player.equipped('opportunist') && Rando.bool(OPPORTUNIST_CHANCE)) {
            const bonusGold = Rando.int(3, 8);
            this.state.player.gold += bonusGold;
            this.state.victory.goldCollected += bonusGold;
            this.ui.log(say('log_opportunist', { gold: bonusGold }), 'log-gold');
        }

        // Skill gem drop: likelier the further SP sits below its ceiling.
        this.ui.trySpawnSkillGem(enemy.q, enemy.r);

        // Settlement bounty: felling a monster or ruins-guardian near a haven/village rewards the player
        if (def.behavior === 'monster' || def.behavior === 'ruins-guardian') {
            this.ui.offerSettlementReward([{ q: enemy.q, r: enemy.r }]);
        }

        // Crawler and Guardian drops: CHAOS_DROP_MUNDANE non-magical + CHAOS_DROP_MAGIC_CHANCE magical
        if (enemy.type === ENEMY_TYPE.BREACH_CRAWLER || enemy.type === ENEMY_TYPE.BREACH_GUARDIAN) {
            const nmDrops = this.rollNonMagicalDrops(...CHAOS_DROP_MUNDANE);
            for (const item of nmDrops) {
                this.state.player.inventory.push(item.id);
                this.ui.log(say('found_item', { item: item.name }), 'log-gold');
            }
            if (Rando.bool(CHAOS_DROP_MAGIC_CHANCE)) {
                const magicalDrop = MagicItems.roll();
                this.state.player.inventory.push(magicalDrop.id);
                this.ui.log(say('found_magic_item', { item: magicalDrop.name }), 'log-gold');
            }
        }

        // Check if breach can be closed
        for (const poi of this.state.world.pois) {
            if ((poi.type === POI.BREACH || poi.type === POI.MAW) && poi.guardianId === enemy.id) {
                poi.guardianDefeated = true;
                this.ui.log(say('log_guardian_falls', {}), 'log-info');
            }
        }
    }

    gainXP(amount) {
        this.state.player.xp += amount;
        this.ui.log(say('log_xp', { n: amount }), 'log-xp');
        const needed = GameEngine.xpForLevel(this.state.player.level + 1);
        if (this.state.player.xp >= needed && this.state.player.level < GameEngine.LEVEL_CAP) {
            this.state.player.level++;
            this.state.player.xp -= needed;
            this.state.player.hp = this.state.player.maxHP();
            this.state.player.aether = this.state.player.maxAether();
            this.state.player.statPoints += STAT_POINTS_PER_LEVEL;
            this.ui.log(say('log_level_up', { level: this.state.player.level }), 'log-info');
            // Skills come only from places and actions; levelling grants a Skill Point.
            const spGained = 1;
            this.state.player.gainSP(spGained);
            this.ui.log(say('log_skill_point', { n: spGained }), 'log-info');
            // Show level-up dialog after a short delay
            this.ui.levelUp(spGained);
        }
    }

    sellPrice(item) { return Math.max(1, Math.floor(item.price * SELL_PRICE_RATIO)); }

    guessSlot(item) {
        if (item.damage !== undefined) return EQUIP_SLOT.WEAPON;
        if (item.defense !== undefined) return EQUIP_SLOT.ARMOR;
        return EQUIP_SLOT.ARTIFACT;
    }

    playerHasItem(id) {
        return this.state.player.inventory.includes(id) ||
            this.state.player.equipment.weapon === id ||
            this.state.player.equipment.armor === id ||
            this.state.player.equipment.artifact === id;
    }

    rollNonMagicalDrops(min, max) {
        const count = Rando.int(min, max);
        const pool = [...NON_MAGICAL_ITEMS];
        Rando.shuffle(pool);
        return pool.slice(0, count);
    }

    // Roll loot for a POI search/seal: 1-3 unique non-magical + 1 magical item,
    // plus gold in [goldMin, goldMax]. Mutates player + victory; returns dialog data.
    rollPoiLoot(goldMin, goldMax) {
        const goldFound = Rando.int(goldMin, goldMax);
        this.state.player.gold += goldFound;
        this.state.victory.goldCollected += goldFound;

        const items = [];
        const available = NON_MAGICAL_ITEMS.filter(i => !this.playerHasItem(i.id));
        Rando.shuffle(available);
        const nonMagicalCount = Math.min(Rando.int(1, 3), available.length);
        for (let i = 0; i < nonMagicalCount; i++) {
            this.state.player.inventory.push(available[i].id);
            items.push({ name: available[i].name, magical: false });
        }

        const magicalDrop = MagicItems.roll();
        this.state.player.inventory.push(magicalDrop.id);
        items.push({ name: magicalDrop.name, magical: true });

        return { goldFound, items };
    }
}
