'use strict';
// world_builder.js — WorldBuilder: generates a GameWorld (the heightmap, terrain,
// POIs, shop stock and prizes). Loaded after world.js; the map's numbers are at
// the top of this file.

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

class WorldBuilder {
    constructor(world) {
        this.world = world;
    }

    // A new, generated world.
    static build() {
        return new WorldBuilder(new GameWorld()).generate();
    }

    // Fills the world: terrain and POIs, redone until the map validates, then the
    // prizes. Returns the world.
    generate() {
        let attempts = 0;
        do {
            this.world.hexes = this._generateRectGrid();
            this._assignTerrain();
            this._placePOIs();
            attempts++;
        } while (attempts < MAP_ATTEMPTS && !this._validate());
        this._placePrizes();
        return this.world;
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
        for (const [, hex] of this.world.hexes) {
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
        this.world.pois = [];
        this.world.nextPoiId = 0;
        const candidates = this.world.passableHexes();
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
                for (const poi of self.world.pois) {
                    if (hexDistance(hex.q, hex.r, poi.q, poi.r) < POI_MIN_DIST) { tooClose = true; break; }
                }
                if (tooClose) continue;
                used.add(key);
                const poi = self.world.addPoi(hex, type, {});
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
        place(POI.BREACH, Rando.int(...BREACH_COUNT), false, this.world.mawDistanceMap());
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
        const hexes = this.world.passableHexes().filter(h => !h.poi && SPECIAL_TERRAINS.has(h.terrain));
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

    _validate() {
        const havens = this.world.pois.filter(p => p.type === POI.HAVEN);
        const maw = this.world.pois.find(p => p.type === POI.MAW);
        if (havens.length === 0 || !maw) return false;
        const dists = this.world.mawDistanceMap();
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
}
