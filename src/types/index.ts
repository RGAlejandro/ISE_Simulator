export type ExamLevel = "ISE_FOUNDATION" | "ISE_I" | "ISE_II" | "ISE_III" | "ISE_IV";
export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type GrammarExerciseType = "gap_fill" | "mcq" | "error_correction";
export type WrittenTaskType = "READING_1" | "READING_2" | "READING_INTO_WRITING" | "EXTENDED_WRITING";
export type OralTaskType = "TOPIC" | "COLLABORATIVE" | "CONVERSATION" | "LISTENING";
export type Plan = "FREE" | "PRO";

// ═══════════════════════════════════════════
// READING TASK 1 — Single long text, 5 paragraphs
// ═══════════════════════════════════════════

/** Q1-5: Match each paragraph to a summary. Options A-F (6 options, 5 correct — 1 distractor) */
export interface ParagraphMatchingSection {
  type: "paragraph_matching";
  instructions: string;
  /** 6 options (A-F), each is a summary sentence. 5 match the paragraphs, 1 is a distractor */
  options: { letter: string; summary: string }[];
  /** correctAnswers[0] = letter for paragraph 1, etc. */
  correctAnswers: string[];
}

/** Q6-10: 8 statements A-H, select the 5 that are correct according to the text */
export interface StatementSelectionSection {
  type: "statement_selection";
  instructions: string;
  /** 8 statements (A-H) */
  statements: { letter: string; text: string }[];
  /** The 5 correct letters */
  correctAnswers: string[];
}

/** Q11-15 / Q26-30: Gap-fill sentences, answer is 1-3 words from the reading */
export interface GapFillSection {
  type: "gap_fill";
  instructions: string;
  /** Optional notes title (e.g., "Technology in homes") shown above the bullets. Trinity uses this for Q26-30. */
  notesTitle?: string;
  questions: {
    id: string;
    sentence: string; // sentence with _______ for the gap
    correctAnswer: string; // 1-3 words from the text
    /** Optional group heading (e.g., "Past", "Now", "Future"). Consecutive questions sharing the heading form a group. */
    sectionHeading?: string;
  }[];
}

export interface ReadingTask1 {
  title: string;
  paragraphs: { number: number; text: string }[];
  /** Q1-5 */
  paragraphMatching: ParagraphMatchingSection;
  /** Q6-10 */
  statementSelection: StatementSelectionSection;
  /** Q11-15 */
  gapFill: GapFillSection;
}

// ═══════════════════════════════════════════
// READING TASK 2 — 4 shorter texts (blogs, forums, graph)
// ═══════════════════════════════════════════

/** Q16-20: Match each statement to a text (A-D). One letter must be repeated since 5 questions, 4 texts */
export interface TextMatchingSection {
  type: "text_matching";
  instructions: string;
  questions: {
    id: string;
    statement: string;
  }[];
  /** correctAnswers[0] = letter for Q16, etc. One letter appears twice. */
  correctAnswers: string[];
}

export interface ReadingText {
  letter: string; // A, B, C, D
  title: string;
  author?: string;
  source: string; // "Blog", "Forum post", "Article", "Graph/Chart"
  content: string; // text content, or description of graph/chart
  isGraph?: boolean;
  graphData?: { label: string; value: number }[]; // for charts
}

export interface ReadingTask2 {
  title: string;
  topic: string;
  texts: ReadingText[];
  /** Q16-20 */
  textMatching: TextMatchingSection;
  /** Q21-25 */
  statementSelection: StatementSelectionSection;
  /** Q26-30 */
  gapFill: GapFillSection;
}

// ═══════════════════════════════════════════
// WRITING TASKS — Same as before
// ═══════════════════════════════════════════

export interface WritingTask {
  title: string;
  prompt: string;
  wordLimit: { min: number; max: number };
  bulletPoints?: string[];
  writingType?: string;
}

export interface WrittenExamContent {
  level: ExamLevel;
  reading1: ReadingTask1;
  reading2: ReadingTask2;
  /** Absent on reading-only papers (Practice → Reading). */
  readingIntoWriting?: WritingTask;
  extendedWriting?: WritingTask;
}

/**
 * Trinity ISE writing feedback — 0-4 rating per criterion (Trinity official scale).
 *
 * Task 3 (Reading into Writing) uses ALL four criteria including `readingAndWriting`.
 * Task 4 (Extended Writing) uses three criteria — `readingAndWriting` is OMITTED.
 *
 * `score` is the OVERALL band on a 0-20 scale (sum or weighted of criteria).
 */
export interface WritingFeedback {
  score: number;
  band: string;
  /** Only present on Task 3 (Reading into Writing). */
  readingAndWriting?: { score: number; comments: string };
  taskFulfilment: { score: number; comments: string };
  organisationAndStructure: { score: number; comments: string };
  languageControl: { score: number; comments: string };
  suggestions: string[];
}

/** Per-question reading result, stored inside `aiFeedback` of READING_1/READING_2 records. */
export interface ReadingQuestionResult {
  num: number;                    // global question number (1-30)
  type: "paragraph_matching" | "statement_selection" | "text_matching" | "gap_fill";
  userAnswer: string;             // raw user input (could be empty)
  correctAnswer: string;          // expected answer
  isCorrect: boolean;
  /** AI-generated explanation for WRONG answers (Pro/Admin only). Null on correct. */
  explanation?: string | null;
  /** Optional context: prompt text (statement/sentence) for display */
  context?: string;
}

export interface ReadingFeedback {
  score: number;
  total: number;
  percentage: number;
  questions: ReadingQuestionResult[];
}

/**
 * Trinity ISE Speaking & Listening rating scale (official spec).
 *
 * Per the Trinity ISE Speaking & Listening Exam Information Booklet:
 * - Topic / Collaborative / Conversation tasks are scored on 4 criteria, each 0-5.
 * - Independent Listening task is scored separately on its own scale (`listening` field).
 *
 * `score` is the overall band on a 0-20 scale (sum of the 4 spoken criteria) for
 * spoken tasks; for Listening, `score` is on its own 0-5 scale.
 */
export interface OralFeedbackData {
  score: number;
  band: string;
  /** Fulfilment of task, appropriacy of contributions, turn-taking, repairing breakdowns. */
  communicativeEffectiveness: { score: number; comments: string };
  /** Relevance of response, level of understanding, speed and accuracy of responses. */
  interactiveListening: { score: number; comments: string };
  /** Range and accuracy of language functions used, effect on listener. */
  languageControl: { score: number; comments: string };
  /** Fluency, intelligibility, effect on listener. */
  delivery: { score: number; comments: string };
  /** Only present on Independent Listening task evaluations (own Trinity scale). */
  listening?: { score: number; comments: string };
  suggestions: string[];
}

export interface UserUsage {
  writtenCount: number;
  oralCount: number;
  listeningCount: number;
  readingCount: number;
  writingCount: number;
  translationCount: number;
  canTakeWritten: boolean;
  canTakeOral: boolean;
  canTakeListening: boolean;
  canTakeReading: boolean;
  canTakeWriting: boolean;
  canTakeTranslation: boolean;
}

export interface VocabCard {
  english: string;
  partOfSpeech: string;
  /** Native-language translation — language depends on the user's locale at generation time */
  translation: string;
  example: string;
}

export interface SavedWordData {
  id: string;
  english: string;
  spanish: string;
  example: string;
  partOfSpeech: string | null;
  level: string;
  notes: string | null;
  listId: string | null;
  createdAt: string;
}

export interface VocabularyListData {
  id: string;
  name: string;
  emoji: string;
  color: string;
  wordCount: number;
}

/** A key word the AI picked to teach in a Reading Explorer text. */
export interface ReadingTargetWord {
  /** Exact form as it appears in the text (e.g. "thrived", "came across"). */
  word: string;
  /** Dictionary form (e.g. "thrive", "come across"). */
  lemma: string;
  partOfSpeech: string;
  /** Translation in the learner's language, for this context. */
  translation: string;
  /** Simple English definition. */
  definition: string;
  /** Woven in from the learner's own saved list. */
  fromList?: boolean;
}

export type ReadingQuestion =
  | {
      /** "Context Detective": infer the meaning of a word from its sentence. */
      type: "context";
      word: string;
      /** The sentence of the text where the word appears. */
      sentence: string;
      question: string;
      options: string[];
      answer: number;
      explanation: string;
    }
  | {
      /** "Word Hunt": scan the text for the word that matches a clue. */
      type: "find";
      clue: string;
      /** 1-based paragraph where the word is, when known. */
      paragraph: number | null;
      answer: string;
      explanation: string;
    }
  | {
      type: "comprehension";
      question: string;
      options: string[];
      answer: number;
      explanation: string;
    };

export interface ReadingContent {
  paragraphs: string[];
  targetWords: ReadingTargetWord[];
  questions: ReadingQuestion[];
}

/** A word the learner tapped while reading, glossed in context. */
export interface ReadingLookupData {
  word: string;
  paragraph: number;
  sentence: number;
  lemma: string;
  partOfSpeech: string | null;
  translation: string;
  definition: string;
  level: string | null;
}

/** Answer given to a reading quiz question: option index or typed word. */
export type ReadingAnswer = number | string | null;

export interface WordDetails {
  ipa: string;
  synonyms: string[];
  antonyms: string[];
  examples: string[];
  collocations: string[];
  register: string;
}

export interface GapFillQuestion {
  id: string;
  type: "gap_fill";
  sentence: string;
  hint?: string;
  correctAnswer: string;
  grammarPoint?: string;
}

export interface McqQuestion {
  id: string;
  type: "mcq";
  question: string;
  options: string[];
  correctAnswer: number;
  grammarPoint?: string;
}

export interface ErrorCorrectionQuestion {
  id: string;
  type: "error_correction";
  sentence: string;
  correctAnswer: string;
  grammarPoint?: string;
}

export type GrammarQuestion = GapFillQuestion | McqQuestion | ErrorCorrectionQuestion;

export interface GrammarQuestionResult {
  questionId: string;
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
}

export interface ListeningRound1Feedback {
  score: number;
  mainIdeaCaptured: boolean;
  informationTypeIdentified: boolean;
  comments: string;
  missedPoints: string[];
}

export interface ListeningRound2Feedback {
  score: number;
  accuracyScore: number;
  completenessScore: number;
  comments: string;
  capturedDetails: string[];
  missedDetails: string[];
}

// ═══════════════════════════════════════════
// WRITING LAB — standalone Task 3 / Task 4 practice
// ═══════════════════════════════════════════

export type WritingTaskType = "READING_INTO_WRITING" | "EXTENDED_WRITING";

/** A Writing Lab prompt (stored in WritingPractice.task). */
export interface WritingTaskContent {
  title: string;
  prompt: string;
  bulletPoints: string[];
  wordLimit: { min: number; max: number };
  /** Suggested time in exam conditions. */
  minutes: number;
  /** Task 3 only: the four source texts A–D (D is an infographic). */
  sources?: ReadingText[];
}

/** Trinity writing criteria; readingForWriting only applies to Task 3. */
export type WritingCriterionKey = "readingForWriting" | "taskFulfilment" | "organisation" | "languageControl";

export interface WritingCriterion {
  /** Trinity rating scale 0-4 (2 = pass at the level, 3 = merit, 4 = distinction). */
  score: number;
  comment: string;
}

export type WritingIssueCategory = "grammar" | "vocabulary" | "register" | "cohesion" | "spelling" | "punctuation";

/** A located error in the candidate's text. Offsets are [start, end) into the draft text. */
export interface WritingIssue {
  start: number;
  end: number;
  quote: string;
  correction: string;
  category: WritingIssueCategory;
  /** Error-notebook tag (WRITING_ERROR_TAGS). */
  tag: string;
  explanation: string;
}

export interface WritingUpgradeSuggestion {
  text: string;
  /** Translation in the learner's language. */
  translation: string;
}

/** A correct-but-basic expression with stronger C1 alternatives ("Word Upgrade"). */
export interface WritingUpgrade {
  start: number;
  end: number;
  quote: string;
  suggestions: WritingUpgradeSuggestion[];
  /** The candidate's sentence rewritten with the first suggestion. */
  example: string;
  note: string;
}

export interface WritingEvaluation {
  criteria: Partial<Record<WritingCriterionKey, WritingCriterion>>;
  summary: string;
  strengths: string[];
  issues: WritingIssue[];
  upgrades: WritingUpgrade[];
  /** The candidate's text rewritten at a strong level, keeping their ideas. */
  improvedVersion: string;
  nextSteps: string[];
}

export interface WritingDraftData {
  id: string;
  version: number;
  text: string;
  /** Formal letters: addresses and date, apart from the counted text. */
  heading?: string | null;
  wordCount: number;
  source: "typed" | "photo";
  secondsUsed: number | null;
  /** Mean of the criteria, 0-4. */
  score: number;
  feedback: WritingEvaluation;
  createdAt: string;
}
