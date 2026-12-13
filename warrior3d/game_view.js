// game_view.js — the view of a run on the canvas: the hex map, the tokens, the overlays, the world map, and the motion
// (token slides, floating numbers, hit flashes). It draws what `state` (the GameState) holds and decides nothing:
// the rules are GameEngine's and the selection is index.js's.
//
// What a GameView reads of the rest, `vctx` (built in index.js):
//   state, engine, hud, questViews   the run, the rules' numbers, what to redraw beside the canvas, the quest marks
//   sprites                          the run's current picks (a getter: a load replaces them)
//   selected, reachable, attackable, targeting, threatOverlay, phase   the selection and overlays (getters)
// It owns the camera (panX, panY), the world map toggle (showingWorldMap) and the motion bookkeeping.
'use strict';

// ---- Display constants ----
const COUNTER_SIZE = 28;
const PLAYER_COLOR = '#daa520';
const CHAOS_DOT_COLOR = '#d580ff';   // a chaos unit's dot on the world map while the "Reveals chaos" affix is worn
const PRIZE_GLYPH = '✨'; // ✨
const TERRAIN_COLORS = {
    [TERRAIN.WATER]: '#2a6faa',
    [TERRAIN.PLAINS]: '#7db344',
    [TERRAIN.HILLS]: '#c4a44a',
    [TERRAIN.MOUNTAIN]: '#7a7a7a',
    [TERRAIN.FOREST]: '#2d6e2d',
    [TERRAIN.QUARRY]: '#9e8c6c',
    // Prize hexes — noticeably lighter tints of plains / forest / hills.
    [TERRAIN.SPECIAL_PLAINS]: '#95d23f',
    [TERRAIN.SPECIAL_FOREST]: '#58aa3e',
    [TERRAIN.SPECIAL_HILLS]: '#dec474',
    [TERRAIN.SHATTERED_PLAINS]: '#5a3020',
    [TERRAIN.SHATTERED_HILLS]: '#6e3e1e',
    [TERRAIN.SHATTERED_FOREST]: '#321a12',
    [TERRAIN.SHATTERED_QUARRY]: '#4e2c24',
    [TERRAIN.DISTRESSED_PLAINS]: '#8a9a6a',
    [TERRAIN.DISTRESSED_HILLS]: '#9a8a5a',
    [TERRAIN.DISTRESSED_FOREST]: '#5a7a3a',
    [TERRAIN.DISTRESSED_QUARRY]: '#7a7a6a',
    [TERRAIN.RUINS]: '#c8c8c8',
    [TERRAIN.BREACH]: '#3a1040',
    [TERRAIN.MAW]: '#400810',
};
const POI_COLORS = {
    [POI.HAVEN]: '#4fc3f7',
    [POI.VILLAGE]: '#ffb74d',
    [POI.RUIN]: '#b0bec5',
    [POI.BREACH]: '#e040fb',
    [POI.MAW]: '#ff1744',
    [POI.HUT]: '#a86736',
    [POI.SCROLL]: '#d8c690',
    [POI.GARRISON_BUILD]: '#ffb74d',
    [POI.GARRISON]: '#fff'
};
const RANGED_MARKER_FILL = '#ffb300';
const ATTACK_ICON_STROKE = 'rgba(200, 200, 200, 0.9)';

// Damage "bang" impact stars: one filled spiky star pops over a counter each time it takes damage, lasting
// the length of the hit sfx. Position, rotation and point count are slightly randomized per hit; the colour
// is randomly red or yellow.
const HIT_FLASH_MS = 100;            // matches the hit sfx (sound.js NOTE_DUR)
const HIT_BANG_COLORS = ['#ff3b30', '#ffd60a'];

// Motion (see fx.js)
const SLIDE_MAX_JUMP = HEX_SIZE * 12;   // further than this (teleports, Return) just appears
const FLOAT_RISE = HEX_SIZE * 0.9;
const FLOAT_COLOR_ENEMY = '#fff3c4';
const FLOAT_COLOR_PLAYER = '#ff6b5e';
const GAIN_COLORS = { hp: '#8fe07a', aether: '#6fb8ff' };

class GameView {
    // ---- the camera and the canvas ----
    constructor(vctx, canvas) {
        this.vctx = vctx;
        this.state = vctx.state;
        this.engine = vctx.engine;
        this.hud = vctx.hud;
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.panX = 0;
        this.panY = 0;
        this.showingWorldMap = false;
        this.fx = new Fx();
        this.animFrame = 0;
        this.hitFlashes = [];
        this.gainSeen = { hp: new WeakMap(), aether: new WeakMap() };   // stat -> entity -> { value, frame }
        this.turnGains = { hp: 0, aether: 0 };
        this.totallingTurnGains = false;   // true from startTurnGains until floatTurnGains
    }

    // The canvas fills the window.
    fitCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    resize() {
        this.fitCanvas();
        this.render();
    }

    hexToScreen(q, r) { const p = hexToPixel(q, r); return { x: p.x + this.panX, y: p.y + this.panY }; }
    screenToHex(sx, sy) { return pixelToHex(sx - this.panX, sy - this.panY); }

    panTo(x, y) {
        this.panX = x;
        this.panY = y;
    }

    onScreen(q, r) {
        const { x, y } = this.hexToScreen(q, r);
        return x >= -HEX_SIZE * 2 && x <= this.canvas.width + HEX_SIZE * 2 &&
               y >= -HEX_SIZE * 2 && y <= this.canvas.height + HEX_SIZE * 2;
    }

    centerOn(hex) {
        const p = hexToPixel(hex.q, hex.r);
        this.panX = this.canvas.width / 2 - p.x;
        this.panY = this.canvas.height / 2 - p.y;
    }

    toggleWorldMap() {
        this.showingWorldMap = !this.showingWorldMap;
        document.body.classList.toggle('overview',this.showingWorldMap);
        if (this.showingWorldMap) this.renderWorldMap();
        else this.render();
    }

    hideWorldMap() {
        this.showingWorldMap = false;
        document.body.classList.remove('overview');
        this.render();
    }

    // ---- rendering ----

    render() {
        this.drawScene();
        if (!this.state.em || !this.state.world || !this.state.player) return;
        this.hud.update();
        this.hud.refreshOpenPanels();
    }

    // The canvas alone — what the motion loop redraws each frame.
    drawScene() {
        this.ctx.fillStyle = '#111';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        if (!this.state.em || !this.state.world || !this.state.player) return;
        this.fx.beginFrame(performance.now());

        // Terrain
        for (const [key, hex] of this.state.world.hexes) {
            const { x, y } = this.hexToScreen(hex.q, hex.r);
            if (x < -HEX_SIZE * 2 || x > this.canvas.width + HEX_SIZE * 2 ||
                y < -HEX_SIZE * 2 || y > this.canvas.height + HEX_SIZE * 2) continue;

            const isRevealed = this.state.world.revealed.has(key);
            const isVisible = this.state.world.visible.has(key);

            if (!isRevealed) {
                // Black fog
                drawHexPath(this.ctx, x, y, HEX_SIZE);
                this.ctx.fillStyle = '#0a0a0a';
                this.ctx.fill();
                this.ctx.strokeStyle = '#00000044'; this.ctx.lineWidth = 1; this.ctx.stroke();
                continue;
            }

            // Draw terrain
            drawHexPath(this.ctx, x, y, HEX_SIZE);
            this.ctx.fillStyle = TERRAIN_COLORS[hex.terrain] || '#555';
            this.ctx.fill();
            this.ctx.strokeStyle = '#00000044'; this.ctx.lineWidth = 1; this.ctx.stroke();

            // Dim if not currently visible
            if (!isVisible) {
                drawHexPath(this.ctx, x, y, HEX_SIZE);
                this.ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
                this.ctx.fill();
            }

            if (GameView.specialPrizeHex(hex)) {
                // Mystery prize — a little sparkle in the wild, reward concealed until claimed.
                this.ctx.font = 'bold ' + Math.floor(HEX_SIZE * 0.6) + 'px monospace';
                this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
                this.ctx.fillText(PRIZE_GLYPH, x, y);
            } else {
                // Gold / crop indicator
                if (hex.goldDeposit > 0) {
                    this.ctx.fillStyle = hex.crop ? '#66bb6a' : '#ffd700';
                    this.ctx.font = 'bold ' + Math.floor(HEX_SIZE * 1.2) + 'px monospace';
                    this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
                    this.ctx.fillText(hex.crop || '\u{1FA99}', x, y);
                }

                // Skill gem indicator
                if (hex.skillGem) {
                    this.ctx.fillStyle = '#4dd0e1';
                    this.ctx.font = 'bold ' + Math.floor(HEX_SIZE * 1.1) + 'px monospace';
                    this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
                    this.ctx.fillText('✦', x, y);
                }

                // POI symbols
                if (hex.poi) {
                    const poi = this.state.world.poiAt(hex.q, hex.r);
                    if (poi) {
                        const symbol = POI_SYMBOLS[poi.type] || '?';
                        let color = POI_COLORS[poi.type] || '#fff';
                        if ((poi.type === POI.BREACH || poi.type === POI.MAW) && poi.closed) color = '#555';
                        if (poi.type === POI.RUIN) color = poi.ruinState === 'explored' ? '#000' : '#fff';
                        this.ctx.fillStyle = color;
                        this.ctx.font = 'bold ' + Math.floor(HEX_SIZE * 1.2) + 'px monospace';
                        this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
                        this.ctx.fillText(symbol, x, y);
                    }
                }
            }
        }

        // Reachable highlights
        if (this.vctx.reachable && this.vctx.selected && !this.vctx.targeting) {
            for (const [key] of this.vctx.reachable) {
                const { q, r } = parseHexKey(key);
                const { x, y } = this.hexToScreen(q, r);
                drawHexPath(this.ctx, x, y, HEX_SIZE);
                this.ctx.fillStyle = 'rgba(255, 255, 0, 0.25)';
                this.ctx.fill();
            }
            // Attackable highlights
            if (this.vctx.attackable) {
                for (const key of this.vctx.attackable) {
                    const { q, r } = parseHexKey(key);
                    const { x, y } = this.hexToScreen(q, r);
                    drawHexPath(this.ctx, x, y, HEX_SIZE);
                    this.ctx.fillStyle = 'rgba(255, 60, 60, 0.35)';
                    this.ctx.fill();
                }
            }
        }

        // Threat heatmap overlay (Ground Weeps)
        if (this.vctx.threatOverlay) {
            let maxThreat = 0;
            for (const t of this.vctx.threatOverlay.values()) if (t > maxThreat) maxThreat = t;
            if (maxThreat > 0) {
                for (const [key, threat] of this.vctx.threatOverlay) {
                    const { q, r } = parseHexKey(key);
                    const { x, y } = this.hexToScreen(q, r);
                    const intensity = threat / maxThreat;
                    // Blue (safe) → Yellow → Red (deadly)
                    let red, green, blue;
                    if (intensity < 0.5) {
                        const t = intensity * 2;
                        red = Math.round(255 * t); green = Math.round(255 * t); blue = Math.round(180 * (1 - t));
                    } else {
                        const t = (intensity - 0.5) * 2;
                        red = 255; green = Math.round(255 * (1 - t)); blue = 0;
                    }
                    drawHexPath(this.ctx, x, y, HEX_SIZE);
                    this.ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, 0.45)`;
                    this.ctx.fill();
                }
            }
            // Draw "Press Space to dismiss" label
            this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
            this.ctx.fillRect(this.canvas.width / 2 - 120, 50, 240, 30);
            this.ctx.fillStyle = '#fff';
            this.ctx.font = '13px monospace';
            this.ctx.textAlign = 'center';
            this.ctx.fillText(say('hud_threat_map', {}), this.canvas.width / 2, 70);
            this.ctx.textAlign = 'left';
        }

        // Targeting highlights
        if (this.vctx.targeting) {
            const skill = SKILLS[this.vctx.targeting.skill];
            const isMovement = skill && (skill.target === SKILL_TARGET.TELEPORT || skill.target === SKILL_TARGET.TELEPORT_REVEALED || skill.target === SKILL_TARGET.WATER_SKIP || skill.target === SKILL_TARGET.MOUNTAIN_SKIP);
            const color = isMovement ? 'rgba(100, 200, 255, 0.3)' : 'rgba(255, 60, 60, 0.35)';
            for (const key of this.vctx.targeting.validHexes) {
                const { q, r } = parseHexKey(key);
                const { x, y } = this.hexToScreen(q, r);
                drawHexPath(this.ctx, x, y, HEX_SIZE);
                this.ctx.fillStyle = color;
                this.ctx.fill();
            }
        }

        // The hexes the active quest marks, seen or not, under the tokens
        if (this.state.quests.active) {
            for (const hex of questTemplate(this.state.quests.active.questId).markHexes(this.state.quests.active)) {
                const { x, y } = this.hexToScreen(hex.q, hex.r);
                this.vctx.questViews.drawMarks(this.ctx, x, y, HEX_SIZE, HEX_SIZE * QuestViews.MARKER_HEXES);
            }
            // Whoever waits for the warrior there, on a hex that has been seen
            for (const hex of questTemplate(this.state.quests.active.questId).figureHexes(this.state.quests.active)) {
                const key = hexKey(hex.q, hex.r);
                if (!this.state.world.visible.has(key) && !this.state.world.revealed.has(key)) continue;
                const { x, y } = this.hexToScreen(hex.q, hex.r);
                this.vctx.questViews.drawFigure(this.ctx, x, y, HEX_SIZE);
            }
        }

        // Enemies (only visible ones)
        for (const enemy of this.state.em.enemies) {
            const ek = hexKey(enemy.q, enemy.r);
            if (!this.state.world.visible.has(ek)) continue;
            const def = this.state.em.getDef(enemy.type);
            if (!def) { console.warn('Missing def for enemy type:', enemy.type); continue; }
            const { x, y } = this.tokenScreenPos(enemy);
            const color = this.enemyColor(enemy.type);
            const effMaxHp = this.engine.enemyEffectiveMaxHp(enemy);
            const isGuardianSprite = this.vctx.sprites.isShifter(enemy.type);
            const sprite = this.vctx.sprites.forEnemy(enemy);
            const chaosLabelColor = (def.chaosSpawned && enemy.type !== ENEMY_TYPE.PHASE_WRAITH && !isGuardianSprite) ? '#d580ff' : null;
            const spriteTint = (def.chaosSpawned && !isGuardianSprite) ? '#d580ff' : null;
            this.drawCounter(x, y, color, def.label, enemy.hp / effMaxHp, chaosLabelColor, { atk: this.engine.enemyMeleeAttack(enemy, def), def: this.engine.enemyDefense(enemy, def), mov: def.speed || 1 }, sprite, spriteTint);
            if (enemyIsRanged(def)) this.drawRangedMarker(x, y);
            if (enemy.stunnedNextTurn) this.drawStunOverlay(x, y);
            this.floatGain(enemy, 'hp');
        }

        // Player
        if (this.state.player) {
            this.floatGain(this.state.player, 'hp');
            this.floatGain(this.state.player, 'aether');
            const { x, y } = this.tokenScreenPos(this.state.player);
            const playerLabelColor = this.vctx.phase === 'player' ? '#000' : '#b8941a';
            const wep = this.state.player.weapon();
            const pAtk = (wep ? wep.damage : 0) + (weaponIsRanged(wep) ? this.state.player.stats.reflex : this.state.player.stats.might);
            const pDef = this.engine.playerDefense();
            this.drawCounter(x, y, PLAYER_COLOR, 'C', this.state.player.hp / this.state.player.maxHP(), playerLabelColor, { atk: pAtk, def: pDef, mov: this.state.player.mp }, this.vctx.sprites.forPlayer());
            if (this.vctx.selected) {
                const s = COUNTER_SIZE + 4;
                GameView.roundRect(this.ctx, x - s / 2, y - s / 2, s, s, 6);
                this.ctx.strokeStyle = '#fff'; this.ctx.lineWidth = 2; this.ctx.stroke();
            }
            // Warp Shield indicator
            if (this.state.player.warpShieldTurns > 0) {
                this.ctx.strokeStyle = '#7c4dff'; this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.arc(x, y, COUNTER_SIZE / 2 + 6, 0, Math.PI * 2);
                this.ctx.stroke();
            }
            // Reflect indicator
            if (this.state.player.reflectTurns > 0) {
                this.ctx.strokeStyle = '#ffb74d'; this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.arc(x, y, COUNTER_SIZE / 2 + 6, 0, Math.PI * 2);
                this.ctx.stroke();
            }
        }

        // Damage bangs — over the counters that just took a hit
        this.drawHitFlashes();

        // Attack-target icon overlays — drawn after enemies/player so sprites don't cover them
        this.drawAttackIcons();

        this.drawFloats();
        this.kickAnim();
    }

    renderWorldMap() {
        const pad = 40;
        const padBottom = 80;
        const cw = this.canvas.width, ch = this.canvas.height;
        // Compute hex size to fit the full map on screen
        // hexToPixel: x = size * (sqrt3 * q + sqrt3/2 * r), y = size * (3/2 * r)
        // For a rect grid: col 0..MAP_COLS-1, row 0..MAP_ROWS-1
        // Max pixel extent at size=1: x ~ sqrt3 * MAP_COLS, y ~ 1.5 * MAP_ROWS
        const mapPixelW = Math.sqrt(3) * MAP_COLS;
        const mapPixelH = 1.5 * MAP_ROWS;
        const scale = Math.min((cw - pad * 2) / mapPixelW, (ch - pad - padBottom) / mapPixelH);
        const miniSize = scale; // hex size in minimap pixels
        const sqrt3 = Math.sqrt(3);

        // Find pixel bounds to center
        const miniRaw = (q, r) => ({
            x: miniSize * (sqrt3 * q + sqrt3 / 2 * r),
            y: miniSize * (1.5 * r)
        });
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const [, hex] of this.state.world.hexes) {
            const { x, y } = miniRaw(hex.q, hex.r);
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
        const offX = (cw - (maxX - minX)) / 2 - minX;
        const offY = (ch - padBottom + pad - (maxY - minY)) / 2 - minY;
        const mini = (q, r) => ({ x: miniRaw(q, r).x + offX, y: miniRaw(q, r).y + offY });

        // Background
        this.ctx.fillStyle = 'rgba(0,0,0,0.92)';
        this.ctx.fillRect(0, 0, cw, ch);

        // Draw hexes
        for (const [key, hex] of this.state.world.hexes) {
            const { x: mx, y: my } = mini(hex.q, hex.r);

            const isRevealed = this.state.world.revealed.has(key);
            if (!isRevealed) {
                drawHexPath(this.ctx, mx, my, miniSize);
                this.ctx.fillStyle = '#0a0a0a';
                this.ctx.fill();
                continue;
            }

            drawHexPath(this.ctx, mx, my, miniSize);
            this.ctx.fillStyle = TERRAIN_COLORS[hex.terrain] || '#555';
            this.ctx.fill();

            if (!this.state.world.visible.has(key)) {
                drawHexPath(this.ctx, mx, my, miniSize);
                this.ctx.fillStyle = 'rgba(0,0,0,0.35)';
                this.ctx.fill();
            }
        }

        // Draw POIs on revealed hexes
        const poiFontSize = Math.max(6, Math.floor(miniSize * 1.4));
        this.ctx.font = 'bold ' + poiFontSize + 'px monospace';
        this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
        for (const poi of this.state.world.pois) {
            if (!this.state.world.revealed.has(hexKey(poi.q, poi.r))) continue;
            const { x: mx, y: my } = mini(poi.q, poi.r);
            const poiHex = this.state.world.getHex(poi.q, poi.r);
            if (poiHex && GameView.specialPrizeHex(poiHex)) {
                this.ctx.fillText(PRIZE_GLYPH, mx, my);
                continue;
            }
            const symbol = POI_SYMBOLS[poi.type] || '?';
            let color = POI_COLORS[poi.type] || '#fff';
            if ((poi.type === POI.BREACH || poi.type === POI.MAW) && poi.closed) color = '#555';
            if (poi.type === POI.RUIN) color = poi.ruinState === 'explored' ? '#000' : '#fff';
            this.ctx.fillStyle = color;
            this.ctx.fillText(symbol, mx, my);
        }

        // The hexes the active quest marks, seen or not, under the tokens
        if (this.state.quests.active) {
            for (const hex of questTemplate(this.state.quests.active.questId).markHexes(this.state.quests.active)) {
                const { x: ax, y: ay } = mini(hex.q, hex.r);
                this.vctx.questViews.drawMarks(this.ctx, ax, ay, miniSize, Math.max(QuestViews.MARKER_MIN_RADIUS, miniSize * QuestViews.MARKER_WORLD_MAP_HEXES));
            }
        }

        // Draw enemies on visible hexes
        const enemySize = Math.max(2, miniSize * 0.5);
        const revealsChaos = !!this.state.player.equipped('reveal_maw');
        for (const enemy of this.state.em.enemies) {
            if (!this.state.world.visible.has(hexKey(enemy.q, enemy.r))) continue;
            const { x: ex, y: ey } = mini(enemy.q, enemy.r);
            const brightChaos = revealsChaos && this.state.em.getDef(enemy.type).chaosSpawned;
            this.ctx.fillStyle = brightChaos ? CHAOS_DOT_COLOR : this.enemyColor(enemy.type);
            this.ctx.beginPath();
            this.ctx.arc(ex, ey, enemySize, 0, Math.PI * 2);
            this.ctx.fill();
        }

        // Draw player
        const { x: px, y: py } = mini(this.state.player.q, this.state.player.r);
        const pr = Math.max(3, miniSize * 0.8);
        this.ctx.fillStyle = PLAYER_COLOR;
        this.ctx.beginPath();
        this.ctx.arc(px, py, pr, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.strokeStyle = '#fff';
        this.ctx.lineWidth = 1;
        this.ctx.stroke();

        // Label
        this.ctx.fillStyle = 'rgba(0,0,0,0.7)';
        this.ctx.fillRect(cw / 2 - 100, ch - 36, 200, 28);
        this.ctx.fillStyle = '#aaa';
        this.ctx.font = '13px monospace';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(say('hud_world_map', {}), cw / 2, ch - 18);
        this.ctx.textAlign = 'left';
    }

    enemyColor(type) {
        const def = this.state.em.getDef(type);
        if (def && def.color) return def.color;
        switch (type) {
            case ENEMY_TYPE.VOID_STALKER: return '#2a2a2a';
            case ENEMY_TYPE.BREACH_CRAWLER: return '#3a3a3a';
            case ENEMY_TYPE.FLUX_ARCHER: return '#333333';
            case ENEMY_TYPE.PHASE_WRAITH: return '#9b59b6';
            case ENEMY_TYPE.DRUDGE: return '#3b3226';
            case ENEMY_TYPE.BRUTE: return '#4a2424';
            case ENEMY_TYPE.BREACH_GUARDIAN: return '#b890d8';
            case ENEMY_TYPE.UNRAVELER: return '#d580ff';
            default: return '#cc3333';
        }
    }

    // ---- motion: token slides, floating numbers, hit flashes ----

    tokenScreenPos(entity) {
        const p = this.fx.tokenPos(entity, hexToPixel(entity.q, entity.r), SLIDE_MAX_JUMP);
        return { x: p.x + this.panX, y: p.y + this.panY };
    }

    // A damage number over a hex, in the colour of whoever took it ('enemy' or the player).
    damageFloat(q, r, amount, who) {
        this.spawnFloat(q, r, '-' + amount, who === 'enemy' ? FLOAT_COLOR_ENEMY : FLOAT_COLOR_PLAYER);
    }

    spawnFloat(q, r, text, color) {
        this.fx.floatText(q, r, text, color, Rando.float(-COUNTER_SIZE * 0.3, COUNTER_SIZE * 0.3), performance.now());
    }

    // HP and aether are restored in many places, so gains are noticed here instead:
    // any rise in a token's stat since the previous frame floats a "+N" in that
    // stat's colour. Called for each token as it is drawn; one that wasn't drawn
    // last frame (out of sight, new game, load) is only noted, so nothing floats
    // for a gain nobody watched. During the player's turn the player's own rises
    // are added to turnGains instead and float once, as a turn total, when the
    // turn ends (floatTurnGains).
    sampleGain(entity, stat, sinceFrame) {
        const seen = this.gainSeen[stat];
        const last = seen.get(entity);
        seen.set(entity, { value: entity[stat], frame: this.fx.frame });
        if (!last || last.frame !== sinceFrame || entity[stat] <= last.value) return 0;
        return entity[stat] - last.value;
    }
    floatGain(entity, stat) {
        const rise = this.sampleGain(entity, stat, this.fx.frame - 1);
        if (rise === 0) return;
        if (entity === this.state.player && this.totallingTurnGains) this.turnGains[stat] += rise;
        else this.spawnFloat(entity.q, entity.r, '+' + rise, GAIN_COLORS[stat]);
    }

    // The turn begins: the player's gains are totalled until floatTurnGains.
    startTurnGains() {
        this.resetTurnGains();
        this.totallingTurnGains = true;
    }

    resetTurnGains() {
        for (const stat in this.turnGains) this.turnGains[stat] = 0;
    }

    // Picks up any gain since the last drawn frame first (an action can end the
    // turn before a frame shows its gain), then floats each stat's total.
    floatTurnGains() {
        this.totallingTurnGains = false;
        for (const stat in this.turnGains) {
            this.turnGains[stat] += this.sampleGain(this.state.player, stat, this.fx.frame);
            if (this.turnGains[stat] > 0) this.spawnFloat(this.state.player.q, this.state.player.r, '+' + this.turnGains[stat], GAIN_COLORS[stat]);
        }
        this.resetTurnGains();
        this.kickAnim();
    }

    drawFloats() {
        this.ctx.font = 'bold 14px monospace';
        this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
        this.ctx.lineWidth = 3; this.ctx.strokeStyle = '#000';
        for (const f of this.fx.liveFloats()) {
            const { x, y } = this.hexToScreen(f.q, f.r);
            const fy = y - COUNTER_SIZE / 2 - FLOAT_RISE * f.t;
            this.ctx.globalAlpha = 1 - f.t * f.t;
            this.ctx.strokeText(f.text, x + f.dx, fy);
            this.ctx.fillStyle = f.color;
            this.ctx.fillText(f.text, x + f.dx, fy);
        }
        this.ctx.globalAlpha = 1;
    }

    // Keep redrawing the map (not the HUD or panels) while anything is in motion.
    kickAnim() {
        if (this.animFrame || !this.fx.busy) return;
        this.animFrame = requestAnimationFrame(() => {
            this.animFrame = 0;
            if (!this.showingWorldMap) this.drawScene();
        });
    }

    drawHitBang(cx, cy, color, rot, points) {
        const outer = HEX_SIZE * 0.5, inner = HEX_SIZE * 0.2, N = points;
        this.ctx.beginPath();
        for (let i = 0; i < N * 2; i++) {
            const a = rot + (i * Math.PI / N);
            const rad = i % 2 === 0 ? outer : inner;
            const x = cx + rad * Math.cos(a), y = cy + rad * Math.sin(a);
            if (i === 0) this.ctx.moveTo(x, y); else this.ctx.lineTo(x, y);
        }
        this.ctx.closePath();
        this.ctx.fillStyle = color;
        this.ctx.fill();
    }

    hitFlash(q, r) {
        this.hitFlashes.push({
            q, r,
            expiry: performance.now() + HIT_FLASH_MS,
            dx: Rando.float(-COUNTER_SIZE * 0.18, COUNTER_SIZE * 0.18),
            dy: Rando.float(-COUNTER_SIZE * 0.18, COUNTER_SIZE * 0.18),
            rot: Rando.float(0, Math.PI * 2),
            points: Rando.int(6, 8),
            color: Rando.choice(HIT_BANG_COLORS),
        });
        this.render();                        // show it now...
        setTimeout(() => this.render(), HIT_FLASH_MS + 16);  // ...and clear it after it expires
    }

    drawHitFlashes() {
        if (!this.hitFlashes.length) return;
        const now = performance.now();
        this.hitFlashes = this.hitFlashes.filter(f => f.expiry > now);
        for (const f of this.hitFlashes) {
            const { x, y } = this.hexToScreen(f.q, f.r);
            this.drawHitBang(x + f.dx, y + f.dy, f.color, f.rot, f.points);
        }
    }

    // ---- tokens and icons ----

    attackIconForTargeting(t) {
        if (t.skill === '__ranged__') return this.drawCrosshair.bind(this);
        if (t.skill === '__melee__') return this.drawSword.bind(this);
        const skill = SKILLS[t.skill];
        if (!skill) return null;
        if (skill.target === SKILL_TARGET.MELEE) return this.drawSword.bind(this);
        if (skill.target === SKILL_TARGET.RANGED) return this.drawCrosshair.bind(this);
        if (skill.target === SKILL_TARGET.RANGED_AOE) return this.drawStarBurst.bind(this);
        return null;
    }

    drawIconOnHexes(iconFn, hexKeys) {
        for (const key of hexKeys) {
            const { q, r } = parseHexKey(key);
            const { x, y } = this.hexToScreen(q, r);
            iconFn(x, y);
        }
    }

    drawAttackIcons() {
        if (this.vctx.targeting) {
            const iconFn = this.attackIconForTargeting(this.vctx.targeting);
            if (iconFn) this.drawIconOnHexes(iconFn, this.vctx.targeting.validHexes);
            return;
        }
        if (this.vctx.selected && this.vctx.attackable) {
            const wep = this.state.player.weapon();
            const iconFn = weaponIsRanged(wep) ? this.drawCrosshair.bind(this) : this.drawSword.bind(this);
            this.drawIconOnHexes(iconFn, this.vctx.attackable);
        }
    }

    // stats: { atk, def, mov } — all required for player/enemy counters
    // hpPct: 0..1 — draws HP bar when < 1; pass 1 to skip bar
    // labelColor: explicit text color; pass null to auto-contrast
    drawCounter(cx, cy, color, label, hpPct, labelColor, stats, sprite, spriteTint) {
        const s = COUNTER_SIZE;
        const x = cx - s / 2, y = cy - s / 2;
        const r = 4;
        const textColor = labelColor || GameView.contrastText(color);
        // Shadow
        this.ctx.strokeStyle = '#888'; this.ctx.lineWidth = 1;
        for (let i = 0; i < 2; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(x + r + i, y + s + 1 + i);
            this.ctx.arcTo(x + s + 1 + i, y + s + 1 + i, x + s + 1 + i, y + s - r + 1 + i, r);
            this.ctx.lineTo(x + s + 1 + i, y + r + i);
            this.ctx.stroke();
        }
        // Body
        GameView.roundRect(this.ctx, x, y, s, s, r);
        this.ctx.fillStyle = color; this.ctx.fill();
        this.ctx.strokeStyle = '#000'; this.ctx.lineWidth = 1; this.ctx.stroke();
        // Sprite or label
        const spriteDrawn = sprite && sprite.isReady();
        if (spriteDrawn) {
            const ds = 16, dx = cx - ds / 2, dy = cy - ds / 2 - 2;
            sprite.draw(this.ctx, dx, dy, ds, spriteTint);
        }
        if (!spriteDrawn) {
            this.ctx.fillStyle = textColor;
            this.ctx.font = 'bold ' + Math.floor(s * 0.55) + 'px monospace';
            this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle';
            this.ctx.fillText(label, cx, cy - 2);
        }
        // Stats: atk-def bottom-left, movement bottom-right
        if (stats) {
            this.ctx.font = Math.floor(s * 0.28) + 'px monospace';
            this.ctx.fillStyle = textColor;
            this.ctx.textAlign = 'left';
            this.ctx.textBaseline = 'bottom';
            this.ctx.fillText(stats.atk + '-' + stats.def, x + 1, y + s - 1);
            this.ctx.textAlign = 'right';
            this.ctx.fillText(stats.mov, x + s - 1, y + s - 1);
        }
        // HP bar under counter
        if (hpPct < 1) {
            const bw = s, bh = 3, bx = cx - bw / 2, by = cy + s / 2 + 3;
            this.ctx.fillStyle = '#333'; this.ctx.fillRect(bx, by, bw, bh);
            const g = Math.round(hpPct * 255);
            const rd = Math.round((1 - hpPct) * 255);
            this.ctx.fillStyle = `rgb(${rd},${g},0)`;
            this.ctx.fillRect(bx, by, bw * hpPct, bh);
        }
    }

    drawStunOverlay(cx, cy) {
        this.ctx.fillStyle = 'rgba(180, 180, 180, 0.85)';
        this.ctx.beginPath();
        this.ctx.arc(cx, cy, COUNTER_SIZE / 4, 0, Math.PI * 2);
        this.ctx.fill();
    }

    // Ranged-threat badge: an amber disc with a dark arrow in the token's top-right
    // corner, clear of the sprite (centered) and the stats (bottom row).
    drawRangedMarker(cx, cy) {
        const r = 5.5;
        const bx = cx + COUNTER_SIZE / 2 - 1, by = cy - COUNTER_SIZE / 2 + 1;
        this.ctx.fillStyle = RANGED_MARKER_FILL;
        this.ctx.strokeStyle = '#000'; this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.arc(bx, by, r, 0, Math.PI * 2);
        this.ctx.fill(); this.ctx.stroke();
        // Arrow: shaft lower-left to upper-right, head at the upper right
        const a = r * 0.55;
        this.ctx.lineWidth = 1.3;
        this.ctx.beginPath();
        this.ctx.moveTo(bx - a, by + a); this.ctx.lineTo(bx + a, by - a);
        this.ctx.moveTo(bx + a, by - a); this.ctx.lineTo(bx + a - 3, by - a);
        this.ctx.moveTo(bx + a, by - a); this.ctx.lineTo(bx + a, by - a + 3);
        this.ctx.stroke();
    }

    drawCrosshair(cx, cy) {
        const r = HEX_SIZE * 0.35, arm = HEX_SIZE * 0.55;
        this.ctx.strokeStyle = ATTACK_ICON_STROKE;
        this.ctx.lineWidth = 1.5;
        this.ctx.beginPath();
        this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
        this.ctx.moveTo(cx - arm, cy); this.ctx.lineTo(cx + arm, cy);
        this.ctx.moveTo(cx, cy - arm); this.ctx.lineTo(cx, cy + arm);
        this.ctx.stroke();
    }

    drawSword(cx, cy) {
        const h = HEX_SIZE * 0.95;
        const top = cy - h * 0.5;
        const shoulderY = top + HEX_SIZE * 0.16;
        const crossY = cy + h * 0.18;
        const gripBot = cy + h * 0.45;
        const bladeW = HEX_SIZE * 0.13;
        const gripW = HEX_SIZE * 0.11;
        const crossW = HEX_SIZE * 0.5;
        this.ctx.strokeStyle = ATTACK_ICON_STROKE;
        this.ctx.lineWidth = 1.5;
        this.ctx.beginPath();
        // Blade: pointy tip + parallel sides to crossguard
        this.ctx.moveTo(cx, top);
        this.ctx.lineTo(cx - bladeW / 2, shoulderY);
        this.ctx.lineTo(cx - bladeW / 2, crossY);
        this.ctx.moveTo(cx, top);
        this.ctx.lineTo(cx + bladeW / 2, shoulderY);
        this.ctx.lineTo(cx + bladeW / 2, crossY);
        // Crossguard
        this.ctx.moveTo(cx - crossW / 2, crossY);
        this.ctx.lineTo(cx + crossW / 2, crossY);
        // Grip: open at the crossguard, closed at the bottom
        this.ctx.moveTo(cx - gripW / 2, crossY);
        this.ctx.lineTo(cx - gripW / 2, gripBot);
        this.ctx.lineTo(cx + gripW / 2, gripBot);
        this.ctx.lineTo(cx + gripW / 2, crossY);
        this.ctx.stroke();
    }

    drawStarBurst(cx, cy) {
        // 7-pointed star traced out-in-out-in around the perimeter (no crossing lines).
        const outer = HEX_SIZE * 0.45, inner = HEX_SIZE * 0.2, N = 7;
        this.ctx.strokeStyle = ATTACK_ICON_STROKE;
        this.ctx.lineWidth = 1.5;
        this.ctx.beginPath();
        for (let i = 0; i < N * 2; i++) {
            const a = (i * Math.PI / N) - Math.PI / 2;
            const rad = i % 2 === 0 ? outer : inner;
            const x = cx + rad * Math.cos(a), y = cy + rad * Math.sin(a);
            if (i === 0) this.ctx.moveTo(x, y); else this.ctx.lineTo(x, y);
        }
        this.ctx.closePath();
        this.ctx.stroke();
    }

    // ---- pure helpers ----

    static roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + r, r); ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r); ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r); ctx.lineTo(x, y + r);
        ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
    }

    static contrastText(hexColor) {
        const r = parseInt(hexColor.slice(1, 3), 16) / 255;
        const g = parseInt(hexColor.slice(3, 5), 16) / 255;
        const b = parseInt(hexColor.slice(5, 7), 16) / 255;
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) > 0.4 ? '#000' : '#fff';
    }

    // A "special" hex hides its reward (gold, a skill gem, a magic item or a story scroll) behind a
    // single sparkle, so you can't tell what you're getting until you step on it.
    static specialPrizeHex(hex) {
        return SPECIAL_TERRAINS.has(hex.terrain)
            && (hex.goldDeposit > 0 || hex.skillGem || hex.magicItem || hex.poi === POI.SCROLL);
    }
}
