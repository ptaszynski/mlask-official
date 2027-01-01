/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * JavaScript version 0.5.1: the test of the npm package.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

// Installs the npm package in an empty folder and tests it in Node.js, with TypeScript, and in web pages made with
// webpack, Vite, Rollup and esbuild, which are opened in Chromium. The script takes about a minute.
//
//   npm install --no-save playwright && npx playwright install chromium
//   node js/tools/test_package.js [PACKAGE]
//
// PACKAGE is a file made with npm pack, or a version on npm, for example mlask-official@0.5.1. Without it, the script
// packs the folder js.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const { chromium } = createRequire(import.meta.url)('playwright'); // require also finds a global installation

const TOOLS = ['webpack', 'webpack-cli', 'vite', 'rollup', '@rollup/plugin-node-resolve', '@web/rollup-plugin-import-meta-assets', 'esbuild', 'typescript'];
const CONTENT = ['LICENSE', 'README.md', 'data/LICENSE-ipadic.txt', 'data/LICENSE-mecab.txt', 'data/ipadic.bin.gz', 'data/lexicon.json',
  'files.js', 'mlask.d.ts', 'mlask.js', 'package.json', 'tokenizer.js'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json' };

const RESULT = 'POSITIVE yorokobi,suki';
const program = (options = '') => `import { MLAskOfficial } from 'mlask-official';
const mlask = await MLAskOfficial.load(${options});
const result = mlask.analyze('彼のことは嫌いではない！');
const answer = result.valence + ' ' + Object.keys(result.emotion);
`;
const FILES = {
  'package.json': '{ "name": "test", "version": "1.0.0", "private": true }',
  'node.mjs': `${program()}console.log(answer);`,
  'node.cjs': "require('mlask-official').MLAskOfficial.load().then((mlask) => console.log(mlask.analyze('腹が立つ').valence));",
  'page.js': `${program()}document.title = answer;`,
  // esbuild does not copy the data files, so the page names their folder.
  'page-data.js': `${program("{ data: 'mlask-data' }")}document.title = answer;`,
  'index.html': '<!DOCTYPE html><html lang="ja"><title>-</title><script type="module" src="/page.js"></script></html>',
  'types.mts': `import { MLAskOfficial, type Emotion, type Mark, type Result } from 'mlask-official';
const mlask: MLAskOfficial = await MLAskOfficial.load({ data: new URL('https://example.com/data/'), report: (bytes: number) => bytes });
const result: Result = mlask.analyze('嬉しい');
// @ts-expect-error An emotive text without a known emotion has no valence.
const wrong: string = result.valence;
if (result.emotion) {
  const valence: 'POSITIVE' | 'mostly_POSITIVE' | 'POS_or_NEG' | 'mostly_NEGATIVE' | 'NEGATIVE' = result.valence;
  const [name, words]: [Emotion, string[]] = result.representative;
  const joy: string[] | undefined = result.emotion.yorokobi;
} else if (!result.emotive) {
  const neutral: 'NEUTRAL' = result.valence;
}
const marks: Mark[] = mlask.locate('嬉しい！').marks;
const emotions: Emotion[] = marks.flatMap((mark) => mark.emotion ? [mark.emotion] : []);
// @ts-expect-error The program is started with load().
new MLAskOfficial();
`,
  'webpack.config.cjs': `module.exports = { mode: 'production', entry: './page.js', output: { path: __dirname + '/webpack', filename: 'page.js' } };`,
  'rollup.config.mjs': `import resolve from '@rollup/plugin-node-resolve';
import { importMetaAssets } from '@web/rollup-plugin-import-meta-assets';
export default { input: 'page.js', output: { dir: 'rollup' }, plugins: [resolve({ browser: true }), importMetaAssets()] };`,
};

let failures = 0;
function expect(what, value, wanted) {
  const good = JSON.stringify(value) === JSON.stringify(wanted);
  failures += !good;
  console.log(good ? `ok    ${what}` : `WRONG ${what}: ${JSON.stringify(value)} instead of ${JSON.stringify(wanted)}`);
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'mlask-official-'));
// Returns what a command prints, also if the command fails
const run = (command, ...options) => promisify(execFile)(command, options, { cwd: folder }).then(({ stdout }) => stdout.trim(),
  (error) => `${error.stdout}${error.stderr}`.trim());

Object.entries(FILES).forEach(([name, content]) => fs.writeFileSync(path.join(folder, name), content));
let [, , name] = process.argv;
if (name && fs.existsSync(name)) name = path.resolve(name);
name ??= path.join(folder, await run('npm', 'pack', '--silent', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')));
await run('npm', 'install', '--silent', '--no-audit', '--no-fund', name, ...TOOLS);
const installed = path.join(folder, 'node_modules', 'mlask-official');
expect('the package has the right files', fs.readdirSync(installed, { recursive: true })
  .filter((file) => fs.statSync(path.join(installed, file)).isFile()).map((file) => file.split(path.sep).join('/')).sort(), CONTENT);

expect('Node.js, import', await run('node', 'node.mjs'), RESULT);
if (process.features.require_module) expect('Node.js, require', await run('node', '--no-warnings', 'node.cjs'), 'NEGATIVE');
expect('TypeScript', await run('npx', 'tsc', '--noEmit', '--strict', '--target', 'es2022', '--module', 'nodenext', 'types.mts'), '');

const server = http.createServer((request, response) => {
  const file = path.join(folder, new URL(request.url, 'http://x').pathname);
  if (!fs.existsSync(file)) { response.writeHead(404); return response.end(); }
  response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();

// Makes the page with a tool, opens it and compares its title with the result
async function page(tool, ...options) {
  const problems = [], printed = await run('npx', tool, ...options);
  const tab = await browser.newPage();
  tab.on('pageerror', (error) => problems.push(String(error)));
  fs.mkdirSync(path.join(folder, tool), { recursive: true });
  if (tool === 'esbuild') fs.cpSync(path.join(installed, 'data'), path.join(folder, tool, 'mlask-data'), { recursive: true });
  if (tool !== 'vite') fs.writeFileSync(path.join(folder, tool, 'index.html'), FILES['index.html'].replace('/page.js', 'page.js'));
  await tab.goto(`http://127.0.0.1:${server.address().port}/${tool}/index.html`);
  await tab.waitForFunction(() => document.title !== '-', null, { timeout: 10000 }).catch(() => problems.push(printed));
  expect(`a web page with ${tool}`, [await tab.title(), ...problems], [RESULT]);
}

await Promise.all([
  page('webpack'),
  page('vite', 'build', '--base', './', '--outDir', 'vite', '--logLevel', 'error'),
  page('rollup', '-c', '--silent'),
  page('esbuild', 'page-data.js', '--bundle', '--minify', '--format=esm', '--outfile=esbuild/page.js', '--log-level=error'),
]);
await browser.close();
server.close();
fs.rmSync(folder, { recursive: true });
console.log(failures ? `${failures} test(s) failed.` : 'All tests passed.');
process.exit(failures ? 1 : 0);
