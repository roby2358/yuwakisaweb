'use strict';
// quest_views.js — QuestViews: everything the player sees of the quests: the
// offer panel and its cards, the quest journal, the owed reward and lapse
// dialogs, the log lines of the quest lifecycle, and the quest marks on the
// map. Reference: docs/ONTOLOGY.md §4 and §7. The Quests class (quests.js)
// changes the state and returns what happened; this says it.
//
// Loaded before index.js and never reaches into its state: a QuestViews
// receives `vctx` (questViewCtx, built in index.js, like actionCtx), which
// exposes the live quests, world, player and turn (getters), questCtx (what
// quests.js is given), and index.js's showDialog, closeDialog, dialogIsOpen,
// isPlayerTurn, render, checkEndTurn, logCombat, poiSymbol(type) and
// settlementNameKey(type).

// The eight compass points as text keys, clockwise from east (screen y grows southward).
const COMPASS_KEYS = ['dir_e', 'dir_se', 'dir_s', 'dir_sw', 'dir_w', 'dir_nw', 'dir_n', 'dir_ne'];

class QuestViews {
    // The mark on a hex the active quest marks (its anchor, or a pickup): a ring
    // with a thin one inside it, the same on the map and on the world map.
    static MARKER_COLOR = '#ffd54a';
    static MARKER_HEXES = 0.9;             // ring radius on the map, in hex sizes
    static MARKER_WORLD_MAP_HEXES = 1.8;   // and on the world map, where a hex is small
    static MARKER_MIN_RADIUS = 5;          // px, so it shows on a small world map
    static MARKER_RINGS = [[1, 2.5], [0.72, 1]];   // each ring: [share of the radius, line width in px]
    static RANGE_LINE_WIDTH = 2;
    // The figure on a hex where the active quest has someone waiting (a Rescue's
    // stranded party): two small people, in the marker's colour.
    static FIGURE_OUTLINE = '#222';
    static FIGURE_PEOPLE = [[-0.2, 0.05, 0.9], [0.2, -0.05, 1]];   // each: [x, y offset in hex sizes, scale]
    static FIGURE_HEAD = 0.13;      // head radius, in hex sizes
    static FIGURE_BODY = 0.42;      // body height, in hex sizes
    static FIGURE_WIDTH = 0.17;     // half the body's width at its foot, in hex sizes
    static FIGURE_HEAD_RISE = 0.6;  // how far above the neck the head's centre sits, in head radii

    constructor(vctx) {
        this.vctx = vctx;
        // Owed reward and lapse dialogs, { title, body }, oldest first; not saved.
        this.notices = [];
        // The owed notice on display in the dialog, if any (always the oldest).
        this.shownNotice = null;
    }

    // ---- Words ----

    questName(quest) { return say(QUEST_DEFS[quest.questId].nameKey, {}); }

    compassDirection(from, to) {
        const a = hexToPixel(from.q, from.r), b = hexToPixel(to.q, to.r);
        const octant = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4));
        return say(COMPASS_KEYS[(octant + COMPASS_KEYS.length) % COMPASS_KEYS.length], {});
    }

    // Where a haven or village lies from the hex `from`: its name ("this haven",
    // "the village to the north-east") and a distance-and-direction line.
    settlementWhereText(from, poi) {
        const base = say(this.vctx.settlementNameKey(poi.type), {});
        const distance = hexDistance(from.q, from.r, poi.q, poi.r);
        if (distance === 0) return { name: say('quest_anchor_here', { base }), where: say('quest_card_here', { base }) };
        return { name: say('quest_anchor_away', { base, direction: this.compassDirection(from, poi) }), where: this.hexAwayText(from, poi) };
    }

    // The straight distance and the compass point from one hex to another ("6 hexes north-east").
    hexAwayText(from, to) {
        const distance = hexDistance(from.q, from.r, to.q, to.r);
        const hexes = sayCount(distance, { one: 'word_hex', many: 'word_hexes' }, {});
        return say('quest_card_away', { distance, hexes, direction: this.compassDirection(from, to) });
    }

    // The distance-and-direction line from `from` to a hex a quest leads to: the
    // settlement's own line when the hex is the settlement `poi`, which may read
    // "At this haven", and a line of its own when `from` is on any other marked hex
    // (a Rescue's party with enemies still near), not "0 hexes".
    whereText(from, hex, poi) {
        if (hex.q === poi.q && hex.r === poi.r) return this.settlementWhereText(from, poi).where;
        if (from.q === hex.q && from.r === hex.r) return say('quest_card_at_mark', {});
        return this.hexAwayText(from, hex);
    }

    // The hexes ordered by straight distance from `from`, nearest first.
    hexesByDistance(from, hexes) {
        return [...hexes].sort((a, b) => hexDistance(from.q, from.r, a.q, a.r) - hexDistance(from.q, from.r, b.q, b.r));
    }

    // A refusal's line; the locked one names the renown level the offer needs.
    refusalText(key, offer) { return say(key, textVarsFrom(key, { level: offer.level })); }

    // Name and level, as an offer card, the journal and the lapse dialog give them.
    titleText(offer) {
        return say('quest_card_title', { quest: this.questName(offer), level: offer.level });
    }

    // Name and level, with the def's tag beside it ("tight" on a Courier).
    titleHtml(offer) {
        const { tagKey } = QUEST_DEFS[offer.questId];
        const tag = tagKey ? ` <span class="qc-tag">${say(tagKey, {})}</span>` : '';
        return `<span class="qc-name">${this.titleText(offer)}</span>${tag}`;
    }

    // What the offer pays, from the function complete() pays by: the amounts at
    // the reward level, with no mark on a windfall and no odds on the item.
    rewardsText(offer) {
        const { gold, renown, sp, magicItem } = questRewards(offer);
        return say(magicItem ? 'quest_card_rewards_item' : 'quest_card_rewards', { gold, renown, sp });
    }

    // ---- Quest offers (docs/ONTOLOGY.md §4 "Opening the offer panel", §7 "What an offer card shows") ----

    // One offer of the settlement `poi` as a card; `index` is its place among the
    // settlement's offers. The brief reads as the variant the offer drew for
    // itself (offer.wording), so the card says the same thing each time it is drawn.
    // Its distance and direction are to the farthest hex the quest leads out to,
    // after the count of those hexes where the def has a line for it (a Gather).
    cardHtml(poi, offer, index) {
        const { quests, world, questCtx } = this.vctx;
        const def = QUEST_DEFS[offer.questId];
        const anchorPoi = world.poiById(offer.anchorPoiId);
        const anchor = this.settlementWhereText(poi, anchorPoi);
        const destinations = questTemplate(offer.questId).destinations(offer);
        const farthest = this.hexesByDistance(poi, destinations).at(-1);
        const count = def.countKey ? say(def.countKey, { n: destinations.length }) + ' ' : '';
        const why = quests.whyNotAccept(poi, offer);
        // Every reason that holds: a locked offer names the level it needs even while a quest is active.
        const locked = quests.canAccept(offer.level) ? null : 'why_quest_locked';
        const reason = [...new Set([why, locked])].filter(Boolean).map(key => this.refusalText(key, offer)).join(' ');
        return `<div class="quest-card">
        <div>${this.titleHtml(offer)}</div>
        <div class="qc-brief">${sayVariant(def.briefKey, offer.wording, { anchor: anchor.name })}</div>
        <div class="qc-facts">${count}${this.whereText(poi, farthest, anchorPoi)} · ${say('quest_card_timeout', { turns: questTimeout(questCtx, offer, poi) })}</div>
        <div class="qc-rewards">${this.rewardsText(offer)}</div>
        <div class="qc-abandon">${say('quest_card_abandon', { renown: questAbandonCost(offer) })}</div>
        <div class="qc-foot"><span class="qc-why">${reason}</span><button data-accept="${index}" ${why ? 'disabled' : ''}>${say('btn_accept', {})}</button></div>
    </div>`;
    }

    // The offers of the settlement the warrior is at, each with an Accept button.
    // Opening it works out the settlement's 'random' slots. `notice` is a line
    // shown above the list ('' for none): a withdrawn offer says so there. Reading
    // the offers and accepting one are free; Done leaves MP alone.
    showOffers(poi, notice) {
        const vctx = this.vctx;
        const slots = vctx.quests.offersAt(poi);
        const noticeHtml = notice ? `<div class="quest-notice">${notice}</div>` : '';
        const listHtml = slots.length === 0
            ? `<div class="quest-none">${say('quest_none_on_offer', {})}</div>`
            : '<div class="shop-scroll">' + slots.map((slot, i) => this.cardHtml(poi, slot.offer, i)).join('') + '</div>';
        const body = noticeHtml + listHtml;
        vctx.showDialog(say('title_quests', { symbol: vctx.poiSymbol(poi.type) }), body, [{ label: say('btn_done', {}) }]);
        document.getElementById('dialog-box').classList.add('dialog-wide');

        document.getElementById('dialog-body').querySelectorAll('button[data-accept]').forEach(btn => {
            btn.addEventListener('click', () => {
                const slot = slots[parseInt(btn.dataset.accept)];
                const offer = slot.offer;
                const result = this.accept(poi, slot);
                // Refused: the offer was withdrawn (accept rolled its slot), so the list is drawn again.
                if (!result.accepted) { this.showOffers(poi, this.refusalText(result.why, offer)); return; }
                vctx.closeDialog();
                vctx.render();
                vctx.checkEndTurn();
            });
        });
    }

    // ---- The quest journal (docs/ONTOLOGY.md §7 "What the journal shows") ----

    // The active quest as the journal shows it: where things lie is told from the
    // warrior, and the goal's count is live. Its distance and direction are to the
    // nearest hex the quest marks.
    activeQuestHtml(quest) {
        const { world, player, turn, questCtx, isPlayerTurn } = this.vctx;
        const template = questTemplate(quest.questId);
        const anchorPoi = world.poiById(quest.anchorPoiId);
        const anchor = this.settlementWhereText(player, anchorPoi);
        const source = this.settlementWhereText(player, world.poiById(quest.sourcePoiId));
        const goalFacts = template.goalFacts(questCtx, quest);
        const nearest = this.hexesByDistance(player, template.markHexes(quest))[0];
        return `<div class="quest-card">
        <div>${this.titleHtml(quest)}</div>
        <div class="qc-facts">${say('journal_source', { source: source.name })}</div>
        <div class="qc-goal">${say(template.goalKey(quest), { ...goalFacts, base: anchor.name })}</div>
        <div class="qc-facts">${this.whereText(player, nearest, anchorPoi)}</div>
        <div class="qc-turns">${say('journal_turns_left', { turns: quest.timeoutTurn - turn })}</div>
        <div class="qc-rewards">${this.rewardsText(quest)}</div>
        <div class="qc-foot"><span class="qc-abandon">${say('quest_card_abandon', { renown: questAbandonCost(quest) })}</span><button${isPlayerTurn() ? '' : ' disabled'}>${say('btn_abandon', {})}</button></div>
    </div>`;
    }

    // Renown points, the level they make, and the points the next level needs
    // (nothing at the top level).
    renownHtml() {
        const { quests } = this.vctx;
        const next = quests.renownNextLevel();
        const nextHtml = next ? `<div class="qr-next">${say('journal_next_level', next)}</div>` : '';
        return `<div>${say('journal_renown', { points: quests.renown })}</div>
        <div>${say('journal_renown_level', { level: quests.renownLevel() })}</div>${nextHtml}`;
    }

    updatePanel() {
        const { quests } = this.vctx;
        const active = document.getElementById('quest-active');
        active.innerHTML = quests.active ? this.activeQuestHtml(quests.active) : `<div class="quest-none">${say('journal_none', {})}</div>`;
        document.getElementById('quest-renown').innerHTML = this.renownHtml();
        active.querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => this.confirmAbandon()));
    }

    // Abandon in the journal: asks once, stating the cost. Abandoning costs no MP.
    confirmAbandon() {
        const vctx = this.vctx;
        if (!vctx.isPlayerTurn()) return;
        const quest = vctx.quests.active;
        vctx.showDialog(say('title_abandon_quest', {}),
            say('quest_abandon_confirm', { quest: this.questName(quest), renown: questAbandonCost(quest) }),
            [{ label: say('btn_keep_quest', {}) },
             { label: say('btn_abandon', {}), cls: 'btn-primary', action: () => this.abandon() }]);
    }

    // ---- Quest notices: the reward dialog and the lapse dialog (docs/ONTOLOGY.md §7 Events) ----
    // A quest can end where its dialog cannot show at once: with another dialog
    // up (a delivery lands on the settlement's own menu) or outside the player
    // phase (the timeout passes on turn advance). So a notice is owed: it waits
    // until the player phase has no dialog showing, and stays owed until it is
    // closed while on display, so a dialog that opens over it (a level-up) does
    // not lose it. Notices are not saved.

    clearNotices() {
        this.notices.length = 0;
        this.shownNotice = null;
    }

    owe(notice) {
        this.notices.push(notice);
        this.showNotice();
    }

    showNotice() {
        const vctx = this.vctx;
        if (this.notices.length === 0 || !vctx.isPlayerTurn() || vctx.dialogIsOpen()) return;
        const notice = this.notices[0];
        vctx.showDialog(notice.title, notice.body, [{ label: say('btn_ok', {}), cls: 'btn-primary' }]);
        this.shownNotice = notice;
    }

    // The dialog on display was closed: a notice on it has been read, so the
    // next one owed is shown.
    dialogClosed() {
        if (this.shownNotice) this.notices.shift();
        this.shownNotice = null;
        this.showNotice();
    }

    // A dialog is opening: whatever was on display is covered, and a covered notice stays owed.
    dialogOpened() {
        this.shownNotice = null;
    }

    // The reward dialog: the gains, the renown they leave, and a level rise if there was one.
    rewardNotice(reward, levelBefore) {
        const { quests } = this.vctx;
        const level = quests.renownLevel();
        const lines = [
            `<div>${this.titleHtml(reward.quest)}</div>`,
            `<div class="qc-rewards">${say('quest_reward_gains', { gold: reward.gold, renown: reward.renown, sp: reward.sp })}</div>`,
            reward.item ? `<div class="qc-rewards">${say('quest_reward_item', { item: reward.item.name })}</div>` : '',
            `<div class="qc-facts">${say('quest_reward_renown', { points: quests.renown, level })}</div>`,
            level > levelBefore ? `<div class="qc-rise">${say('quest_reward_level_rise', { level })}</div>` : '',
        ];
        return { title: say('title_quest_complete', {}), body: `<div class="quest-card quest-result">${lines.join('')}</div>` };
    }

    // The lapse dialog: a line of prose, then the quest and the renown it cost.
    lapseNotice(lapse) {
        return { title: say('title_quest_lapsed', {}),
            body: say('quest_lapse_prose', {}) + say('quest_lapse_body', { quest: this.titleText(lapse.quest), renown: lapse.renownLost }) };
    }

    // ---- The quest lifecycle's log lines (docs/ONTOLOGY.md §4 "Accept", "Checking the goal", "Complete", "Abandon and timeout") ----

    // Accepts the offer in a slot of the settlement `poi`. Returns what
    // Quests.accept does; a refusal that changed nothing (not here, a quest
    // active, locked) logs nothing.
    accept(poi, slot) {
        const { quests, logCombat } = this.vctx;
        const result = quests.accept(poi, slot);
        if (result.accepted) {
            logCombat(say('log_quest_accepted', { quest: this.questName(result.quest), level: result.quest.level, turns: result.turns }), 'log-info');
        } else if (result.why === WHY_QUEST_WITHDRAWN) {
            logCombat(say('log_quest_withdrawn', { quest: this.questName(result.offer) }), 'log-info');
        }
        return result;
    }

    // After every player action and on turn advance: what the warrior has just
    // done toward the active quest is logged (a pickup taken), then a met goal pays
    // the quest where the warrior stands and owes the reward dialog. Returns
    // whether the quest changed: something was taken or it was paid.
    checkGoal() {
        const { quests, logCombat } = this.vctx;
        const progress = quests.advance();
        for (const line of progress) logCombat(say(line.key, line.vars), 'log-info');
        const levelBefore = quests.renownLevel();
        const reward = quests.checkQuest();
        if (!reward) return progress.length > 0;
        logCombat(say('log_quest_completed', { quest: this.questName(reward.quest), gold: reward.gold, renown: reward.renown, sp: reward.sp }), 'log-gold');
        if (reward.item) logCombat(say('found_magic_item', { item: reward.item.name }), 'log-gold');
        this.owe(this.rewardNotice(reward, levelBefore));
        return true;
    }

    // On turn advance, after the goal check: a quest out of time lapses and owes
    // the lapse dialog. Returns { quest, renownLost }, or null.
    checkTimeout() {
        const { quests, logCombat } = this.vctx;
        const lapse = quests.checkTimeout();
        if (!lapse) return null;
        logCombat(say('log_quest_lapsed', { quest: this.questName(lapse.quest), renown: lapse.renownLost }), 'log-info');
        this.owe(this.lapseNotice(lapse));
        return lapse;
    }

    // The player gives the active quest up. Returns { quest, renownLost }.
    abandon() {
        const { quests, logCombat } = this.vctx;
        const given = quests.abandon();
        logCombat(say('log_quest_abandoned', { quest: this.questName(given.quest), renown: given.renownLost }), 'log-info');
        return given;
    }

    // ---- The quest marks on the map ----

    drawMarker(ctx, cx, cy, radius) {
        ctx.strokeStyle = QuestViews.MARKER_COLOR;
        for (const [share, width] of QuestViews.MARKER_RINGS) {
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.arc(cx, cy, radius * share, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    // The active quest's mark on one of its marked hexes, on a map whose hexes are
    // hexSize px: for a goal that watches an area ("within range of") a circle
    // that takes in every hex of it, otherwise the marker on the hex.
    drawMarks(ctx, cx, cy, hexSize, markerRadius) {
        const { quests } = this.vctx;
        const range = questTemplate(quests.active.questId).rangeHexes(quests.active);
        if (range === 0) { this.drawMarker(ctx, cx, cy, markerRadius); return; }
        // the farthest hex centre is range hex-widths out, and its corner one size more
        ctx.strokeStyle = QuestViews.MARKER_COLOR;
        ctx.lineWidth = QuestViews.RANGE_LINE_WIDTH;
        ctx.beginPath();
        ctx.arc(cx, cy, hexSize * (Math.sqrt(3) * range + 1), 0, Math.PI * 2);
        ctx.stroke();
    }

    drawFigure(ctx, cx, cy, hexSize) {
        ctx.fillStyle = QuestViews.MARKER_COLOR;
        ctx.strokeStyle = QuestViews.FIGURE_OUTLINE;
        ctx.lineWidth = 1;
        for (const [dx, dy, scale] of QuestViews.FIGURE_PEOPLE) {
            const size = hexSize * scale;
            const x = cx + dx * hexSize, neck = cy + dy * hexSize - size * QuestViews.FIGURE_BODY / 2;
            ctx.beginPath();
            ctx.moveTo(x, neck);
            ctx.lineTo(x + size * QuestViews.FIGURE_WIDTH, neck + size * QuestViews.FIGURE_BODY);
            ctx.lineTo(x - size * QuestViews.FIGURE_WIDTH, neck + size * QuestViews.FIGURE_BODY);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x, neck - size * QuestViews.FIGURE_HEAD * QuestViews.FIGURE_HEAD_RISE, size * QuestViews.FIGURE_HEAD, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    }
}
