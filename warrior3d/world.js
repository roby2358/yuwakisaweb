'use strict';
// world.js — GameWorld: hex grid, POIs, fog of war

// Shattered <-> normal terrain lookups
const SHATTERED_VERSION = {
    [TERRAIN.PLAINS]: TERRAIN.SHATTERED_PLAINS,
    [TERRAIN.HILLS]: TERRAIN.SHATTERED_HILLS,
    [TERRAIN.FOREST]: TERRAIN.SHATTERED_FOREST,
    [TERRAIN.QUARRY]: TERRAIN.SHATTERED_QUARRY
};

// Wise Man's Huts per map: one per dealt hut skill (SkillLibrary.deal gives
// each a distinct learnable optional skill).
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
