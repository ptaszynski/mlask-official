/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * JavaScript version 0.5.1: the test of the demo page.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

// Tests the demo page (index.html) in Chromium: the download, the examples, the marks in the text, the two languages,
// the work without a network connection, and that the page asks no other server.
//
//   npm install --no-save playwright && npx playwright install chromium
//   node js/tools/test_page.js
//
// js/tools/compare.py compares the results of the program with the Python package.
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright'); // require also finds a global installation

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FOLDER = '/mlask-official/'; // the folder of the page on GitHub Pages
const FILES = ['js/data/ipadic.bin.gz', 'js/data/lexicon.json'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };

// The emotions of the examples in index.html, in their order
const EXAMPLES = { ja: ['喜び', '驚き', '恐れ', '喜び 好き', ''], en: ['joy', 'surprise', 'fear', 'joy affection', ''] };
// Texts with marks that are difficult to place. The page must show every text without a change.
const TEXTS = [
  'わーい！！やったー(^o^)／ 試合に勝って、とても嬉しいけど、疲れて悲しくなったよ…。', '楽しくなかった。でも、嫌いじゃない！', '😊嬉しい😊😊 𠮷野家で(´；ω；｀)泣いた',
  '（ﾟДﾟ;）えっ！？びっくりした〜〜〜〜', '  好き  \n\n大好き！！！！！！', '<b>嬉しい</b> & "悲しい" (T_T) {emotions}', 'ヽ(`Д´)ﾉ(｡･ω･｡)＼(^o^)／', 'a', '。',
];

// The valence and the activation of three texts, in English and in Japanese
const VALUES = [
  ['a text with joy and disgust', '嬉しいけど、嫌だ', ['Positive or negative', 'Active or passive'], ['ポジティブまたはネガティブ', '活性または非活性']],
  ['an emotive text without a known emotion', 'えっ！？', [], []],
  ['a neutral text', '今日は月曜日です。', ['Neutral', 'Neutral'], ['中立', '中立']],
];

let failures = 0;
function expect(what, value, wanted) {
  const good = JSON.stringify(value) === JSON.stringify(wanted);
  failures += !good;
  console.log(good ? `ok    ${what}` : `WRONG ${what}: ${JSON.stringify(value)} instead of ${JSON.stringify(wanted)}`);
}

const server = http.createServer((request, response) => {
  const name = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  const file = path.join(ROOT, name === FOLDER ? 'index.html' : name.slice(FOLDER.length));
  if (!name.startsWith(FOLDER) || !fs.existsSync(file)) { response.writeHead(404); return response.end(); }
  response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const own = `http://127.0.0.1:${server.address().port}${FOLDER}`;
const browser = await chromium.launch();

// Opens the page in a new browser. files has every request for a data file.
async function open({ browserLanguage = 'en-US', theme = 'light', width = 1280, scripts = true, query = '' }) {
  const phone = width < 1000;
  const context = await browser.newContext({ locale: browserLanguage, colorScheme: theme, viewport: { width, height: 844 },
    isMobile: phone, hasTouch: phone, javaScriptEnabled: scripts });
  const tab = await context.newPage();
  const errors = [], others = [], files = [];
  tab.on('pageerror', (error) => errors.push(String(error)));
  tab.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  context.on('request', (request) => {
    const address = request.url();
    if (!address.startsWith(own)) others.push(address);
    else if (address.startsWith(`${own}js/data/`)) files.push(address.slice(own.length));
  });
  await tab.goto(own + query, { waitUntil: 'networkidle' });
  const button = tab.locator('[type="submit"]'), status = tab.locator('[role="status"]');
  // Waits until the page shows the result for this text. The page has no sign for it, so the old result is removed.
  const press = async (place) => {
    await tab.evaluate(() => document.querySelector('.answer').replaceChildren());
    await place.click();
    await tab.locator('.marked').waitFor();
  };
  const emotions = () => tab.locator('.emotions .present').allTextContents().then((names) => names.join(' '));
  const shown = () => tab.evaluate(() => {
    const text = document.querySelector('.marked').cloneNode(true);
    text.querySelectorAll('.mark-label').forEach((label) => label.remove());
    return text.textContent;
  });
  return { context, tab, button, status, press, emotions, shown, errors, others, files };
}

async function test(language, options) {
  const where = `${language}, ${options.theme}, ${options.width} px`;
  const { context, tab, button, press, emotions, shown, errors, others, files } = await open(options);
  expect(`${where}: the page has the language of the browser`, await tab.evaluate(() => document.documentElement.lang), language);
  expect(`${where}: nothing is loaded before the button`, files, []);
  const size = FILES.reduce((sum, file) => sum + fs.statSync(path.join(ROOT, file)).size, 0);
  expect(`${where}: the button shows the size of the download`, /([\d.]+)\sMB/.exec(await button.textContent())[1], (size / 1048576).toFixed(1));

  const start = Date.now();
  await press(button);
  const time = Date.now() - start;
  expect(`${where}: every file is loaded once`, files.sort(), FILES);
  expect(`${where}: the progress bar knew the size of the files`, await tab.locator('progress').evaluate((bar) => bar.max), size);
  expect(`${where}: the progress bar is gone`, await tab.locator('progress').isVisible(), false);
  await tab.waitForTimeout(700);
  expect(`${where}: the result is on the screen`, await tab.locator('.marked').evaluate((text) => {
    const { top, bottom } = text.getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight;
  }), true);

  await context.setOffline(true);
  const found = [];
  for (const example of await tab.locator('.examples button').all()) { await press(example); found.push(await emotions()); }
  expect(`${where}: the examples have their emotions, without a network connection`, found, EXAMPLES[language]);
  const wrong = [];
  for (const text of TEXTS) {
    await tab.locator('textarea').fill(text);
    await press(button);
    const typed = await tab.locator('textarea').inputValue();
    if (await shown() !== typed) wrong.push([typed, await shown()]);
    if (await tab.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) wrong.push([typed, 'the page is too wide']);
  }
  expect(`${where}: the marks do not change the text`, wrong, []);
  expect(`${where}: the program runs without a network connection`, files.length, FILES.length);
  expect(`${where}: no request to another server`, others, []);
  expect(`${where}: no error`, errors, []);
  console.log(`      ${where}: ${(time / 1000).toFixed(1)} seconds from the button to the first result`);
  await context.close();
}

// The address can name the language, and the link to the other language keeps the text and the result.
async function languages() {
  const { context, tab, button, status, press, files } = await open({ query: '?lang=ja' });
  expect('languages: the address names the language', [await tab.locator('h1').innerText(), await button.textContent()],
    ['ML-Ask 公式', 'プログラムを読み込んで解析する（2.3\u00a0MB）']);
  expect('languages: every text is there in both languages', await tab.locator('.ja').count(),
    await tab.locator('.en').count() - await tab.locator('.translation').count());
  await tab.locator('textarea').fill('嬉しい！');
  await press(button);
  expect('languages: the result in Japanese', await status.textContent(), '見つかった感情：喜び');
  await tab.locator('.languages a:visible').click();
  expect('languages: the same result in English', [await status.textContent(), await tab.locator('textarea').inputValue(), new URL(tab.url()).search],
    ['Emotions found: joy', '嬉しい！', '?lang=en']);
  const values = () => tab.locator('.answer tr').evaluateAll((rows) => rows.map((row) => Array.from(row.children, (cell) => cell.textContent))
    .filter(([name]) => ['Valence', 'Activation', '感情極性', '活性度'].includes(name)).map(([, value]) => value));
  for (const [kind, text, ...wanted] of VALUES) {
    await tab.locator('textarea').fill(text);
    await press(button);
    const found = [];
    for (let i = 0; i < 2; i++) { found.push(await values()); await tab.locator('.languages a:visible').click(); }
    expect(`languages: the valence and the activation of ${kind}`, found, wanted);
  }
  expect('languages: the change loads no file again', files.length, FILES.length);
  await context.close();
}

// Without a connection, the page reports it, and the button works again later.
async function interrupted() {
  const { context, tab, button, status, press } = await open({});
  await context.setOffline(true);
  await button.click();
  await tab.waitForFunction(() => /did not start/.test(document.querySelector('[role="status"]').textContent));
  expect('without a connection, the page shows a message and no progress bar', await tab.locator('progress').isVisible(), false);
  await context.setOffline(false);
  await press(button);
  expect('with the connection, the same button works', await status.textContent(), 'Emotions found: joy');
  await context.close();
}

async function withoutScripts() {
  const { context, tab } = await open({ scripts: false });
  expect('without JavaScript, the page has a note and no form', [await tab.locator('.demo').isVisible(), await tab.locator('.note').isVisible()], [false, true]);
  await context.close();
}

await Promise.all([
  test('ja', { browserLanguage: 'ja-JP', theme: 'light', width: 1280 }),
  test('en', { browserLanguage: 'en-US', theme: 'dark', width: 1280 }),
  test('ja', { browserLanguage: 'ja', theme: 'dark', width: 390 }),
  test('en', { browserLanguage: 'pl-PL', theme: 'light', width: 390 }),
  languages(),
  interrupted(),
  withoutScripts(),
]);
await browser.close();
server.close();
console.log(failures ? `${failures} test(s) failed.` : 'All tests passed.');
process.exit(failures ? 1 : 0);
