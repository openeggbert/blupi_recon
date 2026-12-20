#!/usr/bin/env node
// Builds a self-contained static site of the JavaScript port into build/js-port/site/ (ignored by
// git): the page, its modules and styles, plus the SDL3 port's language packs it reads
// (port/languages/, port/games/sb2/languages/). Any static server over http://localhost or HTTPS
// can then serve it; no bundling, the modules are copied as they are.
//
// The GeneralUser GS SoundFont (port/third_party/generaluser-gs, its own licence) is copied only
// with --soundfont; without it the player can choose a .sf2 file in the settings.
//
//   node js_port/tools/build_site.mjs [--out DIR] [--soundfont]

import { cpSync, mkdirSync, rmSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const jsPort = resolve(here, '..');
const repo = resolve(jsPort, '..');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = resolve(outIndex >= 0 ? args[outIndex + 1] : join(repo, 'build', 'js-port', 'site'));
const withSoundFont = args.includes('--soundfont');

if (!out.startsWith(join(repo, 'build') + '/') && !args.includes('--force')) {
    console.error(`refusing to write outside ${join(repo, 'build')}/ (pass --force to insist): ${out}`);
    process.exit(2);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// The page: index.html, style.css, the ES modules. Tools, tests and docs stay out.
for (const name of ['index.html', 'style.css', 'src']) cpSync(join(jsPort, name), join(out, name), { recursive: true });
for (const name of ['LICENSE', 'README.md']) if (existsSync(join(jsPort, name))) cpSync(join(jsPort, name), join(out, name));

// The SDL3 port's language packs, where the page looks for them (port/...).
cpSync(join(repo, 'port', 'languages'), join(out, 'port', 'languages'), { recursive: true });
cpSync(join(repo, 'port', 'games', 'sb2', 'languages'), join(out, 'port', 'games', 'sb2', 'languages'), { recursive: true });

if (withSoundFont) {
    const sf2 = join(repo, 'port', 'third_party', 'generaluser-gs', 'GeneralUser-GS.sf2');
    if (!existsSync(sf2)) {
        console.error(`--soundfont: ${sf2} is missing (git submodule update --init port/third_party/generaluser-gs)`);
        process.exit(1);
    }
    mkdirSync(join(out, 'soundfont'), { recursive: true });
    cpSync(sf2, join(out, 'soundfont', 'GeneralUser-GS.sf2'));
    // Its licence and readme travel with it.
    for (const rel of ['README.md', join('documentation', 'LICENSE.txt')]) {
        const from = join(dirname(sf2), rel);
        if (!existsSync(from)) { console.error(`--soundfont: ${from} is missing`); process.exit(1); }
        cpSync(from, join(out, 'soundfont', rel.replace(/^documentation[\\/]/, '')));
    }
}

let files = 0, bytes = 0;
const walk = (dir) => {
    for (const e of readdirSync(dir)) {
        const full = join(dir, e);
        const st = statSync(full);
        if (st.isDirectory()) walk(full);
        else { files++; bytes += st.size; }
    }
};
walk(out);
writeFileSync(join(out, '.site'), `built ${new Date().toISOString()} from ${relative(out, jsPort)}\n`);
console.log(`site: ${out} (${files} files, ${(bytes / 1048576).toFixed(1)} MiB${withSoundFont ? ', with GeneralUser GS' : ''})`);
console.log(`serve it: node js_port/tools/serve.mjs --site ${relative(process.cwd(), out) || '.'}`);
