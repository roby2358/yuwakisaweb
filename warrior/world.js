'use strict';
// world.js — GameWorld: hex grid, POIs, fog of war


// Wise Man's Huts per map: one per dealt hut skill (SkillLibrary.deal gives
// each a distinct learnable optional skill).

// Shattered <-> normal terrain lookups
const SHATTERED_VERSION = {
    [TERRAIN.PLAINS]: TERRAIN.SHATTERED_PLAINS,
    [TERRAIN.HILLS]: TERRAIN.SHATTERED_HILLS,
    [TERRAIN.FOREST]: TERRAIN.SHATTERED_FOREST,
    [TERRAIN.QUARRY]: TERRAIN.SHATTERED_QUARRY
};

// Map generation
const HEIGHTMAP_SIZE = 129;          // diamond-square grid side (2^n + 1)
const HEIGHTMAP_ROUGHNESS = 0.55;
const WATER_PCT = 0.25;              // elevation percentile below which a hex is water
const PLAINS_PCT = 0.85;
const HILLS_PCT = 0.95;
const FOREST_SHARE = 0.10;           // of interior hexes
const QUARRY_SHARE = 0.02;
const QUARRY_MIN = 2;
const PRIZE_SHARE = 0.01;            // of interior hexes, split across the three prize terrains
const PRIZE_WEIGHTS = { gold: 7, gem: 2, magicItem: 1 };
const PRIZE_GOLD = [10, 20];
const MAP_ATTEMPTS = 20;
const HAVEN_COUNT = [4, 6];
const VILLAGE_COUNT = [8, 12];
const RUIN_COUNT = [12, 20];
const BREACH_COUNT = [6, 8];
const HAVEN_MAGIC_STOCK = [2, 3];
const HAVEN_MUNDANE_STOCK = [2, 3];
const VILLAGE_STOCK = [2, 3];

const HUT_COUNT = 12;

const SPECIAL_TERRAINS = new Set([
    TERRAIN.SPECIAL_PLAINS, TERRAIN.SPECIAL_FOREST, TERRAIN.SPECIAL_HILLS
]);

class GameWorld {
    constructor() {
        this.hexes = null;
        this.pois = [];
        this.nextPoiId = 0;
        this.revealed = new Set();
        this.visible = new Set();
        this.breachesClosed = 0;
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
            && hex.terrain !== TERRAIN.WATER && hex.terrain !== TERRAIN.MOUNTAIN
            && hex.terrain !== TERRAIN.BREACH && hex.terrain !== TERRAIN.MAW;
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

    hasLOS(from, to) {
        const dist = hexDistance(from.q, from.r, to.q, to.r);
        if (dist <= 1) return true;
        for (let i = 1; i < dist; i++) {
            const t = i / dist;
            const midQ = from.q + (to.q - from.q) * t;
            const midR = from.r + (to.r - from.r) * t;
            const s = -midQ - midR;
            let rq = Math.round(midQ), rr = Math.round(midR), rs = Math.round(s);
            const qd = Math.abs(rq - midQ), rd = Math.abs(rr - midR), sd = Math.abs(rs - s);
            if (qd > rd && qd > sd) rq = -rr - rs;
            else if (rd > sd) rr = -rq - rs;
            const hex = this.hexes.get(hexKey(rq, rr));
            if (hex && hex.terrain === TERRAIN.MOUNTAIN) return false;
        }
        return true;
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

    isSettlementHex(hex) {
        const poi = this.poiAt(hex.q, hex.r);
        return poi !== undefined && (poi.type === POI.HAVEN || poi.type === POI.VILLAGE);
    }

    // A distressed hex's base terrain; any other hex's terrain as it is.
    undistressedTerrain(hex) {
        const base = UNDISTRESSED_VERSION[hex.terrain];
        return base !== undefined ? base : hex.terrain;
    }

    // A hex can shatter when its terrain (its base terrain, if it is distressed)
    // has a shattered version and it is not a haven or village hex.
    canShatter(hex) {
        return SHATTERED_VERSION[this.undistressedTerrain(hex)] !== undefined && !this.isSettlementHex(hex);
    }

    // Shatters a hex that canShatter: a distressed hex first reverts to its base,
    // then turns shattered; every hex within SHATTER_RADIUS, settlements skipped,
    // counts one more shattered neighbour and turns distressed if it can. The one
    // place shattering is done (chaos enemies, quest setup).
    shatterHex(hex) {
        hex.terrain = SHATTERED_VERSION[this.undistressedTerrain(hex)];
        for (const coord of hexesInRange(hex.q, hex.r, SHATTER_RADIUS)) {
            const h = this.getHex(coord.q, coord.r);
            if (!h || this.isSettlementHex(h)) continue;
            h.shatteredCount++;
            if (DISTRESSED_VERSION[h.terrain] !== undefined) {
                h.terrain = DISTRESSED_VERSION[h.terrain];
            }
        }
    }

    closeBreach(poi) {
        poi.closed = true;
        this.breachesClosed++;
    }

    havens() {
        return this.pois.filter(p => p.type === POI.HAVEN);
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
                    terrain: null, poi: null, goldDeposit: 0, shatteredCount: 0, skillGem: false, magicItem: false
                });
            }
        }
        return map;
    }

    _assignTerrain() {
        const inner = [];
        for (const [, hex] of this.hexes) {
            if (hex.isEdge) { hex.terrain = TERRAIN.WATER; continue; }
            inner.push(hex);
        }
        inner.sort((a, b) => a.elevation - b.elevation);
        const n = inner.length;
        for (let i = 0; i < n; i++) {
            const pct = i / n;
            if (pct < WATER_PCT) inner[i].terrain = TERRAIN.WATER;
            else if (pct < PLAINS_PCT) inner[i].terrain = TERRAIN.PLAINS;
            else if (pct < HILLS_PCT) inner[i].terrain = TERRAIN.HILLS;
            else inner[i].terrain = TERRAIN.MOUNTAIN;
        }
        const plains = inner.filter(h => h.terrain === TERRAIN.PLAINS);
        Rando.shuffle(plains);
        let idx = 0;
        const forestCount = Math.round(n * FOREST_SHARE);
        for (let i = 0; i < forestCount && idx < plains.length; i++, idx++) plains[idx].terrain = TERRAIN.FOREST;
        const hills = inner.filter(h => h.terrain === TERRAIN.HILLS);
        Rando.shuffle(hills);
        const quarryCount = Math.max(QUARRY_MIN, Math.round(n * QUARRY_SHARE));
        for (let i = 0; i < quarryCount && i < hills.length; i++) hills[i].terrain = TERRAIN.QUARRY;
        this._placeSpecialHexes(inner, n);
    }

    // Prize hexes: lighter-tinted "special" versions of plains / forest / hills.
    // ~1% of the map, split across the three terrains. The prize each one holds
    // is rolled later in _placePrizes, once POIs have claimed their hexes.
    _placeSpecialHexes(inner, n) {
        const kinds = [
            [TERRAIN.PLAINS, TERRAIN.SPECIAL_PLAINS],
            [TERRAIN.FOREST, TERRAIN.SPECIAL_FOREST],
            [TERRAIN.HILLS, TERRAIN.SPECIAL_HILLS],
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
        this.nextPoiId = 0;
        const candidates = this.passableHexes();
        const used = new Set();
        const self = this;

        function place(type, count, preferRight, reachable) {
            let pool = candidates.filter(h => !used.has(hexKey(h.q, h.r)));
            if (reachable) pool = pool.filter(h => reachable.has(hexKey(h.q, h.r)));
            if (preferRight) pool.sort((a, b) => b.col - a.col);
            else Rando.shuffle(pool);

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
                const poi = self.addPoi(hex, type, {});
                if (type === POI.HAVEN) poi.shopItems = self._generateShopItems();
                // Villages have only a weaponsmith, so stock non-magical gear alone.
                if (type === POI.VILLAGE) poi.shopItems = self._generateWeaponShopItems();
                if (type === POI.RUIN) { poi.ruinState = 'new'; hex.terrain = TERRAIN.RUINS; }
                if (type === POI.BREACH) { poi.closed = false; poi.guardianId = null; hex.terrain = TERRAIN.BREACH; }
                if (type === POI.MAW) { poi.closed = false; poi.guardianId = null; hex.terrain = TERRAIN.MAW; }
                // HUT skills are assigned later by SkillLibrary.deal (a distinct
                // learnable optional skill each), so the world doesn't pick one here.
                placed++;
            }
            return placed;
        }

        place(POI.HAVEN, Rando.int(...HAVEN_COUNT), false);
        place(POI.VILLAGE, Rando.int(...VILLAGE_COUNT), false);
        place(POI.RUIN, Rando.int(...RUIN_COUNT), false);
        place(POI.MAW, 1, true);
        // Breaches must be reachable from the Maw — otherwise the player
        // can never close them and they waste an encounter slot.
        place(POI.BREACH, Rando.int(...BREACH_COUNT), false, this.mawDistanceMap());
        place(POI.HUT, HUT_COUNT, false);
    }

    // Every prize hex (special terrain, not claimed by a POI) holds one reward,
    // chosen by weight: gold is the common find, skill gems uncommon, magic items
    // rare. Each placer stamps the marker that reward's pickup in checkHexEntry
    // reads — goldDeposit, skillGem or magicItem.
    _placePrizes() {
        const prizes = [
            { weight: PRIZE_WEIGHTS.gold, item: h => { h.goldDeposit = Rando.int(...PRIZE_GOLD); } },
            { weight: PRIZE_WEIGHTS.gem, item: h => { h.skillGem = true; } },
            { weight: PRIZE_WEIGHTS.magicItem, item: h => { h.magicItem = true; } },
        ];
        const hexes = this.passableHexes().filter(h => !h.poi && SPECIAL_TERRAINS.has(h.terrain));
        for (const hex of hexes) Rando.weighted(prizes)(hex);
    }

    _generateShopItems() {
        const magicalCount = Rando.int(...HAVEN_MAGIC_STOCK);
        const nonMagicalCount = Rando.int(...HAVEN_MUNDANE_STOCK);
        const magicalItems = [];
        for (let i = 0; i < magicalCount; i++) magicalItems.push(MagicItems.roll());
        const nonMagicalPool = [...NON_MAGICAL_ITEMS];
        Rando.shuffle(nonMagicalPool);
        const items = [
            ...magicalItems,
            ...nonMagicalPool.slice(0, nonMagicalCount)
        ];
        Rando.shuffle(items);
        return items;
    }

    // Village weaponsmiths deal only in mundane gear — no magical items.
    _generateWeaponShopItems() {
        const nonMagicalPool = [...NON_MAGICAL_ITEMS];
        Rando.shuffle(nonMagicalPool);
        return nonMagicalPool.slice(0, Rando.int(...VILLAGE_STOCK));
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
    // and accepted by pred(hex) — the raw candidate set for any scroll placement.
    _scrollCandidates(originQ, originR, pred) {
        const reachable = this.reachableFrom(originQ, originR);
        return this.passableHexes().filter(h =>
            !h.poi && reachable.has(hexKey(h.q, h.r)) && pred(h));
    }

    // Creates a POI on a hex and lists it. Ids come from nextPoiId and are never
    // reused, so an id held elsewhere (quest slots, anchors, sources) keeps meaning
    // the same POI after others are removed.
    addPoi(hex, type, fields) {
        const poi = { q: hex.q, r: hex.r, type, id: this.nextPoiId++, ...fields };
        hex.poi = type;
        this.pois.push(poi);
        return poi;
    }

    // The POI with this id. Ids are not list positions: removePoi shrinks the list.
    poiById(id) {
        const poi = this.pois.find(p => p.id === id);
        if (!poi) throw new Error('No POI with id ' + id);
        return poi;
    }

    // Removes a POI from the map (a picked-up or unfilled scroll).
    removePoi(poi) {
        this.pois = this.pois.filter(p => p !== poi);
        this.getHex(poi.q, poi.r).poi = null;
    }

    _makeScroll(skillId, hex) {
        return this.addPoi(hex, POI.SCROLL, { skill: skillId });
    }

    // World-gen story scroll: prefers plains — converting the chosen one to
    // SPECIAL_PLAINS so the scroll rides a "special" hex like every other prize —
    // and only falls back to other terrain when no plains qualifies. Null if
    // nowhere fits.
    placeScroll(skillId, originQ, originR, pred) {
        const candidates = this._scrollCandidates(originQ, originR, pred);
        const plains = candidates.filter(h => h.terrain === TERRAIN.PLAINS);
        const pool = plains.length > 0 ? plains : candidates;
        if (pool.length === 0) return null;
        const hex = Rando.choice(pool);
        if (hex.terrain === TERRAIN.PLAINS) hex.terrain = TERRAIN.SPECIAL_PLAINS;
        return this._makeScroll(skillId, hex);
    }

    // In-game drop (e.g. the Maw's RETURN scroll): lands on any passable hex —
    // hills, forest, whatever — and leaves the terrain unchanged. Null if nowhere fits.
    dropScroll(skillId, originQ, originR, pred) {
        const candidates = this._scrollCandidates(originQ, originR, pred);
        if (candidates.length === 0) return null;
        return this._makeScroll(skillId, Rando.choice(candidates));
    }

    _validate() {
        const havens = this.pois.filter(p => p.type === POI.HAVEN);
        const maw = this.pois.find(p => p.type === POI.MAW);
        if (havens.length === 0 || !maw) return false;
        const dists = this.mawDistanceMap();
        if (!dists) return false;
        // All havens must have a path to the Maw
        const havenDists = [];
        for (const h of havens) {
            const d = dists.get(hexKey(h.q, h.r));
            if (d === undefined) return false;
            havenDists.push(d);
        }
        // At least half the havens must be more than halfway from the Maw
        // (relative to the farthest haven)
        const maxHavenDist = Math.max(...havenDists);
        const farCount = havenDists.filter(d => d > maxHavenDist / 2).length;
        return farCount >= Math.ceil(havens.length / 2);
    }

    toJSON() {
        return {
            hexes: [...this.hexes.entries()],
            pois: this.pois,
            nextPoiId: this.nextPoiId,
            revealed: [...this.revealed],
            breachesClosed: this.breachesClosed
        };
    }

    static fromJSON(data) {
        const w = new GameWorld();
        w.hexes = new Map(data.hexes);
        w.pois = data.pois;
        w.nextPoiId = data.nextPoiId;
        w.revealed = new Set(data.revealed);
        w.visible = new Set();
        w.breachesClosed = data.breachesClosed;
        return w;
    }
}
