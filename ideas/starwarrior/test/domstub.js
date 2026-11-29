// test/domstub.js — just enough browser to boot Star Warrior under Node.
//
// index.js needs a document, a canvas, timers, localStorage and WebAudio. This
// gives it small stand-ins that are strict where a port breaks things:
//   - markup is really parsed (index.html, and every innerHTML the game writes),
//     so querySelector / closest / dataset / click bubbling behave, and a handler
//     wired to an element that is no longer in the markup simply isn't found;
//   - getElementById on an id that does not exist is recorded in dom.problems;
//   - the 2d context knows the canvas methods the game may call: an unknown
//     method throws, and a NaN coordinate or an "undefined" label is a problem;
//   - timers and animation frames run on a fake clock the test advances, so the
//     animated enemy phase resolves at once and identically on every run.
// It is not a browser: no layout, no CSS, nothing is drawn.
//
//   const dom = makeDom(htmlText);
//   vm.createContext({ ...dom.globals, console })   // then run the scripts
//   dom.click(el); dom.fire(target, 'keydown', { key: 'c' }); dom.runNextTimer();
'use strict';

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link']);
const TAG_RE = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?>/g;
const ATTR_RE = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

const camel = s => s.replace(/-([a-z])/g, (m, c) => c.toUpperCase());
const dashed = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

// One compound selector ("button.x[data-id]") -> a test on an element.
function compileCompound(text) {
    const tests = [];
    const rest = text.replace(/\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]|([.#]?)([\w-]+)|\*/g, (m, attr, value, sigil, name) => {
        if (attr) tests.push(el => el.attrs.has(attr) && (value === undefined || el.attrs.get(attr) === value));
        else if (sigil === '.') tests.push(el => el.classList.contains(name));
        else if (sigil === '#') tests.push(el => el.id === name);
        else if (name) tests.push(el => el.tagName === name.toUpperCase());
        return '';
    });
    if (rest.trim()) throw new Error('domstub: unsupported selector "' + text + '"');
    return el => tests.every(t => t(el));
}

// "a b, c" -> a test on an element (descendant combinator and lists only).
function compileSelector(selector) {
    const alternatives = selector.split(',').map(part => part.trim().split(/\s+/).map(compileCompound));
    return el => alternatives.some(chain => {
        if (!chain[chain.length - 1](el)) return false;
        let i = chain.length - 2;
        for (let up = el.parentNode; up && i >= 0; up = up.parentNode) if (chain[i](up)) i--;
        return i < 0;
    });
}

function makeDom(html, opts = {}) {
    const problems = [];
    const width = opts.width || 800, height = opts.height || 500;   // a small window: less map to redraw

    // ---- Fake clock: timers and animation frames ----
    let now = 1000, nextTimerId = 1;
    const timers = new Map();   // id -> { at, fn, seq }
    const addTimer = (fn, ms) => {
        const id = nextTimerId++;
        timers.set(id, { at: now + Math.max(0, Number(ms) || 0), fn, seq: id });
        return id;
    };
    // Runs the earliest pending timer (jumping the clock to it); false when none.
    function runNextTimer() {
        let best = null, bestId = 0;
        for (const [id, t] of timers) if (!best || t.at < best.at || (t.at === best.at && t.seq < best.seq)) { best = t; bestId = id; }
        if (!best) return false;
        timers.delete(bestId);
        now = Math.max(now, best.at);
        best.fn(now);
        return true;
    }

    // ---- Elements ----
    class Element {
        constructor(tag) {
            this.tagName = tag.toUpperCase();
            this.attrs = new Map();
            this.childNodes = [];      // Elements and text strings
            this.parentNode = null;
            this.listeners = [];
            this.style = {};
            this.scrollTop = 0;
            this.scrollHeight = 0;
            const el = this;
            this.classList = {
                list: () => (el.attrs.get('class') || '').split(/\s+/).filter(Boolean),
                contains: c => el.classList.list().includes(c),
                add: (...cs) => { el.className = [...new Set([...el.classList.list(), ...cs])].join(' '); },
                remove: (...cs) => { el.className = el.classList.list().filter(c => !cs.includes(c)).join(' '); },
                toggle: (c, force) => {
                    const on = force === undefined ? !el.classList.contains(c) : !!force;
                    if (on) el.classList.add(c); else el.classList.remove(c);
                    return on;
                },
            };
            this.dataset = new Proxy({}, {
                get: (t, name) => (typeof name === 'string' ? el.attrs.get('data-' + dashed(name)) : undefined),
                set: (t, name, value) => { el.attrs.set('data-' + dashed(name), String(value)); return true; },
                has: (t, name) => el.attrs.has('data-' + dashed(name)),
            });
            if (tag === 'canvas') { this.width = 300; this.height = 150; }
        }
        get id() { return this.attrs.get('id') || ''; }
        set id(v) { this.attrs.set('id', String(v)); }
        get className() { return this.attrs.get('class') || ''; }
        set className(v) { this.attrs.set('class', String(v)); }
        get title() { return this.attrs.get('title') || ''; }
        set title(v) { this.attrs.set('title', String(v)); }
        get disabled() { return this.attrs.has('disabled'); }
        set disabled(v) { if (v) this.attrs.set('disabled', ''); else this.attrs.delete('disabled'); }
        get children() { return this.childNodes.filter(n => n instanceof Element); }
        get textContent() { return this.childNodes.map(n => (n instanceof Element ? n.textContent : n)).join(''); }
        set textContent(v) { this.detachChildren(); this.childNodes = [String(v)]; }
        get innerHTML() { return this.html || ''; }
        set innerHTML(v) { this.detachChildren(); this.html = String(v); parseInto(this, this.html); }
        detachChildren() {
            for (const n of this.childNodes) if (n instanceof Element) n.parentNode = null;
            this.childNodes = [];
        }
        appendChild(child) {
            if (child.parentNode) child.remove();
            child.parentNode = this;
            this.childNodes.push(child);
            return child;
        }
        remove() {
            if (!this.parentNode) return;
            this.parentNode.childNodes = this.parentNode.childNodes.filter(n => n !== this);
            this.parentNode = null;
        }
        descendants(out = []) {
            for (const c of this.children) { out.push(c); c.descendants(out); }
            return out;
        }
        matches(selector) { return compileSelector(selector)(this); }
        closest(selector) {
            const test = compileSelector(selector);
            for (let el = this; el; el = el.parentNode) if (test(el)) return el;
            return null;
        }
        querySelectorAll(selector) { return this.descendants().filter(compileSelector(selector)); }
        querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
        addEventListener(type, fn) { this.listeners.push({ type, fn }); }
        getContext(kind) {
            if (this.tagName !== 'CANVAS' || kind !== '2d') throw new Error('domstub: getContext("' + kind + '") on <' + this.tagName + '>');
            return strictContext;
        }
        getBoundingClientRect() { return { left: 0, top: 0, width, height, right: width, bottom: height }; }
    }

    function parseInto(root, markup) {
        const stack = [root];
        const top = () => stack[stack.length - 1];
        let last = 0;
        const text = upTo => { if (upTo > last) top().childNodes.push(decode(markup.slice(last, upTo))); };
        for (const m of markup.matchAll(TAG_RE)) {
            text(m.index);
            last = m.index + m[0].length;
            if (!m[2]) continue;                       // comment or doctype
            const tag = m[2].toLowerCase();
            if (m[1]) {                                // closing tag
                const at = stack.map(e => e.tagName).lastIndexOf(tag.toUpperCase());
                if (at > 0) stack.length = at;
                else problems.push('stray </' + tag + '> in markup: ' + markup.slice(0, 80));
                continue;
            }
            const el = new Element(tag);
            for (const a of m[3].matchAll(ATTR_RE)) el.attrs.set(a[1], decode(a[2] ?? a[3] ?? a[4] ?? ''));
            top().appendChild(el);
            if (!VOID_TAGS.has(tag) && !m[0].endsWith('/>')) stack.push(el);
        }
        text(markup.length);
        if (stack.length > 1) problems.push('unclosed <' + top().tagName.toLowerCase() + '> in markup: ' + markup.slice(0, 80));
    }
    const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

    // ---- Canvas 2d context ----
    const CANVAS_METHODS = ['beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'rect', 'ellipse', 'quadraticCurveTo',
        'bezierCurveTo', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'save', 'restore',
        'translate', 'rotate', 'scale', 'setTransform', 'resetTransform', 'clip', 'setLineDash', 'drawImage'];
    const context2d = {};
    for (const name of CANVAS_METHODS) {
        context2d[name] = (...args) => {
            for (const a of args) {
                if (typeof a === 'number' && Number.isNaN(a)) problems.push('canvas ' + name + '() got NaN');
                if (a === undefined || (typeof a === 'string' && /undefined|NaN/.test(a))) problems.push('canvas ' + name + '() got ' + JSON.stringify(String(a)));
            }
        };
    }
    context2d.measureText = text => ({ width: String(text).length * 7 });
    const strictContext = new Proxy(context2d, {
        get: (t, name) => {
            if (typeof name === 'string' && !(name in t) && !CANVAS_STATE.has(name)) throw new Error('domstub: canvas context has no ' + name);
            return t[name];
        },
        set: (t, name, value) => {
            if (!CANVAS_STATE.has(name)) throw new Error('domstub: canvas context has no property ' + String(name));
            if (value === undefined || (typeof value === 'number' && Number.isNaN(value))) problems.push('canvas ' + name + ' set to ' + value);
            t[name] = value;
            return true;
        },
    });

    // ---- Document ----
    const body = new Element('body');
    const bodyHtml = /<body[^>]*>([\s\S]*)<\/body>/.exec(html);
    parseInto(body, bodyHtml ? bodyHtml[1] : html);

    const document = {
        body,
        getElementById(id) {
            const el = body.descendants().find(e => e.id === id) || null;
            if (!el) problems.push('getElementById("' + id + '") found nothing');
            return el;
        },
        createElement: tag => new Element(tag),
        querySelector: selector => body.querySelector(selector),
        querySelectorAll: selector => body.querySelectorAll(selector),
        listeners: [],
        addEventListener(type, fn) { this.listeners.push({ type, fn }); },
    };

    const window = {
        innerWidth: width, innerHeight: height, devicePixelRatio: 1,
        listeners: [],
        addEventListener(type, fn) { this.listeners.push({ type, fn }); },
    };

    // Dispatch an event: at the target, then (for an Element) up its ancestors,
    // then document and window, as a bubbling browser event would.
    function fire(target, type, props = {}) {
        let stopped = false;
        const event = {
            type, target, button: 0, clientX: 0, clientY: 0, key: '', ...props,
            preventDefault() {}, stopPropagation() { stopped = true; },
        };
        const path = [];
        if (target instanceof Element) for (let el = target; el; el = el.parentNode) path.push(el);
        if (target !== window) path.push(document);
        path.push(window);
        let handled = 0;
        for (const node of path) {
            event.currentTarget = node;
            for (const l of node.listeners.filter(x => x.type === type)) { l.fn(event); handled++; }
            if (stopped) break;
        }
        return handled;
    }
    // A click on a disabled control does nothing, as in a browser.
    function click(el) {
        if (!el) throw new Error('domstub: click on nothing');
        if (el.disabled) return 0;
        return fire(el, 'click');
    }

    // ---- localStorage ----
    const store = new Map();
    const localStorage = {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: k => { store.delete(k); },
    };

    // ---- WebAudio: accepts the calls sound.js makes, plays nothing ----
    const audioParam = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
    const audioNode = extra => ({ connect() {}, disconnect() {}, start() {}, stop() {}, ...extra });
    class AudioContext {
        constructor() { this.sampleRate = 2000; this.currentTime = 0; this.destination = {}; }
        createPeriodicWave() { return {}; }
        createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
        createOscillator() { return audioNode({ type: 'sine', frequency: audioParam(), setPeriodicWave() {} }); }
        createGain() { return audioNode({ gain: audioParam() }); }
        createBufferSource() { return audioNode({ buffer: null }); }
    }

    return {
        document, window, problems, fire, click, runNextTimer,
        pendingTimers: () => timers.size,
        // Everything the scripts expect to find as a global.
        globals: {
            document, window, localStorage, AudioContext,
            performance: { now: () => now },
            setTimeout: addTimer,
            clearTimeout: id => { timers.delete(id); },
            requestAnimationFrame: fn => addTimer(fn, FRAME_MS),
            cancelAnimationFrame: id => { timers.delete(id); },
            confirm: () => true,
        },
    };
}

// A slow display: every frame redraws the whole map, so fewer of them keeps the run quick.
const FRAME_MS = 100;

// Canvas state the game may read or assign.
const CANVAS_STATE = new Set(['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'font', 'textAlign',
    'textBaseline', 'globalAlpha', 'globalCompositeOperation', 'shadowColor', 'shadowBlur', 'lineDashOffset']);

module.exports = { makeDom };
