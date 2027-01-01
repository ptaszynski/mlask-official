/*!
 * ML-Ask - affect analysis system (refers to all versions and libraries of the system).
 * JavaScript version 0.5.0: the types for TypeScript.
 * Copyright (c) 2007-2013, Michal Ptaszynski, Pawel Dybala, Rafal Rzepka, Kenji Araki
 * BSD 3-Clause License (see the file LICENSE). Every copy must keep this notice.
 * https://github.com/ptaszynski/mlask-official
 */

/** The ten emotions: sadness, shame, anger, disgust, fear, surprise, affection, excitement, relief, joy */
export type Emotion =
  'aware' | 'haji' | 'ikari' | 'iya' | 'kowa' | 'odoroki' | 'suki' | 'takaburi' | 'yasu' | 'yorokobi';

/** The types of intensifiers. `emotikony` are emoticons. */
export type Intensifier = 'emotemes' | 'interjections' | 'emotikony';

export type Valence = 'POSITIVE' | 'mostly_POSITIVE' | 'NEUTRAL' | 'mostly_NEGATIVE' | 'NEGATIVE';
export type Activation = 'ACTIVE' | 'mostly_ACTIVE' | 'NEUTRAL' | 'mostly_PASSIVE' | 'PASSIVE';

interface Signs {
  /** The text after normalization */
  text: string;
  /** A list with the emoticon */
  emoticon: string[] | null;
  /** The number of intensifiers */
  intension: number;
  /** The intensifiers by type */
  intensifier: { [type in Intensifier]?: string[] };
  /** `true` if the text has an intensifier */
  emotive: boolean;
}

/** The result for a text with emotive expressions */
export interface EmotionResult extends Signs {
  /** The emotive expressions by emotion. `*CVS` marks a negation, and `≈` marks a similar entry of the dictionary. */
  emotion: { [name in Emotion]?: string[] };
  valence: Valence;
  activation: Activation;
  /** The representative emotion and its expressions */
  representative: [Emotion, string[]];
}

/** The result for a text without emotive expressions */
export interface NoEmotionResult extends Signs {
  emotion: null;
  valence?: undefined;
  activation?: undefined;
  representative?: undefined;
}

export type Result = EmotionResult | NoEmotionResult;

/** The place of an emotive expression or of an intensifier in the typed text */
export type Mark =
  | { start: number; end: number; word: string; emotion: Emotion; intensifier?: undefined }
  | { start: number; end: number; word: string; intensifier: Intensifier; emotion?: undefined };

export interface LoadOptions {
  /** The address of a folder with the two data files. Without it, the program uses the files of the package. */
  data?: string | URL;
  /** Gets the number of bytes of every part of the data files that arrives */
  report?: (bytes: number) => void;
}

export class MLAskOfficial {
  private constructor();
  /** Loads the data files and starts the program */
  static load(options?: LoadOptions): Promise<MLAskOfficial>;
  /** Analyzes a text */
  analyze(text: string): Result;
  /** Analyzes a text and finds the places of all expressions in it */
  locate(text: string): { result: Result; marks: Mark[] };
}
