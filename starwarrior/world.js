'use strict';
// world.js — GameWorld: hex grid, POIs, fog of war


// Hermitages per map: one per dealt hermitage skill (SkillLibrary.deal gives
// each a distinct learnable optional skill).
const HERMITAGE_COUNT = 12;

// The four sides the Maw can sit against, each as a depth: how far a hex lies
// toward that side.
const MAW_SIDES = [h => h.col, h => -h.col, h => h.row, h => -h.row];

const SPECIAL_TERRAINS = new Set([
    TERRAIN.SPECIAL_SPACE, TERRAIN.SPECIAL_STAR, TERRAIN.SPECIAL_NEBULA
]);

class GameWorld {
    constructor() {
        this.hexes = null;
        this.pois = [];
        this.nextPoiId = 0;
        this.revealed = new Set();
        this.visible = new Set();
        this.riftsClosed = 0;
    }

    generate() {
        let attempts = 0;
        do {
            this.hexes = this._generateRectGrid();
            this._assignTerrain();
            this._placePOIs();
            attempts++;
        } while (attempts < MAP_ATTEMPTS && !this._validate());
        this._placePrizes();
    }

    getHex(q, r) {
        return this.hexes.get(hexKey(q, r));
    }

    isPassable(hex) {
        return hex && !hex.isEdge
            && hex.terrain !== TERRAIN.RIFT && hex.terrain !== TERRAIN.MAW;
    }

    passableHexes() {
        const result = [];
        for (const [, hex] of this.hexes) if (this.isPassable(hex)) result.push(hex);
        return result;
    }

    updateVision(q, r, radius, hasMawCompass) {
        this.visible = new Set();
        const inRange = hexesInRange(q, r, radius);
        for (const h of inRange) {
            const key = hexKey(h.q, h.r);
            if (this.hexes.has(key)) { this.visible.add(key); this.revealed.add(key); }
        }
        if (hasMawCompass) {
            for (const poi of this.pois) {
                if (poi.type === POI.MAW) {
                    const key = hexKey(poi.q, poi.r);
                    this.revealed.add(key);
                }
            }
        }
    }

    // Nothing in this sector blocks a line of fire. Every shot, long-range skill
    // and enemy shot still asks here, so a terrain that blocks fire has one home.
    hasLOS(from, to) {
        return this.hexes.has(hexKey(from.q, from.r)) && this.hexes.has(hexKey(to.q, to.r));
    }

    hasPath(from, to) {
        const costs = bfsHexes(from, this.hexes, hex => {
            const c = MOVEMENT_COST[hex.terrain];
            return c === undefined ? Infinity : c;
        }, Infinity);
        return costs.has(hexKey(to.q, to.r));
    }

    poiAt(q, r) {
        return this.pois.find(p => p.q === q && p.r === r);
    }

    // The POI with this id (ids come from addPoi); undefined once it is removed.
    poiById(id) {
        return this.pois.find(p => p.id === id);
    }

    closeRift(poi) {
        poi.closed = true;
        this.riftsClosed++;
    }

    starbases() {
        return this.pois.filter(p => p.type === POI.STARBASE);
    }

    // A starbase or outpost hex never shatters and never counts a shatter nearby.
    _isBaseHex(hex) {
        const poi = this.poiAt(hex.q, hex.r);
        return poi !== undefined && (poi.type === POI.STARBASE || poi.type === POI.OUTPOST);
    }

    // The hex's terrain with any distress taken off.
    _undistressedTerrain(hex) {
        const undistressed = UNDISTRESSED_VERSION[hex.terrain];
        return undistressed === undefined ? hex.terrain : undistressed;
    }

    canShatter(hex) {
        return SHATTERED_VERSION[this._undistressedTerrain(hex)] !== undefined && !this._isBaseHex(hex);
    }

    // The one shatter routine (chaos enemies, Clean mission setup): the hex turns
    // to its shattered terrain, and every hex within SHATTER_RADIUS counts one
    // more shatter and turns distressed if its terrain can. Returns false, and
    // changes nothing, on a hex that cannot shatter.
    shatterHex(hex) {
        if (!this.canShatter(hex)) return false;
        hex.terrain = SHATTERED_VERSION[this._undistressedTerrain(hex)];
        for (const coord of hexesInRange(hex.q, hex.r, SHATTER_RADIUS)) {
            const h = this.getHex(coord.q, coord.r);
            if (!h || this._isBaseHex(h)) continue;
            h.shatteredCount++;
            if (DISTRESSED_VERSION[h.terrain] !== undefined) h.terrain = DISTRESSED_VERSION[h.terrain];
        }
        return true;
    }

    _diamondSquare(size, roughness) {
        const grid = new Float64Array(size * size);
        const get = (x, y) => grid[y * size + x];
        const set = (x, y, v) => { grid[y * size + x] = v; };
        set(0, 0, Rando.float(0, 1)); set(size - 1, 0, Rando.float(0, 1));
        set(0, size - 1, Rando.float(0, 1)); set(size - 1, size - 1, Rando.float(0, 1));
        let step = size - 1, scale = roughness;
        while (step > 1) {
            const half = step / 2;
            for (let y = half; y < size - 1; y += step)
                for (let x = half; x < size - 1; x += step)
                    set(x, y, (get(x - half, y - half) + get(x + half, y - half) +
                        get(x - half, y + half) + get(x + half, y + half)) / 4 +
                        Rando.float(-0.5, 0.5) * scale);
            for (let y = 0; y < size; y += half)
                for (let x = (y + half) % step; x < size; x += step) {
                    let sum = 0, cnt = 0;
                    if (x >= half) { sum += get(x - half, y); cnt++; }
                    if (x + half < size) { sum += get(x + half, y); cnt++; }
                    if (y >= half) { sum += get(x, y - half); cnt++; }
                    if (y + half < size) { sum += get(x, y + half); cnt++; }
                    set(x, y, sum / cnt + Rando.float(-0.5, 0.5) * scale);
                }
            step = half; scale *= roughness;
        }
        let min = Infinity, max = -Infinity;
        for (let i = 0; i < grid.length; i++) { min = Math.min(min, grid[i]); max = Math.max(max, grid[i]); }
        for (let i = 0; i < grid.length; i++) grid[i] = (grid[i] - min) / (max - min) * 100;
        return grid;
    }

    _generateRectGrid() {
        const map = new Map();
        const hm = this._diamondSquare(HEIGHTMAP_SIZE, HEIGHTMAP_ROUGHNESS);
        for (let row = 0; row < MAP_ROWS; row++) {
            const qOffset = -Math.floor(row / 2);
            for (let col = 0; col < MAP_COLS; col++) {
                const q = col + qOffset, r = row;
                const gx = Math.round(col / (MAP_COLS - 1) * (HEIGHTMAP_SIZE - 1));
                const gy = Math.round(row / (MAP_ROWS - 1) * (HEIGHTMAP_SIZE - 1));
                const elevation = hm[gy * HEIGHTMAP_SIZE + gx];
                const isEdge = row === 0 || row === MAP_ROWS - 1 || col === 0 || col === MAP_COLS - 1;
                map.set(hexKey(q, r), {
                    q, r, col, row, elevation, isEdge,
                    terrain: null, poi: null, cargoCache: 0, shatteredCount: 0, datacore: false, xenotechItem: false
                });
            }
        }
        return map;
    }

    _assignTerrain() {
        const inner = [];
        for (const [, hex] of this.hexes) {
            if (hex.isEdge) { hex.terrain = TERRAIN.EDGE; continue; }
            inner.push(hex);
        }
        inner.sort((a, b) => a.elevation - b.elevation);
        const n = inner.length;
        for (let i = 0; i < n; i++) {
            const pct = i / n;
            inner[i].terrain = pct < SPACE_PCT ? TERRAIN.SPACE : TERRAIN.NEBULA;
        }
        const space = inner.filter(h => h.terrain === TERRAIN.SPACE);
        Rando.shuffle(space);
        let idx = 0;
        const starCount = Math.round(n * STAR_SHARE);
        for (let i = 0; i < starCount && idx < space.length; i++, idx++) space[idx].terrain = TERRAIN.STAR;
        const nebula = inner.filter(h => h.terrain === TERRAIN.NEBULA);
        Rando.shuffle(nebula);
        const debrisCount = Math.max(DEBRIS_MIN, Math.round(n * DEBRIS_SHARE));
        for (let i = 0; i < debrisCount && i < nebula.length; i++) nebula[i].terrain = TERRAIN.DEBRIS;
        this._placeSpecialHexes(inner, n);
    }

    // Prize hexes: lighter-tinted "special" versions of space / stars / nebula.
    // ~1% of the map, split across the three terrains. The prize each one holds
    // is rolled later in _placePrizes, once POIs have claimed their hexes.
    _placeSpecialHexes(inner, n) {
        const kinds = [
            [TERRAIN.SPACE, TERRAIN.SPECIAL_SPACE],
            [TERRAIN.STAR, TERRAIN.SPECIAL_STAR],
            [TERRAIN.NEBULA, TERRAIN.SPECIAL_NEBULA],
        ];
        const perKind = Math.max(1, Math.round(n * PRIZE_SHARE / kinds.length));
        for (const [base, special] of kinds) {
            const pool = inner.filter(h => h.terrain === base);
            Rando.shuffle(pool);
            for (let i = 0; i < perKind && i < pool.length; i++) pool[i].terrain = special;
        }
    }

    _placePOIs() {
        this.pois = [];
        const candidates = this.passableHexes();
        const used = new Set();
        const self = this;

        // `depth`, when given, ranks hexes: the pool is tried deepest first, ties in
        // random order. Without it the pool is tried in random order.
        function place(type, count, depth, reachable) {
            let pool = candidates.filter(h => !used.has(hexKey(h.q, h.r)));
            if (reachable) pool = pool.filter(h => reachable.has(hexKey(h.q, h.r)));
            Rando.shuffle(pool);
            if (depth) pool.sort((a, b) => depth(b) - depth(a));

            let placed = 0;
            for (const hex of pool) {
                if (placed >= count) break;
                const key = hexKey(hex.q, hex.r);
                let tooClose = false;
                for (const poi of self.pois) {
                    if (hexDistance(hex.q, hex.r, poi.q, poi.r) < POI_MIN_DIST) { tooClose = true; break; }
                }
                if (tooClose) continue;
                used.add(key);
                const poi = self.addPoi(hex, type);
                if (type === POI.STARBASE) poi.shopItems = self._generateShopItems();
                // Outposts have only a outfitter, so stock standard gear alone.
                if (type === POI.OUTPOST) poi.shopItems = self._generateWeaponShopItems();
                if (type === POI.DERELICT) { poi.derelictState = 'new'; hex.terrain = TERRAIN.DERELICTS; }
                if (type === POI.RIFT) { poi.closed = false; poi.guardianId = null; hex.terrain = TERRAIN.RIFT; }
                if (type === POI.MAW) { poi.closed = false; poi.guardianId = null; hex.terrain = TERRAIN.MAW; }
                // HERMITAGE skills are assigned later by SkillLibrary.deal (a distinct
                // learnable optional skill each), so the world doesn't pick one here.
                placed++;
            }
            return placed;
        }

        place(POI.STARBASE, Rando.int(...STARBASE_COUNT));
        place(POI.OUTPOST, Rando.int(...OUTPOST_COUNT));
        place(POI.DERELICT, Rando.int(...DERELICT_COUNT));
        // The Maw sits hard against one side of the map, drawn at random, anywhere
        // along it; the player starts at the settlement farthest from it.
        place(POI.MAW, 1, Rando.choice(MAW_SIDES));
        // Rifts must be reachable from the Maw — otherwise the player
        // can never close them and they waste an encounter slot.
        place(POI.RIFT, Rando.int(...RIFT_COUNT), null, this.mawDistanceMap());
        place(POI.HERMITAGE, HERMITAGE_COUNT);
    }

    // Every prize hex (special terrain, not claimed by a POI) holds one reward,
    // chosen by weight: credits is the common find, datacores uncommon, xenotech items
    // rare. Each placer stamps the marker that reward's pickup in checkHexEntry
    // reads — cargoCache, datacore or xenotechItem.
    _placePrizes() {
        const prizes = [
            { weight: PRIZE_WEIGHTS.credits, item: h => { h.cargoCache = Rando.int(...PRIZE_CREDITS); } },
            { weight: PRIZE_WEIGHTS.datacore, item: h => { h.datacore = true; } },
            { weight: PRIZE_WEIGHTS.xenotechItem, item: h => { h.xenotechItem = true; } },
        ];
        const hexes = this.passableHexes().filter(h => !h.poi && SPECIAL_TERRAINS.has(h.terrain));
        for (const hex of hexes) Rando.weighted(prizes)(hex);
    }

    _generateShopItems() {
        const xenotechCount = Rando.int(...STARBASE_XENOTECH_STOCK);
        const standardCount = Rando.int(...STARBASE_STANDARD_STOCK);
        const xenotechItems = [];
        for (let i = 0; i < xenotechCount; i++) xenotechItems.push(rollXenotechItem());
        const standardPool = [...STANDARD_ITEMS];
        Rando.shuffle(standardPool);
        const items = [
            ...xenotechItems,
            ...standardPool.slice(0, standardCount)
        ];
        Rando.shuffle(items);
        return items;
    }

    // Outpost weaponsmiths deal only in standard gear — no xenotech items.
    _generateWeaponShopItems() {
        const standardPool = [...STANDARD_ITEMS];
        Rando.shuffle(standardPool);
        return standardPool.slice(0, Rando.int(...OUTPOST_STOCK));
    }


    // Movement-cost reachability from an arbitrary passable origin.
    reachableFrom(q, r) {
        const start = this.getHex(q, r);
        if (!start) return new Map();
        return bfsHexes(start, this.hexes, hex => {
            const c = MOVEMENT_COST[hex.terrain];
            return c === undefined ? Infinity : c;
        }, Infinity);
    }

    mawDistanceMap() {
        const maw = this.pois.find(p => p.type === POI.MAW);
        if (!maw) return null;
        return this.reachableFrom(maw.q, maw.r);
    }

    // Hexes that are passable, unoccupied, reachable from (originQ, originR),
    // and accepted by pred(hex) — the raw candidate set for any beacon placement.
    _beaconCandidates(originQ, originR, pred) {
        const reachable = this.reachableFrom(originQ, originR);
        return this.passableHexes().filter(h =>
            !h.poi && reachable.has(hexKey(h.q, h.r)) && pred(h));
    }

    // Removes a POI from the map (a picked-up or unfilled beacon).
    removePoi(poi) {
        this.pois = this.pois.filter(p => p !== poi);
        this.getHex(poi.q, poi.r).poi = null;
    }

    // The one place a POI is created: puts it on the hex and in the list under
    // an id no other POI of this game has had (the counter only goes up, so a
    // removed POI's id is never reused).
    addPoi(hex, type) {
        const poi = { q: hex.q, r: hex.r, type, id: this.nextPoiId++ };
        hex.poi = type;
        this.pois.push(poi);
        return poi;
    }

    _makeBeacon(skillId, hex) {
        const poi = this.addPoi(hex, POI.BEACON);
        poi.skill = skillId;
        return poi;
    }

    // World-gen story beacon: prefers space — converting the chosen one to
    // SPECIAL_SPACE so the beacon rides a "special" hex like every other prize —
    // and only falls back to other terrain when no space qualifies. Null if
    // nowhere fits.
    placeBeacon(skillId, originQ, originR, pred) {
        const candidates = this._beaconCandidates(originQ, originR, pred);
        const space = candidates.filter(h => h.terrain === TERRAIN.SPACE);
        const pool = space.length > 0 ? space : candidates;
        if (pool.length === 0) return null;
        const hex = Rando.choice(pool);
        if (hex.terrain === TERRAIN.SPACE) hex.terrain = TERRAIN.SPECIAL_SPACE;
        return this._makeBeacon(skillId, hex);
    }

    // In-game drop (e.g. the Maw's RETURN beacon): lands on any passable hex —
    // nebula, stars, whatever — and leaves the terrain unchanged. Null if nowhere fits.
    dropBeacon(skillId, originQ, originR, pred) {
        const candidates = this._beaconCandidates(originQ, originR, pred);
        if (candidates.length === 0) return null;
        return this._makeBeacon(skillId, Rando.choice(candidates));
    }

    _validate() {
        const starbases = this.pois.filter(p => p.type === POI.STARBASE);
        const maw = this.pois.find(p => p.type === POI.MAW);
        if (starbases.length === 0 || !maw) return false;
        const dists = this.mawDistanceMap();
        if (!dists) return false;
        // All starbases must have a path to the Maw
        const starbaseDists = [];
        for (const h of starbases) {
            const d = dists.get(hexKey(h.q, h.r));
            if (d === undefined) return false;
            starbaseDists.push(d);
        }
        // At least half the starbases must be more than halfway from the Maw
        // (relative to the farthest starbase)
        const maxStarbaseDist = Math.max(...starbaseDists);
        const farCount = starbaseDists.filter(d => d > maxStarbaseDist / 2).length;
        return farCount >= Math.ceil(starbases.length / 2);
    }

    toJSON() {
        return {
            hexes: [...this.hexes.entries()],
            pois: this.pois,
            nextPoiId: this.nextPoiId,
            revealed: [...this.revealed],
            riftsClosed: this.riftsClosed
        };
    }

    static fromJSON(data) {
        const w = new GameWorld();
        w.hexes = new Map(data.hexes);
        w.pois = data.pois;
        w.nextPoiId = data.nextPoiId;
        w.revealed = new Set(data.revealed);
        w.visible = new Set();
        w.riftsClosed = data.riftsClosed;
        return w;
    }
}
