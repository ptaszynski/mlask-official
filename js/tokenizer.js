/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * JavaScript version 0.5.0: the tokenizer.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 *
 * The tokenizer follows the method of MeCab 0.996 (see the file data/LICENSE-mecab.txt).
 * MeCab: Copyright (c) 2001-2008, Taku Kudo
 *        Copyright (c) 2004-2008, Nippon Telegraph and Telephone Corporation
 */

// Divides a Japanese text into words in the same way as MeCab 0.996 with the IPA dictionary.
// The names lookup and seek, and the order of all comparisons, follow tokenizer.cpp and viterbi.cpp of MeCab, because
// the order decides when two ways to divide a text have the same cost.
// js/tools/make_data.py makes the dictionary, data/ipadic.bin.gz.

const LONGEST_GROUP = 24;

// Numbers of two bytes: first all low bytes, then all high bytes
function wide(bytes) {
  const half = bytes.length / 2;
  const numbers = new Uint16Array(half);
  for (let i = 0; i < half; i++) numbers[i] = bytes[i] | bytes[half + i] << 8;
  return numbers;
}

export class Tokenizer {
  constructor(buffer) {
    const bytes = new Uint8Array(buffer);
    const length = new DataView(buffer).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
    const parts = {};
    let place = 4 + length;
    for (const [name, size] of head.parts) {
      parts[name] = bytes.subarray(place, place + size);
      place += size;
    }
    this.readWords(head, parts);
    this.readTokens(head, parts);
    this.readConnections(head, parts);
    this.readClasses(head);
  }

  // The written forms in the order of their characters. `first` is the place of the first letter of a word.
  readWords(head, { shared, rest, letters }) {
    const ranks = wide(letters);
    this.first = new Uint32Array(head.words + 1);
    for (let i = 0; i < head.words; i++) this.first[i + 1] = this.first[i] + shared[i] + rest[i];
    this.letters = new Uint16Array(this.first[head.words]);
    let place = 0, next = 0;
    for (let i = 0; i < head.words; i++) {
      const before = place - (i ? this.first[i] - this.first[i - 1] : 0);
      for (let k = 0; k < shared[i]; k++) this.letters[place++] = this.letters[before + k];
      for (let k = 0; k < rest[i]; k++) this.letters[place++] = head.alphabet.charCodeAt(ranks[next++]);
    }
    // The first word that begins with a given character or a later one
    this.begins = new Uint32Array(65537);
    let word = 0;
    for (let character = 0; character <= 65536; character++) {
      while (word < head.words && this.letters[this.first[word]] < character) word++;
      this.begins[character] = word;
    }
  }

  // The entries of every word: number for the connection, cost, part of speech, basic form
  readTokens(head, { counts, numbers, endings, costs }) {
    this.entries = new Uint32Array(head.words + 1);
    for (let i = 0; i < head.words; i++) this.entries[i + 1] = this.entries[i] + counts[i];
    const ranks = wide(numbers), sorted = wide(costs);
    this.number = new Uint16Array(head.tokens);
    this.cost = new Int16Array(head.tokens);
    this.ending = endings;
    this.endings = head.endings;
    this.pos = {};
    head.numbers.forEach((number, i) => { this.pos[number] = head.pos[i]; });
    const next = new Uint32Array(head.numbers.length + 1);
    for (const rank of ranks) next[rank + 1]++;
    for (let i = 0; i < head.numbers.length; i++) next[i + 1] += next[i];
    for (let i = 0; i < head.tokens; i++) {
      this.number[i] = head.numbers[ranks[i]];
      this.cost[i] = sorted[next[ranks[i]]++] - 32768;
    }
  }

  // The cost of the connection of two words is connections[left + size * right].
  readConnections(head, { matrix }) {
    const values = wide(matrix), size = head.size;
    this.size = size;
    this.connections = new Int16Array(values.length);
    for (let i = 0; i < values.length; i++) {
      const difference = values[i] & 1 ? -(values[i] + 1) / 2 : values[i] / 2;
      this.connections[i] = difference + (i < size ? 0 : this.connections[i - size]);
    }
  }

  // The class of every character, as in char.bin of MeCab: 18 bits for the kinds, 8 for the main kind, 4 for the
  // length, 1 for grouping, 1 for unknown words beside known ones
  readClasses(head) {
    this.classes = new Uint32Array(65536);
    head.classes.forEach(([start, value], i) => {
      this.classes.fill(value, start, i + 1 < head.classes.length ? head.classes[i + 1][0] : 65535);
    });
    // MeCab treats every character outside the first 65,535 as the character 0.
    this.classes[65535] = this.classes[0];
    this.unknown = head.unknown;
  }

  // The number of code units of the character at a place, and its class
  width(text, place) {
    return text.codePointAt(place) > 65535 ? 2 : 1;
  }

  classAt(text, place) {
    const code = text.codePointAt(place);
    return this.classes[code === undefined || code > 65535 || (code >= 0xD800 && code < 0xE000) ? 0 : code];
  }

  // The end of a row of characters in which every character has a kind in common with the character before
  seek(text, place, kind) {
    let count = 0;
    while (place < text.length) {
      const next = this.classAt(text, place);
      if (!(kind & next & 0x3FFFF)) break;
      place += this.width(text, place);
      count++;
      kind = next;
    }
    return { place, count };
  }

  // All words that can begin at a place. Spaces before the word belong to the way, but not to the word.
  lookup(text, begin) {
    const nodes = [], letters = this.letters, first = this.first;
    const start = this.seek(text, begin, this.classes[32]).place;
    if (start >= text.length) return nodes;

    let low = this.begins[text.charCodeAt(start)], high = this.begins[text.charCodeAt(start) + 1];
    for (let depth = 1; low < high; depth++) {
      if (first[low + 1] - first[low] === depth) {
        for (let entry = this.entries[low]; entry < this.entries[low + 1]; entry++) {
          nodes.push({ start, end: start + depth, number: this.number[entry], cost: this.cost[entry], entry });
        }
        low++;
      }
      if (start + depth >= text.length) break;
      const letter = text.charCodeAt(start + depth);
      low = this.search(low, high, depth, letter);
      high = this.search(low, high, depth, letter + 1);
    }

    const kind = this.classAt(text, start);
    if (nodes.length && !(kind >>> 31)) return nodes;
    const add = (end) => {
      this.unknown[kind >>> 18 & 255].forEach(([number, cost, pos]) => nodes.push({ start, end, number, cost, pos }));
    };
    let end = start + this.width(text, start), group = -1;
    if (kind >>> 30 & 1) {
      const row = this.seek(text, end, kind);
      if (row.count <= LONGEST_GROUP) add(row.place);
      group = row.place;
    }
    for (let i = 1; i <= (kind >>> 26 & 15) && end <= text.length && end !== group; i++) {
      add(end);
      if (!(kind & this.classAt(text, end) & 0x3FFFF)) break;
      end += this.width(text, end);
    }
    if (!nodes.length) add(end);
    return nodes;
  }

  // The first word between low and high whose letter at a depth is not smaller than the given one
  search(low, high, depth, letter) {
    while (low < high) {
      const middle = low + high >>> 1;
      if (this.letters[this.first[middle] + depth] < letter) low = middle + 1; else high = middle;
    }
    return low;
  }

  // The way with the lowest cost through all possible words
  tokenize(text) {
    // ends[i] is a chain of the words that end at i, the last one first.
    const ends = new Array(text.length + 1).fill(null);
    ends[0] = { number: 0, total: 0, before: null, chain: null };
    const connect = (node, place) => {
      let best = null, total = Infinity;
      for (let left = ends[place]; left; left = left.chain) {
        const cost = left.total + this.connections[left.number + this.size * node.number] + node.cost;
        if (cost < total) { best = left; total = cost; }
      }
      node.before = best;
      node.total = total;
    };
    for (let place = 0; place < text.length; place++) {
      if (!ends[place]) continue;
      const nodes = this.lookup(text, place);
      for (let i = nodes.length - 1; i >= 0; i--) {
        connect(nodes[i], place);
        nodes[i].chain = ends[nodes[i].end];
        ends[nodes[i].end] = nodes[i];
      }
    }
    let last = text.length;
    while (!ends[last]) last--;
    const final = { number: 0, cost: 0 };
    connect(final, last);
    const tokens = [];
    for (let node = final.before; node.before; node = node.before) {
      const surface = text.slice(node.start, node.end);
      const known = node.entry !== undefined;
      const [cut, ending] = known ? this.endings[this.ending[node.entry]] : [0, ''];
      tokens.push({
        start: node.start, end: node.end, surface, known,
        pos: known ? this.pos[node.number] : node.pos,
        base: surface.slice(0, surface.length - cut) + ending,
      });
    }
    return tokens.reverse();
  }
}
