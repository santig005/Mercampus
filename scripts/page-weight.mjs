#!/usr/bin/env node
// T-208. What each public page makes a browser download at first: JavaScript
// and CSS, raw and gzip. Run it after `next build`.
//
//   node scripts/page-weight.mjs            the table
//   node scripts/page-weight.mjs --inside   also what is in each large chunk;
//                                           needs a build made with
//                                           `productionBrowserSourceMaps: true`
//
// It reads the manifests Next writes the <script> and <link> tags from, so it
// needs no server and no Clerk key. Clerk's own script is not in the build.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const BUILD = '.next';
const PAGES = {
  '/': '[locale]/(landing)',
  '/antojos': '[locale]/antojos',
  '/marketplace': '[locale]/marketplace',
  '/antojos/<id>': '[locale]/antojos/[id]',
  '/antojos/sellers/<id>': '[locale]/antojos/sellers/[id]',
  '/antojos/sellers/list': '[locale]/antojos/sellers/list',
  '/auth/login': '[locale]/auth/login',
};
const LARGE_CHUNK = 20 * 1024;

const kb = bytes => (bytes / 1024).toFixed(1);
const sizes = new Map();
function size(file) {
  if (!sizes.has(file)) {
    const content = readFileSync(path.join(BUILD, file));
    sizes.set(file, { raw: content.length, gzip: gzipSync(content).length });
  }
  return sizes.get(file);
}
const total = files =>
  [...files].reduce(
    (sum, file) => ({ raw: sum.raw + size(file).raw, gzip: sum.gzip + size(file).gzip }),
    { raw: 0, gzip: 0 }
  );

const { rootMainFiles } = JSON.parse(readFileSync(`${BUILD}/build-manifest.json`, 'utf8'));

function pageFiles(folder) {
  const sandbox = {};
  sandbox.globalThis = sandbox;
  const manifest = `${BUILD}/server/app/${folder}/page_client-reference-manifest.js`;
  runInNewContext(readFileSync(manifest, 'utf8'), sandbox);
  const { entryJSFiles, entryCSSFiles } = Object.values(sandbox.__RSC_MANIFEST)[0];
  // Every entry, error screens included: the root layout refers to them, so the
  // browser fetches their code with the page.
  const js = Object.values(entryJSFiles).flat();
  const css = Object.values(entryCSSFiles).flat();
  return { js: new Set([...rootMainFiles, ...js]), css: new Set(css.map(file => file.path)) };
}

const pages = Object.entries(PAGES).map(([url, folder]) => ({ url, ...pageFiles(folder) }));
const shared = [...pages[0].js].filter(file => pages.every(page => page.js.has(file)));

console.log('| Page | JS raw KB | JS gzip KB | CSS raw KB | CSS gzip KB |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for (const [url, js, css] of [
  ...pages.map(page => [`\`${page.url}\``, page.js, page.css]),
  ['in every page above', shared, []],
]) {
  const [j, c] = [total(js), total(css)];
  console.log(`| ${url} | ${kb(j.raw)} | ${kb(j.gzip)} | ${kb(c.raw)} | ${kb(c.gzip)} |`);
}

if (process.argv.includes('--inside')) {
  const { AnyMap, decodedMappings } = await import('@jridgewell/trace-mapping');

  // node_modules/a/... -> a; src/... stays a file.
  const owner = source => {
    const modules = source.lastIndexOf('node_modules/');
    if (modules === -1) return source.replace(/^.*\[project\]\//, '').replace(/^.*(?=src\/)/, '');
    const [scope, name] = source.slice(modules + 'node_modules/'.length).split('/');
    return scope.startsWith('@') ? `${scope}/${name}` : scope;
  };

  const all = new Set(pages.flatMap(page => [...page.js]));
  for (const file of [...all].sort((a, b) => size(b).gzip - size(a).gzip)) {
    if (size(file).raw < LARGE_CHUNK) continue;
    const users = pages.filter(page => page.js.has(file)).map(page => page.url);
    console.log(
      `\n${path.basename(file)}: ${kb(size(file).raw)} KB raw, ${kb(size(file).gzip)} KB gzip, ` +
        (users.length === pages.length ? 'every page' : users.join(' '))
    );
    const code = readFileSync(path.join(BUILD, file), 'utf8');
    const mapName = code.match(/\/\/# sourceMappingURL=(.+)\s*$/)?.[1];
    if (!mapName) continue;
    const map = new AnyMap(readFileSync(path.join(BUILD, path.dirname(file), mapName), 'utf8'));
    const lines = code.split('\n');
    const bytes = new Map();
    decodedMappings(map).forEach((segments, line) => {
      segments.forEach(([column, source], index) => {
        const end = segments[index + 1]?.[0] ?? lines[line]?.length ?? column;
        const name = source === undefined ? '(runtime)' : owner(map.sources[source] ?? '?');
        bytes.set(name, (bytes.get(name) ?? 0) + end - column);
      });
    });
    const top = [...bytes].sort((a, b) => b[1] - a[1]).filter(([, count]) => count > 1024);
    for (const [name, count] of top.slice(0, 14)) console.log(`  ${kb(count).padStart(7)}  ${name}`);
  }
}
