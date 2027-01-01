#!/usr/bin/env python3
# ML-Ask - affect analysis system (refers to all versions and libraries of the system).
# Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
# BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
# https://github.com/ptaszynski/mlask-official
"""Makes the data files of the JavaScript version of ML-Ask: the dictionary for the tokenizer and the lexicon.

    pip install mecab-python3 ipadic pyahocorasick numpy
    python3 js/tools/make_data.py [FOLDER]

FOLDER is js/ unless another folder is given. Run the script again after a change in mlask_official/, and then
python3 js/tools/compare.py, which compares the JavaScript version with the Python package.

data/ipadic.bin.gz   The IPA dictionary (mecab-ipadic 2.7.0-20070801) with the parts that ML-Ask needs: the written
                     form, the number for the connection, the cost, the part of speech and the basic form of every
                     word, the costs of the connections, and the classes of the characters. tokenizer.js reads the file.
data/lexicon.json    The lexicon and the patterns of ML-Ask. MeCab has already divided the entries into words.
                     mlask.js reads the file.
LICENSE              The license of ML-Ask
data/LICENSE-*.txt   The licenses of the IPA dictionary, and of MeCab, whose way to divide a text into words the
                     tokenizer follows
"""
import gzip
import json
import os
import re
import struct
import sys
import urllib.request

import ipadic
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)     # the package of this repository, not an installed one
import mlask_official._analyzer as analyzer

MECAB_LICENSE = "https://raw.githubusercontent.com/taku910/mecab/master/mecab/BSD"


# --- The compiled dictionary of MeCab -------------------------------------------------------------------------------

def read_dictionary(name):
    """The double array, the tokens and the features of a compiled dictionary (dictionary.cpp of MeCab)."""
    with open(os.path.join(ipadic.DICDIR, name), "rb") as f:
        raw = f.read()
    magic, version, _, _, _, _, da_size, token_size, feature_size, _ = struct.unpack_from("<10I", raw)
    if magic ^ len(raw) != 0xEF718F77 or version != 102:
        sys.exit(f"{name} is not a dictionary of MeCab 0.996")
    cells = np.frombuffer(raw, "<i4", da_size // 4, 72).reshape(-1, 2)
    tokens = np.frombuffer(raw, np.dtype([("left", "<u2"), ("right", "<u2"), ("pos", "<u2"), ("cost", "<i2"),
                                          ("feature", "<u4"), ("compound", "<u4")]), token_size // 16, 72 + da_size)
    return cells, tokens, raw[72 + da_size + token_size:]


def read_words(cells):
    """All written forms with the place and the number of their tokens. A cell points to its parent through check."""
    base, check = cells[:, 0].astype(np.int64), cells[:, 1].astype(np.int64)
    index = np.arange(len(base))
    leaves = index[(check == index) & (base < 0)]
    cell_of = np.zeros(len(base) + 1, np.int64)
    inner = index[(base >= 0) & ((check != 0) | (index == 0))]
    cell_of[base[inner]] = inner
    node, letters, root = leaves.copy(), [], base[0]
    while (node != root).any():
        cell = cell_of[node]
        letters.append(np.where(node == root, -1, cell - check[cell] - 1))
        node = np.where(node == root, root, check[cell])
    table = np.array(letters[::-1], np.int16).T
    words = [bytes(row[row >= 0].astype(np.uint8)).decode("utf-8") for row in table]
    values = -base[leaves] - 1
    return sorted(zip(words, (values >> 8).tolist(), (values & 255).tolist()))


def feature(features, place):
    return features[place:features.index(b"\0", place)].decode("utf-8").split(",")


def low_high(numbers):
    """Two rows of bytes, because gzip finds more repetitions in them than in pairs of bytes."""
    numbers = np.asarray(numbers).astype(np.int64)
    if numbers.min() < 0 or numbers.max() > 65535:
        sys.exit("A number does not fit into two bytes.")
    return (numbers & 255).astype(np.uint8).tobytes() + (numbers >> 8).astype(np.uint8).tobytes()


def by_frequency(values):
    """The different values, the most frequent first, and the place of every value in this list."""
    different, place, number = np.unique(np.asarray(values), return_inverse=True, return_counts=True)
    order = np.argsort(-number, kind="stable")
    rank = np.empty(len(order), np.int64)
    rank[order] = np.arange(len(order))
    return different[order], rank[place]


def zigzag(numbers):
    return np.where(numbers >= 0, 2 * numbers, -2 * numbers - 1)


def make_dictionary():
    cells, tokens, features = read_dictionary("sys.dic")
    if (tokens["left"] != tokens["right"]).any():
        sys.exit("The left and the right number of a word differ, so the format of the file does not fit.")
    words = read_words(cells)
    if sum(number for _, _, number in words) != len(tokens):
        sys.exit("Some words of the dictionary were not found.")

    # The written forms: the number of letters shared with the word before, and the other letters
    shared, rest, letters, before = [], [], [], ""
    for word, _, _ in words:
        same = len(os.path.commonprefix([word, before]))
        shared.append(same)
        rest.append(len(word) - same)
        letters += map(ord, word[same:])
        before = word
    alphabet, letters = by_frequency(letters)

    # The tokens in the order of the words
    order = np.concatenate([np.arange(first, first + number) for _, first, number in words])
    numbers = tokens["left"][order].astype(np.int64)
    pos_of, endings, ending_of = {}, {}, []
    place = 0
    for word, first, number in words:
        for token in range(first, first + number):
            fields = feature(features, int(tokens["feature"][token]))
            if len(fields) != 9:
                sys.exit(f"An entry of {word} does not have nine fields.")
            if pos_of.setdefault(int(numbers[place]), fields[0]) != fields[0]:
                sys.exit("Words with one number have different parts of speech.")
            form = word if fields[6] == "*" else fields[6]
            same = len(os.path.commonprefix([word, form]))
            ending_of.append(endings.setdefault((len(word) - same, form[same:]), len(endings)))
            place += 1
    different, ranks = by_frequency(numbers)
    costs = tokens["cost"][order].astype(np.int64)

    # The costs of the connections: matrix[left word + size * right word]. A row holds the difference to the row before.
    with open(os.path.join(ipadic.DICDIR, "matrix.bin"), "rb") as f:
        raw = f.read()
    size, height = struct.unpack_from("<2H", raw)
    matrix = np.frombuffer(raw, "<i2", size * height, 4).reshape(height, size).astype(np.int64)
    matrix = zigzag(np.diff(matrix, axis=0, prepend=np.zeros((1, size), np.int64)))

    # The classes of the characters: runs of the same value, and the entries for unknown words of every class
    with open(os.path.join(ipadic.DICDIR, "char.bin"), "rb") as f:
        raw = f.read()
    number, = struct.unpack_from("<I", raw)
    names = [raw[4 + 32 * i:36 + 32 * i].split(b"\0")[0].decode() for i in range(number)]
    classes = np.frombuffer(raw, "<u4", 0xFFFF, 4 + 32 * number).astype(np.int64)
    starts = np.flatnonzero(np.diff(classes, prepend=-1))
    unknown_cells, unknown_tokens, unknown_features = read_dictionary("unk.dic")
    unknown = {word: (first, count) for word, first, count in read_words(unknown_cells)}
    entries = []
    for name in names:
        first, count = unknown[name]
        rows = []
        for token in unknown_tokens[first:first + count]:
            fields = feature(unknown_features, int(token["feature"]))
            if len(fields) != 7 or token["left"] != token["right"]:
                sys.exit(f"An entry for unknown words ({name}) has an unexpected form.")
            rows.append([int(token["left"]), int(token["cost"]), fields[0]])
        entries.append(rows)

    parts = {
        "shared": bytes(shared),
        "rest": bytes(rest),
        "letters": low_high(letters),
        "counts": bytes(count for _, _, count in words),
        "numbers": low_high(ranks),
        "endings": bytes(ending_of),
        # The costs of all words with the same number stand together.
        "costs": low_high(costs[np.argsort(ranks, kind="stable")] + 32768),
        "matrix": low_high(matrix.ravel()),
    }
    head = {
        "name": "mecab-ipadic 2.7.0-20070801",
        "notice": "Copyright 2000, 2001, 2002, 2003 Nara Institute of Science and Technology. See LICENSE-ipadic.txt.",
        "words": len(words),
        "tokens": len(tokens),
        "size": size,
        "alphabet": "".join(map(chr, alphabet)),
        "numbers": different.tolist(),
        "pos": [pos_of[number] for number in different.tolist()],
        "endings": [list(ending) for ending in endings],
        "space": names.index("SPACE"),
        "classes": [[int(start), int(classes[start])] for start in starts],
        "unknown": entries,
        "parts": [[name, len(part)] for name, part in parts.items()],
    }
    head = json.dumps(head, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return struct.pack("<I", len(head)) + head + b"".join(parts.values())


# --- The lexicon of ML-Ask ------------------------------------------------------------------------------------------

def make_lexicon():
    tool = analyzer.MLAskOfficial(ipadic.MECAB_ARGS, use_cache=False)
    full, content = tool._compute_lemma_indices()

    def index(entries):
        return [[key, [[word, [analyzer.EMOTIONS.index(name) for name in names]] for word, names in values]]
                for key, values in entries.items()]

    # The letters of an emoticon: every character that the pattern of the package accepts
    letters = re.compile(f"[{analyzer._EMOTICON_CHARS}]")
    opening = re.compile(analyzer._BRACKET)
    characters = [chr(number) for number in range(0x110000) if not 0xD800 <= number < 0xE000]
    return {
        "name": "ML-Ask",
        "version": analyzer.__version__,
        "notice": "Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki. "
                  "BSD 3-Clause License. Every copy must keep this notice.",
        "source": "https://github.com/ptaszynski/mlask-official",
        "papers": ["https://doi.org/10.5334/jors.149", "https://doi.org/10.3390/app14114439"],
        "emotions": list(analyzer.EMOTIONS),
        "negated": [[analyzer.EMOTIONS.index(name) for name in analyzer.CVS_TABLE.get(emotion, [])]
                    for emotion in analyzer.EMOTIONS],
        "valence": [analyzer.VALENCE[emotion] for emotion in analyzer.EMOTIONS],
        "activation": [analyzer.ACTIVATION[emotion] for emotion in analyzer.EMOTIONS],
        "content_pos": sorted(analyzer._CONTENT_POS),
        "negation": analyzer.RE_CVS_SUFFIX.pattern,
        "auxiliaries": [list(pair) for pair in analyzer._AUX_LEMMA_NORMALISATIONS],
        "brackets": "".join(filter(opening.fullmatch, characters)),
        "emoticon": "".join(filter(letters.fullmatch, characters)),
        "emotemes": list(dict.fromkeys(tool.emoteme_words)),
        "full": index(full),
        "content": index(content),
    }


# --- The licenses ---------------------------------------------------------------------------------------------------

def make_licenses():
    with open(os.path.join(ROOT, "LICENSE"), "rb") as f:
        mlask = f.read()
    with open(os.path.join(ipadic.DICDIR, "COPYING"), "rb") as f:
        dictionary = re.sub(rb"[^\x00-\x7f]+\s*$", b"", f.read())     # The file ends with two bytes that are not text.
    with urllib.request.urlopen(MECAB_LICENSE, timeout=60) as answer:
        mecab = answer.read()
    return {"LICENSE": mlask, "data/LICENSE-ipadic.txt": dictionary, "data/LICENSE-mecab.txt": mecab}


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "js")
    os.makedirs(os.path.join(folder, "data"), exist_ok=True)
    data = make_dictionary()
    lexicon = (json.dumps(make_lexicon(), ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    files = {
        # Without a name and a time in the file, a new run gives the same bytes.
        "data/ipadic.bin.gz": gzip.compress(data, 9, mtime=0),
        "data/lexicon.json": lexicon,
        **make_licenses(),
    }
    for name, content in files.items():
        with open(os.path.join(folder, name), "wb") as f:
            f.write(content)
        print(f"{name}: {len(content):,} bytes")


if __name__ == "__main__":
    main()
