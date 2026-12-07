// The rules of the game, independent of how it is shown: damage and defense,
// stun, kills and their drops, experience and levels, and the item rules (what
// is carried, what sells for), vision, where the player can walk and strike, what a
// hex gives on entering, sealing breaches, and the turn's bookkeeping. It holds the run's `GameState` and acts on it, and
// reaches the display only through `ui`, which index.js supplies:
//   log(msg, cls)                a combat log line
//   sound                        the Sound object (hitEnemy, killEnemy, ...)
//   damageFloat(q, r, n, who)    a rising damage number; who is 'enemy' or 'player'
//   hitFlash(q, r)               the impact star
//   showDialog(title, body, buttons)
//   levelUp(spGained)            the level-up dialog
//   endGame(won)                 the end screen
//   showSettlementReward(poi, gold)
//   showOnceDialog(key, title, body, buttons), openPoi(poi), showBreachLoot(loot)
//   showSkillChoice(skills)      the Skill Seek dialog: pick one of these skills
//   refreshHud(), refreshPanels(), render()
//   checkQuests()                the quest goal and timeout checks (and their lines and dialogs)
//   refreshSkills()              redraw the skill bar and the Skills panel
//   turnEnding()                 the player ended the turn: clear the selection, time the turn
// A test passes a stub `ui` and plays the rules with no display.

const WARD_CHANCE_DIVISOR = 10;      // Warp Shield's and Reflect's chance is their effectStrength over this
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
const ENGAGED_MP_DIVISOR = 2;
const NEAR_DEATH_FRACTION = 0.10;
const SETTLEMENT_MOVE_COST = 1;
const CROP_HEAL_DIVISOR = 10;        // eating a crop heals maxHP / this
const MAW_SCROLL_RADIUS = 3;
const GARRISON_BUILD_CHANCE = 0.10;
const GARRISON_KILL_RANGE = 5;
const VILLAGE_REST_FRACTION = 0.5;
const VILLAGE_CROP_CHANCE = 0.25;
const CROP_GOLD = [1, 3];
const HUT_GIFT_CHANCE = 0.02;
const HUT_REROLL_CHANCE = 0.02;
const HUT_REST_HP_FRACTION = 0.25;
const HUT_REST_AE_FRACTION = 0.5;
const SHOP_NEW_ITEM_CHANCE = 0.03;
const RUIN_LOOT_GOLD = [5, 20];
const BREACH_LOOT_GOLD = [50, 100];
const SKILL_SEEK_OFFERS = 3;
const GEM_DROP_RADIUS = 5;
const GEM_SP_SPAN = 100;             // SP owned at which skill gems stop dropping
const GEM_DROP_PEAK_CHANCE = 0.25;
const SETTLEMENT_REWARD_RADIUS = 3;
const RUIN_CLEAR_RADIUS = 2;
const RUIN_MIGHT_PER_LEVEL = 10;
const RUIN_RESTIR_CHANCE = 0.10;
// Ruins are deliberately tougher than the surrounding field: same Maw-distance
// gradient as wildlife, biased up by RUIN_TIER_BIAS so the modal creature is
// a rung above what's wandering nearby. The Gaussian tail still allows surprise
// elite encounters even at far ruins.
const RUIN_TIER_BIAS = 2;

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
        this.endTurnResolve = null;   // resolves the wait for the player to end the turn
    }

    // ---- The player's turn ends when the player says so ----

    // The turn loop waits here until endTurn is called (or the game is torn down).
    waitForEndTurn() {
        return new Promise(resolve => { this.endTurnResolve = resolve; });
    }

    endTurn() {
        if (this.state.gameOver) return;
        this.ui.turnEnding();
        this.resolveEndTurn();
    }

    // Releases a waiting turn loop: at the end of a turn, and when a game is replaced or over.
    resolveEndTurn() {
        if (!this.endTurnResolve) return;
        const resolve = this.endTurnResolve;
        this.endTurnResolve = null;
        resolve();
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

    // The base attack plus the Maw-proximity and corrupted-ground bonuses; melee and ranged differ only in the base.
    enemyAttackWithBonuses(enemy, def, base) {
        let atk = base + mawProximityBonus(enemy.q, enemy.r).attack;
        if (this.enemyOnCorruptedTerrain(enemy, def)) atk += CORRUPT_ATTACK;
        return atk;
    }

    enemyMeleeAttack(enemy, def) {
        return this.enemyAttackWithBonuses(enemy, def, def.attack);
    }

    enemyRangedAttack(enemy, def) {
        return this.enemyAttackWithBonuses(enemy, def, def.rangedAttack);
    }

    dealDamageToEnemy(enemy, damage, source, opts) {
        const def = this.state.em.getDef(enemy.type);
        const rolled = Rando.bellCurve(damage);
        let eDef = opts.ignoreDefense ? 0 : this.enemyDefense(enemy, def);
        if (opts.ignorePercent) eDef = Math.floor(eDef * (100 - opts.ignorePercent) / 100);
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
            if (Rando.bool(ws.effectStrength / WARD_CHANCE_DIVISOR)) {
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
            if (Rando.bool(r.effectStrength / WARD_CHANCE_DIVISOR)) {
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
            this.ui.damageFloat(opts.attacker.q, opts.attacker.r, reflected, 'enemy');
            this.ui.hitFlash(opts.attacker.q, opts.attacker.r);
            this.ui.log(say('log_reflect_hit', { dmg: reflected, name: this.state.em.getDef(opts.attacker.type).name }), 'log-dmg');
            this.ui.sound.hitEnemy();
            if (opts.attacker.hp <= 0) this.killEnemy(opts.attacker, {});
        }

        if (opts.attacker && !opts.isRanged && opts.attacker.hp > 0) {
            const thornsItem = this.state.player.equipped('thorns');
            if (thornsItem) {
                const thornDmg = Math.round(dealt * thornsItem.thornsPercent / 100);
                opts.attacker.hp -= thornDmg;
                this.ui.damageFloat(opts.attacker.q, opts.attacker.r, thornDmg, 'enemy');
                this.ui.hitFlash(opts.attacker.q, opts.attacker.r);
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
        this.trySpawnSkillGem(enemy.q, enemy.r);

        // Settlement bounty: felling a monster or ruins-guardian near a haven/village rewards the player
        if (def.behavior === 'monster' || def.behavior === 'ruins-guardian') {
            this.offerSettlementReward([{ q: enemy.q, r: enemy.r }]);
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

    // ---- Where the player can walk and strike (queries; index.js keeps the selection) ----

    // What the MP left allows: { reachable: hex key -> movement cost (enemies block),
    // attackable: hex keys of enemies the weapon can reach }. Nothing at 0 MP.
    reach() {
        const { player, world, em } = this.state;
        if (player.mp <= 0) return { reachable: new Map(), attackable: new Set() };
        const enemyKeys = new Set(em.enemies.map(e => hexKey(e.q, e.r)));
        const reachable = bfsHexes(player, world.hexes, hex => {
            if (enemyKeys.has(hexKey(hex.q, hex.r))) return Infinity;
            return this.playerMoveCost(hex);
        }, player.mp);
        reachable.delete(hexKey(player.q, player.r));
        const attackable = weaponIsRanged(player.weapon()) ? this.rangedAttackable() : this.meleeAttackable(reachable);
        return { reachable, attackable };
    }

    rangedAttackable() {
        const { player, world } = this.state;
        const wep = player.weapon();
        const cost = weaponShotAetherCost(wep) > 0 ? 1 : 0;
        if (player.aether < cost) return new Set();
        const playerPoi = world.poiAt(player.q, player.r);
        return this.visibleRangedTargets(player.weaponRange(this.playerTerrain(), playerPoi ? playerPoi.type : null));
    }

    // Enemies next to the player or to any hex it can reach, plus those a blink ring can jump to.
    meleeAttackable(reachable) {
        const { player, em } = this.state;
        const enemyKeys = new Set(em.enemies.map(e => hexKey(e.q, e.r)));
        const result = new Set();
        for (const n of hexNeighbors(player.q, player.r)) {
            const nk = hexKey(n.q, n.r);
            if (enemyKeys.has(nk)) result.add(nk);
        }
        for (const [key] of reachable) {
            const { q, r } = parseHexKey(key);
            for (const n of hexNeighbors(q, r)) {
                const nk = hexKey(n.q, n.r);
                if (enemyKeys.has(nk)) result.add(nk);
            }
        }
        const blinkItem = player.equipped('blink_ring');
        if (blinkItem) {
            for (const enemy of em.enemies) {
                const dist = hexDistance(player.q, player.r, enemy.q, enemy.r);
                if (dist <= blinkItem.blinkRange && dist > 1) result.add(hexKey(enemy.q, enemy.r));
            }
        }
        return result;
    }

    // The player's turn begins: the alert from the last one is over, and a close call is counted.
    startPlayerTurn() {
        const { player, victory } = this.state;
        this.state.combatAlerted = false;
        if (player.hp > 0 && player.hp / player.maxHP() < NEAR_DEATH_FRACTION) victory.nearDeathMoments++;
    }

    // ---- Vision, entering a hex, breaches and the turn's bookkeeping ----

    refreshVision() {
        const hasCompass = !!this.state.player.equipped('reveal_maw');
        const unraveler = this.state.em && this.state.em.enemies.find(e => e.type === ENEMY_TYPE.UNRAVELER);
        // Compass reveals the Maw plus every chaos unit and its adjacent hexes
        this.state.world.updateVision(this.state.player.q, this.state.player.r, this.state.player.vision(), hasCompass);
        if (hasCompass && this.state.em) {
            for (const enemy of this.state.em.enemies) {
                if (!this.state.em.getDef(enemy.type)?.chaosSpawned) continue;
                for (const h of hexesInRange(enemy.q, enemy.r, 1)) {
                    const key = hexKey(h.q, h.r);
                    if (this.state.world.hexes.has(key)) { this.state.world.revealed.add(key); this.state.world.visible.add(key); }
                }
            }
        }
        // First-sight intro for the Unraveler
        if (unraveler && this.state.world.visible.has(hexKey(unraveler.q, unraveler.r))) {
            this.ui.showOnceDialog('unravelerSighted', say('title_unraveler', {}),
                say('unraveler_sighted', {}),
                [{ label: say('btn_steady', {}), cls: 'btn-primary' }]);
        }
    }

    playerMoveCost(hex) {
        const baseCost = MOVEMENT_COST[hex.terrain] ?? Infinity;
        if (baseCost === Infinity) return Infinity;
        const poi = this.state.world.poiAt(hex.q, hex.r);
        if (poi && (poi.type === POI.HAVEN || poi.type === POI.VILLAGE)) return SETTLEMENT_MOVE_COST;
        if (this.state.player.equipped('strider') && baseCost > 1) return 1;
        return baseCost;
    }

    // Hex keys within range where an enemy stands, the hex is in current vision, and the player
    // has LOS to it. Shared by ranged weapon shots and ranged-enemy skill targeting.
    visibleRangedTargets(range) {
        const result = new Set();
        for (const h of hexesInRange(this.state.player.q, this.state.player.r, range)) {
            const key = hexKey(h.q, h.r);
            if (!this.state.world.visible.has(key)) continue;
            if (!this.state.em.enemies.some(en => en.q === h.q && en.r === h.r)) continue;
            if (!this.state.world.hasLOS(this.state.player, h)) continue;
            result.add(key);
        }
        return result;
    }

    eatCrop() {
        const heal = Math.ceil(this.state.player.maxHP() / CROP_HEAL_DIVISOR);
        const before = this.state.player.hp;
        this.state.player.hp = Math.min(this.state.player.maxHP(), this.state.player.hp + heal);
        const gained = this.state.player.hp - before;
        if (gained > 0) this.ui.log(say('log_food', { n: gained }), 'log-heal');
    }

    checkHexEntry() {
        const hex = this.state.world.getHex(this.state.player.q, this.state.player.r);
        if (!hex) return;

        // Gold pickup
        if (hex.goldDeposit > 0) {
            const goldAmt = hex.goldDeposit;
            this.state.player.gold += goldAmt;
            this.state.victory.goldCollected += goldAmt;
            hex.goldDeposit = 0;
            this.ui.log(say(hex.crop ? 'log_gold_harvest' : 'log_gold_deposit', { gold: goldAmt }), 'log-gold');
            if (hex.crop) this.eatCrop();
            hex.crop = false;
        }

        // Skill gem pickup
        if (hex.skillGem) {
            hex.skillGem = false;
            this.grantConsolation();
            this.ui.log(say('log_gem_sp', {}), 'log-info');
            this.ui.refreshPanels();
        }

        // Magic-item prize pickup: a random-category magic item, rolled now.
        if (hex.magicItem) {
            hex.magicItem = false;
            const item = MagicItems.roll();
            this.state.player.inventory.push(item.id);
            this.ui.log(say('found_magic_item', { item: item.name }), 'log-gold');
            this.ui.refreshPanels();
        }

        const enteredPoi = this.state.world.poiAt(this.state.player.q, this.state.player.r);
        if (enteredPoi) this.ui.openPoi(enteredPoi);
    }

    closeBreach(poi) {
        this.state.world.closeBreach(poi);
        // A sealed rift is no longer impassable chaos terrain — it settles into hills.
        const hex = this.state.world.getHex(poi.q, poi.r);
        if (hex) hex.terrain = TERRAIN.HILLS;
        this.state.victory.breachesSealed++;
        this.ui.log(say('log_breach_sealed', { n: this.state.world.breachesClosed }), 'log-info');
        this.ui.sound.victory(poi.type === POI.MAW ? 2 : 1);
        if (poi.type === POI.BREACH) this.ui.showBreachLoot(this.rollPoiLoot(...BREACH_LOOT_GOLD));
        if (poi.type === POI.MAW) this.sealMaw(poi);
        this.ui.render();
    }

    // Sealing the Maw leaves a RETURN scroll within MAW_SCROLL_RADIUS of the settling ground.
    // The scroll is NOT revealed — the player seals from within 3 hexes, so it will
    // usually be in sight, but must be sought out and stepped on to be claimed.
    sealMaw(maw) {
        this.state.world.dropScroll('return', maw.q, maw.r, h => hexDistance(h.q, h.r, maw.q, maw.r) <= MAW_SCROLL_RADIUS);
        this.ui.log(say('log_maw_sealed', {}), 'log-info');
        this.ui.showDialog(say('title_maw_sealed', {}), say('maw_sealed', {}),
            [{ label: say('btn_continue', {}), cls: 'btn-primary' }]);
    }

    advanceTurn() {
        this.state.turn++;
        this.state.quests.expireSlots();
        this.ui.checkQuests();
        this.state.player.mp = this.state.player.maxMP();
        if (this.state.player.isEngaged(this.state.em.enemies) && !this.state.player.equipped('disengage')) {
            this.state.player.mp = Math.max(1, Math.floor(this.state.player.mp / ENGAGED_MP_DIVISOR));
            this.ui.log(say('log_engaged', {}), 'log-info');
        }
        this.state.player.movedThisTurn = false;
        this.state.player.hexesMovedThisTurn = 0;
        this.state.player.phaseStepUsedThisTurn = false;
        this.state.player.sprintUsedThisTurn = false;
        this.state.player.dodgeSkillBonus = 0;
        for (const e of this.state.em.enemies) e.stunRolledThisTurn = false;
    }

    tickGarrisons() {
        // Build progress
        for (const poi of this.state.world.pois) {
            if (poi.type !== POI.GARRISON_BUILD) continue;
            if (Rando.bool(GARRISON_BUILD_CHANCE)) {
                poi.type = POI.GARRISON;
                const hex = this.state.world.getHex(poi.q, poi.r);
                if (hex) hex.poi = POI.GARRISON;
                this.state.victory.garrisonsCompleted++;
                if (this.state.world.visible.has(hexKey(poi.q, poi.r))) {
                    this.ui.log(say('log_garrison_ready', {}), 'log-info');
                }
            }
        }
        // Defense fire
        for (const poi of this.state.world.pois) {
            if (poi.type !== POI.GARRISON) continue;
            const inRange = this.state.em.enemies
                .filter(e => {
                    const def = this.state.em.getDef(e.type);
                    return def && def.chaosSpawned && hexDistance(poi.q, poi.r, e.q, e.r) <= GARRISON_KILL_RANGE;
                })
                .sort((a, b) => hexDistance(poi.q, poi.r, a.q, a.r) - hexDistance(poi.q, poi.r, b.q, b.r));
            if (inRange.length === 0) continue;
            const nearestDist = hexDistance(poi.q, poi.r, inRange[0].q, inRange[0].r);
            const nearest = inRange.filter(e => hexDistance(poi.q, poi.r, e.q, e.r) === nearestDist);
            const target = Rando.choice(nearest);
            const def = this.state.em.getDef(target.type);
            this.killEnemy(target, { byGarrison: true });
            if (this.state.world.visible.has(hexKey(poi.q, poi.r)) || this.state.world.visible.has(hexKey(target.q, target.r))) {
                this.ui.log(say('log_garrison_slays', { name: def.name }), 'log-dmg');
            }
        }
    }

    // The consolation for a reward that carries no skill — a skill gem, or a Skill
    // Seek with nothing left to learn: a Skill Point. The caller logs its own line.
    grantConsolation() {
        this.state.player.gainSP(1);
        this.ui.refreshHud();
    }

    // ---- Havens and villages (HavenDialog and VillageDialog in dialog.js) ----

    // Arriving at a haven: the first visit to each is worth a Skill Point.
    visitHaven(haven) {
        this.grantVisitSP(haven);
    }

    // A haven's Rest: full HP and aether, and the turn's MP spent.
    restAtHaven() {
        const { player } = this.state;
        player.hp = player.maxHP();
        player.aether = player.maxAether();
        player.mp = 0;
        this.ui.log(say('log_fully_rested', {}), 'log-heal');
    }

    // Arriving at a village: a chance a crop has grown beside it.
    visitVillage(village) {
        this.trySpawnVillageCrop(village);
    }

    // A village's Rest: a fraction of max HP and aether, and the turn's MP spent.
    restAtVillage() {
        this.restByFraction(VILLAGE_REST_FRACTION);
    }

    // Rests, crops and Sanctuary, shared by the havens, villages, huts and the Sanctuary skill.

    // First time the player reaches a given haven or hut, award +1 SP. Keyed on the
    // POI id via seenDialogs so re-opening the menu (e.g. Back from Train) never
    // double-grants.
    grantVisitSP(poi) {
        const key = 'sp:' + poi.id;
        if (this.state.player.seenDialogs.has(key)) return;
        this.state.player.seenDialogs.add(key);
        this.state.player.gainSP(1);
        this.ui.log(say('log_one_sp', {}), 'log-info');
        this.ui.refreshPanels();
    }

    // Heal the given HP/AE amounts (capped at max) and burn remaining MP — shared by
    // village Rest, Sanctuary and hut Rest. Each caller works out its own amounts.
    restHeal(hpAmt, aeAmt) {
        this.state.player.hp = Math.min(this.state.player.maxHP(), this.state.player.hp + hpAmt);
        this.state.player.aether = Math.min(this.state.player.maxAether(), this.state.player.aether + aeAmt);
        this.state.player.mp = 0;
        this.ui.log(say('log_rested', { hp: hpAmt, ae: aeAmt }), 'log-heal');
    }

    // Village Rest and Sanctuary: the same fraction of max HP and max AE, rounded down.
    restByFraction(fraction) {
        this.restHeal(Math.floor(this.state.player.maxHP() * fraction), Math.floor(this.state.player.maxAether() * fraction));
    }

    trySpawnVillageCrop(poi) {
        if (!Rando.bool(VILLAGE_CROP_CHANCE)) return;
        const candidates = hexNeighbors(poi.q, poi.r).filter(n => {
            const h = this.state.world.getHex(n.q, n.r);
            return h && this.state.world.isPassable(h) && h.goldDeposit <= 0;
        });
        if (candidates.length === 0) return;
        const spot = Rando.choice(candidates);
        const hex = this.state.world.getHex(spot.q, spot.r);
        hex.goldDeposit = Rando.int(...CROP_GOLD);
        hex.crop = Rando.choice(CROP_ICONS);
    }

    // Sanctuary skill: rest in place in one cast — heal half HP/AE, roll the usual
    // crop chance, end turn (MP spent to 0). No dialog, no persistent POI.
    invokeSanctuary() {
        this.ui.log(say('log_sanctuary', {}), 'log-heal');
        this.trySpawnVillageCrop({ q: this.state.player.q, r: this.state.player.r });
        const sanct = effectiveSkill(SKILLS.sanctuary, this.state.player.rankOf('sanctuary'));
        this.restByFraction(1 / sanct.effectStrength);
    }

    // ---- Stat points (LevelUpDialog in dialog.js, and the Character panel) ----

    // Spends one stat point on a stat; false (nothing changes) with none to spend. Current HP
    // and aether stay within the new maximums, as they do after any stat change.
    spendStatPoint(stat) {
        const { player } = this.state;
        if (!STAT_NAMES.includes(stat)) throw new Error(`no stat ${stat}`);
        if (player.statPoints <= 0) return false;
        player.stats[stat]++;
        player.statPoints--;
        player.hp = Math.min(player.hp, player.maxHP());
        player.aether = Math.min(player.aether, player.maxAether());
        this.ui.refreshHud();
        this.ui.refreshPanels();
        return true;
    }

    // ---- Gear and the smiths (ShopDialog in dialog.js, and the Inventory panel) ----

    // Haven shops are split into two smiths. Each deals in a different slice of the same
    // shopItems list (by magical or not), and buys back only what it deals in; skills are
    // arcane knowledge so they live with the Magicsmith, and the Weaponsmith alone buys
    // every carried item at once.
    static SMITHS = {
        weapon: { deals: equip => !equip.magical, sellsSkills: false, buysAllAtOnce: true },
        magic:  { deals: equip => equip.magical,  sellsSkills: true,  buysAllAtOnce: false },
    };

    smithBuysAllAtOnce(kind) { return GameEngine.SMITHS[kind].buysAllAtOnce; }

    // Stepping into a shop may stock a new magic item.
    rollShopStock(poi) {
        if (!Rando.bool(SHOP_NEW_ITEM_CHANCE)) return;
        const item = MagicItems.roll();
        poi.shopItems.push(item);
        this.ui.log(say('log_shop_new_item', { item: item.name }), 'log-info');
    }

    // What a smith has for sale at a place: stock the player does not already own, of the kind it deals in.
    shopItemsFor(poi, kind) {
        const { player } = this.state;
        const owned = new Set([...Object.values(player.equipment).filter(Boolean), ...player.inventory]);
        return poi.shopItems.filter(item => {
            const equip = ALL_EQUIPMENT[item.id];
            return equip && !owned.has(item.id) && GameEngine.SMITHS[kind].deals(equip);
        });
    }

    // The skills a smith teaches for gold (only the Magicsmith), those the player lacks.
    shopSkillsFor(kind) {
        const { player, skillLibrary } = this.state;
        return GameEngine.SMITHS[kind].sellsSkills ? skillLibrary.shopSkills(player.learnedSkills) : [];
    }

    // The carried items a smith will buy back, in carrying order.
    sellableFor(kind) {
        return this.state.player.inventory.filter(id => ALL_EQUIPMENT[id] && GameEngine.SMITHS[kind].deals(ALL_EQUIPMENT[id]));
    }

    // Buys a stocked item at its price; false (nothing changes) when the place does not stock it or the gold falls short.
    buyItem(poi, id) {
        const { player } = this.state;
        const item = poi.shopItems.find(s => s.id === id);
        if (!item || player.gold < item.price) return false;
        player.gold -= item.price;
        player.inventory.push(id);
        this.ui.log(say('log_bought', { item: ALL_EQUIPMENT[id].name }), 'log-gold');
        this.ui.refreshPanels();
        return true;
    }

    // Buys a shop skill (latent, to be trained later); false when it is not on sale or the gold falls short.
    buySkill(skillId) {
        const { player } = this.state;
        const skill = this.shopSkillsFor('magic').find(s => s.id === skillId);
        if (!skill || player.gold < skill.shopPrice) return false;
        player.gold -= skill.shopPrice;
        this.learnSkill(skillId);
        this.ui.log(say('log_bought_skill', { skill: skill.name }), 'log-gold');
        this.ui.refreshPanels();
        return true;
    }

    // Sells one carried item for its sell price.
    sellItem(id) {
        const { player } = this.state;
        const at = player.inventory.indexOf(id);
        if (at < 0) throw new Error(`not carrying ${id}`);
        const gold = this.sellPrice(ALL_EQUIPMENT[id]);
        player.inventory.splice(at, 1);
        player.gold += gold;
        this.ui.log(say('log_sold', { item: ALL_EQUIPMENT[id].name, gold }), 'log-gold');
        this.ui.refreshPanels();
    }

    // Sells every carried item the smith deals in, in one go; returns how many and for how much.
    sellAllItems(kind) {
        const { player } = this.state;
        const ids = this.sellableFor(kind);
        const gold = ids.reduce((sum, id) => sum + this.sellPrice(ALL_EQUIPMENT[id]), 0);
        player.inventory = player.inventory.filter(id => !ids.includes(id));
        player.gold += gold;
        this.ui.log(say('log_sold_all', { n: ids.length, gold }), 'log-gold');
        this.ui.refreshPanels();
        return { n: ids.length, gold };
    }

    // The shop's Done button: the visit spends the turn's MP.
    finishShopping() {
        this.state.player.mp = 0;
    }

    // Puts a carried item on; whatever was in its slot goes to the front of the inventory.
    equipFromInventory(id) {
        const { player } = this.state;
        const slot = ALL_EQUIPMENT[id].slot;
        const current = player.equipment[slot];
        if (current) player.inventory.unshift(current);
        player.equipment[slot] = id;
        player.inventory.splice(player.inventory.indexOf(id), 1);
        this.gearChanged();
    }

    // Takes off what is worn in a slot; it goes to the front of the inventory.
    unequip(slot) {
        const { player } = this.state;
        const id = player.equipment[slot];
        if (!id) throw new Error(`nothing worn in ${slot}`);
        player.equipment[slot] = null;
        player.inventory.unshift(id);
        this.gearChanged();
    }

    // Gear changes can lower the maximums; HP and Aether never sit above them.
    gearChanged() {
        const { player } = this.state;
        player.hp = Math.min(player.hp, player.maxHP());
        player.aether = Math.min(player.aether, player.maxAether());
        this.ui.refreshHud();
        this.ui.refreshSkills();
        this.ui.refreshPanels();
    }

    // ---- Settlement bounty, scrolls and breach loot (dialogs in dialog.js) ----

    // Clearing a threat near a restored haven or village earns its thanks: the first
    // settlement within SETTLEMENT_REWARD_RADIUS of any of the hexes offers a reward, which
    // the player may accept or decline. Returns whether one was offered.
    offerSettlementReward(originHexes) {
        for (const poi of this.state.world.pois) {
            const settlement = SETTLEMENTS[poi.type];
            if (!settlement) continue;
            if (!originHexes.some(h => hexDistance(poi.q, poi.r, h.q, h.r) <= SETTLEMENT_REWARD_RADIUS)) continue;
            this.ui.showSettlementReward(poi, Rando.int(settlement.reward[0], settlement.reward[1]));
            return true;
        }
        return false;
    }

    // The settlement's gold accepted: it is paid, counted, and thanked.
    acceptSettlementReward(poi, gold) {
        const { player, victory } = this.state;
        player.gold += gold;
        victory.goldCollected += gold;
        victory.settlementsRestored++;
        this.ui.log(say(SETTLEMENTS[poi.type].rewardKey, { gold }), 'log-gold');
    }

    // Stepping onto a scroll claims its skill and consumes the scroll; returns the skill's id.
    // Every scroll carries a skill nothing else gives (core, story or RETURN), so a scroll
    // with no skill, or one the player already knows, is a bug.
    pickUpScroll(scroll) {
        const { player, world } = this.state;
        if (!scroll.skill) throw new Error(`scroll at ${scroll.q},${scroll.r} carries no skill`);
        if (player.learnedSkills.has(scroll.skill)) throw new Error(`scroll at ${scroll.q},${scroll.r} teaches known skill ${scroll.skill}`);
        world.removePoi(scroll);
        this.learnSkill(scroll.skill, { active: true });
        this.ui.log(say('log_scroll_learn', { skill: SKILLS[scroll.skill].name }), 'log-info');
        return scroll.skill;
    }

    // ---- Skill Seek (SkillChoiceDialog in dialog.js) ----

    // A Skill Seek that found insight: up to SKILL_SEEK_OFFERS skills the player could learn at
    // this level are offered to pick from. With nothing left to learn, the insight condenses
    // into a Skill Point instead.
    skillSeekInsight() {
        const { player, skillLibrary } = this.state;
        const available = skillLibrary.poolSkills(player.learnedSkills, player.level);
        if (available.length === 0) {
            this.grantConsolation();
            this.ui.log(say('log_no_arts_sp', {}), 'log-info');
            return;
        }
        Rando.shuffle(available);
        this.ui.showSkillChoice(available.slice(0, SKILL_SEEK_OFFERS));
    }

    // The skill the player picked from the offer: learned (latent, to be trained later).
    chooseSeekSkill(skillId) {
        this.learnSkill(skillId);
        this.ui.log(say('log_learned', { skill: SKILLS[skillId].name }), 'log-info');
        this.ui.render();
        this.ui.refreshHud();
    }

    // ---- Training (TrainDialog in dialog.js) ----

    // The skills Train lists, by name. freeAttune skills are always on and cost no SP, so they
    // have no place in the SP allocation and can't be made latent.
    trainableSkills() {
        return [...this.state.player.learnedSkills].filter(id => !SKILLS[id].freeAttune)
            .sort((a, b) => SKILLS[a].name.localeCompare(SKILLS[b].name));
    }

    // What the → arrow of a skill does: 'train' (a latent skill becomes trained, cost 1), 'level'
    // (a trained tiered skill gains a rank, costing the rank it reaches), 'untiered' (nothing
    // to level) or 'max'. `affordable` is whether the free SP covers the cost; `can` whether
    // the step may be taken.
    advanceInfo(skillId) {
        const { player } = this.state;
        const rank = player.rankOf(skillId);
        const active = player.activeSkills.has(skillId);
        let kind, cost;
        if (!active) [kind, cost] = ['train', 1];
        else if (!SKILLS[skillId].tiers) [kind, cost] = ['untiered', 0];
        else if (rank >= SKILL_MAX_RANK) [kind, cost] = ['max', 0];
        else [kind, cost] = ['level', rank + 1];
        const affordable = player.freeSP() >= cost;
        return { kind, cost, affordable, can: (kind === 'train' || kind === 'level') && affordable };
    }

    // Takes the → step; false (nothing changes) when it can't be taken.
    advanceSkill(skillId) {
        const { player } = this.state;
        const step = this.advanceInfo(skillId);
        if (!step.can) return false;
        if (step.kind === 'level') player.skillRanks[skillId] = player.rankOf(skillId) + 1;
        else this.setSkillActive(skillId, true);
        this.skillTrained();
        return true;
    }

    // Takes the ← step: a rank down, or latent from rank 1; false for a skill that is not trained.
    reduceSkill(skillId) {
        const { player } = this.state;
        if (!player.activeSkills.has(skillId)) return false;
        if (player.rankOf(skillId) > 1) player.skillRanks[skillId] = player.rankOf(skillId) - 1;
        else this.setSkillActive(skillId, false);
        this.skillTrained();
        return true;
    }

    skillTrained() {
        this.ui.refreshPanels();
        this.ui.refreshSkills();
    }

    // The Train dialog's Done button: the visit spends the turn's MP.
    finishTraining() {
        this.state.player.mp = 0;
    }

    // ---- Skill gems ----

    // Gem-drop chance as a Beta(2,2) hump over SP owned (sp / GEM_SP_SPAN): low up
    // front, peaking at the midpoint, tapering to zero at GEM_SP_SPAN and staying
    // there. 4·t·(1-t) is the unit-height Beta(2,2) shape; GEM_DROP_PEAK_CHANCE
    // scales its midpoint height.
    skillGemDropChance() {
        const { sp } = this.state.player;
        if (sp >= GEM_SP_SPAN) return 0;
        const t = sp / GEM_SP_SPAN;
        return GEM_DROP_PEAK_CHANCE * 4 * t * (1 - t);
    }

    // On a kill, roll skillGemDropChance() to drop a skill gem on a passable hex near
    // the fallen enemy — never on the kill hex, under the player, an existing gem, or
    // a POI. Prefer adjacent; widen out to GEM_DROP_RADIUS only when nothing closer is free.
    trySpawnSkillGem(q, r) {
        const { world, player } = this.state;
        if (!Rando.bool(this.skillGemDropChance())) return;
        const valid = hexesInRange(q, r, GEM_DROP_RADIUS).filter(n => {
            const h = world.getHex(n.q, n.r);
            return h && world.isPassable(h) && !h.poi && !h.skillGem
                && !(n.q === player.q && n.r === player.r)
                && !(n.q === q && n.r === r);
        });
        if (valid.length === 0) return;
        const scored = valid.map(n => ({ n, dist: hexDistance(q, r, n.q, n.r) }));
        const nearest = Math.min(...scored.map(s => s.dist));
        const spot = Rando.choice(scored.filter(s => s.dist === nearest)).n;
        world.getHex(spot.q, spot.r).skillGem = true;
        this.ui.log(say('log_gem_glints', {}), 'log-info');
    }

    // ---- The Wise Man's hut (HutDialog in dialog.js) ----

    // A visit, case by case, and what it came to: { kind: 'gift', item }, { kind: 'lesson',
    // skillId } or { kind: 'nothing' }. A visit first gives the hut's Skill Point (once).
    // HUT_GIFT_CHANCE per turn visited the sage hands over a magic item, leaving the hut's
    // skill state untouched for the next visit. Otherwise its assigned optional skill is
    // taught if the player lacks it, then HUT_REROLL_CHANCE per turn visited digs up a fresh
    // skill from the obtainable pool (optional only; never core, held out, shop or
    // scroll-taken), which becomes the hut's standing assignment. Huts are never spent:
    // camping one until the roll hits is fine.
    visitHut(hut) {
        const { player, skillLibrary, turn } = this.state;
        this.grantVisitSP(hut);

        // The gift and reroll chances are rolled once per hut per turn, so leaving and
        // stepping back in on the same turn is not another try.
        const firstVisitThisTurn = hut.rolledTurn !== turn;
        hut.rolledTurn = turn;

        if (firstVisitThisTurn && Rando.bool(HUT_GIFT_CHANCE)) return this.hutGift();
        if (hut.skill && !player.learnedSkills.has(hut.skill)) return { kind: 'lesson', skillId: hut.skill };
        const foundId = firstVisitThisTurn && Rando.bool(HUT_REROLL_CHANCE) ? skillLibrary.rerollHutSkill(player.learnedSkills) : null;
        if (foundId) {
            hut.skill = foundId;
            return { kind: 'lesson', skillId: foundId };
        }
        return { kind: 'nothing' };
    }

    // The sage's gift: a random magic item straight into the inventory.
    hutGift() {
        const item = MagicItems.roll();
        this.state.player.inventory.push(item.id);
        this.ui.log(say('log_sage_gift', { item: item.name }), 'log-gold');
        return { kind: 'gift', item };
    }

    // Hut Rest: a quarter of max HP rounded down (at least 1), half of max AE rounded up.
    restAtHut() {
        const { player } = this.state;
        this.restHeal(
            Math.max(1, Math.floor(player.maxHP() * HUT_REST_HP_FRACTION)),
            Math.ceil(player.maxAether() * HUT_REST_AE_FRACTION));
    }

    // The hut's lesson accepted: the skill is learned latent, and the turn's MP is spent.
    learnHutLesson(skillId) {
        this.learnSkill(skillId);
        this.state.player.mp = 0;
        this.ui.log(say('log_sage_teaches', { skill: SKILLS[skillId].name }), 'log-info');
    }

    // ---- Learning skills ----

    // The single path every discovery channel uses to grant a skill. Returns false
    // if the player already has it (a no-op the caller can fall back from). Scroll
    // skills come pre-attuned (active) when an SP slot is free; every other channel
    // grants the skill latent, to be trained later at a Magicsmith.
    learnSkill(skillId, { active = false } = {}) {
        if (this.state.player.learnedSkills.has(skillId)) return false;
        this.state.player.learnedSkills.add(skillId);
        // freeAttune skills (RETURN, Channel Aether) cost no SP, so they come active
        // the moment they're learned — no Magicsmith trip, no SP slot needed.
        if (SKILLS[skillId].freeAttune || (active && this.state.player.freeSP() > 0)) this.setSkillActive(skillId, true);
        this.autoEquipIfActive(skillId);
        this.ui.refreshSkills();
        return true;
    }

    // Auto-equip a freshly learned skill, but only if it's trained (active). New
    // skills are latent by default, so this is a no-op until the player trains them.
    autoEquipIfActive(skillId) {
        if (!this.state.player.activeSkills.has(skillId)) return;
        const emptySlot = this.state.player.skills.indexOf(null);
        if (emptySlot >= 0) this.state.player.skills[emptySlot] = skillId;
    }

    // Make latent (active=false) or train (active=true) a learned skill. Going
    // latent also clears it from any hotbar slot, since latent skills can't be equipped.
    setSkillActive(skillId, active) {
        if (active) {
            this.state.player.activeSkills.add(skillId);
            this.state.player.skillRanks[skillId] = 1;
        } else {
            this.state.player.activeSkills.delete(skillId);
            delete this.state.player.skillRanks[skillId];
            for (let i = 0; i < this.state.player.skills.length; i++) {
                if (this.state.player.skills[i] === skillId) this.state.player.skills[i] = null;
            }
        }
    }

    // ---- Ruins (RuinDialog in dialog.js) ----
    // A ruin is 'new' (never searched), 'spawned' (its guardians are out; once they are
    // cleared, stepping in claims the loot) or 'explored' (quiet; searching may stir it again).

    // Stepping onto a ruin, and what it came to: { kind: 'guarded' } while enemies stand
    // near (the log says to clear them first), { kind: 'new' } or { kind: 'quiet' } for a
    // search to offer, or { kind: 'loot', loot } once the guardians are cleared.
    visitRuin(ruin) {
        if (this.ruinEnemiesNearby(ruin)) {
            this.ui.log(say('log_ruins_clear_first', {}), 'log-info');
            return { kind: 'guarded' };
        }
        if (ruin.ruinState === 'new') return { kind: 'new' };
        if (ruin.ruinState === 'spawned') return this.claimRuinLoot(ruin);
        return { kind: 'quiet' };
    }

    // The first search of a ruin always stirs its guardians; a search that finds none spends the turn.
    searchNewRuin(ruin) {
        const spawned = this.activateRuinSpawn(ruin, say('log_ruins_stir', {}));
        if (spawned === 0) this.state.player.mp = 0;
    }

    // Searching an explored ruin stirs it again with RUIN_RESTIR_CHANCE; otherwise it finds nothing.
    searchQuietRuin(ruin) {
        let spawned = 0;
        if (Rando.bool(RUIN_RESTIR_CHANCE)) {
            spawned = this.activateRuinSpawn(ruin, say('log_ruins_new_creatures', {}));
        } else {
            this.ui.log(say('log_ruins_nothing', {}), 'log-info');
        }
        if (spawned === 0) this.state.player.mp = 0;
    }

    // The guardians are cleared: the ruin is explored, counted, and pays its loot.
    claimRuinLoot(ruin) {
        ruin.ruinState = 'explored';
        this.state.victory.ruinsExplored++;
        return { kind: 'loot', loot: this.rollPoiLoot(...RUIN_LOOT_GOLD) };
    }

    // The loot has been read: collecting it spends the turn's MP.
    finishRuinLoot() {
        this.state.player.mp = 0;
    }

    ruinEnemiesNearby(poi) {
        return this.state.em.enemies.some(e => hexDistance(e.q, e.r, poi.q, poi.r) <= RUIN_CLEAR_RADIUS);
    }

    spawnRuinCreatures(poi) {
        if (Object.keys(this.state.em.creatureDefs).length === 0) return 0;
        const spots = this.state.em.freeHexesAround(this.state.world, poi.q, poi.r, RUIN_CLEAR_RADIUS, this.state.player);
        const peak = Math.min(NUM_CREATURE_TIERS - 1, mawDistancePeak(poi.q, poi.r) + RUIN_TIER_BIAS);
        const weights = spawnTierWeights(this.state.em.creatureDefs, peak);
        const budget = this.state.player.level * RUIN_MIGHT_PER_LEVEL;
        return this.state.em.spawnToThreat(() => Rando.weighted(weights), spots, budget).length;
    }

    activateRuinSpawn(poi, message) {
        const spawned = this.spawnRuinCreatures(poi);
        if (spawned > 0) {
            poi.ruinState = 'spawned';
            this.ui.log(message, 'log-info');
        }
        this.ui.render();
        return spawned;
    }
}
