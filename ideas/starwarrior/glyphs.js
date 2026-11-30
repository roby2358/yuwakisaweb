'use strict';
// glyphs.js — procedural vector art, drawn on a CanvasRenderingContext2D and
// otherwise DOM-free (checked by node test/glyphs.js):
//   - counter glyphs: the player's ship, one silhouette per chaos enemy type,
//     a creature per fauna def, and the shifting forms of the shape-shifters;
//   - terrain marks: the starfield, suns, haze, wreckage, fractures and so on drawn
//     over a hex's base colour.
// Nothing here is random at draw time. Fauna shapes derive from the def's tier
// and reach, terrain marks from a hash of the hex's (q, r), so a redraw, or a
// save and load, shows the same picture.

// ---- Glyph shapes ----
// A glyph is a list of parts; a part is { paint, pts } with pts in unit
// coordinates (x right, y down, both within -1..1, the nose pointing up).
// 'fill' and 'cut' close the path; 'cut' fills with the counter's own colour.

const GLYPH_LINE_WIDTH = 1.4;

const GLYPH_PAINT = {
    fill: (ctx, ink, paper) => { ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); },
    cut: (ctx, ink, paper) => { ctx.closePath(); ctx.fillStyle = paper; ctx.fill(); },
    line: (ctx, ink, paper) => { ctx.strokeStyle = ink; ctx.lineWidth = GLYPH_LINE_WIDTH; ctx.stroke(); }
};

function glyphFill(pts) { return { paint: 'fill', pts }; }
function glyphCut(pts) { return { paint: 'cut', pts }; }
function glyphLine(pts) { return { paint: 'line', pts }; }

// Draws a glyph centred on (cx, cy), its unit square scaled to radius pixels.
// ink is the glyph's colour, paper the colour of the counter under it.
function drawGlyph(ctx, glyph, cx, cy, radius, ink, paper) {
    for (const part of glyph) {
        ctx.beginPath();
        part.pts.forEach(([px, py], i) => {
            if (i === 0) ctx.moveTo(cx + px * radius, cy + py * radius);
            else ctx.lineTo(cx + px * radius, cy + py * radius);
        });
        GLYPH_PAINT[part.paint](ctx, ink, paper);
    }
}

// A star of points tips alternating between the outer and inner radius; the
// first tip sits at angle rot (-PI/2 is straight up).
function glyphStar(points, outer, inner, rot) {
    const pts = [];
    for (let i = 0; i < points * 2; i++) {
        const a = rot + i * Math.PI / points;
        const rad = i % 2 === 0 ? outer : inner;
        pts.push([rad * Math.cos(a), rad * Math.sin(a)]);
    }
    return pts;
}

// A regular polygon (a small one stands in for a dot) centred on (cx, cy).
function glyphDisc(sides, radius, cx, cy) {
    const pts = [];
    for (let i = 0; i < sides; i++) {
        const a = i * 2 * Math.PI / sides;
        pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
    }
    return pts;
}

function glyphMirror(pts) { return pts.map(([px, py]) => [-px, py]); }

// ---- The player's ship: a swept-wing fighter ----
const PLAYER_GLYPH = [
    glyphFill([[0, -1], [0.28, -0.2], [0.95, 0.55], [0.95, 0.8], [0.3, 0.6], [0.18, 0.95],
        [-0.18, 0.95], [-0.3, 0.6], [-0.95, 0.8], [-0.95, 0.55], [-0.28, -0.2]]),
    glyphCut([[0, -0.45], [0.13, 0], [-0.13, 0]])
];

// ---- Chaos spawn: one fixed silhouette per type ----
const CRAWLER_LEGS = [[[0.55, -0.4], [0.95, -0.75]], [[0.75, 0], [1, 0]], [[0.55, 0.4], [0.95, 0.75]]];
const WRAITH_HOOD = [[-0.7, -0.2], [-0.61, -0.55], [-0.35, -0.81], [0, -0.9], [0.35, -0.81], [0.61, -0.55], [0.7, -0.2]];
const WRAITH_HEM = [[0.7, 0.95], [0.47, 0.6], [0.23, 0.95], [0, 0.6], [-0.23, 0.95], [-0.47, 0.6], [-0.7, 0.95]];

const CHAOS_GLYPHS = {
    // Void Stalker: an open pincer, a "V" closing on its prey
    [ENEMY_TYPE.VOID_STALKER]: [
        glyphFill([[-0.95, -0.95], [-0.3, -0.25], [0, 0.15], [0.3, -0.25], [0.95, -0.95], [0.6, 0.25], [0, 1], [-0.6, 0.25]])
    ],
    // Rift Crawler: an armoured carapace on six legs
    [ENEMY_TYPE.RIFT_CRAWLER]: [
        glyphFill([[-0.45, -0.6], [0.45, -0.6], [0.75, 0], [0.45, 0.6], [-0.45, 0.6], [-0.75, 0]]),
        glyphCut([[-0.35, -0.12], [0.35, -0.12], [0.35, 0.12], [-0.35, 0.12]]),
        ...CRAWLER_LEGS.map(glyphLine),
        ...CRAWLER_LEGS.map(leg => glyphLine(glyphMirror(leg)))
    ],
    // Flux Lancer: a thin needle with a crossbar
    [ENEMY_TYPE.FLUX_LANCER]: [
        glyphFill([[0, -1], [0.16, 0.35], [0, 0.6], [-0.16, 0.35]]),
        glyphFill([[-0.75, 0.3], [0, 0.05], [0.75, 0.3], [0.75, 0.5], [0, 0.3], [-0.75, 0.5]]),
        glyphLine([[0, 0.6], [0, 1]])
    ],
    // Phase Wraith: a hood with a ragged hem and two hollow eyes
    [ENEMY_TYPE.PHASE_WRAITH]: [
        glyphFill([...WRAITH_HOOD, ...WRAITH_HEM]),
        glyphCut(glyphDisc(6, 0.14, -0.27, -0.25)),
        glyphCut(glyphDisc(6, 0.14, 0.27, -0.25))
    ],
    // Drudge: a small, plain lozenge
    [ENEMY_TYPE.DRUDGE]: [
        glyphFill([[0, -0.55], [0.5, 0], [0, 0.55], [-0.5, 0]]),
        glyphCut(glyphDisc(6, 0.13, 0, 0))
    ],
    // Brute: a horned slab with a visor slit
    [ENEMY_TYPE.BRUTE]: [
        glyphFill([[-0.95, -0.55], [-0.6, -0.95], [-0.35, -0.5], [0.35, -0.5], [0.6, -0.95], [0.95, -0.55], [0.75, 0.85], [-0.75, 0.85]]),
        glyphCut([[-0.45, -0.15], [0.45, -0.15], [0.3, 0.1], [-0.3, 0.1]])
    ]
};

// ---- Shape-shifters: a handful of forms each; index.js picks one at random
// each time the shifter acts ----
// Rift Guardian: a heavy star around a watching eye; the points change.
function riftGuardianForm(points) {
    return [
        glyphFill(glyphStar(points, 1, 0.52, -Math.PI / 2)),
        glyphCut(glyphDisc(10, 0.3, 0, 0)),
        glyphFill(glyphDisc(8, 0.13, 0, 0))
    ];
}
// The Unraveler: a thin-spiked burst torn open at the centre.
function unravelerForm(points) {
    return [
        glyphFill(glyphStar(points, 1, 0.32, -Math.PI / 2)),
        glyphCut(glyphStar(points, 0.5, 0.16, -Math.PI / 2 + Math.PI / points))
    ];
}
const SHIFTER_FORMS = {
    [ENEMY_TYPE.RIFT_GUARDIAN]: [3, 4, 5, 6, 8].map(riftGuardianForm),
    [ENEMY_TYPE.UNRAVELER]: [5, 6, 7, 9, 11].map(unravelerForm)
};

// ---- Fauna: a creature per def, derived from its tier and its reach ----
// The tier picks a body outline (tier mod 4), a set of limbs (the next two
// bits) and an eye count (the bits above), so every tier differs from the
// rest. A tier's long-range creature is the same animal drawn smaller, with a
// spitting stalk raised over its back.
const FAUNA_BODY_POINTS = 30;
const FAUNA_BODIES = [
    { lobes: 2, amp: 0.16, phase: 0 },            // pod
    { lobes: 3, amp: 0.2, phase: -Math.PI / 2 },  // trefoil
    { lobes: 5, amp: 0.2, phase: -Math.PI / 2 },  // urchin
    { lobes: 4, amp: 0.2, phase: 0 }              // cross
];
const FAUNA_FIN = [[0.45, -0.1], [1, 0.35], [0.45, 0.3]];
const FAUNA_HORN = [[0.3, -0.45], [0.95, -1], [0.6, -0.25]];
const FAUNA_LIMBS = [
    [],
    // tentacles
    [glyphLine([[-0.35, 0.4], [-0.55, 0.7], [-0.4, 1]]), glyphLine([[0, 0.5], [0.1, 0.75], [0, 1]]),
        glyphLine([[0.35, 0.4], [0.55, 0.7], [0.4, 1]])],
    // horns
    [glyphFill(FAUNA_HORN), glyphFill(glyphMirror(FAUNA_HORN))],
    // fins and a tail
    [glyphFill(FAUNA_FIN), glyphFill(glyphMirror(FAUNA_FIN)), glyphLine([[0, 0.5], [0.15, 0.78], [0, 1]])]
];
const FAUNA_EYES = [[[0, -0.08]], [[-0.2, -0.08], [0.2, -0.08]], [[-0.24, -0.1], [0, 0.14], [0.24, -0.1]]];
const FAUNA_BODY_RADIUS = { pointblank: 0.66, longrange: 0.5 };
const FAUNA_SPITTER_STALK = [
    glyphLine([[0, -0.4], [0, -0.8]]),
    glyphFill([[0, -1], [0.2, -0.8], [0, -0.6], [-0.2, -0.8]])
];

function faunaBody(body, radius) {
    const pts = [];
    for (let i = 0; i < FAUNA_BODY_POINTS; i++) {
        const a = i * 2 * Math.PI / FAUNA_BODY_POINTS;
        const rad = radius * (1 - body.amp + body.amp * Math.cos(body.lobes * a + body.phase));
        pts.push([rad * Math.cos(a), rad * Math.sin(a)]);
    }
    return pts;
}

function buildFaunaGlyph(tier, longrange) {
    const body = FAUNA_BODIES[tier % FAUNA_BODIES.length];
    const limbs = FAUNA_LIMBS[Math.floor(tier / FAUNA_BODIES.length) % FAUNA_LIMBS.length];
    const eyes = FAUNA_EYES[Math.floor(tier / (FAUNA_BODIES.length * FAUNA_LIMBS.length)) % FAUNA_EYES.length];
    const radius = longrange ? FAUNA_BODY_RADIUS.longrange : FAUNA_BODY_RADIUS.pointblank;
    return [
        ...limbs,
        glyphFill(faunaBody(body, radius)),
        ...eyes.map(([ex, ey]) => glyphCut(glyphDisc(6, 0.12, ex, ey))),
        ...(longrange ? FAUNA_SPITTER_STALK : [])
    ];
}

const faunaGlyphCache = new Map();   // "tier:longrange" -> glyph
function faunaGlyph(def) {
    const longrange = enemyIsLongrange(def);
    const key = def.tier + ':' + longrange;
    if (!faunaGlyphCache.has(key)) faunaGlyphCache.set(key, buildFaunaGlyph(def.tier, longrange));
    return faunaGlyphCache.get(key);
}

// The glyph for an enemy that is not a shape-shifter: its chaos silhouette, or
// the creature its fauna def describes.
function enemyGlyph(type, def) {
    return CHAOS_GLYPHS[type] || faunaGlyph(def);
}

// ---- Terrain marks ----
// Each mark is (ctx, x, y, size, q, r): it draws a few primitives around the
// hex centre (x, y), placed by hexUnit so they never move between frames, and
// stays inside the hex's inscribed circle (0.86 * size). The stars are the one
// exception: they slide with the pan (see markStarfield) and fill the whole hex.

function hexHash(q, r, i) {
    let h = Math.imul(q, 0x27d4eb2d) ^ Math.imul(r, 0x165667b1) ^ Math.imul(i + 1, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
}

// The i-th fixed number in [0, 1) belonging to hex (q, r).
function hexUnit(q, r, i) { return hexHash(q, r, i) / 4294967296; }

// The i-th fixed point of hex (q, r), within reach of the origin.
function hexSpot(q, r, i, reach) {
    const a = hexUnit(q, r, i) * 2 * Math.PI;
    const d = Math.sqrt(hexUnit(q, r, i + 1)) * reach;
    return { dx: d * Math.cos(a), dy: d * Math.sin(a) };
}

const STAR_COLORS = ['rgba(190, 205, 255, 0.5)', 'rgba(255, 240, 210, 0.7)', 'rgba(255, 255, 255, 0.95)'];
const STAR_SIZES = [1, 1.5, 2];
// The stars sit behind the map in layers, each sliding at its own fraction of
// the pan (drift: 0 would be nailed to the screen, 1 nailed to the map), so the
// far layer lags most and the field shows depth as the view moves. A layer is a
// grid of cells (cell px, wide enough that a hex overlaps at most 2 x 2), each
// holding one star with probability chance / 8; kinds index STAR_COLORS.
const STAR_LAYERS = [
    { drift: 0.85, cell: 52, chance: 7, kinds: [0, 0, 0, 1] },
    { drift: 0.65, cell: 72, chance: 6, kinds: [0, 1, 1, 1] },
    { drift: 0.4, cell: 120, chance: 5, kinds: [1, 2, 2, 2] }
];

// Each hex draws the stars that lie over it right now, so a star crosses from
// hex to hex as the view pans and is hidden by fog or starless terrain. The pan
// is read off the hex itself: (x, y) is where its map pixel landed on screen.
function markStarfield(ctx, x, y, size, q, r) {
    const home = hexToPixel(q, r);
    const panX = x - home.x, panY = y - home.y;
    STAR_LAYERS.forEach((layer, i) => {
        const offX = panX * layer.drift, offY = panY * layer.drift;
        const cx0 = Math.floor((x - offX - size) / layer.cell), cx1 = Math.floor((x - offX + size) / layer.cell);
        const cy0 = Math.floor((y - offY - size) / layer.cell), cy1 = Math.floor((y - offY + size) / layer.cell);
        for (let cx = cx0; cx <= cx1; cx++) {
            for (let cy = cy0; cy <= cy1; cy++) {
                if (hexHash(cx, cy, i * 4) % 8 >= layer.chance) continue;
                const sx = (cx + hexUnit(cx, cy, i * 4 + 1)) * layer.cell + offX;
                const sy = (cy + hexUnit(cx, cy, i * 4 + 2)) * layer.cell + offY;
                const over = pixelToHex(sx - panX, sy - panY);
                if (over.q !== q || over.r !== r) continue;
                const kind = layer.kinds[hexHash(cx, cy, i * 4 + 3) % layer.kinds.length];
                ctx.fillStyle = STAR_COLORS[kind];
                ctx.fillRect(sx, sy, STAR_SIZES[kind], STAR_SIZES[kind]);
            }
        }
    });
}

// A star hex: one bright disc at the hex centre under a plain corona (two faint
// discs of the same tint). The hex's hash picks the tint, barely off white and
// running from blue-white through yellow-white to a rose-white, and the size.
const SUN_TINTS = ['238, 243, 255', '245, 248, 255', '255, 255, 255', '255, 251, 240', '255, 246, 226', '255, 240, 224', '255, 235, 230'];
const SUN_RADIUS = [0.18, 0.36];                 // of the hex size, smallest to largest
const SUN_CORONA = [[1.9, 0.09], [1.45, 0.16]];  // [radius as a multiple of the disc, alpha], outer first
function markSun(ctx, x, y, size, q, r) {
    const tint = SUN_TINTS[hexHash(q, r, 20) % SUN_TINTS.length];
    const radius = size * (SUN_RADIUS[0] + hexUnit(q, r, 21) * (SUN_RADIUS[1] - SUN_RADIUS[0]));
    for (const [reach, alpha] of SUN_CORONA) {
        ctx.fillStyle = 'rgba(' + tint + ', ' + alpha + ')';
        ctx.beginPath();
        ctx.arc(x, y, radius * reach, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = 'rgb(' + tint + ')';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
}

const HAZE_COLORS = ['rgba(200, 110, 255, 0.22)', 'rgba(90, 170, 255, 0.18)'];
function markHaze(ctx, x, y, size, q, r) {
    HAZE_COLORS.forEach((color, k) => {
        const { dx, dy } = hexSpot(q, r, 60 + k * 3, size * 0.3);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, size * (0.35 + 0.15 * hexUnit(q, r, 62 + k * 3)), 0, Math.PI * 2);
        ctx.fill();
    });
}

// count short scraps of wreckage, each a line at its own angle
function wreckageMark(count, color) {
    return (ctx, x, y, size, q, r) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let k = 0; k < count; k++) {
            const { dx, dy } = hexSpot(q, r, 70 + k * 4, size * 0.6);
            const a = hexUnit(q, r, 72 + k * 4) * Math.PI;
            const half = size * (0.07 + 0.08 * hexUnit(q, r, 73 + k * 4));
            ctx.moveTo(x + dx - half * Math.cos(a), y + dy - half * Math.sin(a));
            ctx.lineTo(x + dx + half * Math.cos(a), y + dy + half * Math.sin(a));
        }
        ctx.stroke();
    };
}
const markDebris = wreckageMark(4, '#8f9cab');
const markWreckScraps = wreckageMark(5, '#a9b6c4');

// A derelict's broken hull: one long plate, snapped off at an angle.
const HULL_COLOR = '#56616d';
function markHull(ctx, x, y, size, q, r) {
    const a = hexUnit(q, r, 95) * Math.PI;
    const ux = Math.cos(a) * size, uy = Math.sin(a) * size;
    const vx = -Math.sin(a) * size, vy = Math.cos(a) * size;
    ctx.fillStyle = HULL_COLOR;
    ctx.beginPath();
    ctx.moveTo(x - ux * 0.6 - vx * 0.14, y - uy * 0.6 - vy * 0.14);
    ctx.lineTo(x + ux * 0.45 - vx * 0.2, y + uy * 0.45 - vy * 0.2);
    ctx.lineTo(x + ux * 0.6 + vx * 0.1, y + uy * 0.6 + vy * 0.1);
    ctx.lineTo(x - ux * 0.5 + vx * 0.2, y - uy * 0.5 + vy * 0.2);
    ctx.closePath();
    ctx.fill();
}

// Prize terrain: three small plus-shaped glints.
const GLIMMER_COLOR = 'rgba(255, 233, 168, 0.85)';
function markGlimmer(ctx, x, y, size, q, r) {
    ctx.strokeStyle = GLIMMER_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
        const { dx, dy } = hexSpot(q, r, 100 + k * 3, size * 0.65);
        const arm = 1.5 + 1.5 * hexUnit(q, r, 102 + k * 3);
        ctx.moveTo(x + dx - arm, y + dy); ctx.lineTo(x + dx + arm, y + dy);
        ctx.moveTo(x + dx, y + dy - arm); ctx.lineTo(x + dx, y + dy + arm);
    }
    ctx.stroke();
}

// Shattered terrain: two red cracks running out from near the centre.
const FRACTURE_COLOR = 'rgba(255, 61, 46, 0.9)';
const FRACTURE_SEGMENTS = 3;
function markFractures(ctx, x, y, size, q, r) {
    ctx.strokeStyle = FRACTURE_COLOR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let k = 0; k < 2; k++) {
        const start = hexSpot(q, r, 110 + k * 10, size * 0.12);
        let px = x + start.dx, py = y + start.dy;
        const heading = (hexUnit(q, r, 112 + k * 10) + k) * Math.PI;
        ctx.moveTo(px, py);
        for (let i = 0; i < FRACTURE_SEGMENTS; i++) {
            const a = heading + (hexUnit(q, r, 113 + k * 10 + i) - 0.5) * 1.4;
            px += size * 0.23 * Math.cos(a);
            py += size * 0.23 * Math.sin(a);
            ctx.lineTo(px, py);
        }
    }
    ctx.stroke();
}

// Distressed terrain: one short slash in the fracture colour, the first crack of
// the shattering next door. It is broken at its middle into two arms that meet
// at an oblique angle; the hex's hash turns the whole mark and sets the bend.
const SLASH_ARM_LENGTH = 0.275;          // of the hex size, each arm
const SLASH_BEND = [Math.PI / 6, Math.PI * 5 / 12];   // how far off straight: 30 to 75 degrees
function markSlash(ctx, x, y, size, q, r) {
    const elbow = hexSpot(q, r, 130, size * 0.15);
    const turn = hexUnit(q, r, 132) * 2 * Math.PI;
    const side = hexHash(q, r, 133) % 2 ? 1 : -1;
    const bend = SLASH_BEND[0] + hexUnit(q, r, 134) * (SLASH_BEND[1] - SLASH_BEND[0]);
    const back = turn + Math.PI + side * bend;
    const arm = size * SLASH_ARM_LENGTH;
    const ex = x + elbow.dx, ey = y + elbow.dy;
    ctx.strokeStyle = FRACTURE_COLOR;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ex + arm * Math.cos(turn), ey + arm * Math.sin(turn));
    ctx.lineTo(ex, ey);
    ctx.lineTo(ex + arm * Math.cos(back), ey + arm * Math.sin(back));
    ctx.stroke();
}

// Sector Edge: hazard hatching, the same on every hex, and no stars.
const EDGE_HATCH_COLOR = 'rgba(150, 160, 180, 0.3)';
function markEdgeHatch(ctx, x, y, size, q, r) {
    const half = size * 0.38, step = size * 0.3;
    ctx.strokeStyle = EDGE_HATCH_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = -1; k <= 1; k++) {
        const ox = x + k * step, oy = y + k * step;
        ctx.moveTo(ox - half, oy + half);
        ctx.lineTo(ox + half, oy - half);
    }
    ctx.stroke();
}

// count concentric rings, the outermost at 0.78 * size
function ringsMark(count, color) {
    return (ctx, x, y, size, q, r) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        for (let k = 1; k <= count; k++) {
            ctx.beginPath();
            ctx.arc(x, y, size * 0.78 * k / count, 0, Math.PI * 2);
            ctx.stroke();
        }
    };
}
const markRiftRings = ringsMark(2, 'rgba(224, 64, 251, 0.5)');
const markMawRings = ringsMark(3, 'rgba(255, 23, 68, 0.6)');

const TERRAIN_MARKS = {
    [TERRAIN.EDGE]: [markEdgeHatch],
    [TERRAIN.SPACE]: [markStarfield],
    [TERRAIN.NEBULA]: [markStarfield, markHaze],
    [TERRAIN.STAR]: [markStarfield, markSun],
    [TERRAIN.DEBRIS]: [markStarfield, markDebris],
    [TERRAIN.DERELICTS]: [markHull, markWreckScraps],
    [TERRAIN.RIFT]: [markRiftRings],
    [TERRAIN.MAW]: [markMawRings]
};
TERRAIN_MARKS[TERRAIN.SPECIAL_SPACE] = [...TERRAIN_MARKS[TERRAIN.SPACE], markGlimmer];
TERRAIN_MARKS[TERRAIN.SPECIAL_STAR] = [...TERRAIN_MARKS[TERRAIN.STAR], markGlimmer];
TERRAIN_MARKS[TERRAIN.SPECIAL_NEBULA] = [...TERRAIN_MARKS[TERRAIN.NEBULA], markGlimmer];
// A shattered or distressed hex keeps its base terrain's marks under the damage.
for (const [base, shattered] of Object.entries(SHATTERED_VERSION)) {
    TERRAIN_MARKS[shattered] = [...TERRAIN_MARKS[base], markFractures];
}
for (const [base, distressed] of Object.entries(DISTRESSED_VERSION)) {
    TERRAIN_MARKS[distressed] = [...TERRAIN_MARKS[base], markSlash];
}

function drawTerrainMarks(ctx, terrain, x, y, size, q, r) {
    for (const mark of TERRAIN_MARKS[terrain]) mark(ctx, x, y, size, q, r);
}
