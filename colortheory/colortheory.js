// ColorTheory - Combined color utilities
// Ported from Scala ColorWheel, Schemes, and Colors
//
// Scheme generation:
//   const randomFn = () => Math.random();
//   const colors = ColorTheory.randomScheme(randomFn);                     // random 5-color palette
//   const colors = ColorTheory.SchemeGenerators.triad(radial, randomFn);   // specific scheme
//
// Colormap (cached gradient for fast per-pixel lookup):
//   const colormap = new ColorTheory(1024, colors);
//   const { r, g, b } = colormap.apply(t);   // t in [0, 1]
//
// Conversions:
//   const [r, g, b] = ColorTheory.oklchToRgb(lightness, chroma, hueTurns);
//   const hex = ColorTheory.rgbToHex(r, g, b);

class ColorTheory {
    // --- ColorWheel ---

    static mod1(a) {
        return a - Math.floor(a);
    }

    static clamp01(value) {
        return Math.max(0, Math.min(1, value));
    }

    static oklabToLinearRgb(L, a, b) {
        const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
        const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
        const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
        return [
            4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
        ];
    }

    // Search along a fixed hue and lightness for the highest in-gamut chroma.
    static fitChroma(chroma, linearAt) {
        const fits = rgb => rgb.every(v => v >= 0 && v <= 1);
        let low = 0;
        let high = Math.max(0, chroma);
        const rgb = linearAt(high);
        if (fits(rgb)) return rgb;
        for (let i = 0; i < 16; i++) {
            const mid = (low + high) / 2;
            if (fits(linearAt(mid))) low = mid;
            else high = mid;
        }
        return linearAt(low);
    }

    static oklchToRgb(lightness, chroma, hueTurns) {
        const L = ColorTheory.clamp01(lightness);
        if (L === 0 || L === 1) return [L, L, L];
        const angle = ColorTheory.mod1(hueTurns) * 2 * Math.PI;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        const rgb = ColorTheory.fitChroma(chroma, c => ColorTheory.oklabToLinearRgb(L, c * x, c * y));
        return rgb.map(v => v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    }

    // --- Schemes ---

    static OneSpoke = 1.0 / 12.0;

    static randomR(randomFn) {
        return 0.8 - randomFn() * 0.8;
    }

    static rgbLuminance(color) {
        const [r, g, b] = color.map(v =>
            v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    static sortPaletteByLuminance(colors) {
        return [...colors].sort((a, b) => ColorTheory.rgbLuminance(a) - ColorTheory.rgbLuminance(b));
    }

    static paletteFromSpokes(radial, randomFn, offsets) {
        const spokes = [...offsets];
        // Shuffle hue assignments so each hue can play a light or dark role.
        for (let i = spokes.length - 1; i > 0; i--) {
            const j = Math.floor(randomFn() * (i + 1));
            [spokes[i], spokes[j]] = [spokes[j], spokes[i]];
        }

        // A shared intensity keeps the palette cohesive. Give midtones the
        // most chroma and leave room for a tinted highlight and deep shadow.
        const intensity = 0.12 + 0.13 * ColorTheory.clamp01(radial.r / 0.8);
        const tones = [0.28, 0.43, 0.59, 0.74, 0.89];
        const weights = [0.58, 0.85, 1, 0.9, 0.55];
        const colors = spokes.map((offset, i) => {
            const lightness = tones[i] + (randomFn() - 0.5) * 0.06;
            const hue = radial.a + offset * ColorTheory.OneSpoke;
            return ColorTheory.oklchToRgb(lightness, intensity * weights[i], hue);
        });
        return ColorTheory.sortPaletteByLuminance(colors);
    }

    static monochromatic(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, 0, 0, 0, 0]);
    }

    static analogous(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, 0, 1, 1, -1]);
    }

    static triad(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, 0, 4, 4, -4]);
    }

    static complementary(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, 0, 0, 6, 6]);
    }

    static splitComplementary(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, 5, 5, -5, -5]);
    }

    static doubleSplitComplementary(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, 1, -1, 5, -5]);
    }

    static square(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, 0, 3, -3, 6]);
    }

    static compound(radial, randomFn) {
        return ColorTheory.paletteFromSpokes(radial, randomFn, [0, -1, -1, -5, -5]);
    }

    static SchemeGenerators = {
        monochromatic: ColorTheory.monochromatic,
        analogous: ColorTheory.analogous,
        triad: ColorTheory.triad,
        complementary: ColorTheory.complementary,
        splitComplementary: ColorTheory.splitComplementary,
        doubleSplitComplementary: ColorTheory.doubleSplitComplementary,
        square: ColorTheory.square,
        compound: ColorTheory.compound
    };

    static randomScheme(randomFn) {
        const schemes = Object.values(ColorTheory.SchemeGenerators);
        const i = Math.floor(randomFn() * schemes.length);
        const radial = { a: randomFn(), r: ColorTheory.randomR(randomFn) };
        return schemes[i](radial, randomFn);
    }

    // Return CSS-ready #rrggbb colors ordered from darkest to lightest. An empty scheme picks one at random.
    static hexPalette(scheme, randomFn) {
        if (typeof scheme !== 'string' || typeof randomFn !== 'function') {
            throw new TypeError('Expected a scheme string and a random function');
        }
        const generate = ColorTheory.SchemeGenerators[scheme];
        if (scheme && !Object.hasOwn(ColorTheory.SchemeGenerators, scheme)) {
            throw new RangeError('Unknown palette scheme');
        }
        const rgb = scheme
            ? generate({ a: randomFn(), r: ColorTheory.randomR(randomFn) }, randomFn)
            : ColorTheory.randomScheme(randomFn);
        return rgb.map(color => ColorTheory.rgbToHex(...color));
    }

    // --- Helpers ---

    static rgbToHex(r, g, b) {
        const toHex = (c) => {
            const hex = Math.round(ColorTheory.clamp01(c) * 255).toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        };
        return '#' + toHex(r) + toHex(g) + toHex(b);
    }

    // --- Colors ---

    static gradient(colors) {
        const last = colors.length - 1;
        return (v) => {
            const position = ColorTheory.clamp01(v) * last;
            const lo = Math.floor(position);
            const hi = Math.min(lo + 1, last);
            const mid = position - lo;
            const [lor, log, lob] = colors[lo];
            const [hir, hig, hib] = colors[hi];
            const r = lor * (1 - mid) + hir * mid;
            const g = log * (1 - mid) + hig * mid;
            const b = lob * (1 - mid) + hib * mid;
            return { r, g, b };
        };
    }

    static bandIndex(t, count) {
        return Math.min(count - 1, Math.floor(ColorTheory.clamp01(t) * count));
    }

    static bands(colors) {
        return (v) => {
            const i = ColorTheory.bandIndex(v, colors.length);
            const [r, g, b] = colors[i];
            return { r, g, b };
        };
    }

    constructor(n, palette) {
        this.n = n;
        this.palette = palette;
        this.f = ColorTheory.gradient(palette);
        this.cache = [];
        for (let i = 0; i <= n; i++) {
            this.cache.push(this.f(i / n));
        }
    }

    apply(v) {
        const index = Math.max(0, Math.min(this.cache.length - 1, Math.floor(v * this.n)));
        return this.cache[index];
    }
}
