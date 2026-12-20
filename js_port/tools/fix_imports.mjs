#!/usr/bin/env node
// Maintains the constant/table import block of hand-written game modules.
//
// Game modules use the historical constant names (LXIMAGE, WM_PHASE_PLAY, table_blupi...) as
// bare identifiers. This tool scans a module for identifiers that the game's generated
// constants.js / tables.js export (names starting with an upper-case letter, and table_*), and
// rewrites the block between "// @imports-begin" and "// @imports-end" with the import lines.
//
//   node js_port/tools/fix_imports.mjs js_port/src/games/sb1/*.js

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

function exportsOf(file) {
    if (!existsSync(file)) return new Set();
    const text = readFileSync(file, 'utf8');
    return new Set([...text.matchAll(/^export const (\w+)/gm)].map((m) => m[1]));
}

function stripStringsAndComments(text) {
    return text
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/\/\/.*$/gm, ' ')
        .replace(/'(?:\\.|[^'\\])*'/g, "''")
        .replace(/"(?:\\.|[^"\\])*"/g, '""')
        .replace(/`(?:\\.|[^`\\])*`/g, '``');
}

for (const file of process.argv.slice(2)) {
    const text = readFileSync(file, 'utf8');
    const begin = text.indexOf('// @imports-begin');
    const end = text.indexOf('// @imports-end');
    if (begin < 0 || end < 0) continue;
    // The game folder is the one holding generated/.
    let dir = dirname(file);
    while (!existsSync(join(dir, 'generated')) && dir !== dirname(dir)) dir = dirname(dir);
    const constants = exportsOf(join(dir, 'generated', 'constants.js'));
    const tables = exportsOf(join(dir, 'generated', 'tables.js'));
    const body = stripStringsAndComments(text.slice(0, begin) + text.slice(end));
    const declared = new Set([...body.matchAll(/\b(?:const|let|var|function|class)\s+(\w+)/g)].map((m) => m[1]));
    const used = new Set([...body.matchAll(/(?<![.\w$])([A-Za-z_]\w*)\b/g)].map((m) => m[1]));
    const pick = (set, test) => [...used].filter((n) => set.has(n) && test(n) && !declared.has(n)).sort();
    const c = pick(constants, (n) => /^[A-Z]/.test(n));
    const t = pick(tables, (n) => n.startsWith('table_'));
    let rel = relative(dirname(file), join(dir, 'generated'));
    if (!rel.startsWith('.')) rel = './' + rel;
    const lines = ['// @imports-begin'];
    const wrapList = (names) => {
        const out = [];
        let line = '    ';
        for (const n of names) {
            if (line.length + n.length + 2 > 100) { out.push(line.trimEnd()); line = '    '; }
            line += n + ', ';
        }
        if (line.trim()) out.push(line.trimEnd());
        return out.join('\n');
    };
    if (c.length) lines.push(`import {\n${wrapList(c)}\n} from '${rel}/constants.js';`);
    if (t.length) lines.push(`import {\n${wrapList(t)}\n} from '${rel}/tables.js';`);
    const next = text.slice(0, begin) + lines.join('\n') + '\n' + text.slice(end);
    if (next !== text) {
        writeFileSync(file, next);
        console.log(`${file}: ${c.length} constants, ${t.length} tables`);
    }
}
