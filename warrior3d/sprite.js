'use strict';
// sprite.js — Sprites: a fixed-grid PNG sheet with tinting (SpriteSheet), one
// picture cell on a sheet (Sprite), and the run's picks of which cell each
// token wears (Sprites). No DOM at load: the sheets are built by the caller.

const SPRITE_COLS = 5;
const SPRITE_ROWS = 20;           // main sheet: rows 0-1 player, rows 2-19 enemies
const GSPRITE_COLS = 5;           // guardian sheet: 5 cols x 2 rows
// Shape-shifters wear a random face from their row of the guardian sheet, row 0
// for breach guardians and row 1 for the Unraveler.
const SHIFTER_ROW = { [ENEMY_TYPE.BREACH_GUARDIAN]: 0, [ENEMY_TYPE.UNRAVELER]: 1 };

class SpriteSheet {
    constructor(src, cellW, cellH) {
        this.cellW = cellW;
        this.cellH = cellH;
        this.img = new Image();
        this.img.src = src;
        // Offscreen canvas for tinting — sized to one cell
        this.tmp = document.createElement('canvas');
        this.tmp.width = Math.ceil(cellW);
        this.tmp.height = Math.ceil(cellH);
        this.tmpCtx = this.tmp.getContext('2d');
    }

    isReady() {
        return this.img.complete && this.img.naturalWidth > 0;
    }

    // Draw cell (col, row) into ctx at (dx, dy) with size (dw, dh).
    // If tint is set, recolor all opaque pixels to that CSS color.
    draw(ctx, col, row, dx, dy, dw, dh, tint) {
        if (!this.isReady()) return;
        const sx = col * this.cellW, sy = row * this.cellH;
        const sw = this.cellW, sh = this.cellH;
        if (tint) {
            this.tmpCtx.clearRect(0, 0, sw, sh);
            this.tmpCtx.drawImage(this.img, sx, sy, sw, sh, 0, 0, sw, sh);
            this.tmpCtx.globalCompositeOperation = 'source-in';
            this.tmpCtx.fillStyle = tint;
            this.tmpCtx.fillRect(0, 0, sw, sh);
            this.tmpCtx.globalCompositeOperation = 'source-over';
            ctx.drawImage(this.tmp, 0, 0, sw, sh, dx, dy, dw, dh);
        } else {
            ctx.drawImage(this.img, sx, sy, sw, sh, dx, dy, dw, dh);
        }
    }
}

// One cell of a sheet.
class Sprite {
    constructor(sheet, col, row) {
        this.sheet = sheet;
        this.col = col;
        this.row = row;
    }

    isReady() { return this.sheet.isReady(); }

    // Draws the cell square, size px wide, at (dx, dy); tint recolors it.
    draw(ctx, dx, dy, size, tint) {
        this.sheet.draw(ctx, this.col, this.row, dx, dy, size, size, tint);
    }

    toJSON() { return { col: this.col, row: this.row }; }
}

// Which cell the player and each enemy type wear this run (chosen at new game
// and saved), and the faces the shape-shifters currently wear.
class Sprites {
    constructor(mainSheet, guardianSheet) {
        this.mainSheet = mainSheet;
        this.guardianSheet = guardianSheet;
        this.player = null;
        this.byType = {};              // enemy type -> Sprite on the main sheet
        this.faces = new WeakMap();    // shifter enemy -> column on the guardian sheet
    }

    // The player gets row 0 or 1; enemy types get shuffled rows from 2 up.
    assign(enemyTypes) {
        this.player = new Sprite(this.mainSheet, Rando.int(0, SPRITE_COLS - 1), Rando.int(0, 1));
        const rows = [];
        for (let r = 2; r < SPRITE_ROWS; r++) rows.push(r);
        Rando.shuffle(rows);
        this.byType = {};
        enemyTypes.forEach((type, i) => {
            this.byType[type] = new Sprite(this.mainSheet, Rando.int(0, SPRITE_COLS - 1), rows[i % rows.length]);
        });
    }

    forPlayer() { return this.player; }

    isShifter(type) { return type in SHIFTER_ROW; }

    // The enemy's sprite: a shifter's current face, else its type's cell.
    forEnemy(enemy) {
        if (!this.isShifter(enemy.type)) return this.byType[enemy.type];
        if (!this.faces.has(enemy)) this.faces.set(enemy, Rando.int(0, GSPRITE_COLS - 1));
        return new Sprite(this.guardianSheet, this.faces.get(enemy), SHIFTER_ROW[enemy.type]);
    }

    // A face lasts until the shifter next acts.
    dropFace(enemy) { this.faces.delete(enemy); }

    toJSON() {
        const enemySprites = {};
        for (const [type, sprite] of Object.entries(this.byType)) enemySprites[type] = sprite.toJSON();
        return { playerSprite: this.player.toJSON(), enemySprites };
    }

    static fromJSON(data, mainSheet, guardianSheet) {
        const sprites = new Sprites(mainSheet, guardianSheet);
        const cell = c => new Sprite(mainSheet, c.col, c.row);
        sprites.player = cell(data.playerSprite);
        for (const [type, c] of Object.entries(data.enemySprites)) sprites.byType[type] = cell(c);
        return sprites;
    }
}
