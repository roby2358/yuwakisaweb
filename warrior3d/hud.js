// The HUD: the bars along the top (turn, HP, aether, MP pips, level, XP, gold),
// the context bar (terrain and enemy under the pointer), the skill hotbar and
// the combat log. DOM-bound at call time, not at load, so the file loads in Node.
// index.js passes it everything else through `hudCtx`: the live `player`,
// `world`, `em`, `turn`, `hoveredHex` and `targeting`, and `isPlayerTurn`,
// `checkSkillUsage`, `enemyEffectiveMaxHp`, `enemyRangedAttack`, `terrainName`,
// `xpForLevel` and `levelCap`. It also runs the side panels (Character, Skills,
// Inventory, Quest journal): each registers its refresh function with `addPanel`,
// and the Hud shows one at a time, closes them, and refreshes the open ones.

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
        this.panels = new Map();   // panel element id -> the function that refreshes its contents
        this.activePanel = null;   // last panel shown: what the collapse button re-opens
    }

    // ---- The side panels ----

    // Fill a panel's container with html, then wire a click handler to every element
    // the selector finds: bindings are [selector, (element, event) => ...] pairs.
    static fill(container, html, bindings) {
        container.innerHTML = html;
        for (const [selector, onClick] of bindings) {
            container.querySelectorAll(selector).forEach(el => el.addEventListener('click', e => onClick(el, e)));
        }
    }

    addPanel(id, update) {
        this.panels.set(id, update);
        if (!this.activePanel) this.activePanel = id;
    }

    panelIsOpen(id) {
        return !document.getElementById(id).classList.contains('hidden');
    }

    anyPanelOpen() {
        return [...this.panels.keys()].some(id => this.panelIsOpen(id));
    }

    refreshOpenPanels() {
        for (const [id, update] of this.panels) {
            if (this.panelIsOpen(id)) update();
        }
    }

    closeAllPanels() {
        for (const id of this.panels.keys()) document.getElementById(id).classList.add('hidden');
        this.updateCollapseBtn();
    }

    updateCollapseBtn() {
        const btn = document.getElementById('btn-collapse');
        const open = this.anyPanelOpen();
        btn.textContent = open ? '' : '☰';   // open: an up chevron, drawn in CSS
        btn.classList.toggle('open', open);
    }

    // Select a panel: always show it (never toggles off), so pressing S then S stays on Skills.
    showPanel(id) {
        this.activePanel = id;
        this.closeAllPanels();
        document.getElementById(id).classList.remove('hidden');
        this.panels.get(id)();
        this.updateCollapseBtn();
    }

    // The ☰ / chevron button is the only hide/show control.
    toggleCollapse() {
        if (this.anyPanelOpen()) this.closeAllPanels();
        else this.showPanel(this.activePanel);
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
        const place=this.hctx.world.poiAt(player.q,player.r);
        const action=document.getElementById('end-turn');
        action.textContent=place ? 'Interact' : 'End Turn';
        action.title=place ? 'Interact with this location (Space)' : 'End turn (Space)';
        this.updateContextBar();
    }

    enemyStats(enemy,def) {
        return say('hud_enemy_stats', {
            might:this.hctx.enemyMeleeAttack(enemy,def),
            defense:this.hctx.enemyDefense(enemy,def)
        });
    }

    hoveredEnemy() {
        const {world,em,hoveredHex:hex}=this.hctx;
        if(!hex || !world.visible.has(hexKey(hex.q,hex.r))) return null;
        return em.enemies.find(e=>e.q===hex.q && e.r===hex.r);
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
        if (hex.poi && !GameView.specialPrizeHex(hex)) terrainEl.textContent += ` · ${hex.poi.replaceAll('_',' ')}`;
        const enemy = this.hoveredEnemy();
        if (!enemy) {
            entityEl.textContent = '';
            return;
        }
        const def = em.getDef(enemy.type);
        const vitals = { name: def.name, hp: enemy.hp, max: enemyEffectiveMaxHp(enemy), stats:this.enemyStats(enemy,def) };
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
        const rangedCost = hasRanged && weaponShotAetherCost(wep) > 0 ? 1 : 0;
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

    // ---- Item readouts (the Inventory panel, the Character panel and the shops) ----

    // The numeric stats worth comparing between two pieces of gear in the same slot.
    static COMPARE_STATS = [
        { key: 'damage', label: 'stat_short_damage' },
        { key: 'range', label: 'stat_short_range' },
        { key: 'defense', label: 'stat_short_defense' },
    ];

    // Rarity class for an item's name: magical gear stands apart; mundane gear
    // steps up by smith tier.
    itemRarityClass(item) {
        if (item.magical) return 'rar-magic';
        if (item.tier >= 3) return 'rar-fine';
        if (item.tier === 0) return 'rar-poor';
        return 'rar-common';
    }

    // How an item's numbers differ from what's equipped in its slot, as HTML
    // ("Dmg +2 Range −1"). Empty when the slot is empty or the numbers match.
    compareToEquippedHtml(item) {
        const equippedId = this.hctx.player.equipment[item.slot];
        if (!equippedId || equippedId === item.id) return '';
        const equipped = ALL_EQUIPMENT[equippedId];
        return Hud.COMPARE_STATS
            .filter(st => item[st.key] !== undefined && equipped[st.key] !== undefined)
            .map(st => ({ label: say(st.label, {}), diff: item[st.key] - equipped[st.key] }))
            .filter(d => d.diff !== 0)
            .map(d => `<span class="delta ${d.diff > 0 ? 'up' : 'down'}">${d.label} ${d.diff > 0 ? '+' : '−'}${Math.abs(d.diff)}</span>`)
            .join(' ');
    }

    itemStatLine(item) {
        const parts = [];
        if (item.damage !== undefined) parts.push(say('stat_damage', { n: item.damage }));
        if (item.range) parts.push(say('stat_range', { n: item.range }));
        if (item.type === 'melee' || item.type === 'ranged') parts.push(say('mp_n', { n: weaponMpCost(item) }));
        if (item.defense !== undefined) parts.push(say('stat_defense', { n: item.defense }));
        if (item.special) parts.push(itemSpecialText(item));
        return parts.join(' | ');
    }

    // An inventory row's text: name, slot, (the comparison with what is worn when
    // `compare`), then the stat line.
    itemSummaryHtml(item, compare) {
        return `<div><span class="${this.itemRarityClass(item)}">${item.name}</span> <span style="color:#888">(${item.slot})</span>${compare ? ' ' + this.compareToEquippedHtml(item) : ''}<br>
            <span style="color:#aaa;font-size:11px">${this.itemStatLine(item)}</span></div>`;
    }

    // The shop's inspect pane: a fuller readout of one item than its terse row,
    // shown when a shop row is clicked.
    shopItemDetailHtml(item) {
        return `<span class="si-name ${this.itemRarityClass(item)}">${item.name}</span>`
            + ` <span style="color:#888">(${item.slot})</span> ${this.compareToEquippedHtml(item)}`
            + `<div class="si-stats">${this.itemStatLine(item)}</div>`;
    }

    // ---- The combat log ----

    log(msg, cls) {
        const log = document.getElementById('combat-log');
        const entry = document.createElement('div');
        entry.className = 'log-entry ' + (cls || '');
        entry.textContent = msg;
        log.appendChild(entry);
        // A single kill can append several rewards. Read layout once per frame.
        if (!this.logScrollFrame) {
            this.logScrollFrame = requestAnimationFrame(() => {
                this.logScrollFrame = 0;
                log.scrollTop = log.scrollHeight;
            });
        }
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
