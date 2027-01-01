/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * JavaScript version 0.5.1: the program for the comparison.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

// Analyzes many texts, for js/tools/compare.py: a list of texts on the standard input, a list of results on the output.
import { MLAskOfficial } from '../mlask.js';

const parts = [];
for await (const part of process.stdin) parts.push(part);
const mlask = await MLAskOfficial.load();
const texts = JSON.parse(Buffer.concat(parts).toString());
process.stdout.write(JSON.stringify(texts.map((text) => mlask.analyze(text))));
