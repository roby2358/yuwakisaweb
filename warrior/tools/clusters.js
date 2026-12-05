// Dimensional analysis of a script's functions: groups the functions that use the same things, so the natural
// classes show. A function's dimensions are the names it takes as parameters, the top-level names it reads or
// calls (data and functions), and the first property it reaches on each (state.player, hud.update).
// Names almost every function uses carry little weight; rare shared names carry the most.
// A report, not a check: it prints clusters, what binds each, what crosses between them, and the functions that
// sit between two. Run: node tools/clusters.js [file ...] [--by all|params|data|calls] [--threshold 0.2] [--min 2] [--methods]
//   --by picks the dimensions that cluster: params (the signatures' parameter names), data (the top-level variables and classes a body touches),
//   calls (the top-level functions a body invokes) or all. Each cluster also lists the data its members reach that no one passes in.
//   no file: index.js. Names are resolved against every script in index.html, so a use of a global from another file counts.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BT = '\x60';
const KEYWORDS = new Set(('break case catch class const continue debugger default delete do else export extends finally for function if import in ' +
    'instanceof let new return super switch this throw try typeof var void while with yield async await of null true false undefined').split(' '));

// ---- source cleaning: comments and string contents become spaces (newlines kept), template expressions stay ----
function clean(text) {
    let out = '';
    let i = 0;
    const stack = []; // template literal nesting: the brace depth at each interpolation
    let depth = 0;
    const blank = c => (c === '\n' ? '\n' : ' ');
    // copies template text up to its end or the next interpolation; returns true when it stopped at an interpolation
    const templateText = () => {
        while (i < text.length && text[i] !== BT) {
            if (text[i] === '\\') { out += ' '; i++; out += blank(text[i]); i++; continue; }
            if (text[i] === '$' && text[i + 1] === '{') { out += ';('; i += 2; stack.push(depth); depth++; return true; }
            out += blank(text[i]); i++;
        }
        if (text[i] === BT) { out += BT; i++; }
        return false;
    };
    while (i < text.length) {
        const c = text[i], n = text[i + 1];
        if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') { out += ' '; i++; } continue; }
        if (c === '/' && n === '*') { while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) { out += blank(text[i]); i++; } out += '  '; i += 2; continue; }
        if (c === '"' || c === "'") {
            out += c; i++;
            while (i < text.length && text[i] !== c) { if (text[i] === '\\') { out += ' '; i++; } out += blank(text[i]); i++; }
            out += c; i++; continue;
        }
        if (c === '/' && /[=(,:;!&|?{}\n]\s*$/.test(out.slice(-20)) && n !== ' ') { // a regex literal
            out += ' '; i++;
            let inClass = false;
            while (i < text.length && (text[i] !== '/' || inClass) && text[i] !== '\n') {
                if (text[i] === '\\') { out += ' '; i++; }
                if (text[i] === '[') inClass = true; else if (text[i] === ']') inClass = false;
                out += ' '; i++;
            }
            out += ' '; i++; continue;
        }
        if (c === BT) { out += c; i++; templateText(); continue; }
        if (c === '{') depth++;
        if (c === '}') {
            depth--;
            if (stack.length && stack[stack.length - 1] === depth) { stack.pop(); out += ');'; i++; templateText(); continue; }
        }
        out += c; i++;
    }
    return out;
}

// ---- finding functions ----
function matchClose(s, open, up, down) {
    let d = 0;
    for (let i = open; i < s.length; i++) {
        if (s[i] === up) d++;
        else if (s[i] === down && --d === 0) return i;
    }
    return s.length - 1;
}
const matchBrace = (s, open) => matchClose(s, open, '{', '}');
const matchParen = (s, open) => matchClose(s, open, '(', ')');
const lineOf = (s, i) => s.slice(0, i).split('\n').length;
const atLineStart = (code, i) => i === 0 || code[i - 1] === '\n';

// the names a parameter list or a destructuring pattern declares
function declaredNames(pattern) {
    const names = [];
    const stripped = pattern.replace(/=\s*[^,{}\[\]]*/g, ' '); // drop defaults
    for (const m of stripped.matchAll(/[A-Za-z_$][\w$]*/g)) if (!KEYWORDS.has(m[0])) names.push(m[0]);
    return names;
}

// an arrow's expression body ends at the first top-level semicolon
function endOfExpression(code, from) {
    let d = 0;
    for (let i = from; i < code.length; i++) {
        const c = code[i];
        if ('([{'.includes(c)) d++;
        else if (')]}'.includes(c)) d--;
        else if (c === ';' && d <= 0) return i;
    }
    return code.length - 1;
}

// the methods of one class body
function findMethods(code, open, close, cls) {
    const methods = [];
    let i = open + 1;
    while (i < close) {
        const m = /^\s*((?:static\s+)?(?:async\s+)?(?:get\s+|set\s+)?)([A-Za-z_$][\w$]*)\s*\(/.exec(code.slice(i, i + 300));
        if (!m || KEYWORDS.has(m[2])) { i++; continue; }
        const po = i + m[0].length - 1, pc = matchParen(code, po);
        const bo = code.indexOf('{', pc);
        if (bo < 0 || bo > close || code.slice(pc + 1, bo).trim() !== '') { i++; continue; }
        const bc = matchBrace(code, bo);
        const at = i + m[0].indexOf(m[2]);
        methods.push({ name: cls + '.' + m[2], params: code.slice(po + 1, pc), body: code.slice(bo, bc + 1), start: at, line: lineOf(code, at), endLine: lineOf(code, bc) });
        i = bc + 1;
    }
    return methods;
}

// every function: top-level declarations and consts holding a function; with methods, the methods of top-level classes
function findFunctions(code, withMethods) {
    const found = [];
    let i = 0;
    while (i < code.length) {
        if (!atLineStart(code, i)) { const nl = code.indexOf('\n', i); if (nl < 0) break; i = nl + 1; continue; }
        const rest = code.slice(i, i + 400);
        let m;
        if ((m = /^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/.exec(rest))) {
            const po = i + m[0].length - 1, pc = matchParen(code, po);
            const bo = code.indexOf('{', pc), bc = matchBrace(code, bo);
            found.push({ name: m[1], params: code.slice(po + 1, pc), body: code.slice(bo, bc + 1), start: i, line: lineOf(code, i), endLine: lineOf(code, bc) });
            i = bc + 1; continue;
        }
        if ((m = /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\s*[\w$]*\s*\(([^)]*)\)\s*\{|\(([^)]*)\)\s*=>|([A-Za-z_$][\w$]*)\s*=>)/.exec(rest))) {
            const params = m[2] ?? m[3] ?? m[4];
            const bodyStart = i + m[0].length;
            let bo, bc;
            if (m[2] !== undefined) { bo = bodyStart - 1; bc = matchBrace(code, bo); }
            else {
                bo = bodyStart + code.slice(bodyStart).search(/\S/);
                bc = code[bo] === '{' ? matchBrace(code, bo) : endOfExpression(code, bo);
            }
            found.push({ name: m[1], params, body: code.slice(bo, bc + 1), start: i, line: lineOf(code, i), endLine: lineOf(code, bc) });
            i = bc + 1; continue;
        }
        if (withMethods && (m = /^class\s+([A-Za-z_$][\w$]*)[^{]*\{/.exec(rest))) {
            const bo = i + m[0].length - 1, bc = matchBrace(code, bo);
            found.push(...findMethods(code, bo, bc, m[1]));
            i = bc + 1; continue;
        }
        const nl = code.indexOf('\n', i);
        if (nl < 0) break;
        i = nl + 1;
    }
    return found;
}

// ---- the dimensions of one function ----
function dimensions(fn, globals) {
    const local = new Set(declaredNames(fn.params));
    for (const m of fn.body.matchAll(/\b(?:const|let|var)\s+(\{[^}]*\}|\[[^\]]*\]|[A-Za-z_$][\w$]*)/g)) for (const n of declaredNames(m[1])) local.add(n);
    for (const m of fn.body.matchAll(/\bcatch\s*\(\s*([\w$]+)/g)) local.add(m[1]);
    for (const m of fn.body.matchAll(/\(([^()]*)\)\s*=>|([A-Za-z_$][\w$]*)\s*=>/g)) for (const n of declaredNames(m[1] ?? m[2])) local.add(n);
    for (const m of fn.body.matchAll(/\bfunction\s*[\w$]*\s*\(([^)]*)\)/g)) for (const n of declaredNames(m[1])) local.add(n);
    const features = new Map(); // feature -> count
    const add = f => features.set(f, (features.get(f) || 0) + 1);
    for (const p of declaredNames(fn.params)) add('param:' + p);
    for (const m of fn.body.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)(\s*\.\s*([A-Za-z_$][\w$]*))?/g)) {
        const root = m[1];
        if (KEYWORDS.has(root) || local.has(root) || !globals.has(root)) continue;
        add(root);
        if (m[3]) add(root + '.' + m[3]);
    }
    return features;
}

// ---- clustering: average linkage over idf-weighted cosine similarity ----
function weigh(fns, maxShare) {
    const df = new Map();
    for (const f of fns) for (const k of f.features.keys()) df.set(k, (df.get(k) || 0) + 1);
    const n = fns.length;
    const idf = new Map();
    for (const [k, c] of df) idf.set(k, c > maxShare * n ? 0 : Math.log(n / c));
    for (const f of fns) {
        f.vector = new Map();
        let norm = 0;
        for (const [k, c] of f.features) { const w = idf.get(k) * (1 + Math.log(c)); if (w > 0) { f.vector.set(k, w); norm += w * w; } }
        f.norm = Math.sqrt(norm);
    }
    return idf;
}
function cosine(a, b) {
    if (!a.norm || !b.norm) return 0;
    let dot = 0;
    const [small, big] = a.vector.size < b.vector.size ? [a, b] : [b, a];
    for (const [k, w] of small.vector) { const v = big.vector.get(k); if (v) dot += w * v; }
    return dot / (a.norm * b.norm);
}
function cluster(fns, threshold) {
    const n = fns.length;
    const sim = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : cosine(fns[i], fns[j]))));
    const groups = fns.map((_, i) => [i]);
    const link = (a, b) => { let s = 0; for (const i of a) for (const j of b) s += sim[i][j]; return s / (a.length * b.length); };
    for (;;) {
        let best = -1, bi = -1, bj = -1;
        for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
            const s = link(groups[i], groups[j]);
            if (s > best) { best = s; bi = i; bj = j; }
        }
        if (best < threshold) break;
        groups[bi] = groups[bi].concat(groups[bj]);
        groups.splice(bj, 1);
    }
    return { groups, sim };
}
const avg = (row, idx) => (idx.length ? idx.reduce((s, j) => s + row[j], 0) / idx.length : 0);

// every top-level name of every loaded script, with its kind ('function' or 'data'): what a use might refer to
function topLevelNames(files) {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
    const names = new Map();
    for (const s of new Set([...scripts, ...files])) {
        let depth = 0;
        for (const line of clean(fs.readFileSync(path.join(ROOT, s), 'utf8')).split('\n')) {
            const m = depth === 0 && /^(?:async\s+)?(?:function\s*\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(line);
            if (m) names.set(m[1], /^(?:async\s+)?function\b/.test(line) || /=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/.test(line) ? 'function' : 'data');
            for (const c of line) { if (c === '{') depth++; else if (c === '}') depth--; }
        }
    }
    return names;
}

// which dimensions each --by view clusters on; a feature is 'param:name', a top-level name, or name.property
const kindOf = (key, globals) => globals.get(key.split('.')[0]);
const VIEWS = {
    all: () => true,
    params: key => key.startsWith('param:'),
    data: (key, globals) => !key.startsWith('param:') && kindOf(key, globals) === 'data',
    calls: (key, globals) => !key.startsWith('param:') && kindOf(key, globals) === 'function',
};

// the top-level data at least two of a cluster's members touch and at least half of them reach: what a call would hide
function reachedData(members, globals) {
    const counts = new Map();
    for (const f of members) for (const k of f.all.keys()) if (!k.includes('.') && VIEWS.data(k, globals)) counts.set(k, (counts.get(k) || 0) + 1);
    return [...counts].filter(([, c]) => c >= 2 && c >= members.length / 2).sort((a, b) => b[1] - a[1]).slice(0, 8);
}

// ---- the report ----
function main(argv) {
    const opts = { threshold: 0.2, min: 2, methods: false, by: 'all', files: [] };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--threshold') opts.threshold = Number(argv[++i]);
        else if (argv[i] === '--min') opts.min = Number(argv[++i]);
        else if (argv[i] === '--by') opts.by = argv[++i];
        else if (argv[i] === '--methods') opts.methods = true;
        else opts.files.push(argv[i]);
    }
    if (!opts.files.length) opts.files.push('index.js');
    if (!Object.hasOwn(VIEWS, opts.by)) throw new Error('--by takes ' + Object.keys(VIEWS).join(', ') + ', not ' + opts.by);

    const globals = topLevelNames(opts.files);
    const fns = [];
    for (const file of opts.files) {
        const code = clean(fs.readFileSync(path.join(ROOT, file), 'utf8'));
        for (const fn of findFunctions(code, opts.methods)) {
            fn.all = dimensions(fn, globals);
            fn.features = new Map([...fn.all].filter(([k]) => VIEWS[opts.by](k, globals)));
            fn.lines = fn.endLine - fn.line + 1;
            fns.push(fn);
        }
    }
    const total = fns.reduce((s, f) => s + f.lines, 0);
    const idf = weigh(fns, 0.4);
    const { groups, sim } = cluster(fns, opts.threshold);
    const clusterOf = new Map();
    groups.forEach((g, gi) => g.forEach(i => clusterOf.set(i, gi)));

    const out = [];
    const say = s => out.push(s);
    say('# Function clusters: ' + opts.files.join(', '));
    say(fns.length + ' functions, ' + total + ' lines, by ' + opts.by + ', threshold ' + opts.threshold + '. Names used by over 40% of the functions are ignored: ' +
        ([...idf].filter(([, w]) => w === 0).map(([k]) => k).sort().join(', ') || 'none'));
    say('');

    const big = groups.map((g, gi) => ({ g, gi })).filter(x => x.g.length >= opts.min).sort((a, b) => b.g.length - a.g.length);
    const single = groups.filter(g => g.length < opts.min).flat();
    const featureClusters = new Map(); // feature -> the clusters that use it
    groups.forEach((g, gi) => { for (const i of g) for (const k of fns[i].vector.keys()) { if (!featureClusters.has(k)) featureClusters.set(k, new Set()); featureClusters.get(k).add(gi); } });

    big.forEach(({ g, gi }, n) => {
        const lines = g.reduce((s, i) => s + fns[i].lines, 0);
        const counts = new Map();
        for (const i of g) for (const k of fns[i].vector.keys()) counts.set(k, (counts.get(k) || 0) + 1);
        const weight = ([k, c]) => c * idf.get(k);
        const bound = [...counts].filter(([, c]) => c >= Math.max(2, Math.ceil(g.length / 2))).sort((a, b) => weight(b) - weight(a)).slice(0, 12);
        const crossing = [...counts].filter(([k, c]) => featureClusters.get(k).size > 1 && c >= 2).sort((a, b) => weight(b) - weight(a)).slice(0, 8);
        say('## ' + (n + 1) + '. ' + g.length + ' functions, ' + lines + ' lines (' + Math.round(100 * lines / total) + '%)');
        say('binds: ' + (bound.map(([k, c]) => k + ' (' + c + ')').join(', ') || 'nothing in common'));
        const reached = reachedData(g.map(i => fns[i]), globals);
        if (reached.length) say('reaches without being passed: ' + reached.map(([k, c]) => k + ' (' + c + ')').join(', '));
        if (crossing.length) say('shared with other clusters: ' + crossing.map(([k]) => k + ' (+' + (featureClusters.get(k).size - 1) + ')').join(', '));
        for (const i of g.slice().sort((a, b) => fns[a].line - fns[b].line)) say('  ' + fns[i].name + '  :' + fns[i].line + ' (' + fns[i].lines + ')');
        say('');
    });

    if (single.length) {
        say('## Standing alone: ' + single.length + ' functions, ' + single.reduce((s, i) => s + fns[i].lines, 0) + ' lines');
        say(single.slice().sort((a, b) => fns[b].lines - fns[a].lines).map(i => fns[i].name + ' (' + fns[i].lines + ')').join(', '));
        say('');
    }

    // functions pulled almost as hard by another cluster as by their own
    const between = [];
    fns.forEach((f, i) => {
        const own = clusterOf.get(i);
        if (groups[own].length < opts.min) return;
        const ownSim = avg(sim[i], groups[own].filter(j => j !== i));
        let best = -1, bestSim = 0;
        groups.forEach((g, gi) => { if (gi === own || g.length < opts.min) return; const s = avg(sim[i], g); if (s > bestSim) { bestSim = s; best = gi; } });
        if (best >= 0 && bestSim >= 0.8 * ownSim && bestSim > 0.05) between.push({ f, own, best, ownSim, bestSim });
    });
    if (between.length) {
        const label = gi => '#' + (big.findIndex(x => x.gi === gi) + 1);
        say('## Between clusters (pulled nearly as hard by another)');
        for (const b of between.sort((x, y) => y.bestSim / y.ownSim - x.bestSim / x.ownSim).slice(0, 25))
            say('  ' + b.f.name + ': in ' + label(b.own) + ' (' + b.ownSim.toFixed(2) + '), near ' + label(b.best) + ' (' + b.bestSim.toFixed(2) + ')');
    }
    console.log(out.join('\n'));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { clean, findFunctions, dimensions };
