// The dialogs the player opens at places on the map, one class for each kind.
// A dialog decides what the player sees and which buttons it offers; what a
// button does to the game is a GameEngine method, called through `dctx.engine`.
// index.js builds `dialogCtx` and opens one with `new HavenDialog(dialogCtx, poi).open()`.
// `dctx` gives each class:
//   engine                         the GameEngine
//   showVerticalDialog(title, bodyHtml, buttons)
//   showShopDialog(poi, kind)      'weapon' or 'magic'
//   showTrainDialog()
//   showOffers(poi)                the quest offers of a settlement
//   settlementTitle(poiType)       the dialog title, with the settlement's symbol
//   showDialog(title, bodyHtml, buttons)
//   formatLootHtml(introHtml, loot)  the loot dialog's body
//   skillBlurbHtml(skill)          a skill's name-less description block
//   poiSymbol(poiType)             the glyph a place wears on the map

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
