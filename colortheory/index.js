const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const controls = document.querySelector('form');
const schemes = document.querySelector('#schemes');
const swatches = document.querySelector('#swatches');
const generators = ColorTheory.SchemeGenerators;
for (const key of Object.keys(generators)) {
    const name = key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, c => ' ' + c.toLowerCase());
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'palette';
    radio.value = key;
    label.append(radio, name);
    schemes.append(label);
}

const { palette, fill, background } = controls.elements;
let colors;
let circles = [], width, height, centerToCorner;

const MIN_RADIUS = 20;
const MAX_RADIUS = 40;
const RADIUS_STEP = 5;
const GAP = 3;
const CONTACT_TOLERANCE = 0.01;
const OVERLAP_TOLERANCE = 0.001;
// A neighbor can touch a candidate up to two center-to-center distances away.
const SEARCH_DISTANCE = 2 * (2 * MAX_RADIUS + GAP) + CONTACT_TOLERANCE;

function randomRadius() {
    return MIN_RADIUS + Math.random() * (MAX_RADIUS - MIN_RADIUS);
}

function tangentCircle(a, b, side, r) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    const da = a.r + r + GAP;
    const db = b.r + r + GAP;
    const along = (da * da - db * db + distance * distance) / (2 * distance);
    const across = side * Math.sqrt(da * da - along * along);
    return {
        x: a.x + (dx * along - dy * across) / distance,
        y: a.y + (dy * along + dx * across) / distance,
        r
    };
}

function overlaps({ x, y, r }, neighbors) {
    return neighbors.some(c =>
        (x - c.x) ** 2 + (y - c.y) ** 2 < (r + c.r + GAP - OVERLAP_TOLERANCE) ** 2
    );
}

function findPlacement(a, b, side, neighbors, bounds) {
    let r = randomRadius();
    while (true) {
        const circle = tangentCircle(a, b, side, r);
        const { x, y } = circle;
        const visible = x >= -r && x <= bounds.width + r && y >= -r && y <= bounds.height + r;
        if (visible && !overlaps(circle, neighbors)) return circle;
        if (r === MIN_RADIUS) return null;
        r = Math.max(MIN_RADIUS, r - RADIUS_STEP);
    }
}

function addCircle(layout, circle, neighbors) {
    circle.sample = Math.random();
    for (const other of neighbors) {
        const distance = Math.hypot(circle.x - other.x, circle.y - other.y);
        if (distance <= circle.r + other.r + GAP + CONTACT_TOLERANCE) {
            layout.pairs.push([other, circle]);
        }
    }
    layout.circles.push(circle);
}

function growPair(layout, [a, b]) {
    const nearby = layout.circles.filter(c =>
        Math.abs(c.x - a.x) < SEARCH_DISTANCE && Math.abs(c.y - a.y) < SEARCH_DISTANCE
    );
    for (const side of [-1, 1]) {
        const circle = findPlacement(a, b, side, nearby, layout);
        if (circle) addCircle(layout, circle, nearby);
    }
}

function pack(width, height) {
    const layout = { width, height, circles: [], pairs: [] };
    const first = randomRadius();
    const second = randomRadius();
    addCircle(layout, { x: width / 2, y: height / 2, r: first }, []);
    addCircle(layout, { x: width / 2 + first + second + GAP, y: height / 2, r: second }, layout.circles);

    // The iterator visits newly appended tangent pairs as the packing grows.
    for (const pair of layout.pairs) growPair(layout, pair);
    return layout.circles;
}

const fillPositions = {
    random: circle => circle.sample,
    up: circle => 1 - circle.y / height,
    radial: circle => Math.hypot(circle.x - width / 2, circle.y - height / 2) / centerToCorner
};

const backgroundGradients = {
    gradient: () => ctx.createLinearGradient(0, 0, width, height),
    radialGradient: () => ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, centerToCorner)
};

function selectedBackground() {
    // ColorTheory returns the palette in increasing luminance order.
    const dark = colors[0];
    const light = colors[colors.length - 1];
    const createGradient = backgroundGradients[background.value];
    if (createGradient) {
        const gradient = createGradient();
        gradient.addColorStop(0, light);
        gradient.addColorStop(1, dark);
        return { backgroundStyle: gradient, foreground: colors.slice(1, -1) };
    }
    const backgroundStyle = { dark, light, white: 'white', black: 'black' }[background.value];
    return { backgroundStyle, foreground: colors.filter(color => color !== backgroundStyle) };
}

function draw() {
    const { backgroundStyle, foreground } = selectedBackground();
    ctx.fillStyle = backgroundStyle;
    const position = fillPositions[fill.value];
    ctx.fillRect(0, 0, width, height);
    for (const circle of circles) {
        const { x, y, r } = circle;
        ctx.fillStyle = foreground[ColorTheory.bandIndex(position(circle), foreground.length)];
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.fill();
    }
}

function showPalette() {
    swatches.replaceChildren(...colors.map(color => {
        const dot = document.createElement('i');
        dot.style.background = dot.title = color;
        return dot;
    }));
    draw();
}

function randomize() {
    colors = ColorTheory.hexPalette(palette.value, Math.random);
    showPalette();
}

function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    centerToCorner = Math.hypot(width / 2, height / 2);
    const scale = window.devicePixelRatio;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    circles = pack(width, height);
    draw();
}

for (const section of controls.querySelectorAll('details')) {
    function updateSummary() {
        section.querySelector('summary span').textContent = section.querySelector('input:checked').labels[0].textContent;
    }
    updateSummary();
    section.onchange = updateSummary;
}

controls.onchange = event => {
    if (event.target.name === 'palette') randomize();
    else draw();
};
const panel = document.querySelector('dialog');
const values = document.querySelector('#values');
const copyStatus = document.querySelector('#status');

function showHexValues() {
    values.replaceChildren(...colors.map((color, index) => {
        const row = document.createElement('li');
        row.append(swatches.children[index].cloneNode(), color);
        return row;
    }));
    copyStatus.textContent = '';
    panel.showModal();
}

async function copyHexValues() {
    try {
        await navigator.clipboard.writeText(colors.join('\n'));
        copyStatus.textContent = 'Copied!';
    } catch {
        window.getSelection().selectAllChildren(values);
        copyStatus.textContent = 'Clipboard unavailable. Copy the selected values manually.';
    }
}

swatches.onclick = showHexValues;
document.querySelector('#close').onclick = () => panel.close();
document.querySelector('#copy').onclick = copyHexValues;
document.querySelector('#randomize').onclick = randomize;
randomize();
new ResizeObserver(resize).observe(canvas.parentElement);
