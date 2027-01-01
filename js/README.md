# ML-Ask Official in JavaScript

This is the official JavaScript version of
[ML-Ask](https://github.com/ptaszynski/mlask-official), a program that finds
expressions of emotion in Japanese text and assigns them to ten emotions.  The
JavaScript version runs in a web browser or in Node.js, without Python and MeCab.

- 🧪 **Demo:** <https://ptaszynski.github.io/mlask-official/>
- 👥 **Authors:** Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
- ⚖️ **License:** [BSD 3-Clause](https://github.com/ptaszynski/mlask-official/blob/main/js/LICENSE)

The results are equal to the results of the Python package
[`mlask-official`](https://pypi.org/project/mlask-official/) 0.5.1 with its
default settings.  We compared the two versions on 10,725 texts (see
[Tests](#tests)).

## Installation and use

```bash
npm install mlask-official
```

```js
import { MLAskOfficial } from 'mlask-official';

const mlask = await MLAskOfficial.load();
const result = mlask.analyze('彼のことは嫌いではない！');
console.log(result.valence);                // POSITIVE
console.log(Object.keys(result.emotion));   // ['yorokobi', 'suki']
```

The program needs Node.js 18 or later, or a web browser from May 2023 or later.
`load()` loads the two data files of the package (2.5 MB).  After that, the
program works without a server, so the texts stay in the browser.  The package
also contains types for TypeScript.

### Web pages made with a build tool

The program above also works in web pages.  Some build tools need a setting to
find the two data files:

| Build tool             | Setting |
|------------------------|---------|
| webpack 5, Vite 8      | no setting |
| Vite 7 and older       | `optimizeDeps: { exclude: ['mlask-official'] }` in `vite.config.js` |
| Next.js                | no setting for the browser, and `serverExternalPackages: ['mlask-official']` in `next.config.js` for the server |
| Rollup                 | the plugin `@web/rollup-plugin-import-meta-assets` |
| esbuild and others     | the option `data` (see below) |

With esbuild and other build tools, copy the folder
`node_modules/mlask-official/data` to your web server, and write the address of
the copied folder in the program:

```js
const mlask = await MLAskOfficial.load({ data: '/mlask-data' });
```

### Web pages without a build tool

```html
<script type="module">
  import { MLAskOfficial } from 'https://ptaszynski.github.io/mlask-official/js/mlask.js';

  const mlask = await MLAskOfficial.load();
  console.log(mlask.analyze('彼のことは嫌いではない！').valence);   // POSITIVE
</script>
```

You can also copy the files of the package to your own web server.  As the
license requires, please keep the license files and the notices at the top of the
program files.

## Result

`analyze(text)` returns an object with the same fields as in Python:

| Field            | Content |
|------------------|---------|
| `text`           | the text after normalization: full-width `！` and `？`, and at most two equal characters in a row |
| `emoticon`       | a list with the emoticon, or `null` |
| `intension`      | the number of intensifiers |
| `intensifier`    | the intensifiers by type: `emotemes`, `interjections`, `emotikony` |
| `emotive`        | `true` if the text has an intensifier |
| `emotion`        | the emotive expressions by emotion, or `null` |
| `valence`        | `POSITIVE`, `mostly_POSITIVE`, `POS_or_NEG`, `mostly_NEGATIVE`, `NEGATIVE` or `NEUTRAL` |
| `activation`     | `ACTIVE`, `mostly_ACTIVE`, `ACT_or_PAS`, `mostly_PASSIVE`, `PASSIVE` or `NEUTRAL` |
| `representative` | the [representative emotion](https://github.com/ptaszynski/mlask-official#representative-emotion) and its expressions |

In the lists of expressions, `*CVS` marks an expression with a negation after it,
while `≈` marks a similar entry of the dictionary.

The ten emotions are `yorokobi` (joy), `suki` (affection), `yasu` (relief),
`takaburi` (excitement), `odoroki` (surprise), `haji` (shame), `aware` (sadness),
`iya` (disgust), `kowa` (fear) and `ikari` (anger).

The program returns `POS_or_NEG` (positive or negative) if a text contains as many
positive as negative emotions, or only emotions that can be both: excitement,
surprise and shame.  In the same way, the program returns `ACT_or_PAS` (active or
passive) if a text contains as many active as passive emotions, or only joy,
affection and disgust, which can be both.

If the program finds no emotive expression, `emotion` is `null` and the field
`representative` is missing.  The other two fields depend on the intensifiers:

- A text without an intensifier is neutral, so `valence` and `activation` are
  `NEUTRAL`.
- A text with an intensifier is emotive, but the program could not detect its
  emotion, so the fields `valence` and `activation` are missing.

These values are new in version 0.5.1.  Version 0.5.0 returned `NEUTRAL` in place
of `POS_or_NEG` and `ACT_or_PAS`, and no value for neutral texts.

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

The npm package contains the program, the types, the data files and the licenses.
The demo page and the scripts are only in the
[repository](https://github.com/ptaszynski/mlask-official).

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

Please run these scripts in the repository after every change of the
dictionaries, of the Python package or of the JavaScript files:

```bash
pip install mecab-python3 ipadic pyahocorasick numpy
python3 js/tools/make_data.py     # makes the data files from mlask_official/
python3 js/tools/compare.py       # compares the results with the Python package
node js/tools/test_package.js     # tests the npm package (needs Playwright)
node js/tools/test_page.js        # tests the demo page (needs Playwright)
```

`compare.py` uses a sentence for each of the 4,725 entries of the lexicon, and
6,000 texts with emoticons, emoji, line breaks and stretched words.  In version
0.5.1, the results are equal for all texts.

## License and citation

The [BSD 3-Clause License](https://github.com/ptaszynski/mlask-official/blob/main/js/LICENSE)
of ML-Ask also covers the JavaScript version.  Copies and modified versions must
keep the copyright notice with the names of the authors, the conditions and the
disclaimer.  The folder `data` contains the licenses of the
[IPA dictionary](https://github.com/ptaszynski/mlask-official/blob/main/js/data/LICENSE-ipadic.txt)
and of [MeCab](https://github.com/ptaszynski/mlask-official/blob/main/js/data/LICENSE-mecab.txt).

If you use ML-Ask in your research, please cite the two papers:

> Ptaszynski, M., Dybala, P., Rzepka, R., Araki, K., & Masui, F. (2017).
> *ML-Ask: Open source affect analysis software for textual input in Japanese.*
> Journal of Open Research Software, 5(1), 16. <https://doi.org/10.5334/jors.149>

> Wang, L., Isomura, S., Ptaszynski, M., Dybala, P., Urabe, Y., Rzepka, R., &
> Masui, F. (2024). *The limits of words: expanding a word-based emotion analysis
> system with multiple emotion dictionaries and the automatic extraction of
> emotive expressions.* Applied Sciences, 14(11), 4439.
> <https://doi.org/10.3390/app14114439>
