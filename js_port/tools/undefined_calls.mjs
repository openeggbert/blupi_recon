#!/usr/bin/env node
// Lists bare function calls in modules that are neither imported, defined in the module, nor
// JavaScript globals (a cheap stand-in for a linter's no-undef, for the hand-ported modules).
import { readFileSync } from 'node:fs';
const GLOBALS = new Set(['if', 'for', 'while', 'switch', 'return', 'function', 'catch', 'typeof', 'new', 'super', 'Math',
    'Number', 'String', 'Array', 'Object', 'Uint8Array', 'Int16Array', 'Int32Array', 'Uint32Array', 'Float32Array',
    'Map', 'Set', 'Error', 'parseInt', 'parseFloat', 'isNaN', 'Boolean', 'DataView', 'ArrayBuffer', 'Promise', 'JSON',
    'TextDecoder', 'TextEncoder', 'console', 'setTimeout', 'clearTimeout', 'Date', 'BigInt', 'RegExp', 'Symbol',
    'encodeURIComponent', 'decodeURIComponent', 'requestAnimationFrame', 'cancelAnimationFrame', 'fetch', 'URL',
    'structuredClone', 'queueMicrotask', 'performance', 'Uint16Array', 'Int8Array', 'Float64Array', 'WeakMap']);
let bad = 0;
for (const file of process.argv.slice(2)) {
    const src = readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, "''");
    const known = new Set();
    for (const m of src.matchAll(/import\s*\{([^}]*)\}/g)) for (const n of m[1].split(',')) { const p = n.trim().split(/\s+as\s+/); known.add((p[1] || p[0]).trim()); }
    for (const m of src.matchAll(/(?:function\s*\*?\s*|(?:const|let|var|class)\s+)([A-Za-z_$][\w$]*)/g)) known.add(m[1]);
    for (const m of src.matchAll(/\(([^()]*)\)\s*(?:=>|\{)/g)) for (const n of m[1].split(',')) known.add(n.trim().split(/[\s=]/)[0].replace(/^\.\.\./, ''));
    for (const m of src.matchAll(/(?:const|let|var)\s*\{([^}]*)\}/g)) for (const n of m[1].split(',')) known.add(n.trim().split(/[\s:=]/).pop());
    for (const m of src.matchAll(/^\s+(?:static\s+|async\s+|get\s+|set\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)) known.add(m[1]);
    const seen = new Set();
    for (const m of src.matchAll(/(^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
        const name = m[2];
        if (known.has(name) || GLOBALS.has(name) || seen.has(name)) continue;
        seen.add(name);
        console.log(`${file}: ${name}`);
        bad++;
    }
}
process.exit(bad ? 1 : 0);
