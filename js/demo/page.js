/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * Demo page: the form, the download and the result.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

import { MLAskOfficial } from '../mlask.js';
import { TEXTS } from './texts.js';

const SIZE = 2451762; // bytes of the two data files together (js/tools/test_page.js checks the number)

const page = document.documentElement;
const form = document.querySelector('form');
const button = form.querySelector('[type="submit"]');
const result = document.querySelector('.result');
const status = result.querySelector('[role="status"]');
const bar = result.querySelector('progress');

let step = 'waiting', busy = false;
let mlask;  // the program, after the first press of the button
let answer; // the last text, its result and its marks

function element(name, attributes, ...content) {
  const made = document.createElement(name);
  Object.entries(attributes).forEach(([key, value]) => made.setAttribute(key, value));
  made.append(...content);
  return made;
}

// The name of an emotion behind a point in the color of the emotion
const named = (emotion, labels) => element('span', { class: 'emotion', 'data-emotion': emotion }, labels.emotions[emotion]);

// A list of elements with commas between them
const listed = (elements, labels) => elements.flatMap((item, i) => i ? [labels.comma, item] : [item]);

// The marks for the text. Expressions that overlap get one mark with all their emotions, and intensifiers side by side
// get one mark. An intensifier that overlaps with an emotive expression gets no mark of its own.
function places(marks) {
  const order = (kind) => marks.filter((mark) => mark[kind]).sort((a, b) => a.start - b.start || b.end - a.end);
  const words = [], signs = [];
  for (const { start, end, emotion } of order('emotion')) {
    const last = words.at(-1);
    if (last && start < last.end) {
      last.end = Math.max(last.end, end);
      last.emotions.add(emotion);
    } else {
      words.push({ start, end, emotions: new Set([emotion]) });
    }
  }
  for (const { start, end } of order('intensifier')) {
    const last = signs.at(-1);
    if (words.some((word) => start < word.end && end > word.start)) continue;
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else signs.push({ start, end });
  }
  return [...words, ...signs].sort((a, b) => a.start - b.start);
}

function markedText({ text, marks }, labels) {
  const parts = [];
  let last = 0;
  for (const { start, end, emotions } of places(marks)) {
    const label = emotions ? listed(Array.from(emotions, (name) => named(name, labels)), labels) : [labels.intensifier];
    parts.push(text.slice(last, start), element('mark', { class: emotions ? 'emotive' : 'intensifier' },
      text.slice(start, end), element('span', { class: 'mark-label', lang: page.lang }, ' ', ...label)));
    last = end;
  }
  return element('p', { class: 'marked', lang: 'ja' }, ...parts, text.slice(last));
}

function table({ result: { emotion, representative, valence, activation, intensifier } }, labels) {
  // 嫌い*CVS is an expression with a negation after it. 泣いても≈ is a similar entry of the dictionary.
  const word = (label) => label.replace('*CVS', labels.negated).replace('≈', labels.similar);
  const rows = Object.entries(emotion || {}).map(([name, words]) => [named(name, labels), words.map(word).join(labels.comma)]);
  if (representative) rows.push([labels.representative, named(representative[0], labels)]);
  if (valence) rows.push([labels.valence, labels.values[valence]], [labels.activation, labels.values[activation]]);
  rows.push([labels.intensifiers, Object.values(intensifier).flat().join(labels.comma) || labels.no_intensifiers]);
  return element('table', {}, element('tbody', {}, ...rows.map(([name, value]) =>
    element('tr', {}, element('th', { scope: 'row' }, name), element('td', {}, value)))));
}

// Writes the state of the demo in the language of the page
function show() {
  const labels = TEXTS[page.lang];
  const present = Object.keys(answer?.result.emotion || {});
  button.textContent = mlask ? labels.analyze : labels.load.replace('{size}', `${(SIZE / 1048576).toFixed(1)}\u00a0MB`);
  bar.hidden = step !== 'loading' && step !== 'starting';
  bar.setAttribute('aria-label', labels.loading);
  status.textContent = step !== 'ready' ? labels[step]
    : present.length ? labels.found.replace('{emotions}', present.map((name) => labels.emotions[name]).join(labels.comma))
    : answer.result.emotive ? labels.emotive : labels.none;
  result.querySelector('.answer').replaceChildren(...answer ? [markedText(answer, labels), table(answer, labels)] : []);
  result.querySelector('.emotions').replaceChildren(...Object.keys(labels.emotions).map((name) =>
    element('li', present.includes(name) ? { class: 'present' } : {}, named(name, labels))));
}

function change(next) {
  step = next;
  show();
}

async function load() {
  let loaded = 0;
  bar.max = SIZE;
  bar.value = 0;
  change('loading');
  return MLAskOfficial.load({
    report(bytes) {
      loaded += bytes;
      bar.value = loaded;
      if (loaded < SIZE) return;
      bar.removeAttribute('value'); // The files are here, and the program starts.
      change('starting');
    },
  });
}

// On a phone, the result is below the form.
function scroll() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  result.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
}

async function run() {
  if (busy) return;
  busy = true;
  try {
    if (!mlask) { scroll(); mlask = await load(); }
    const text = form.elements.text.value;
    answer = { text, ...mlask.locate(text) };
    change('ready');
  } catch (error) {
    console.error(error);
    change('error');
  }
  busy = false;
  scroll();
}

form.addEventListener('submit', (event) => { event.preventDefault(); run(); });

// An example fills the text field. The program is loaded only with the button.
form.querySelectorAll('.examples button').forEach((example) => example.addEventListener('click', () => {
  form.elements.text.value = example.value;
  if (mlask) run();
}));

// The other language: the text and the result stay on the page.
document.querySelectorAll('.languages a').forEach((link) => link.addEventListener('click', (event) => {
  event.preventDefault();
  history.replaceState(null, '', link.href);
  page.lang = link.hreflang;
  show();
}));

show();
document.querySelector('.demo').hidden = false;
