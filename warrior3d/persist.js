// persist.js — the save in browser storage: one record, the run's GameState plus the sprite picks, under one key.
// SaveStore takes the storage it writes to (localStorage in the game), so a test can hand it a plain one.
// A save is current when it carries GameState.SAVE_VERSION; any other is never loaded (no migration).
'use strict';

const SAVE_KEY = 'warrior3d_save';

class SaveStore {
    constructor(storage) {
        this.storage = storage;
    }

    save(state, sprites) {
        const record = { ...state.toJSON(), ...sprites.toJSON() };
        this.storage.setItem(SAVE_KEY, JSON.stringify(record));
    }

    exists() {
        return this.storage.getItem(SAVE_KEY) !== null;
    }

    // A save written before versioning has no version field and is not current.
    isCurrent() {
        const raw = this.storage.getItem(SAVE_KEY);
        if (!raw) return false;
        return JSON.parse(raw).version === GameState.SAVE_VERSION;
    }

    // The saved run, restored: { gameState, sprites }. questCtx and the sheets are what its parts are built with.
    load(questCtx, mainSheet, guardianSheet) {
        const record = JSON.parse(this.storage.getItem(SAVE_KEY));
        return {
            gameState: GameState.fromJSON(record, questCtx),
            sprites: Sprites.fromJSON(record, mainSheet, guardianSheet),
        };
    }

    delete() {
        this.storage.removeItem(SAVE_KEY);
    }
}
