// The HUD: the bars along the top (turn, HP, aether, MP pips, level, XP, gold),
// the context bar (terrain and enemy under the pointer), the skill hotbar and
// the combat log. DOM-bound at call time, not at load, so the file loads in Node.
// index.js passes it everything else through `hudCtx`: the live `player`,
// `world`, `em`, `turn`, `hoveredHex` and `targeting`, and `isPlayerTurn`,
// `checkSkillUsage`, `enemyEffectiveMaxHp`, `enemyRangedAttack`, `terrainName`,
// `xpForLevel` and `levelCap`.

class Hud {
    // One glyph per targeting kind: the skill bar's icon says how a skill is aimed.
    static TARGET_GLYPH = {
        [SKILL_TARGET.SELF]: '✦',
        [SKILL_TARGET.MELEE]: '⚔',
        [SKILL_TARGET.MELEE_EXECUTE]: '☠',
        [SKILL_TARGET.RANGED]: '➶',
        [SKILL_TARGET.RANGED_AOE]: '✸',
        [SKILL_TARGET.AOE_SELF]: '◎',
        [SKILL_TARGET.TELEPORT]: '⇝',
        [SKILL_TARGET.TELEPORT_REVEALED]: '⇝',
        [SKILL_TARGET.WATER_SKIP]: '≈',
        [SKILL_TARGET.MOUNTAIN_SKIP]: '▲',
    };
    static RANGED_SLOT_GLYPH = '➶';
    static LOG_FADE_MS = 4500;

    constructor(hctx) {
        this.hctx = hctx;
        this.logPinned = false;
    }

    // ---- The bars and the context bar ----

    update() {
        const { player, turn, xpForLevel, levelCap } = this.hctx;
        document.getElementById('turn-info').textContent = say('hud_turn', { turn });
        const mhp = player.maxHP();
        document.getElementById('hp-text').textContent = player.hp + '/' + mhp;
        document.getElementById('hp-fill').style.width = (player.hp / mhp * 100) + '%';
        // HP bar color
        const hpPct = player.hp / mhp;
        const hpFill = document.getElementById('hp-fill');
        if (hpPct > 0.5) hpFill.style.background = 'var(--life)';
        else if (hpPct > 0.25) hpFill.style.background = 'var(--warn)';
        else hpFill.style.background = 'var(--blood)';

        const mae = player.maxAether();
        document.getElementById('ae-text').textContent = player.aether + '/' + mae;
        document.getElementById('ae-fill').style.width = (player.aether / mae * 100) + '%';
        this.updateMpPips();
        document.getElementById('level-info').textContent = say('hud_level', { level: player.level });
        const xpNeeded = player.level < levelCap ? xpForLevel(player.level + 1) : null;
        document.getElementById('xp-text').textContent = player.xp + '/' + (xpNeeded ?? '---');
        document.getElementById('xp-fill').style.width = (xpNeeded ? (player.xp / xpNeeded * 100) : 100) + '%';
        document.getElementById('gold-info').textContent = say('hud_gold', { gold: player.gold });
        this.updateContextBar();
    }

    updateContextBar() {
        const { world, em, hoveredHex, terrainName, enemyEffectiveMaxHp, enemyRangedAttack } = this.hctx;
        if (!hoveredHex) return;
        const terrainEl = document.getElementById('ctx-terrain');
        const entityEl = document.getElementById('ctx-entity');
        const hex = world.getHex(hoveredHex.q, hoveredHex.r);
        if (!hex || !world.revealed.has(hexKey(hex.q, hex.r))) {
            terrainEl.textContent = say('hud_unknown', {});
            entityEl.textContent = '';
            return;
        }
        terrainEl.textContent = terrainName(hex.terrain) || say('hud_unknown', {});
        const enemy = em.enemies.find(e => e.q === hoveredHex.q && e.r === hoveredHex.r && world.visible.has(hexKey(e.q, e.r)));
        if (!enemy) {
            entityEl.textContent = '';
            return;
        }
        const def = em.getDef(enemy.type);
        const vitals = { name: def.name, hp: enemy.hp, max: enemyEffectiveMaxHp(enemy) };
        entityEl.textContent = enemyIsRanged(def)
            ? say('hud_enemy_ranged', { ...vitals, atk: enemyRangedAttack(enemy, def), range: def.range })
            : say('hud_enemy', vitals);
    }

    // MP as pips: one per point of this turn's allowance, lit while unspent. Points
    // beyond the normal maximum (Sprint and the like) show as extra bonus pips.
    updateMpPips() {
        const { player } = this.hctx;
        const el = document.getElementById('mp-info');
        const max = player.maxMP();
        const key = player.mp + '/' + max;
        if (el.dataset.key === key) return;
        el.dataset.key = key;
        el.title = say('hud_mp', { mp: key });
        let html = '';
        for (let i = 0; i < Math.max(player.mp, max); i++) {
            const cls = i >= player.mp ? 'pip spent' : (i >= max ? 'pip bonus' : 'pip');
            html += `<span class="${cls}"></span>`;
        }
        el.innerHTML = html;
    }

    // ---- The skill bar ----

    // Why an aether-costed action can't be used right now, or null. Only reasons the
    // player can act on; the enemy's turn dims the bar without comment.
    aetherShortfall(cost) {
        return this.hctx.player.aether < cost ? say('why_need_ae', { n: cost }) : null;
    }

    // Paint one skill-bar slot. `why` (a reason string or null) replaces the cost line.
    paintSkillSlot(slot, view) {
        slot.querySelector('.skill-icon').textContent = view.icon;
        slot.querySelector('.skill-name').textContent = view.name;
        const costEl = slot.querySelector('.skill-cost');
        costEl.textContent = view.why || view.cost;
        costEl.classList.toggle('blocked', !!view.why);
        slot.title = view.why || '';
        slot.classList.toggle('disabled', !view.usable);
        slot.classList.toggle('active', view.active);
    }

    updateSkillBar() {
        const { player, targeting, isPlayerTurn, checkSkillUsage } = this.hctx;
        const rangedSlot = document.getElementById('ranged-slot');
        const wep = player.weapon();
        const hasRanged = weaponIsRanged(wep);
        const rangedCost = hasRanged && wep.magical && wep.special !== 'free_ranged' && wep.special !== 'channel' ? 1 : 0;
        const myTurn = isPlayerTurn();
        const rangedWhy = this.aetherShortfall(rangedCost);
        this.paintSkillSlot(rangedSlot, {
            icon: Hud.RANGED_SLOT_GLYPH, name: say('slot_ranged', {}),
            cost: rangedCost ? say('ae_n', { n: rangedCost }) : '',
            why: rangedWhy, usable: hasRanged && myTurn && !rangedWhy,
            active: !!targeting && targeting.skill === '__ranged__',
        });
        rangedSlot.style.display = hasRanged ? '' : 'none';

        // Skill slots 1-N
        for (let i = 0; i < SKILL_SLOTS; i++) {
            const slot = document.querySelector(`.skill-slot[data-slot="${i}"]`);
            const skillId = player.skills[i];
            if (!skillId) {
                this.paintSkillSlot(slot, { icon: '', name: '-', cost: '', why: null, usable: false, active: false });
                continue;
            }
            const skill = SKILLS[skillId];
            const cost = effectiveAetherCost(player, skill);
            const why = this.aetherShortfall(cost) || checkSkillUsage(skill);
            this.paintSkillSlot(slot, {
                icon: Hud.TARGET_GLYPH[skill.target], name: skill.name,
                cost: say('ae_n', { n: cost }), why, usable: myTurn && !why,
                active: !!targeting && targeting.skill === skillId,
            });
        }
    }

    // ---- The combat log ----

    log(msg, cls) {
        const log = document.getElementById('combat-log');
        const entry = document.createElement('div');
        entry.className = 'log-entry ' + (cls || '');
        entry.textContent = msg;
        log.appendChild(entry);
        log.scrollTop = log.scrollHeight;
        if (!this.logPinned) this.armLogEntryFade(entry);
    }

    armLogEntryFade(entry) {
        entry.fadeTimeout = setTimeout(() => { if (entry.parentNode) entry.remove(); }, Hud.LOG_FADE_MS);
    }

    toggleLogPin() {
        this.logPinned = !this.logPinned;
        const log = document.getElementById('combat-log');
        log.classList.toggle('log-pinned', this.logPinned);
        document.getElementById('log-pin-btn').classList.toggle('active', this.logPinned);
        for (const entry of log.querySelectorAll('.log-entry')) {
            if (entry.fadeTimeout) { clearTimeout(entry.fadeTimeout); entry.fadeTimeout = null; }
            if (!this.logPinned) this.armLogEntryFade(entry);
        }
    }
}
