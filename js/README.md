# ML-Ask Official in JavaScript

This folder contains the official JavaScript version of [ML-Ask](../README.md).
It analyzes Japanese text in a web browser or in Node.js.  Python and MeCab are
not needed.

- 🧪 **Demo:** <https://ptaszynski.github.io/mlask-official/>
- 👥 **Authors:** Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
- ⚖️ **License:** [BSD 3-Clause](LICENSE)

The results are equal to the results of the Python package `mlask-official`
0.5.0 with its default settings.  We compared the two versions on 10,725 texts
(see [Tests](#tests)).

## Use in a web page

```html
<script type="module">
  import { MLAskOfficial } from 'https://ptaszynski.github.io/mlask-official/js/mlask.js';

  const mlask = await MLAskOfficial.load();
  const result = mlask.analyze('彼のことは嫌いではない！');
  console.log(result.valence);                // POSITIVE
  console.log(Object.keys(result.emotion));   // ['yorokobi', 'suki']
</script>
```

`load()` downloads the two data files (2.3 MB).  After that, the program works
without a server, so the texts stay in the browser.

You can also copy the folder `js` to your own web server.  As the license
requires, please keep the license files and the notices at the top of the
program files.

## Use in Node.js

The program runs in Node.js 18 or later.

```js
import { MLAskOfficial } from './mlask-official/js/mlask.js';   // from a clone of this repository

const mlask = await MLAskOfficial.load();
console.log(mlask.analyze('腹が立って仕方がない！'));
```

## Result

`analyze(text)` returns an object with the same fields as in Python:

| Field            | Content |
|------------------|---------|
| `text`           | the text after normalization: full-width `！` and `？`, and at most two equal characters in a row |
| `emoticon`       | a list with the emoticon, or `null` |
| `intension`      | the number of intensifiers |
| `intensifier`    | the intensifiers by type: `emotemes`, `interjections`, `emotikony` |
| `emotive`        | `true` if the text has an intensifier |
| `emotion`        | the emotive expressions by [emotion class](../README.md#emotion-classes), or `null` |
| `valence`        | `POSITIVE`, `mostly_POSITIVE`, `NEUTRAL`, `mostly_NEGATIVE` or `NEGATIVE` |
| `activation`     | `ACTIVE`, `mostly_ACTIVE`, `NEUTRAL`, `mostly_PASSIVE` or `PASSIVE` |
| `representative` | the [representative emotion](../README.md#representative-emotion) and its expressions |

The last three fields are present only if `emotion` is not `null`.  In the lists
of expressions, `*CVS` marks an expression with a negation after it, and `≈`
marks a similar entry of the dictionary.

`locate(text)` returns `{ result, marks }`.  The `result` is the same as above.
The `marks` are the places of all expressions in the typed text:
`{ start, end, word, emotion }` for an emotive expression, and
`{ start, end, word, intensifier }` for an intensifier.  The demo page uses these
places to color the expressions.

## Differences from the Python package

The JavaScript version works like the Python package with its default settings:
the IPA dictionary and fuzzy matching of emotemes.  The UniDic backend, the GiNZA
pass for long-distance negation, the batch functions and the command line are
available only in Python.

## Files

| File                     | Content |
|--------------------------|---------|
| `mlask.js`               | the analysis |
| `mlask.d.ts`             | the types for TypeScript |
| `tokenizer.js`           | the division of a text into words, equal to MeCab 0.996 |
| `files.js`               | the download and the unpacking of the data files |
| `data/lexicon.json`      | the lexicon and the patterns of ML-Ask |
| `data/ipadic.bin.gz`     | the IPA dictionary (mecab-ipadic 2.7.0-20070801) in a compact form |
| `demo/`, `../index.html` | the demo page |
| `tools/`                 | scripts that make the data files and test the program |

## Tests

Please run these scripts after every change of the dictionaries, of the Python
package or of the JavaScript files:

```bash
pip install mecab-python3 ipadic pyahocorasick numpy
python3 js/tools/make_data.py     # makes the data files from mlask_official/
python3 js/tools/compare.py       # compares the results with the Python package
node js/tools/test_package.js     # tests the package in Node.js and in web pages (needs Playwright)
node js/tools/test_page.js        # tests the demo page (needs Playwright)
```

`compare.py` uses a sentence for each of the 4,725 entries of the lexicon, and
6,000 texts with emoticons, emoji, line breaks and stretched words.  In version
0.5.0, the results are equal for all texts.

## License and citation

The [BSD 3-Clause License](LICENSE) of ML-Ask also covers the JavaScript version.
Copies and modified versions must keep the copyright notice with the names of
the authors, the conditions and the disclaimer.  The folder `data` contains the
licenses of the [IPA dictionary](data/LICENSE-ipadic.txt) and of
[MeCab](data/LICENSE-mecab.txt).

If you use ML-Ask in your research, please cite the
[two papers](../README.md#citation).
