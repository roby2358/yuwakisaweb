// The state of one run: the things a save holds and the rules act on. Plain data,
// no rules and no display. index.js keeps one `state` and replaces it on a new game or
// a load, so everything reads it as `state.player` and the like, never a stale copy.
// The save record is `toJSON`, read back by `fromJSON`; SAVE_VERSION changes
// whenever that shape breaks (a field added to or renamed in any toJSON/fromJSON).

class GameState {
    // Bump by 1 whenever a change breaks old saves; leave it for non-breaking changes.
    static SAVE_VERSION = 12;

    // The state before any game starts: no world, player, enemies or quests yet.
    constructor() {
        this.world = null;           // GameWorld instance
        this.player = null;          // Player instance
        this.em = null;              // EnemyManager instance
        this.victory = new Victory();
        this.skillLibrary = new SkillLibrary();   // authority for skill discovery/partition this run
        this.quests = null;          // Quests instance: renown, offer slots, the active quest
        this.turn = 1;
        this.gameOver = false;
        this.gameWon = false;
        this.combatAlerted = false;  // set when the player attacks; nearby enemies ignore forest stealth
    }

    // Put another state's contents in this one, so every holder of this object sees
    // the new run (a new game, a load) and none keeps a stale copy.
    replaceWith(other) {
        Object.assign(this, other);
    }

    toJSON() {
        return {
            version: GameState.SAVE_VERSION,
            turn: this.turn,
            victory: this.victory.toJSON(),
            player: this.player.toJSON(),
            world: this.world.toJSON(),
            enemies: this.em.toJSON(),
            equipment: ALL_EQUIPMENT,
            skillLibrary: this.skillLibrary.toJSON(),
            quests: this.quests.toJSON(),
        };
    }

    // `questCtx` is what the restored Quests reads of the game. Restoring puts the
    // saved equipment (runtime-generated magic items) back in the registry first.
    static fromJSON(data, questCtx) {
        resetEquipment();
        for (const [id, item] of Object.entries(data.equipment)) {
            ALL_EQUIPMENT[id] = item;
        }
        const state = new GameState();
        state.turn = data.turn;
        state.victory = Victory.fromJSON(data.victory);
        state.world = GameWorld.fromJSON(data.world);
        state.player = Player.fromJSON(data.player);
        state.em = EnemyManager.fromJSON(data.enemies);
        state.skillLibrary = SkillLibrary.fromJSON(data.skillLibrary);
        state.quests = Quests.fromJSON(data.quests, questCtx);
        return state;
    }
}
