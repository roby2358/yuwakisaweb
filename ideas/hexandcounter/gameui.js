// gameui.js — GameUI
//
// The only browser-coupled module: canvas rendering, the DOM HUD, camera/pan, and all
// input wiring. It owns the *view and interaction* state (pan offset, hovered hex,
// current selection, modal targeting, overlays) — none of which is game state — and it
// drives GameEngine by dispatching actions and re-rendering from GameState afterward.
//
// The input dispatch mirrors UI_CONTROLS.md; layer citations (L1.2, L2.1, …) are kept.
// In a client/server world this is the client: swap engine calls for messages to a
// server and re-render from the state it ships back, and the seam is already here.
const GameUI = (function () {
    const {
        HEX_SIZE, COUNTER_SIZE, TERRAIN_COLORS, TERRAIN_NAMES,
        PLAYER_COLOR, TARGET_COLOR, BG_COLOR, INK_COLOR, HEX_LINE_COLOR,
        REACH_COLOR, ATTACK_COLOR, UI_FONT
    } = GameDisplayArtifacts;

    // A left press that stays within this many pixels is a click (select/move);
    // moving past it turns the gesture into a camera pan.
    const DRAG_THRESHOLD = 4;

    class GameUI {
        constructor(engine, canvas) {
            this.engine = engine;
            this.state = engine.state;
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d');
            this.sound = new GameSound();   // client-only audio cues

            // ---- View state (render-only; never part of GameState) ----
            this.viewWidth = 0;          // CSS px; the canvas itself is sized in device px
            this.viewHeight = 0;
            this.coastline = null;       // Path2D around the land hexes, rebuilt each newGame()
            this.panX = 0;
            this.panY = 0;
            this.panning = false;
            this.dragCandidate = false;  // left button down; may become a pan
            this.panStartX = 0;
            this.panStartY = 0;
            this.panOrigX = 0;
            this.panOrigY = 0;

            // ---- Input-layer state (see UI_CONTROLS.md) ----
            // A small stack of modal flags decides what any click/key means:
            //   overlay (top) → targeting → selection (bottom).
            this.selection = null;   // L1.2 { reachable: Map<key,cost>, attackable: Set<key> }
            this.targeting = null;   // L4 modal targeting { what, validHexes: Set<key> } or null
            this.overlay = null;     // L5 input-capturing layer: 'intro' | 'victory' | null
            this.hoveredHex = null;  // L1.3 hex under the cursor, for the HUD readout and outline

            // Baseline for the "Progress to end" meter, set each newGame().
            this.startDist = 0;
        }

        // ---- Lifecycle ----
        start() {
            this.attach();
            this.resize();   // measure the window first, so newGame() can center on P
            this.newGame();
        }

        newGame() {
            this.engine.newGame();
            // Baseline for the "Progress to end" meter: how far P starts from the
            // target. Progress = how much of that gap has been closed.
            this.startDist = this.distanceToTarget();
            this.selection = null;
            this.targeting = null;
            this.hoveredHex = null;
            this.coastline = regionBorder(this.landKeys());
            this.centerOn(this.state.player);
            this.showOverlay('intro');
            this.render();
        }

        landKeys() {
            const keys = new Set();
            for (const [key, hex] of this.state.hexes) {
                if (hex.terrain !== GameArtifacts.TERRAIN.WATER) keys.add(key);
            }
            return keys;
        }

        // Back the canvas with device pixels so the board stays sharp on high-DPI screens.
        // All drawing and input stay in CSS px; render() applies the scale.
        resize() {
            this.viewWidth = window.innerWidth;
            this.viewHeight = window.innerHeight;
            this.canvas.width = Math.round(this.viewWidth * window.devicePixelRatio);
            this.canvas.height = Math.round(this.viewHeight * window.devicePixelRatio);
            this.canvas.style.width = this.viewWidth + 'px';
            this.canvas.style.height = this.viewHeight + 'px';
            if (this.state.player) this.render();   // nothing to draw before the first game
        }

        // ---- Coordinate helpers ----
        hexToScreen(q, r) {
            const p = new Hex(q, r).toPixel();
            return { x: p.x + this.panX, y: p.y + this.panY };
        }

        screenToHex(sx, sy) {
            return Hex.fromPixel(sx - this.panX, sy - this.panY);
        }

        centerOn(hex) {
            const p = new Hex(hex.q, hex.r).toPixel();
            this.panX = this.viewWidth / 2 - p.x;
            this.panY = this.viewHeight / 2 - p.y;
        }

        // ---- L1.2 Selection: ask the engine for the legal sets; dispatch is a lookup ----
        selectPlayer() {
            this.selection = {
                reachable: this.engine.computeReachable(),
                attackable: this.engine.computeAttackable()
            };
        }

        deselect() {
            this.selection = null;
        }

        // Move via the engine, then interpret the outcome and re-render.
        commitMove(q, r) {
            const res = this.engine.movePlayer(q, r);
            if (!res.ok) { this.render(); return; }
            // Each terminal outcome owns its cue; only a plain move gets the step boop,
            // so ending the day mid-move stays "bleep bloop" and not a three-note stumble.
            if (res.won) { this.sound.fanfare(); this.deselect(); this.showOverlay('victory'); this.render(); return; }
            if (res.endedTurn) { this.sound.endTurn(); this.deselect(); this.render(); return; }
            this.sound.step();
            // L1.4 turn continues: recompute the highlight sets from the new position.
            this.selectPlayer();
            this.render();
        }

        // ---- L2.1 One context-sensitive primary action (End Turn button + Space/Enter) ----
        primaryAction() {
            if (this.overlay || this.state.phase !== 'player') return;
            const loc = this.engine.locationAt(this.state.player);
            if (loc) {
                // openLocation(loc) — wire up when interactive locations exist
            } else {
                if (!this.engine.endTurn().ok) return;   // game over: nothing to end
                this.sound.endTurn();
                this.deselect();
                this.render();
            }
        }

        // ---- L4 Modal targeting (scaffold) ----
        cancelTargeting() {
            this.targeting = null;
        }

        // ---- L5 Overlays: input-capturing layers checked before gameplay ----
        showOverlay(name) {
            this.overlay = name;
            this.syncOverlayDom();
        }

        dismissOverlay() {
            // Clearing the intro is the start of play — and the first user gesture, so
            // it's also where the AudioContext gets to open.
            if (this.overlay === 'intro') this.sound.fanfare();
            this.overlay = null;
            this.syncOverlayDom();
            this.render();
        }

        syncOverlayDom() {
            for (const card of document.querySelectorAll('[data-overlay]')) {
                card.classList.toggle('hidden', card.dataset.overlay !== this.overlay);
            }
            document.getElementById('scrim').classList.toggle('hidden', !this.overlay);
        }

        // ---- Rendering ----
        // Bottom to top: terrain, highlights, target, hover, counters.
        render() {
            const ctx = this.ctx;
            const scale = window.devicePixelRatio;
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.fillStyle = BG_COLOR;
            ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

            this.drawTerrain();
            if (this.selection) this.drawSelection();
            if (!this.state.gameWon) this.drawTarget();
            if (this.hoveredHex && !this.overlay) this.drawHover();
            this.drawPieces();

            this.updateHUD();
            this.updateCursor();
        }

        drawTerrain() {
            const ctx = this.ctx;
            const margin = HEX_SIZE * 2;
            ctx.strokeStyle = HEX_LINE_COLOR;
            ctx.lineWidth = 1;
            for (const hex of this.state.hexes.values()) {
                const { x, y } = this.hexToScreen(hex.q, hex.r);
                if (x < -margin || x > this.viewWidth + margin ||
                    y < -margin || y > this.viewHeight + margin) continue;
                drawHexPath(ctx, x, y, HEX_SIZE);
                ctx.fillStyle = TERRAIN_COLORS[hex.terrain];
                ctx.fill();
                ctx.stroke();
            }
            this.strokeMapPath(this.coastline, INK_COLOR, 1.5);
        }

        // Stroke a Path2D built in map pixels, such as a regionBorder().
        strokeMapPath(path, color, width) {
            const ctx = this.ctx;
            ctx.save();
            ctx.translate(this.panX, this.panY);
            ctx.lineCap = 'round';
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.stroke(path);
            ctx.restore();
        }

        // L1.2 highlight sets: movement (yellow) + attack (red, empty until combat).
        drawSelection() {
            const { reachable, attackable } = this.selection;
            this.tintHexes(reachable, REACH_COLOR);
            this.tintHexes(attackable, ATTACK_COLOR);
            // P's own hex joins the outline, so it traces the edge of the whole range.
            const range = new Set(reachable.keys()).add(this.state.player.key());
            this.strokeMapPath(regionBorder(range), INK_COLOR, 2.5);
        }

        tintHexes(keys, color) {
            const ctx = this.ctx;
            ctx.fillStyle = color;
            for (const key of keys.keys()) {
                const { q, r } = Hex.fromKey(key);
                const { x, y } = this.hexToScreen(q, r);
                drawHexPath(ctx, x, y, HEX_SIZE);
                ctx.fill();
            }
        }

        // A solid hex, so the goal still shows around an enemy standing on it.
        drawTarget() {
            const ctx = this.ctx;
            const { target } = this.state;
            const { x, y } = this.hexToScreen(target.q, target.r);
            drawHexPath(ctx, x, y, HEX_SIZE - 1);
            ctx.fillStyle = TARGET_COLOR;
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = `bold 24px ${UI_FONT}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(target.label, x, y + 1);
        }

        drawHover() {
            const ctx = this.ctx;
            const { x, y } = this.hexToScreen(this.hoveredHex.q, this.hoveredHex.r);
            drawHexPath(ctx, x, y, HEX_SIZE - 1);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        drawPieces() {
            const { enemies, player } = this.state;
            // Each enemy draws with its own seeded color and label.
            for (const e of enemies) {
                const { x, y } = this.hexToScreen(e.q, e.r);
                this.drawCounter(x, y, e.color, e.label);
            }
            // Player — drawn with the display constant, so its piece color stays null.
            const { x, y } = this.hexToScreen(player.q, player.r);
            this.drawCounter(x, y, PLAYER_COLOR, player.label);
            if (this.selection) this.drawSelectionRing(x, y);
        }

        // White over a wider ink line, so the ring reads on any terrain.
        drawSelectionRing(x, y) {
            const ctx = this.ctx;
            const size = COUNTER_SIZE + 5;
            this.roundRect(x - size / 2, y - size / 2, size, size, 6);
            ctx.strokeStyle = INK_COLOR;
            ctx.lineWidth = 5;
            ctx.stroke();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2.5;
            ctx.stroke();
        }

        roundRect(x, y, w, h, r) {
            const ctx = this.ctx;
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.arcTo(x + w, y, x + w, y + r, r);
            ctx.lineTo(x + w, y + h - r);
            ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
            ctx.lineTo(x + r, y + h);
            ctx.arcTo(x, y + h, x, y + h - r, r);
            ctx.lineTo(x, y + r);
            ctx.arcTo(x, y, x + r, y, r);
            ctx.closePath();
        }

        contrastText(hexColor) {
            const r = parseInt(hexColor.slice(1, 3), 16) / 255;
            const g = parseInt(hexColor.slice(3, 5), 16) / 255;
            const b = parseInt(hexColor.slice(5, 7), 16) / 255;
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            return lum > 0.4 ? '#000' : '#fff';
        }

        drawCounter(cx, cy, color, label) {
            const ctx = this.ctx;
            const labelColor = this.contrastText(color);
            const s = COUNTER_SIZE;
            const x = cx - s / 2, y = cy - s / 2;
            const r = 4;

            // Depth shadow: 2 gray L-shaped lines on bottom-right
            ctx.strokeStyle = '#888';
            ctx.lineWidth = 1;
            for (let i = 0; i < 2; i++) {
                ctx.beginPath();
                ctx.moveTo(x + r + i, y + s + 1 + i);
                ctx.arcTo(x + s + 1 + i, y + s + 1 + i, x + s + 1 + i, y + s - r + 1 + i, r);
                ctx.lineTo(x + s + 1 + i, y + r + i);
                ctx.stroke();
            }

            // Body
            this.roundRect(x, y, s, s, r);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.strokeStyle = INK_COLOR;
            ctx.lineWidth = 1;
            ctx.stroke();

            // Label — pick white or black text for contrast
            ctx.fillStyle = labelColor;
            ctx.font = `bold ${Math.floor(s * 0.55)}px ${UI_FONT}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, cx, cy + 1);
        }

        // Axial distance from the player to the target — the raw quantity behind the
        // "Progress to end" meter (baselined at newGame, re-read each HUD update).
        distanceToTarget() {
            return new Hex(this.state.player.q, this.state.player.r).distance(this.state.target);
        }

        updateHUD() {
            const s = this.state;
            document.getElementById('turn-info').textContent = 'Turn ' + s.turn;
            document.getElementById('victory-turns').textContent = `${s.turn} turn${s.turn === 1 ? '' : 's'}`;

            // "Progress to end" meter: fraction of the starting player→target gap closed.
            const dist = this.distanceToTarget();
            const pct = this.startDist > 0
                ? Math.max(0, Math.min(1, (this.startDist - dist) / this.startDist))
                : 1;
            document.getElementById('progress-fill').style.width = (pct * 100) + '%';
            document.getElementById('progress-pct').textContent = Math.round(pct * 100) + '%';

            // L1.3 hovered-hex readout — its own bar, so its width never shifts the buttons.
            const hoverEl = document.getElementById('hover-info');
            if (!hoverEl) return;
            const h = this.hoveredHex && s.hexes.get(Hex.key(this.hoveredHex.q, this.hoveredHex.r));
            hoverEl.textContent = h ? `${TERRAIN_NAMES[h.terrain] ?? '?'} (${this.hoveredHex.q},${this.hoveredHex.r})` : '';
            document.getElementById('hud-hover').classList.toggle('hidden', !h);
        }

        // The cursor says what a press would do: drag, act on this hex, or nothing special.
        updateCursor() {
            this.canvas.style.cursor = this.panning ? 'grabbing'
                : this.isActionable(this.hoveredHex) ? 'pointer'
                : 'default';
        }

        isActionable(hex) {
            if (!hex || this.overlay || this.state.gameWon) return false;
            if (this.state.player.isAt(hex.q, hex.r)) return true;
            return !!this.selection && this.selection.reachable.has(Hex.key(hex.q, hex.r));
        }

        // L1.3 one place that changes the hovered hex; redraws only when it really changed.
        setHovered(next) {
            if (next?.q === this.hoveredHex?.q && next?.r === this.hoveredHex?.r) return;
            this.hoveredHex = next;
            this.render();
        }

        // ---- Input handling (dispatch order mirrors UI_CONTROLS.md) ----
        attach() {
            this.canvas.addEventListener('mousedown', e => this.onMouseDown(e));
            this.canvas.addEventListener('mousemove', e => this.onMouseMove(e));
            this.canvas.addEventListener('mouseleave', () => this.setHovered(null));
            // On window, not the canvas: a drag released off-canvas must still end.
            window.addEventListener('mouseup', e => this.onMouseUp(e));
            this.canvas.addEventListener('contextmenu', e => e.preventDefault());
            window.addEventListener('resize', () => this.resize());
            window.addEventListener('keydown', e => this.onKeyDown(e));

            // L2.3 twin activators: HUD button and hotkey route through one shared function.
            document.getElementById('end-turn').addEventListener('click', () => this.primaryAction());
            document.getElementById('new-game').addEventListener('click', () => this.newGame());
            document.getElementById('begin-btn').addEventListener('click', () => this.dismissOverlay());
            document.getElementById('play-again').addEventListener('click', () => this.newGame());
            document.getElementById('view-board').addEventListener('click', () => this.dismissOverlay());
        }

        onMouseDown(e) {
            // Right button: narrow cancel — cancel targeting if active (L2.2). No pan.
            if (e.button === 2) {
                if (this.targeting) { this.cancelTargeting(); this.render(); }
                e.preventDefault();
                return;
            }
            if (e.button !== 0) return;

            // Left button: arm a click-or-pan (L1.3). The click action is deferred to
            // mouseup and only fires if the press stayed put; a drag past the threshold
            // pans instead, so left-click keeps its pure select/act role (L1.2).
            this.dragCandidate = true;
            this.panning = false;
            this.panStartX = e.clientX;
            this.panStartY = e.clientY;
            this.panOrigX = this.panX;
            this.panOrigY = this.panY;
            e.preventDefault();
        }

        // L1.2 the stationary-click action: select, then act — a pure lookup against
        // the cached sets. Reached from mouseup only when the press didn't become a pan.
        handleClick(e) {
            const s = this.state;
            if (this.overlay) { this.dismissOverlay(); return; }  // L5 overlay captures & consumes the click
            if (s.gameWon) return;                                // game over: board is view-only
            if (s.phase !== 'player') return;                     // L1.1 map input is live only on the player's turn

            const hex = this.screenToHex(e.clientX, e.clientY);
            const key = Hex.key(hex.q, hex.r);

            // L4 modal targeting: a valid hex commits the action, anything else cancels.
            if (this.targeting) {
                if (this.targeting.validHexes.has(key)) {
                    // commitTargeting(hex) — wire up when abilities exist
                }
                this.cancelTargeting();
                this.render();
                return;
            }

            if (!this.selection) {
                if (s.player.isAt(hex.q, hex.r)) this.selectPlayer();
            } else if (s.player.isAt(hex.q, hex.r)) {
                this.deselect();
            } else if (this.selection.attackable.has(key)) {
                // attack(hex) — no combat yet
                this.deselect();
            } else if (this.selection.reachable.has(key)) {
                this.commitMove(hex.q, hex.r);
                return;   // commitMove has already re-rendered
            } else {
                this.deselect();
            }
            this.render();
        }

        onMouseMove(e) {
            // L1.3 promote a left drag to a pan once it clears the click threshold.
            if (this.dragCandidate && !this.panning) {
                const dx = e.clientX - this.panStartX;
                const dy = e.clientY - this.panStartY;
                if (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD) this.panning = true;
            }
            if (this.panning) {
                this.panX = this.panOrigX + (e.clientX - this.panStartX);
                this.panY = this.panOrigY + (e.clientY - this.panStartY);
                this.render();
                return;
            }
            // L1.3 track the hovered hex for the HUD readout (decoupled from panning).
            const hex = this.screenToHex(e.clientX, e.clientY);
            const next = this.state.hexes.has(Hex.key(hex.q, hex.r)) ? { q: hex.q, r: hex.r } : null;
            this.setHovered(next);
        }

        onMouseUp(e) {
            if (e.button !== 0) return;
            if (!this.dragCandidate) return;    // press didn't start on the board (e.g. a HUD button)
            const wasPan = this.panning;
            this.dragCandidate = false;
            this.panning = false;
            this.updateCursor();
            if (!wasPan) this.handleClick(e);   // a press that never became a pan is a click
        }

        onKeyDown(e) {
            // L5 an overlay swallows its dismissing key.
            if (this.overlay && (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) {
                e.preventDefault();
                this.dismissOverlay();
                return;
            }
            // L2.2 Esc: peel back one modal layer, deepest first.
            if (e.key === 'Escape') {
                if (this.targeting) this.cancelTargeting();
                else this.deselect();
                this.render();
                return;
            }
            // L2.1 primary action.
            if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                this.primaryAction();
            }
        }
    }

    return GameUI;
})();
