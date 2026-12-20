// Shared helpers of the Node tests: the repository's paths and the player-data folders the tests
// read (build/cna-data/<target>, never committed; tests that need one skip without it).
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const jsPort = join(dirname(fileURLToPath(import.meta.url)), '..');
export const repo = join(jsPort, '..');
export const golden = join(repo, 'port', 'tests', 'golden');
export const dataDir = (folder) => process.env['BLUPI_DATA_' + folder.toUpperCase().replace(/-/g, '_')] || join(repo, 'build', 'cna-data', folder);
export const hasData = (folder) => existsSync(dataDir(folder)) &&
    readdirSync(dataDir(folder)).some((name) => name.toLowerCase() === 'data');

/** Every file of a folder (links followed) as the page's import gives them: {path, size, bytes()}. */
export function folderFiles(root) {
    const out = [];
    const visit = (dir) => {
        for (const name of readdirSync(dir)) {
            const abs = join(dir, name);
            const st = statSync(abs);
            if (st.isDirectory()) visit(abs);
            else out.push({ path: relative(root, abs).split('\\').join('/'), size: st.size, bytes: () => new Uint8Array(readFileSync(abs)) });
        }
    };
    visit(root);
    return out;
}

export const readPack = (name) => readFileSync(join(repo, 'port', name), 'utf8');
