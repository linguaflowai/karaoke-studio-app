// Erzeugt src/legal/generatedLicenses.ts aus dem tatsaechlichen Produktions-Abhaengigkeitsbaum (node_modules).
// Aufruf im Workflow nach "npm install": node scripts/generate-licenses.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const OUT = path.join(root, 'src', 'legal', 'generatedLicenses.ts');
const MAX_TEXT = 40000;

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const rootPkg = readJson(path.join(root, 'package.json'));

const findPkgDir = (name, fromDir) => {
  let dir = fromDir;
  for (;;) {
    const cand = path.join(dir, 'node_modules', name);
    if (fs.existsSync(path.join(cand, 'package.json'))) return cand;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
};

const licenseOf = (pkg) => {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license && typeof pkg.license.type === 'string') return pkg.license.type;
  if (Array.isArray(pkg.licenses)) {
    return pkg.licenses.map((l) => (typeof l === 'string' ? l : l.type)).filter(Boolean).join(' OR ');
  }
  return 'UNKNOWN';
};

const urlOf = (pkg) => {
  let u = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url || pkg.homepage || '';
  u = String(u).replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '');
  if (/^github:/.test(u)) u = `https://github.com/${u.slice(7)}`;
  if (/^[\w.-]+\/[\w.-]+$/.test(u)) u = `https://github.com/${u}`;
  return u;
};

const authorOf = (pkg) =>
  typeof pkg.author === 'string' ? pkg.author.replace(/\s*[<(].*$/, '') : pkg.author?.name || '';

const readTextFiles = (dir) => {
  let files = [];
  try {
    files = fs.readdirSync(dir);
  } catch {
    return '';
  }
  const pick = (re) => files.filter((f) => re.test(f)).sort();
  const main = [...pick(/^licen[sc]e(\.|$)/i), ...pick(/^copying(\.|$)/i)];
  const notice = pick(/^notice(\.|$)/i);
  const parts = [];
  for (const f of [...main.slice(0, 1), ...notice.slice(0, 1)]) {
    const full = path.join(dir, f);
    try {
      if (fs.statSync(full).isFile()) parts.push(fs.readFileSync(full, 'utf8').trim());
    } catch {
      // Datei nicht lesbar
    }
  }
  return parts.join('\n\n----- NOTICE -----\n\n').slice(0, MAX_TEXT);
};

const MIT_BODY =
  'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.';

const copyrightOf = (text, pkg) => {
  const m = text.split(/\r?\n/).find((l) => /^\s*(copyright|\(c\)|©)/i.test(l));
  if (m) return m.trim();
  const a = authorOf(pkg);
  return a ? `Copyright (c) ${a}` : '';
};

const packages = new Map();
const queue = [];
const enqueue = (name, fromDir) => {
  const dir = findPkgDir(name, fromDir);
  if (dir && !packages.has(dir)) {
    packages.set(dir, null);
    queue.push(dir);
  }
};

for (const name of Object.keys(rootPkg.dependencies || {})) enqueue(name, root);

while (queue.length) {
  const dir = queue.shift();
  let pkg;
  try {
    pkg = readJson(path.join(dir, 'package.json'));
  } catch {
    continue;
  }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.optionalDependencies || {}) };
  for (const name of Object.keys(deps)) enqueue(name, dir);
  packages.set(dir, pkg);
}

const texts = [];
const textIndex = new Map();
const entries = [];
const missing = [];

for (const [dir, pkg] of packages) {
  if (!pkg || !pkg.name) continue;
  const license = licenseOf(pkg);
  let text = readTextFiles(dir);
  if (!text) {
    if (/^MIT$/i.test(license)) {
      text = `MIT License\n\n${copyrightOf('', pkg) || `Copyright (c) ${pkg.name} contributors`}\n\n${MIT_BODY}`;
    } else {
      text = `${license}\n\n${urlOf(pkg)}`;
      missing.push(`${pkg.name}@${pkg.version} (${license})`);
    }
  }
  let ti = textIndex.get(text);
  if (ti === undefined) {
    ti = texts.length;
    texts.push(text);
    textIndex.set(text, ti);
  }
  entries.push({ n: pkg.name, v: pkg.version || '', l: license, c: copyrightOf(text, pkg), u: urlOf(pkg), t: ti });
}

entries.sort((a, b) => a.n.localeCompare(b.n) || a.v.localeCompare(b.v));

const out = `// Automatisch erzeugt von scripts/generate-licenses.mjs. Nicht von Hand aendern.
export interface GeneratedLicense {
  n: string;
  v: string;
  l: string;
  c: string;
  u: string;
  t: number;
}

export const GENERATED_LICENSES_AT: string | null = ${JSON.stringify(new Date().toISOString())};
export const GENERATED_LICENSE_TEXTS: string[] = ${JSON.stringify(texts)};
export const GENERATED_LICENSES: GeneratedLicense[] = ${JSON.stringify(entries)};
`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out);
console.log(`Lizenzen erfasst: ${entries.length} Pakete, ${texts.length} verschiedene Texte.`);
if (missing.length) console.log(`::warning::Ohne Lizenzdatei (nur Kurzangabe): ${missing.join(', ')}`);
