export type CefrBand = 'A1-A2' | 'B1-B2' | 'C1-C2';

export type DifficultyTier = 'easy' | 'normal' | 'hard' | 'master';

export type RunMode = 'express' | 'standard' | 'endless' | 'daily' | 'repair';

export type QuestionType = 'capture' | 'splice' | 'decode' | 'boss';

export type AppView = 'boot' | 'lobby' | 'playing' | 'summary' | 'codex' | 'plugins' | 'repair' | 'boards';

export interface DifficultyConfig {
  id: DifficultyTier;
  name: string;
  enName: string;
  rate: number;
  maxHp: number;
  timeLimitSec: number | null;
  maxReplays: number | null;
  scoreMultiplier: number;
  showChineseDefault: boolean;
  showEnglishSubtitle: boolean;
  addRadioNoise: boolean;
  allowedTypes: QuestionType[];
  description: string;
  requiresUnlock?: boolean;
}

export interface SentenceItem {
  id: string;
  tapeId: string;
  cefr: CefrBand;
  sentence: string;
  translation: string;
  targetWord: string;
  phonetic: string;
  partOfSpeech: string;
  meaningCn: string;
  distractors: [string, string, string];
  spliceChunks: string[];
  grammarNote: string;
  etymology: string;
  bossQuestion?: {
    promptCn: string;
    promptEn: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export interface CassetteTape {
  id: string;
  code: string;
  title: string;
  enTitle: string;
  sourceLabel: string;
  cefr: CefrBand;
  frequency: string;
  accentColor: string;
  shellColor: string;
  bvId: string;
  description: string;
  requiresFollowOrClear?: boolean;
  sentences: SentenceItem[];
}

export interface PluginItem {
  id: string;
  name: string;
  enName: string;
  cost: number;
  effectShort: string;
  description: string;
  accentColor: string;
}

export interface WrongWordRecord {
  sentenceId: string;
  tapeId: string;
  targetWord: string;
  phonetic: string;
  meaningCn: string;
  sentence: string;
  translation: string;
  grammarNote: string;
  box: number; // Leitner Box 1..5
  missCount: number;
  everMissed: boolean;
  lastMissedAt: number;
  nextReviewAt: number;
}

export interface StageRecord {
  stars: number; // 0..3
  bestScore: number;
  bestAccuracy: number;
  clearedCount: number;
}

export interface PlayerProfile {
  xp: number;
  level: number;
  coins: number;
  streakDays: number;
  lastPlayedDate: string; // Beijing YYYY-MM-DD
  totalDecoded: number;
  ownedPlugins: string[];
  equippedPlugins: string[];
  stageRecords: Record<string, StageRecord>;
  wrongWords: Record<string, WrongWordRecord>;
  bestScores: {
    daily: number;
    endless: number;
    totalXp: number;
  };
  dailyCompletedDate: string | null;
  followedAuthor: boolean;
  tripleLikedVideo: boolean;
  preferredDifficulty: DifficultyTier;
  preferredMode: RunMode;
  muted: boolean;
}

export interface AnswerLog {
  sentence: SentenceItem;
  questionType: QuestionType;
  correct: boolean;
  usedShield: boolean;
  playerAnswer: string;
  timeSpentMs: number;
  pointsEarned: number;
  wasEverMissed: boolean;
}

export interface RunResult {
  tapeId: string;
  tapeTitle: string;
  cefr: CefrBand;
  difficulty: DifficultyTier;
  mode: RunMode;
  score: number;
  accuracy: number;
  maxCombo: number;
  stars: number;
  grade: 'S' | 'A' | 'B' | 'C';
  coinsEarned: number;
  xpEarned: number;
  cleared: boolean;
  logs: AnswerLog[];
  dailyDateKey?: string;
}

export interface LeaderboardEntry {
  rank: number;
  callsign: string;
  score: number;
  badge: string;
  isMe?: boolean;
}
