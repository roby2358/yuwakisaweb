// The dialogs the player opens at places on the map, one class for each kind.
// A dialog decides what the player sees and which buttons it offers; what a
// button does to the game is a GameEngine method, called through `dctx.engine`.
// index.js builds `dialogCtx` and opens one with `new HavenDialog(dialogCtx, poi).open()`.
// `dctx` gives each class:
//   engine                         the GameEngine
//   showVerticalDialog(title, bodyHtml, buttons)
//   showShopDialog(poi, kind)      'weapon' or 'magic'
//   hud                            the Hud, for the item readouts (itemRarityClass, compareToEquippedHtml, itemStatLine, shopItemDetailHtml)
//   showTrainDialog()
//   showOffers(poi)                the quest offers of a settlement
//   settlementTitle(poiType)       the dialog title, with the settlement's symbol
//   showDialog(title, bodyHtml, buttons)
//   formatLootHtml(introHtml, loot)  the loot dialog's body
//   skillBlurbHtml(skill)          a skill's name-less description block
//   poiSymbol(poiType)             the glyph a place wears on the map
//   widenDialog()                  gives the open dialog the wide box
//   skillSummaryHtml(skillId)      a skill's current values, as the Skills panel shows them
//   rankInsignia(rank)             the mark a rank wears
//   closeDialog()                  takes the open dialog down (for one with no buttons of its own)
//   dialogBody()                   the open dialog's body element, for a dialog that updates in place

class Dialog {
    constructor(dctx, poi) {
        this.dctx = dctx;
        this.engine = dctx.engine;
        this.poi = poi;
    }

    leaveButton() {
        return { label: say('btn_leave', {}) };
    }
}

// A haven or a village: a stacked menu of Rest, the shops, the quests and Leave.
class SettlementDialog extends Dialog {
    open() {
        this.arrive();
        this.dctx.showVerticalDialog(this.dctx.settlementTitle(this.poi.type), say(this.introKey(), {}), this.buttons());
    }

    shopButton(labelKey, kind) {
        return { label: say(labelKey, {}), action: () => this.dctx.showShopDialog(this.poi, kind) };
    }

    questsButton() {
        return { label: say('btn_quests', {}), action: () => this.dctx.showOffers(this.poi) };
    }
}

class HavenDialog extends SettlementDialog {
    introKey() { return 'haven_intro'; }

    arrive() {
        this.engine.visitHaven(this.poi);
    }

    buttons() {
        return [
            { label: say('btn_rest', {}), cls: 'primary', action: () => this.engine.restAtHaven() },
            this.shopButton('btn_weaponsmith', 'weapon'),
            this.shopButton('btn_magicsmith', 'magic'),
            { label: say('btn_train', {}), action: () => this.dctx.showTrainDialog() },
            this.questsButton(),
            this.leaveButton(),
        ];
    }
}

class VillageDialog extends SettlementDialog {
    introKey() { return 'village_intro'; }

    arrive() {
        this.engine.visitVillage(this.poi);
    }

    buttons() {
        return [
            { label: say('btn_rest', {}), cls: 'primary', action: () => this.engine.restAtVillage() },
            this.shopButton('btn_weaponsmith', 'weapon'),
            this.questsButton(),
            this.leaveButton(),
        ];
    }
}

// A Wise Man's hut. Arriving asks the engine what the visit came to (a gift, a lesson
// or nothing), and the dialog shows the sage's words for that, over a menu of
// Learn (only when a lesson is offered), Rest, Train and Leave.
class HutDialog extends Dialog {
    open() {
        const outcome = this.engine.visitHut(this.poi);
        const show = {
            gift: o => this.menu(this.giftBody(o.item), null),
            lesson: o => this.offerLesson(o.skillId),
            nothing: () => this.menu(say('sage_peers', {}) + `<div style="color:#a1887f">${say('sage_nothing', {})}</div>`, null),
        };
        show[outcome.kind](outcome);
    }

    giftBody(item) {
        return say('sage_rummages', {}) + `<div style="color:#a1887f">${say('sage_gift', {})}</div><p style="color:#e040fb">${say('gift_item', { item: item.name })}</p>`;
    }

    // The sage's pitch for one skill, plus the Learn button.
    offerLesson(skillId) {
        const skill = SKILLS[skillId];
        const body = say('sage_eyes_light', {}) + `<div style="color:#b388ff">${say('sage_teach', { skill: skill.name })}</div>${this.dctx.skillBlurbHtml(skill)}`;
        this.menu(body, { label: say('btn_learn', {}), cls: 'primary', action: () => this.engine.learnHutLesson(skillId) });
    }

    // Learn (null when no lesson is offered), Rest, Train, Leave, stacked like the village menu.
    menu(bodyHtml, learnButton) {
        const lesson = learnButton ? [learnButton] : [];
        this.dctx.showVerticalDialog(say('title_hut', { symbol: this.dctx.poiSymbol(POI.HUT) }), bodyHtml, [
            ...lesson,
            { label: say('btn_rest', {}), action: () => this.engine.restAtHut() },
            { label: say('btn_train', {}), action: () => this.dctx.showTrainDialog() },
            this.leaveButton(),
        ]);
    }
}

// A ruin. Stepping on one asks the engine what it came to: guardians still about (nothing
// to show), a new or a quiet ruin to search, or its loot once the guardians are cleared.
class RuinDialog extends Dialog {
    open() {
        const visit = this.engine.visitRuin(this.poi);
        const show = {
            guarded: () => {},
            new: () => this.offerSearch('ruins_new', () => this.engine.searchNewRuin(this.poi)),
            quiet: () => this.offerSearch('ruins_quiet', () => this.engine.searchQuietRuin(this.poi)),
            loot: v => this.showLoot(v.loot),
        };
        show[visit.kind](visit);
    }

    title() {
        return say('title_ruins', { symbol: this.dctx.poiSymbol(POI.RUIN) });
    }

    offerSearch(introKey, search) {
        this.dctx.showDialog(this.title(), say(introKey, {}), [
            { label: say('btn_search', {}), cls: 'primary', action: search },
            this.leaveButton(),
        ]);
    }

    showLoot(loot) {
        const body = this.dctx.formatLootHtml(say('ruins_loot', {}), loot);
        this.dctx.showDialog(this.title(), body, [{ label: say('btn_continue', {}), action: () => this.engine.finishRuinLoot() }]);
    }
}

// The level-up dialog: assign the stat points the level gave (spGained is the Skill Points it
// granted, 0 for Renew's refund). Each + spends one point at once and updates the numbers in
// place, so the dialog stays open until Done.
class LevelUpDialog extends Dialog {
    constructor(dctx, spGained) {
        super(dctx, null);
        this.spGained = spGained;
    }

    open() {
        const { player } = this.engine.state;
        this.dctx.showDialog(say('title_assign_stats', {}), this.bodyHtml(player), [{ label: say('btn_done', {}), cls: 'primary' }]);
        const body = this.dctx.dialogBody();
        body.querySelectorAll('button[data-stat]').forEach(btn => {
            btn.addEventListener('click', () => this.spend(body, player, btn.dataset.stat));
        });
    }

    bodyHtml(player) {
        let body = `<p style="color:#ffc107;font-size:16px">${say('levelup_level', { level: player.level })}</p>`;
        if (this.spGained > 0) body += `<p style="color:#ffc107">${say('log_skill_point', { n: this.spGained })}</p>`;
        body += say('levelup_prose', {});
        body += say('levelup_assign', { n: player.statPoints });
        for (const s of STAT_NAMES) {
            body += `<div class="alloc-row"><span>${say('stat_line', { stat: say('stat_' + s, {}), n: `<span id="alloc-${s}">${player.stats[s]}</span>` })}</span>
                <button data-stat="${s}">+</button></div>`;
        }
        body += `<div id="alloc-remaining" style="margin-top:8px;color:#ffc107">${say('levelup_remaining', { n: player.statPoints })}</div>`;
        return body;
    }

    spend(body, player, stat) {
        if (!this.engine.spendStatPoint(stat)) return;
        body.querySelector(`#alloc-${stat}`).textContent = player.stats[stat];
        body.querySelector('#alloc-remaining').textContent = say('levelup_remaining', { n: player.statPoints });
    }
}

// A smith's shop, at a haven or a village. Every buy, sell and equip is an engine call, then
// the whole shop is drawn again (keeping its scroll place), so the lists, the gold and the
// buy buttons always agree with the player.
class ShopDialog extends Dialog {
    static TEXT = {
        weapon: { titleKey: 'title_weaponsmith', greetKey: 'shop_greet_weapon' },
        magic:  { titleKey: 'title_magicsmith',  greetKey: 'shop_greet_magic' },
    };

    constructor(dctx, poi, kind) {
        super(dctx, poi);
        this.kind = kind;
        this.drawn = false;
    }

    open() {
        this.engine.rollShopStock(this.poi);
        this.render();
    }

    render() {
        const scrollTop = this.drawn ? this.dctx.dialogBody().querySelector('.shop-scroll').scrollTop : 0;
        const text = ShopDialog.TEXT[this.kind];
        const symbol = this.dctx.poiSymbol(this.poi.type) || this.dctx.poiSymbol(POI.HAVEN);
        this.dctx.showDialog(say(text.titleKey, { symbol }), this.bodyHtml(text), [{ label: say('btn_done', {}), action: () => this.engine.finishShopping() }]);
        this.drawn = true;
        const body = this.dctx.dialogBody();
        body.querySelector('.shop-scroll').scrollTop = scrollTop;
        this.wire(body);
    }

    bodyHtml(text) {
        const { player } = this.engine.state;
        const sections = [this.itemRows(player), this.skillRows(player), this.sellRows()].join('');
        return say(text.greetKey, {}) +
            `<div style="margin-bottom:8px;color:#ffc107">${say('shop_gold', { gold: player.gold })}</div>` +
            `<div class="shop-scroll">${sections}</div>` +
            `<div class="shop-info" data-shop-info><span class="si-hint">${say('shop_hint', {})}</span></div>`;
    }

    itemRows(player) {
        const { hud } = this.dctx;
        return this.engine.shopItemsFor(this.poi, this.kind).map(item => {
            const equip = ALL_EQUIPMENT[item.id];
            return `<div class="shop-item" data-detail="${item.id}">
                <div><span class="${hud.itemRarityClass(equip)}">${item.name}</span> ${hud.compareToEquippedHtml(equip)}<br><span style="color:#aaa;font-size:11px">${hud.itemStatLine(equip)}</span></div>
                <button data-id="${item.id}" ${player.gold < item.price ? 'disabled' : ''}>${say('btn_buy', { gold: item.price })}</button>
            </div>`;
        }).join('');
    }

    // Shop-only skills (the Magicsmith only), listed after the items.
    skillRows(player) {
        const skills = this.engine.shopSkillsFor(this.kind);
        if (skills.length === 0) return '';
        const rows = skills.map(skill => `<div class="shop-item">
                <div><span style="color:#ffd700">${skill.name}</span><br><span style="color:#aaa;font-size:11px">${skill.desc}</span></div>
                <button data-buy-skill="${skill.id}" ${player.gold < skill.shopPrice ? 'disabled' : ''}>${say('btn_buy', { gold: skill.shopPrice })}</button>
            </div>`);
        return `<div style="margin-top:12px;border-top:1px solid #333;padding-top:8px"><strong>${say('shop_skills', {})}</strong></div>` + rows.join('');
    }

    // Each smith only buys back the kind of gear it deals in.
    sellRows() {
        const { hud } = this.dctx;
        const sellable = this.engine.sellableFor(this.kind);
        if (sellable.length === 0) return '';
        let html = `<div style="margin-top:12px;border-top:1px solid #333;padding-top:8px"><strong>${say('shop_sell', {})}</strong></div>`;
        if (this.engine.smithBuysAllAtOnce(this.kind)) {
            const total = sellable.reduce((sum, id) => sum + this.engine.sellPrice(ALL_EQUIPMENT[id]), 0);
            html += `<div class="shop-item">
                <div style="color:#aaa">${say('shop_sell_all_items', {})}</div>
                <button data-sell-all>${say('btn_sell_all', { gold: total })}</button>
            </div>`;
        }
        return html + sellable.map(id => {
            const item = ALL_EQUIPMENT[id];
            return `<div class="shop-item" data-detail="${id}">
                <div class="${hud.itemRarityClass(item)}">${item.name}</div>
                <span class="shop-actions">
                    <button data-shop-equip="${id}">${say('btn_equip', {})}</button>
                    <button data-sell="${id}">${say('btn_sell', { gold: this.engine.sellPrice(item) })}</button>
                </span>
            </div>`;
        }).join('');
    }

    wire(body) {
        const on = (selector, act) => body.querySelectorAll(selector).forEach(el => {
            el.addEventListener('click', () => { act(el.dataset); this.render(); });
        });
        on('button[data-buy-skill]', d => this.engine.buySkill(d.buySkill));
        on('button[data-id]', d => this.engine.buyItem(this.poi, d.id));
        on('button[data-sell-all]', () => this.engine.sellAllItems(this.kind));
        on('button[data-shop-equip]', d => this.engine.equipFromInventory(d.shopEquip));
        on('button[data-sell]', d => this.engine.sellItem(d.sell));

        // Clicking a row (anywhere but its buy/sell button) inspects the item below.
        const infoPane = body.querySelector('[data-shop-info]');
        body.querySelectorAll('.shop-item[data-detail]').forEach(row => {
            row.addEventListener('click', e => {
                if (e.target.closest('button')) return;
                infoPane.innerHTML = this.dctx.hud.shopItemDetailHtml(ALL_EQUIPMENT[row.dataset.detail]);
            });
        });
    }
}

// The skill a scroll teaches, shown as the player steps onto it. The engine has already
// claimed it (the scroll is gone, the skill learned), so Continue only closes.
class ScrollDialog extends Dialog {
    open() {
        const skill = SKILLS[this.engine.pickUpScroll(this.poi)];
        const intro = this.poi.skill === 'return' ? say('scroll_return', {}) + say('scroll_return_how', {}) : say('scroll_learn', {});
        this.dctx.showDialog(say('title_scroll', { skill: skill.name }),
            intro + this.dctx.skillBlurbHtml(skill) + `<p style="color:#aaa;font-size:12px">${say('scroll_added', {})}</p>`,
            [{ label: say('btn_continue', {}), cls: 'btn-primary' }]);
    }
}

// What sealing a breach turned up (the engine has rolled the loot and paid it out).
class BreachLootDialog extends Dialog {
    constructor(dctx, loot) {
        super(dctx, null);
        this.loot = loot;
    }

    open() {
        this.dctx.showDialog(say('title_breach_sealed', {}), this.dctx.formatLootHtml(say('breach_loot', {}), this.loot),
            [{ label: say('btn_continue', {}), cls: 'btn-primary' }]);
    }
}

// A settlement's thanks for clearing a threat near it: Accept takes the gold, Decline leaves it.
class SettlementRewardDialog extends Dialog {
    constructor(dctx, poi, gold) {
        super(dctx, poi);
        this.gold = gold;
    }

    open() {
        const settlement = SETTLEMENTS[this.poi.type];
        const title = say(settlement.titleKey, { symbol: this.dctx.poiSymbol(this.poi.type) });
        const body = `${say(settlement.gratitudeKey, {})}<p style="color:#ffc107">${say('offering', { gold: this.gold })}</p>`;
        this.dctx.showDialog(title, body, [
            { label: say('btn_accept', {}), cls: 'primary', action: () => this.engine.acceptSettlementReward(this.poi, this.gold) },
            { label: say('btn_decline', {}) },
        ]);
    }
}

// Skill Seek's insight: the skills on offer, one to pick. There is no button; a click on a
// skill learns it and takes the dialog down.
class SkillChoiceDialog extends Dialog {
    constructor(dctx, skills) {
        super(dctx, null);
        this.skills = skills;
    }

    open() {
        const { player } = this.engine.state;
        const cards = this.skills.map(skill => `<div class="skill-choice" data-skill="${skill.id}">
            <div><span class="sc-name">${skill.name}</span> <span class="sc-cost">(${skillCostLabel(skill, player)})</span></div>
            <div class="sc-desc">${skill.desc}</div>
        </div>`).join('');
        const body = say('skill_choice_prompt', {}) + `<div style="max-height:260px;overflow-y:auto">${cards}</div>`;
        this.dctx.showDialog(say('title_new_skill', {}), body, []);
        this.dctx.dialogBody().querySelectorAll('.skill-choice').forEach(card => {
            card.addEventListener('click', () => {
                this.dctx.closeDialog();
                this.engine.chooseSeekSkill(card.dataset.skill);
            });
        });
    }
}

// Training: the learned skills as a dual list, latent (left) and trained (right, usable). →
// trains a latent skill or ranks up a trained one, at a rising SP cost; ← ranks it down or
// makes it latent. The info box shows whichever row was last clicked. Each step is an engine
// call, then the dialog is drawn again (keeping its scroll place).
class TrainDialog extends Dialog {
    constructor(dctx) {
        super(dctx, null);
        this.lastSkill = null;
        this.drawn = false;
    }

    open() {
        const scrollTop = this.drawn ? this.dctx.dialogBody().querySelector('.train-scroll').scrollTop : 0;
        const title = say('title_train', { symbol: this.dctx.poiSymbol(POI.HAVEN) });
        this.dctx.showDialog(title, this.bodyHtml(), [{ label: say('btn_done', {}), action: () => this.engine.finishTraining() }]);
        this.drawn = true;
        this.dctx.widenDialog();
        const root = this.dctx.dialogBody();
        root.querySelector('.train-scroll').scrollTop = scrollTop;
        this.wire(root);
    }

    bodyHtml() {
        const { player } = this.engine.state;
        const free = player.freeSP();
        const rows = this.engine.trainableSkills().map(id => this.rowHtml(id)).join('');
        return `<p style="color:#aaa;font-size:12px">${say('train_help', {})}</p>`
            + `<p style="color:${free > 0 ? '#b388ff' : '#888'};font-size:13px">${say('train_sp', { free, applied: player.appliedSP(), max: MAX_SP, sp: player.sp })}</p>`
            + `<div class="train-scroll"><div class="train-row train-head-row"><div class="train-side">${say('train_col_latent', {})}</div><div class="train-mid"></div><div class="train-side right">${say('train_col_trained', {})}</div></div>${rows}</div>`
            + `<div class="train-info">${this.infoHtml(this.lastSkill)}</div>`;
    }

    // The tip each kind of → step shows: what it does, or what stops it.
    advanceTip(step) {
        const tips = {
            train: step.affordable ? ['train_tip_train', {}] : ['train_tip_need_one', {}],
            level: [step.affordable ? 'train_tip_level_up' : 'train_tip_need', { n: step.cost }],
            untiered: ['train_tip_no_levels', {}],
            max: ['train_tip_max', {}],
        };
        return say(...tips[step.kind]);
    }

    rowHtml(id) {
        const { player } = this.engine.state;
        const def = SKILLS[id];
        const active = player.activeSkills.has(id);
        const rank = player.rankOf(id);
        const level = (active && def.tiers) ? ' ' + this.dctx.rankInsignia(rank) : '';
        const step = this.engine.advanceInfo(id);
        const tip = this.advanceTip(step);
        const advance = step.can
            ? `<button class="train-arrow" data-advance="${id}" title="${tip}">→</button>`
            : `<span class="train-arrow" style="opacity:0.3;cursor:default" title="${tip}">→</span>`;
        const reduce = active ? `<button class="train-arrow" data-reduce="${id}" title="${say(rank > 1 ? 'train_tip_level_down' : 'train_tip_make_latent', {})}">←</button>` : '';
        return `<div class="train-row" data-row="${id}">`
            + `<div class="train-side">${active ? '' : def.name}</div>`
            + `<div class="train-mid">${reduce}${advance}</div>`
            + `<div class="train-side right">${active ? def.name + level : ''}</div>`
            + '</div>';
    }

    // The box below the list: the skill's name, state, prose description and current-rank values,
    // the same content the Skills panel shows.
    infoHtml(skillId) {
        const { player } = this.engine.state;
        if (!skillId || !player.learnedSkills.has(skillId)) return `<span class="ti-hint">${say('train_hint', {})}</span>`;
        const def = SKILLS[skillId];
        const stateLabel = !player.activeSkills.has(skillId) ? say('train_state_latent', {})
            : (def.tiers ? this.dctx.rankInsignia(player.rankOf(skillId)) : say('train_state_trained', {}));
        const summary = this.dctx.skillSummaryHtml(skillId);
        const values = summary ? `<div class="ti-vals">${summary}</div>` : '';
        return `<div><span class="ti-name">${def.name}</span> <span style="color:#888">${stateLabel}</span></div><div class="ti-desc">${def.desc}</div>${values}`;
    }

    // The arrows step the skill and draw the dialog again; clicking the row itself only previews the
    // skill in the info box, so an arrow's click does not bubble up to its row.
    wire(root) {
        const arrow = (selector, step) => root.querySelectorAll(selector).forEach(btn => btn.addEventListener('click', e => {
            e.stopPropagation();
            step(btn.dataset);
        }));
        arrow('[data-advance]', d => this.stepSkill(d.advance, id => this.engine.advanceSkill(id)));
        arrow('[data-reduce]', d => this.stepSkill(d.reduce, id => this.engine.reduceSkill(id)));
        root.querySelectorAll('[data-row]').forEach(row => row.addEventListener('click', () => {
            this.lastSkill = row.dataset.row;
            root.querySelector('.train-info').innerHTML = this.infoHtml(this.lastSkill);
        }));
    }

    stepSkill(skillId, step) {
        if (!step(skillId)) return;
        this.lastSkill = skillId;
        this.open();
    }
}
