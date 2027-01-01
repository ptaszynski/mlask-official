/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * Demo page: the words for the button and the result.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

// {size} stands for the size of the program, and {emotions} for the names of the emotions.
export const TEXTS = {
  en: {
    load: 'Load the program and analyze ({size})',
    analyze: 'Analyze',
    waiting: 'Press the button to see the result here.',
    loading: 'Loading the program',
    starting: 'Starting the program',
    error: 'The program did not start. Please check your connection and press the button again. The program may not work in an old browser.',
    found: 'Emotions found: {emotions}',
    emotive: 'The sentence is emotive, but the program could not assign it to one of the ten emotions.',
    none: 'The program found no expression of emotion.',
    comma: ', ',
    negated: ' (negated)',
    similar: ' (similar entry)',
    representative: 'Main emotion',
    valence: 'Valence',
    activation: 'Activation',
    intensifiers: 'Intensifiers',
    intensifier: 'intensifier',
    no_intensifiers: 'No intensifier',
    values: {
      POSITIVE: 'Positive', mostly_POSITIVE: 'Mostly positive', NEGATIVE: 'Negative', mostly_NEGATIVE: 'Mostly negative',
      ACTIVE: 'Active', mostly_ACTIVE: 'Mostly active', PASSIVE: 'Passive', mostly_PASSIVE: 'Mostly passive',
      POS_or_NEG: 'Positive or negative', ACT_or_PAS: 'Active or passive', NEUTRAL: 'Neutral',
    },
    emotions: {
      yorokobi: 'joy', suki: 'affection', yasu: 'relief', takaburi: 'excitement', odoroki: 'surprise',
      haji: 'shame', aware: 'sadness', iya: 'disgust', kowa: 'fear', ikari: 'anger',
    },
  },
  ja: {
    load: 'プログラムを読み込んで解析する（{size}）',
    analyze: '解析する',
    waiting: 'ボタンを押すと、ここに結果が表示されます。',
    loading: 'プログラムを読み込んでいます。',
    starting: 'プログラムを起動しています。',
    error: 'プログラムを動かすことができませんでした。通信の状態を確認して、もう一度ボタンを押してください。古いブラウザでは動かないことがあります。',
    found: '見つかった感情：{emotions}',
    emotive: '感情的な文ですが、10種類の感情には分類できませんでした。',
    none: '感情を表すことばは見つかりませんでした。',
    comma: '、',
    negated: '（否定）',
    similar: '（近い表現）',
    representative: '代表感情',
    valence: '感情極性',
    activation: '活性度',
    intensifiers: '感情強調語',
    intensifier: '強調',
    no_intensifiers: 'なし',
    values: {
      POSITIVE: 'ポジティブ', mostly_POSITIVE: '主にポジティブ', NEGATIVE: 'ネガティブ', mostly_NEGATIVE: '主にネガティブ',
      ACTIVE: '活性', mostly_ACTIVE: '主に活性', PASSIVE: '非活性', mostly_PASSIVE: '主に非活性',
      POS_or_NEG: 'ポジティブまたはネガティブ', ACT_or_PAS: '活性または非活性', NEUTRAL: '中立',
    },
    emotions: {
      yorokobi: '喜び', suki: '好き', yasu: '安らぎ', takaburi: '昂り', odoroki: '驚き',
      haji: '恥', aware: '哀しみ', iya: '嫌悪', kowa: '恐れ', ikari: '怒り',
    },
  },
};
