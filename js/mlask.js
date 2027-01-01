/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * JavaScript version 0.5.1: the analysis.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

// The analysis of the Python package mlask-official 0.5.1 (mlask_official/_analyzer.py) with its default settings.
//
//   import { MLAskOfficial } from './mlask.js';
//   const mlask = await MLAskOfficial.load();
//   mlask.analyze('彼のことは嫌いではない！').valence      // POSITIVE
//
// js/README.md explains the use, and js/tools/compare.py compares the results with the Python package.
import { read } from './files.js';
import { Tokenizer } from './tokenizer.js';

const LONG_ROW = /([^\n])\1{2,}/gu;
const INTERJECTION = /感動|フィラー/;
const ENDING_NE = /^[てね][えぇ]$/;
// Python divides the output of MeCab into lines at these characters too.
const LINE_BREAKS = /[\n\r\x0b\x0c\x1c-\x1e\x85\u2028\u2029]/;
// Words that belong to the word before them: 楽しかっ + た, 怒ら + れ + た, 嬉しく + て
const ENDINGS = { 助動詞: /./, 助詞: /^[てで]$/, 動詞: /^(?:れる|られる|せる|させる)$/ };

const size = (text) => Array.from(text).length;
const plain = (label) => label.split('*CVS').join('').split('≈').join('');

const belongs = (token, before) => token.start === before.end && ENDINGS[token.pos]?.test(token.known ? token.base : token.surface);

// The place of the end of every word in the joined words
function endsOf(words) {
  let end = 0;
  return words.map((word) => end += size(word));
}

// A text with the place of every character (Python counts characters, JavaScript counts code units)
class Characters {
  constructor(text) {
    this.text = text;
    this.places = [];
    let place = 0;
    for (const character of text) { this.places.push(place); place += character.length; }
    this.length = this.places.length;
    this.places.push(place);
  }
  slice(start, end = this.length) {
    return this.text.slice(this.places[Math.min(start, this.length)], this.places[Math.min(end, this.length)]);
  }
}

function index(entries) {
  const words = new Map();
  let longest = 0;
  for (const [key, values] of entries) { words.set(key, values); longest = Math.max(longest, size(key)); }
  return { words, longest };
}

export class MLAskOfficial {
  // Loads the two data files. data is the address of another folder with these files, and report(bytes) gets the size
  // of every part that arrives. Build tools such as webpack and Vite find the files only if the program has the whole
  // address of each file, so the addresses in the last line are not made from parts.
  static async load({ data, report = () => {} } = {}) {
    const files = data
      ? ['ipadic.bin.gz', 'lexicon.json'].map((name) => String(data).replace(/\/*$/, '/') + name)
      : [new URL('./data/ipadic.bin.gz', import.meta.url), new URL('./data/lexicon.json', import.meta.url)];
    const [dictionary, lexicon] = await Promise.all(files.map((file) => read(file, report)));
    return new MLAskOfficial(JSON.parse(new TextDecoder().decode(lexicon)), new Tokenizer(dictionary));
  }

  constructor(lexicon, tokenizer) {
    this.lexicon = lexicon;
    this.tokenizer = tokenizer;
    this.full = index(lexicon.full);
    this.content = index(lexicon.content);
    this.emotemes = index(lexicon.emotemes.map((word) => [word, word]));
    this.contentPos = new Set(lexicon.content_pos);
    this.brackets = new Set(lexicon.brackets);
    this.emoticon = new Set(lexicon.emoticon);
    this.negation = new RegExp('^(?:' + lexicon.negation + ')', 'u');
  }

  // The result has the same fields, in the same order, as the result of analyze() in Python.
  analyze(text) {
    return this.locate(text).result;
  }

  // The same result, and the places of all expressions in the typed text, together with their endings:
  // { start, end, word, emotion } for an emotive expression, { start, end, word, intensifier } for an intensifier
  locate(typed) {
    const { text, places } = this.normalize(typed);
    const words = this.divide(text);
    const emoticon = this.findEmoticon(text);
    const marks = [];
    // From places in the normalized text to places in the typed text
    const mark = (start, end, kind) => marks.push({ start: places[start], end: places[end], ...kind });

    const intensifier = this.findEmotemes(words, emoticon, mark);
    const emotion = this.findEmotions(words, mark);
    const result = {
      text,
      emoticon: emoticon ? [emoticon.word] : null,
      intension: Object.values(intensifier).reduce((sum, list) => sum + list.length, 0),
      intensifier,
      emotive: Object.keys(intensifier).length > 0,
      emotion,
    };
    if (emotion) {
      result.valence = this.balance(emotion, 'valence', 'P', 'N', 'POSITIVE', 'NEGATIVE', 'POS_or_NEG');
      result.activation = this.balance(emotion, 'activation', 'A', 'P', 'ACTIVE', 'PASSIVE', 'ACT_or_PAS');
      result.representative = this.representative(emotion);
    } else if (!result.emotive) {
      // Without an emotive expression and an intensifier, the text is neutral. If the text is emotive, its emotion is unknown.
      result.valence = 'NEUTRAL';
      result.activation = 'NEUTRAL';
    }
    return { result, marks };
  }

  // Full-width exclamation and question marks, and at most two equal characters in a row
  normalize(typed) {
    const wide = typed.replace(/!/g, '！').replace(/\?/g, '？');
    let text = '', last = 0;
    const places = [];
    const copy = (end) => { for (; last < end; last++) { text += wide[last]; places.push(last); } };
    for (const row of wide.matchAll(LONG_ROW)) {
      copy(row.index + 2 * row[1].length);
      last = row.index + row[0].length;
    }
    copy(wide.length);
    places.push(wide.length);
    return { text, places };
  }

  // The words with their basic forms, and the text without interjections
  divide(text) {
    const words = { basic: [], tokens: [], content: [], contentIndex: [], interjections: [], rest: '', restPlaces: [] };
    for (const token of this.tokenizer.tokenize(text)) {
      const surface = token.surface.split(LINE_BREAKS).pop();
      if (surface === 'EOS') continue;
      const basic = token.known && token.base !== '*' ? token.base : surface;
      if (this.contentPos.has(token.pos)) {
        words.content.push(basic);
        words.contentIndex.push(words.basic.length);
      }
      words.basic.push(basic);
      words.tokens.push(token);
      if (INTERJECTION.test(token.pos) || ENDING_NE.test(surface)) {
        words.interjections.push({ word: surface, token });
      } else {
        for (let i = 0; i < surface.length; i++) words.restPlaces.push(token.end - surface.length + i);
        words.rest += surface;
      }
    }
    words.all = new Characters(words.basic.join('').split('*').join(''));
    return words;
  }

  // The first bracket with at least three characters after it that can belong to an emoticon
  findEmoticon(text) {
    const characters = Array.from(text);
    for (let i = 0, place = 0; i < characters.length; place += characters[i].length, i++) {
      if (!this.brackets.has(characters[i])) continue;
      let end = i + 1;
      while (end < characters.length && this.emoticon.has(characters[end])) end++;
      if (end - i <= 3) continue;
      const word = characters.slice(i, end).join('');
      return { word, start: place, end: place + word.length };
    }
    return null;
  }

  findEmotemes(words, emoticon, mark) {
    const found = {};
    const text = new Characters(words.rest), emotemes = [];
    this.search(this.emotemes, text, (start, end, word) => {
      emotemes.push(word);
      const first = text.places[start], last = text.places[end] - 1;
      mark(words.restPlaces[first], words.restPlaces[last] + 1, { intensifier: 'emotemes', word });
    });
    if (emotemes.length) found.emotemes = emotemes;
    if (words.interjections.length) {
      found.interjections = words.interjections.map(({ word }) => word);
      words.interjections.forEach(({ word, token }) => mark(token.start, token.end, { intensifier: 'interjections', word }));
    }
    if (emoticon) {
      found.emotikony = [emoticon.word];
      mark(emoticon.start, emoticon.end, { intensifier: 'emotikony', word: emoticon.word });
    }
    return found;
  }

  // Calls `found` for every word of an index in the text: by the end of the word, the longest word first
  search({ words, longest }, text, found) {
    for (let end = 1; end <= text.length; end++) {
      for (let start = Math.max(0, end - longest); start < end; start++) {
        const value = words.get(text.slice(start, end));
        if (value !== undefined) found(start, end, value);
      }
    }
  }

  // The expressions of the lexicon that begin and end together with a word. after(end, word) is the place in the whole
  // text where the search for a negation begins.
  scan(lexicon, words, all, text, approximate, after) {
    const starts = new Set(), ends = new Map(), found = new Map(), spans = [];
    let place = 0;
    words.forEach((word, i) => {
      starts.add(place);
      place += size(word);
      ends.set(place, i);
    });
    this.search(lexicon, text, (start, end, entries) => {
      if (!starts.has(start) || !ends.has(end)) return;
      const from = after(end, ends.get(end));
      const negated = this.negation.exec(this.auxiliaries(all.slice(from)));
      const until = negated ? from + size(negated[0]) : 0;
      for (const [word, emotions] of entries) {
        const label = word + (approximate ? '≈' : '');
        for (const emotion of emotions) {
          for (const name of negated ? this.lexicon.negated[emotion] : [emotion]) {
            const key = this.lexicon.emotions[name];
            const text = negated ? label + '*CVS' : label;
            if (!found.has(key)) found.set(key, []);
            found.get(key).push(text);
            spans.push({ key, label: text, start, end, until });
          }
        }
      }
    });
    return { found, spans };
  }

  auxiliaries(text) {
    return this.lexicon.auxiliaries.reduce((result, [from, to]) => result.split(from).join(to), text);
  }

  findEmotions(words, mark) {
    // First pass: the basic forms of all words
    const { found, spans } = this.scan(this.full, words.basic, words.all, words.all, false, (end) => end);

    // Second pass: only the content words. A negation is searched after the last of them in the whole text.
    const ends = endsOf(words.basic);
    const content = new Characters(words.content.join(''));
    const second = this.scan(this.content, words.content, words.all, content, true, (end, word) => ends[words.contentIndex[word]]);
    const known = new Set();
    found.forEach((labels) => labels.forEach((label) => known.add(plain(label))));
    const added = [];
    second.found.forEach((labels, key) => {
      for (const label of labels) {
        const word = plain(label);
        if (known.has(word)) continue;
        if ([...known].some((other) => word.startsWith(other) && size(word) - size(other) <= 2)) continue;
        if (!found.has(key)) found.set(key, []);
        found.get(key).push(label);
        known.add(word);
        added.push(key + ' ' + label);
      }
    });

    // The places of the expressions in the text. They include the negation or the ending of the word.
    const { tokens } = words;
    const all = endsOf(words.basic.map((word) => word.split('*').join(''))), contentEnds = endsOf(words.content);
    const place = ({ key, label, until }, first, last) => {
      while (tokens[last + 1] && (all[last] < until || belongs(tokens[last + 1], tokens[last]))) last++;
      mark(tokens[first].start, tokens[last].end, { emotion: key, word: label });
    };
    const word = (list, position) => list.findIndex((end) => end >= position);
    spans.forEach((span) => place(span, word(all, span.start + 1), word(all, span.end)));
    second.spans.filter((span) => added.includes(span.key + ' ' + span.label)).forEach(({ start, end, ...span }) =>
      place(span, words.contentIndex[word(contentEnds, start + 1)], words.contentIndex[word(contentEnds, end)]));
    return found.size ? Object.fromEntries(found) : null;
  }

  // The balance of the emotions: POSITIVE, mostly_POSITIVE, POS_or_NEG (positive or negative) and so on
  balance(emotions, table, first, second, firstName, secondName, eitherName) {
    const kinds = Object.keys(emotions).map((name) => this.lexicon[table][this.lexicon.emotions.indexOf(name)]);
    const one = kinds.filter((kind) => kind === first).length, other = kinds.filter((kind) => kind === second).length;
    if (one === other) return eitherName;
    return (one && other ? 'mostly_' : '') + (one > other ? firstName : secondName);
  }

  // The emotion whose first expression is the longest
  representative(emotions) {
    const lengths = Object.values(emotions).map((labels) => size(plain(labels[0])));
    return Object.entries(emotions)[lengths.indexOf(Math.max(...lengths))];
  }
}
