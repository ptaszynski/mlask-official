/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * Demo page: the language.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

// The page has all texts in both languages, and the style sheet shows the texts in the language of the page.
// The address can name the language (?lang=ja or ?lang=en). Otherwise, the page follows the language of the browser.
// This script runs before the browser draws the page.
const asked = new URLSearchParams(location.search).get('lang');
document.documentElement.lang = ['ja', 'en'].includes(asked) ? asked : /^ja\b/.test(navigator.language) ? 'ja' : 'en';
