// The side panels (Character C, Skills S, Inventory I): the view of the run, one class each.
// A panel owns no state: every update reads the run from `state` (the GameState) and draws it
// into its container; what a click does is a GameEngine method (or index.js's own input flow).
// index.js builds `panelCtx` and registers each panel with the Hud:
//   hud.addPanel('char-panel', () => charPanel.update())
// `pctx` gives each class:
//   state                          the GameState (read at every update, never held)
//   engine                         the GameEngine
//   hud                            the Hud (itemRarityClass, itemSummaryHtml, updateSkillBar)
//   isPlayerTurn(), checkSkillUsage(skill), activateSkill(skillId), render()
//   turnTimes                      { all, nonPoi }: the rolling turn times, in ms
// SkillSummaries (also here) is the skills' one-line values; the Skills panel and the Train
// dialog both show it, so the two cannot drift apart.

// ---- Skill summaries (shared by the Skills overlay and the Train panel) ----
// One model, so the two panels can't drift apart from each other or from the
// real formulas. The score, the expected output of a SINGLE hit on ONE target,
// comes from the skill's SKILL_FORMULAS entry in actions.js, the same function
// its execute*() calls. Each SKILL_POWER entry is only the terse factors text
// for the rank-resolved skill `e`: AoE radius, multi-hit, chains and riders
// are shown there, never folded into the score.
const SKILL_POWER = {
    // Flat: base damage + a stat.
    cosmic_bolt:     e => say('pow_cosmic_bolt', { base: e.baseDamage }),
    shockwave:       e => say('pow_shockwave', { base: e.baseDamage, range: e.range }),
    piercing_shot:   e => say('pow_piercing_shot', { base: e.baseDamage, ignorePercent: e.ignorePercent }),
    breach_pulse:    e => say('pow_breach_pulse', { base: e.baseDamage, range: e.range }),
    chain_lightning: e => say('pow_chain_lightning', { base: e.baseDamage, n: e.hitCount }),
    meteor:          e => say('pow_meteor', { base: e.baseDamage, radius: e.effectStrength }),
    firestorm:       e => say('pow_firestorm', { base: e.baseDamage, radius: e.effectStrength }),
    starfall:        e => say('pow_starfall', { base: e.baseDamage, range: e.range }),
    void_salvo:      e => say('pow_void_salvo', { base: e.baseDamage, n: e.hitCount }),
    ricochet:        e => say('pow_ricochet', { base: e.baseDamage, n: e.hitCount }),
    lifedrain_blast: e => say('pow_lifedrain_blast', { base: e.baseDamage, range: e.range, n: e.hpPerHit }),
    aether_blast:    e => say('pow_aether_blast', { base: e.baseDamage, range: e.range, n: e.aetherPerHit }),
    havens_light:    e => say('pow_havens_light', { base: e.baseDamage, range: e.range }),
    // Weapon-scaling melee.
    void_strike:     e => say('pow_void_strike', { mult: (e.effectStrength / RANK_MULT_DIVISOR).toFixed(1) }),
    siphon_strike:   e => say('pow_siphon_strike', { mult: (e.effectStrength / TENTHS_MULT_DIVISOR).toFixed(1) }),
    execute:         e => say('pow_execute', { mult: (e.effectStrength / TENTHS_MULT_DIVISOR).toFixed(1) }),
    dimensional_rend:e => say('pow_dimensional_rend', { mult: (e.effectStrength / RANK_MULT_DIVISOR).toFixed(1), hp: rendHpCost(e) }),
    sweep:           e => say('pow_sweep', { n: e.hitCount }),
    stun_blow:       e => say('pow_stun_blow', { n: e.effectStrength }),
    immolate:        e => say('pow_immolate', { n: e.effectStrength }),
    sundering_blow:  e => say('pow_sundering_blow', { n: e.effectStrength }),
    // Heal.
    mending_light:   e => say('pow_mending_light', { n: e.effectStrength }),
    // No score. Untiered, but range scales with character level (see executeRestore).
    restore:         (e, player) => say('stat_range', { n: RESTORE_BASE_RANGE + Math.floor(player.level / RESTORE_LEVELS_PER_RANGE) }),
};

// Per-skill rendering of the effectStrength axis for utility skills that aren't
// in SKILL_POWER (no damage/heal score). effectStrength means something different
// per skill, so the trickiness is centralized here keyed by skill id.
const EFFECT_STRENGTH_DISPLAY = {
    sprint:           es => say('es_sprint', { n: es }),
    dodge:            es => say('es_dodge', { n: es }),
    warp_shield:      es => say('es_warp_shield', { n: es * 10 }),
    reflect:          es => say('es_reflect', { n: es * 10 }),
    channel:          es => say('es_channel', { n: es }),
    aether_tap:       es => say('es_aether_tap', { n: es }),
    skill_seek:       es => say('es_skill_seek', { n: es }),
    sanctuary:        es => say('es_sanctuary', { n: es }),
    loot:             es => say('es_loot', { mult: (es / 10).toFixed(1) }),
};

class SkillSummaries {
    constructor(pctx) {
        this.state = pctx.state;
    }

    // Unified summary of a skill at its current rank with current stats: an optional
    // power score (expected damage/heal of one hit on one target) plus a terse list
    // of the factors that drive it. null for untiered ("just do it") skills.
    summary(skillId) {
        const { player } = this.state;
        const def = SKILLS[skillId];
        const eff = effectiveSkill(def, player.rankOf(skillId));
        const factorsText = SKILL_POWER[skillId];
        if (factorsText) {
            const formula = SKILL_FORMULAS[skillId];
            const score = formula ? formula(eff, player.stats, matchedWeaponDamage(player, eff)) : null;
            return { score, factors: factorsText(eff, player) };
        }
        if (!def.tiers) return null;
        const factors = def.scales.map(axis => {
            if (axis === 'baseDamage') return say('stat_damage', { n: eff.baseDamage });
            if (axis === 'range') return say('stat_range', { n: eff.range });
            if (axis === 'hitCount') return say('pow_hits', { n: eff.hitCount });
            return EFFECT_STRENGTH_DISPLAY[skillId] ? EFFECT_STRENGTH_DISPLAY[skillId](eff.effectStrength) : '';
        }).filter(Boolean).join(' · ');
        return { score: null, factors };
    }

    // A skill introduced in a dialog (sage, scroll): what it does, then its cost as a
    // quiet footnote.
    blurbHtml(skill) {
        return `<p class="s-desc">${skill.desc}</p><p class="s-cost">(${skillCostLabel(skill, this.state.player)})</p>`;
    }

    // The summary as a one-line HTML fragment, shared by both panels. Empty string
    // for untiered skills (their prose desc carries everything).
    html(skillId) {
        const sum = this.summary(skillId);
        if (!sum || !sum.factors) return '';
        // Weapon class, marked at the end of the line: bow for ranged-weapon skills,
        // dagger for melee-weapon skills, comet for "direct" skills that fire from
        // nothing (no weapon leveraged), whatever stat they scale with.
        const glyph = { ranged: ' 🏹', melee: ' 🗡️', direct: ' ☄️' }[SKILLS[skillId].weaponClass] || '';
        const score = sum.score != null ? `<span class="s-pow">⚔ ${sum.score}</span> ` : '';
        return `${score}<span class="s-fac">${sum.factors}</span>${glyph}`;
    }

    // Skills-overlay row: the shared summary as a styled line, or nothing for
    // untiered skills. `dim` carries the row's dimming style ('' for none).
    line(skillId, dim) {
        const html = this.html(skillId);
        return html ? `<div class="s-power" style="${dim}">${html}</div>` : '';
    }

    // A skill's rank as an insignia, not a number: 1–2 small stars, a single big
    // star at 3, a big star flanked by flower punctuation at 4, and a big star
    // flanked by floral hearts at 5 (left one mirrored).
    static rankInsignia(rank) {
        if (rank >= SKILL_MAX_RANK) return '<span class="rank-fl rank-fl-l">❧</span><span class="rank-lg">★</span><span class="rank-fl">❧</span>';
        if (rank === 4) return '<span class="rank-fl">⁕</span><span class="rank-lg">★</span><span class="rank-fl">⁕</span>';
        if (rank === 3) return '<span class="rank-lg">★</span>';
        return `<span class="rank-sm">${'★'.repeat(Math.max(1, rank))}</span>`;
    }
}

class Panel {
    constructor(pctx) {
        this.pctx = pctx;
        this.state = pctx.state;
        this.engine = pctx.engine;
        this.hud = pctx.hud;
    }
}

// Character: the stats with their + buttons while points are unspent, the derived numbers, the
// equipment worn, and the turn-time metrics.
class CharPanel extends Panel {
    // The rolling turn times as count, mean and percentiles; null with none.
    static turnTimeStats(arr) {
        if (arr.length === 0) return null;
        const sorted = [...arr].sort((a, b) => a - b);
        const sum = sorted.reduce((a, b) => a + b, 0);
        const pct = p => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
        return {
            n: sorted.length,
            avg: sum / sorted.length,
            p10: pct(0.10), p25: pct(0.25), p50: pct(0.50),
            p75: pct(0.75), p90: pct(0.90),
        };
    }

    update() {
        const { player } = this.state;
        this.statsHtml(player);
        this.derivedHtml(player);
        this.equipmentHtml(player);
        this.metricsHtml();
    }

    statsHtml(player) {
        let html = '';
        if (player.statPoints > 0) html += `<div style="color:#ffc107;margin-bottom:8px">${say('char_points', { n: player.statPoints })}</div>`;
        for (const s of STAT_NAMES) {
            html += `<div class="stat-row"><span>${say('stat_line', { stat: say('stat_' + s, {}), n: player.stats[s] })}</span>`;
            if (player.statPoints > 0) html += `<button class="plus-btn" data-stat="${s}">+</button>`;
            html += '</div>';
        }
        html += `<div class="stat-row"><span>${say('char_sp', { sp: player.sp, applied: player.appliedSP(), max: MAX_SP })}</span></div>`;
        Hud.fill(document.getElementById('char-stats'), html, [['.plus-btn', btn => {
            this.engine.spendStatPoint(btn.dataset.stat);
            this.hud.updateSkillBar();
            this.pctx.render();
        }]]);
    }

    derivedHtml(player) {
        const wep = player.weapon();
        document.getElementById('char-derived').innerHTML = `<div class="derived-section">
            <div>${say('char_attack', { wpn: wep ? wep.damage : 0, stat: weaponIsRanged(wep) ? player.stats.reflex : player.stats.might })}</div>
            <div>${say('char_defense', { n: this.engine.playerDefense() })}</div>
            <div>${say('char_dodge', { n: player.dodge() })}</div>
            <div>${say('char_vision', { n: player.vision() })}</div>
            <div>${say('char_mp', { n: player.maxMP() })}</div>
        </div>`;
    }

    equipmentHtml(player) {
        let html = '<div class="equip-section">';
        for (const slot of [EQUIP_SLOT.WEAPON, EQUIP_SLOT.ARMOR, EQUIP_SLOT.ARTIFACT]) {
            const id = player.equipment[slot];
            const item = id ? ALL_EQUIPMENT[id] : null;
            html += `<div class="equip-item"><span style="color:#888">${slot}:</span> <span class="${item ? this.hud.itemRarityClass(item) : 'rar-poor'}">${item ? item.name : say('char_empty_slot', {})}</span></div>`;
        }
        document.getElementById('char-equipment').innerHTML = html + '</div>';
    }

    // Turn timing metrics (session-only, rolling window).
    metricsHtml() {
        const fmt = v => v == null ? '–' : say('metric_ms', { ms: Math.round(v) });
        const row = (label, s) => s
            ? `<div style="margin-top:6px;color:#888;font-size:11px">${say('metric_row', { label, n: s.n })}</div>
               <div style="font-size:11px">${say('metric_stats', { avg: fmt(s.avg), p10: fmt(s.p10), p25: fmt(s.p25), p50: fmt(s.p50), p75: fmt(s.p75), p90: fmt(s.p90) })}</div>`
            : `<div style="margin-top:6px;color:#888;font-size:11px">${label}</div><div style="font-size:11px;color:#555">${say('metric_no_data', {})}</div>`;
        const { all, nonPoi } = this.pctx.turnTimes;
        document.getElementById('char-metrics').innerHTML = `<div class="derived-section" style="margin-top:10px"><div style="color:#888;font-size:11px;margin-bottom:2px">${say('metric_title', {})}</div>${row(say('metric_all_turns', {}), CharPanel.turnTimeStats(all))}${row(say('metric_outside_poi', {}), CharPanel.turnTimeStats(nonPoi))}</div>`;
    }
}

// Skills: the hotbar slots, then the trained skills not on the bar (click to equip, the name to
// use at once where the skill allows), then the latent ones, grayed.
class SkillsPanel extends Panel {
    constructor(pctx, summaries) {
        super(pctx);
        this.summaries = summaries;
    }

    update() {
        const { player } = this.state;
        const equipped = new Set(player.skills.filter(Boolean));
        const byName = (a, b) => SKILLS[a].name.localeCompare(SKILLS[b].name);
        const learnedUnequipped = [...player.learnedSkills].filter(id => !equipped.has(id));
        const trained = learnedUnequipped.filter(id => player.activeSkills.has(id)).sort(byName);
        const latent = learnedUnequipped.filter(id => !player.activeSkills.has(id)).sort(byName);
        const html = this.slotsHtml(player) + this.trainedHtml(player, trained) + this.latentHtml(player, latent);
        Hud.fill(document.getElementById('skills-list'), html, [
            ['[data-unequip]', el => {
                this.state.player.skills[parseInt(el.dataset.unequip)] = null;
                this.update();
                this.hud.updateSkillBar();
            }],
            ['[data-equip]', (el, e) => {
                if (e.target.closest('[data-use]')) return; // don't equip when clicking Use
                const { skills } = this.state.player;
                const emptySlot = skills.indexOf(null);
                // No opening: swap into the last slot
                skills[emptySlot >= 0 ? emptySlot : SKILL_SLOTS - 1] = el.dataset.equip;
                this.update();
                this.hud.updateSkillBar();
            }],
            // direct invoke from the panel
            ['[data-use]', (el, e) => {
                e.stopPropagation();
                this.pctx.activateSkill(el.dataset.use);
            }],
        ]);
    }

    slotsHtml(player) {
        let html = `<div style="color:#888;margin-bottom:4px;font-size:11px">${say('skills_equipped', {})}</div>`;
        for (let i = 0; i < SKILL_SLOTS; i++) {
            const skillId = player.skills[i];
            if (!skillId) {
                html += `<div class="skill-entry"><span style="color:#555">${say('skills_empty_slot', { n: i + 1 })}</span></div>`;
                continue;
            }
            const skill = SKILLS[skillId];
            html += `<div class="skill-entry" style="cursor:pointer;border-left:2px solid #7c4dff;padding-left:6px" data-unequip="${i}">
                <div><span class="s-name">${skill.name}</span> <span class="s-cost">(${skillCostLabel(skill, player)})</span> <span style="color:#555">[${i + 1}]</span></div>
                <div class="s-desc">${skill.desc}</div>
                ${this.summaries.line(skillId, '')}
            </div>`;
        }
        return html;
    }

    // Learned, trained, but not on the bar.
    trainedHtml(player, ids) {
        if (ids.length === 0) return '';
        const canInvokeFromPanel = this.pctx.isPlayerTurn();
        const dim = 'opacity:0.7';
        let html = `<div style="color:#888;margin-top:8px;margin-bottom:4px;font-size:11px">${say('skills_learned', {})}</div>`;
        for (const skillId of ids) {
            const skill = SKILLS[skillId];
            const isUsable = canInvokeFromPanel
                && skill.panelInvoke
                && player.aether >= effectiveAetherCost(player, skill)
                && !this.pctx.checkSkillUsage(skill);
            const nameStyle = isUsable ? 'cursor:pointer;color:#b388ff;border:1px solid #7c4dff;border-radius:3px;padding:1px 6px;background:rgba(124,77,255,0.15)' : '';
            html += `<div class="skill-entry" style="cursor:pointer" data-equip="${skillId}">
                <div><span class="s-name" ${isUsable ? `data-use="${skillId}" style="${nameStyle}"` : `style="${dim}"`}>${skill.name}</span> <span class="s-cost" style="${dim}">(${skillCostLabel(skill, player)})</span></div>
                <div class="s-desc" style="${dim}">${skill.desc}</div>
                ${this.summaries.line(skillId, dim)}
            </div>`;
        }
        return html;
    }

    // Latent skills: learned but not trained — grayed and unavailable.
    latentHtml(player, ids) {
        if (ids.length === 0) return '';
        let html = `<div style="color:#888;margin-top:8px;margin-bottom:4px;font-size:11px">${say('skills_latent', {})}</div>`;
        for (const skillId of ids) {
            const skill = SKILLS[skillId];
            html += `<div class="skill-entry" style="opacity:0.4">
                <div><span class="s-name">${skill.name}</span> <span class="s-cost">(${skillCostLabel(skill, player)})</span></div>
                <div class="s-desc">${skill.desc}</div>
                ${this.summaries.line(skillId, '')}
            </div>`;
        }
        return html;
    }
}

// Inventory: the gold, the gear worn (Unequip), then what is carried (Equip). The buttons are
// dead outside the player's turn.
class InventoryPanel extends Panel {
    update() {
        const { player } = this.state;
        const disabled = this.pctx.isPlayerTurn() ? '' : ' disabled';
        document.getElementById('inv-gold').innerHTML = `<div style="color:#ffc107;margin-bottom:8px">${say('inv_gold', { gold: player.gold })}</div>`;
        let html = '';
        for (const slot of [EQUIP_SLOT.WEAPON, EQUIP_SLOT.ARMOR, EQUIP_SLOT.ARTIFACT]) {
            const id = player.equipment[slot];
            if (!id || !ALL_EQUIPMENT[id]) continue;
            html += `<div class="inv-item equipped">
                ${this.hud.itemSummaryHtml(ALL_EQUIPMENT[id], false)}
                <button data-action="unequip" data-id="${id}" data-slot="${slot}"${disabled}>${say('btn_unequip', {})}</button>
            </div>`;
        }
        for (const id of player.inventory) {
            const item = ALL_EQUIPMENT[id];
            if (!item) continue;
            html += `<div class="inv-item">
                ${this.hud.itemSummaryHtml(item, true)}
                <button data-action="equip" data-id="${id}" data-slot="${item.slot}"${disabled}>${say('btn_equip', {})}</button>
            </div>`;
        }
        if (!html) html = `<div style="color:#555">${say('inv_no_items', {})}</div>`;
        Hud.fill(document.getElementById('inv-list'), html, [['button', btn => {
            if (!this.pctx.isPlayerTurn()) return;
            const { action, id, slot } = btn.dataset;
            if (action === 'equip') this.engine.equipFromInventory(id);
            else if (action === 'unequip') this.engine.unequip(slot);
            this.pctx.render();
        }]]);
    }
}
