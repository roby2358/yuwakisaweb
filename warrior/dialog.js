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
