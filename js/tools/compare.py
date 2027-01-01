#!/usr/bin/env python3
# ML-Ask - affect analysis system (refers to all versions and libraries of the system).
# Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
# BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
# https://github.com/ptaszynski/mlask-official
"""Compares the JavaScript version of ML-Ask with the Python package of this repository. The results must be equal.

    pip install mecab-python3 ipadic pyahocorasick
    python3 js/tools/compare.py

Run the script after every change of the JavaScript files, of the data files or of the Python package. It needs
Node.js 18 or later and takes a few seconds.

The script compares a sentence for every entry of the lexicon (4,725 sentences), and 6,000 texts in which the words are
difficult to find: with emoticons, emoji, spaces, line breaks and stretched words. The results must be equal, together
with the order of the expressions.
"""
import json
import random
import subprocess
import sys
from pathlib import Path

import ipadic

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))     # the package of this repository, not an installed one
from mlask_official import MLAskOfficial

TEMPLATES = ["昨日は{}と思った。", "なんだか{}ね！", "彼は{}らしいです。", "{}じゃなかったよ〜", "本当に{}…"]
BETWEEN = ["が", "は", "を", "に", "と", "です。", "ない", "ません", "なかった", "じゃない", "わけではない", "て", "た", "だ", "けど、",
           "！", "!!!", "？", "…", "〜〜〜", "ーーー", "っ", "ねぇ", "、", " ", "　", "\n", "\r\n", "\u2028", "", "*", "(笑)", "www", "😊",
           "👨‍👩‍👧", "❤️", "(^_^)", "(´；ω；｀)", "＼(^o^)／", "m(_ _)m", "( ﾟДﾟ)", "orz", "ﾊﾝﾊﾞｰｶﾞｰ", "2026年", "https://example.com/"]


def texts_to_compare():
    files = sorted((ROOT / "mlask_official" / "emotions").glob("*_uncoded.txt"))
    entries = [line.strip() for file in files for line in file.open(encoding="utf-8") if line.strip()]
    random.seed(1)
    sentences = [random.choice(TEMPLATES).format(entry).strip() for entry in entries]
    mixed = []
    for _ in range(6000):
        parts = [random.choice(entries) + random.choice(BETWEEN) for _ in range(random.randrange(1, 4))]
        text = random.choice(["", "", "えっ、", "うわー！", "  "]) + "".join(parts)
        if random.random() < .3:
            place = random.randrange(1, len(text))
            text = text[:place] + random.choice(["ー", "〜", text[place - 1], " "]) * random.randrange(1, 5) + text[place:]
        mixed.append(text)
    return {"test sentences": sentences, "other texts": mixed}


def in_javascript(texts):
    answer = subprocess.run(["node", Path(__file__).with_name("analyze.js")], input=json.dumps(texts).encode(),
                            stdout=subprocess.PIPE, check=True)
    return json.loads(answer.stdout)


def main():
    mlask = MLAskOfficial(ipadic.MECAB_ARGS, use_cache=False)
    good = True
    for name, texts in texts_to_compare().items():
        # As JSON, the order of the fields counts too.
        python = [json.dumps(mlask.analyze(text), ensure_ascii=False) for text in texts]
        javascript = [json.dumps(result, ensure_ascii=False) for result in in_javascript(texts)]
        different = [row for row in zip(texts, python, javascript) if row[1] != row[2]]
        print(f"{name}: {len(texts) - len(different):,} of {len(texts):,} texts have the same result")
        for text, one, other in different[:5]:
            print(f"  {text!r}\n    Python:     {one}\n    JavaScript: {other}")
        good = good and len(javascript) == len(texts) and not different
    sys.exit(0 if good else 1)


if __name__ == "__main__":
    main()
