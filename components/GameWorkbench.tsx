'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Delete,
  Eye,
  Heart,
  RotateCcw,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import PixelStage, { StageEventState } from './PixelStage';
import {
  AnswerLog,
  CassetteTape,
  DifficultyTier,
  PlayerProfile,
  QuestionType,
  RunMode,
  RunResult,
  SentenceItem,
} from '@/lib/types';
import { DIFFICULTY_CONFIGS } from '@/lib/podcastData';
import { audioEngine } from '@/lib/audioEngine';

interface GameWorkbenchProps {
  tape: CassetteTape;
  sentences: SentenceItem[];
  difficulty: DifficultyTier;
  mode: RunMode;
  dailyDateKey?: string;
  profile: PlayerProfile;
  guideOpen?: boolean;
  onOpenGuide?: () => void;
  onToggleMute: () => void;
  onAbort: () => void;
  onFinish: (result: RunResult) => void;
}

const QWERTY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

function shuffleDeterministic<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = Math.abs(h) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getComboMultiplier(combo: number): number {
  if (combo >= 5) return 5;
  if (combo >= 3) return 3;
  if (combo >= 2) return 2;
  return 1;
}

function selectQuestionType(
  index: number,
  total: number,
  item: SentenceItem,
  difficulty: DifficultyTier,
  mode: RunMode
): QuestionType {
  const isLast = mode !== 'endless' && index === total - 1;
  if (isLast && item.bossQuestion && mode !== 'repair') {
    return 'boss';
  }
  if (mode === 'repair') {
    return difficulty === 'hard' || difficulty === 'master' ? 'decode' : 'capture';
  }
  const allowed = DIFFICULTY_CONFIGS[difficulty].allowedTypes;
  return allowed[index % allowed.length];
}

export default function GameWorkbench({
  tape,
  sentences,
  difficulty,
  mode,
  dailyDateKey,
  profile,
  guideOpen = false,
  onOpenGuide,
  onToggleMute,
  onAbort,
  onFinish,
}: GameWorkbenchProps) {
  const config = DIFFICULTY_CONFIGS[difficulty];
  const hasSlowCap = profile.equippedPlugins.includes('slow_capacitor');
  const hasInitialRadar = profile.equippedPlugins.includes('initial_radar');
  const hasStaticShield = profile.equippedPlugins.includes('static_shield');
  const hasOverdriveAmp = profile.equippedPlugins.includes('overdrive_amp');
  const hasContextFilter = profile.equippedPlugins.includes('context_filter');

  // Endless queue can loop with escalating playback rate
  const [currentIndex, setCurrentIndex] = useState(0);
  const [hp, setHp] = useState(config.maxHp);
  const [shieldReady, setShieldReady] = useState(hasStaticShield);
  const [slowCapCharges, setSlowCapCharges] = useState(hasSlowCap ? 3 : 0);
  const [contextFilterCharges, setContextFilterCharges] = useState(hasContextFilter ? 2 : 0);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [logs, setLogs] = useState<AnswerLog[]>([]);

  // Per-question states
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeWordIdx, setActiveWordIdx] = useState(-1);
  const [replaysLeft, setReplaysLeft] = useState<number | null>(config.maxReplays);
  const [showChinese, setShowChinese] = useState(config.showChineseDefault);
  const [timeLeft, setTimeLeft] = useState<number | null>(config.timeLimitSec);
  const [stageEvent, setStageEvent] = useState<StageEventState>('idle');
  const [shakeTrigger, setShakeTrigger] = useState(false);
  const [questionStartMs, setQuestionStartMs] = useState(() => Date.now());

  // Answer feedback state
  const [resolved, setResolved] = useState<{
    correct: boolean;
    usedShield: boolean;
    playerAnswer: string;
    pointsEarned: number;
  } | null>(null);

  // Type B (Splice) state
  const [spliceSelected, setSpliceSelected] = useState<number[]>([]);
  // Type C (Decode) state
  const [typedChars, setTypedChars] = useState<string>('');

  const finishedRef = useRef(false);

  const currentSentence = sentences[currentIndex % sentences.length];
  const endlessLoopCycle = Math.floor(currentIndex / sentences.length);
  const effectiveRate = Math.min(1.25, config.rate + (mode === 'endless' ? endlessLoopCycle * 0.05 : 0));

  const questionType = useMemo(
    () => selectQuestionType(currentIndex, sentences.length, currentSentence, difficulty, mode),
    [currentIndex, sentences.length, currentSentence, difficulty, mode]
  );

  const overdrive = combo >= 5;
  const comboMul = getComboMultiplier(combo);

  // Shuffled choices for Type A
  const captureOptions = useMemo(() => {
    const raw = [currentSentence.targetWord, ...currentSentence.distractors];
    return shuffleDeterministic(raw, `${currentSentence.id}-${currentIndex}-opt`);
  }, [currentSentence, currentIndex]);

  // Shuffled chunks for Type B
  const splicePool = useMemo(() => {
    const indexed = currentSentence.spliceChunks.map((text, idx) => ({ text, origIdx: idx }));
    return shuffleDeterministic(indexed, `${currentSentence.id}-${currentIndex}-spl`);
  }, [currentSentence, currentIndex]);

  // Pre-filled edges for Type C with Initial Radar plugin
  const targetClean = currentSentence.targetWord.toLowerCase();

  const playCurrentAudio = useCallback(
    (overrideRate?: number) => {
      const rateToUse = overrideRate ?? effectiveRate;
      audioEngine.speakSentence(currentSentence.sentence, {
        rate: rateToUse,
        withStaticNoise: config.addRadioNoise,
        onStart: () => {
          setIsSpeaking(true);
          setStageEvent(questionType === 'boss' ? 'boss' : 'speaking');
        },
        onWordIndex: (idx) => setActiveWordIdx(idx),
        onEnd: () => {
          setIsSpeaking(false);
          setActiveWordIdx(-1);
        },
      });
    },
    [currentSentence.sentence, effectiveRate, config.addRadioNoise, questionType]
  );

  // Trigger audio side-effect whenever currentIndex changes
  useEffect(() => {
    if (questionType === 'boss') {
      audioEngine.playBossAlarm();
    }

    const timer = window.setTimeout(() => {
      playCurrentAudio();
    }, questionType === 'boss' ? 420 : 220);

    return () => {
      window.clearTimeout(timer);
      audioEngine.stopSpeech();
    };
  }, [currentIndex, questionType, playCurrentAudio]);

  const finishRun = useCallback(
    (finalLogs: AnswerLog[], finalScore: number, finalMaxCombo: number, survived: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      audioEngine.stopSpeech();

      const totalCount = Math.max(1, finalLogs.length);
      const correctCount = finalLogs.filter((l) => l.correct).length;
      const accuracy = Math.round((correctCount / totalCount) * 100);

      let stars = 0;
      if (survived && accuracy >= 90) stars = 3;
      else if (survived && accuracy >= 70) stars = 2;
      else if (survived && accuracy >= 50) stars = 1;

      const grade: 'S' | 'A' | 'B' | 'C' =
        accuracy >= 92 && survived ? 'S' : accuracy >= 78 && survived ? 'A' : accuracy >= 60 ? 'B' : 'C';

      const baseCoins = Math.round(finalScore / 35) + correctCount * 5;
      const coinsEarned = Math.max(10, hasOverdriveAmp && finalMaxCombo >= 5 ? Math.round(baseCoins * 1.4) : baseCoins);
      const xpEarned = Math.max(25, Math.round(finalScore / 12) + correctCount * 15);

      if (survived) {
        audioEngine.playVictory();
      }

      onFinish({
        tapeId: tape.id,
        tapeTitle: mode === 'daily' ? `今日电波 ${dailyDateKey || ''}` : mode === 'repair' ? '错词检修专列' : tape.title,
        cefr: tape.cefr,
        difficulty,
        mode,
        score: finalScore,
        accuracy,
        maxCombo: finalMaxCombo,
        stars,
        grade,
        coinsEarned,
        xpEarned,
        cleared: survived,
        logs: finalLogs,
        dailyDateKey,
      });
    },
    [tape, mode, dailyDateKey, difficulty, hasOverdriveAmp, onFinish]
  );

  const commitAnswer = useCallback(
    (isCorrect: boolean, playerAnswer: string) => {
      if (resolved) return;
      audioEngine.stopSpeech();
      setIsSpeaking(false);

      const timeSpentMs = Date.now() - questionStartMs;
      const wasEverMissed = Boolean(profile.wrongWords[currentSentence.id]?.everMissed);

      let nextCombo = combo;
      let nextHp = hp;
      let usedShield = false;
      let pointsEarned = 0;

      if (isCorrect) {
        nextCombo = combo + 1;
        const mul = getComboMultiplier(nextCombo);
        const speedBonus = timeLeft !== null ? Math.round(timeLeft * 6) : 30;
        const typeBase = questionType === 'boss' ? 220 : questionType === 'decode' ? 160 : questionType === 'splice' ? 130 : 100;
        let pts = Math.round((typeBase + speedBonus) * config.scoreMultiplier * (1 + (mul - 1) * 0.25));
        if (nextCombo >= 5 && hasOverdriveAmp) {
          pts = Math.round(pts * 1.25);
        }
        pointsEarned = pts;

        setCombo(nextCombo);
        setMaxCombo((prev) => Math.max(prev, nextCombo));
        setScore((prev) => prev + pts);
        setStageEvent('correct');

        if (nextCombo === 5) {
          audioEngine.playOverdrive();
        } else {
          audioEngine.playCorrect(nextCombo);
        }
      } else {
        if (shieldReady) {
          usedShield = true;
          setShieldReady(false);
          setStageEvent('shield');
          audioEngine.playShieldBlock();
        } else {
          nextCombo = 0;
          nextHp = Math.max(0, hp - 1);
          setCombo(0);
          setHp(nextHp);
          setStageEvent('wrong');
          setShakeTrigger(true);
          audioEngine.playWrong();
          window.setTimeout(() => setShakeTrigger(false), 220);
        }
        // Automatically slow-replay the target word at 0.85x so mistakes convert to learning
        window.setTimeout(() => {
          audioEngine.speakWord(currentSentence.targetWord, 0.82);
        }, 280);
      }

      const logEntry: AnswerLog = {
        sentence: currentSentence,
        questionType,
        correct: isCorrect,
        usedShield,
        playerAnswer,
        timeSpentMs,
        pointsEarned,
        wasEverMissed: wasEverMissed || !isCorrect,
      };

      const nextLogs = [...logs, logEntry];
      setLogs(nextLogs);
      setResolved({ correct: isCorrect, usedShield, playerAnswer, pointsEarned });

      // If HP dropped to 0, auto-finish after a short review pause
      if (nextHp <= 0) {
        const finalScore = score + pointsEarned;
        const finalMax = Math.max(maxCombo, nextCombo);
        window.setTimeout(() => {
          finishRun(nextLogs, finalScore, finalMax, false);
        }, 1600);
      }
    },
    [
      resolved,
      questionStartMs,
      profile.wrongWords,
      currentSentence,
      combo,
      hp,
      timeLeft,
      questionType,
      config.scoreMultiplier,
      hasOverdriveAmp,
      shieldReady,
      logs,
      score,
      maxCombo,
      finishRun,
    ]
  );

  const commitAnswerRef = useRef(commitAnswer);
  useEffect(() => {
    commitAnswerRef.current = commitAnswer;
  }, [commitAnswer]);

  // Countdown timer: commits timeout strictly inside interval callback; pauses while guide is open
  useEffect(() => {
    if (config.timeLimitSec === null || resolved !== null || guideOpen) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        const next = Math.max(0, +(prev - 0.1).toFixed(1));
        if (next <= 0) {
          window.clearInterval(id);
          window.setTimeout(() => {
            commitAnswerRef.current(false, '(超时未破译)');
          }, 0);
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [config.timeLimitSec, resolved, currentIndex, guideOpen]);

  const handleNext = useCallback(() => {
    if (!resolved) return;
    audioEngine.playDialClick();
    if (hp <= 0) {
      finishRun(logs, score, maxCombo, false);
      return;
    }
    if (mode !== 'endless' && currentIndex + 1 >= sentences.length) {
      finishRun(logs, score, maxCombo, true);
      return;
    }
    const nextIdx = currentIndex + 1;
    const nextSentence = sentences[nextIdx % sentences.length];
    const nextType = selectQuestionType(nextIdx, sentences.length, nextSentence, difficulty, mode);
    setResolved(null);
    setSpliceSelected([]);
    setTypedChars('');
    setReplaysLeft(config.maxReplays);
    setShowChinese(config.showChineseDefault);
    setTimeLeft(config.timeLimitSec);
    setQuestionStartMs(Date.now());
    setStageEvent(nextType === 'boss' ? 'boss' : 'idle');
    setCurrentIndex(nextIdx);
  }, [
    resolved,
    hp,
    finishRun,
    logs,
    score,
    maxCombo,
    mode,
    currentIndex,
    sentences,
    difficulty,
    config.maxReplays,
    config.showChineseDefault,
    config.timeLimitSec,
  ]);

  // Type C letter input logic
  const handleLetterInput = useCallback(
    (char: string) => {
      if (resolved || questionType !== 'decode') return;
      const upper = char.toUpperCase();
      if (!/^[A-Z]$/.test(upper)) return;
      setTypedChars((prev) => {
        if (prev.length >= targetClean.length) return prev;
        const next = prev + upper.toLowerCase();
        audioEngine.playKeyTick(next.length);
        return next;
      });
    },
    [resolved, questionType, targetClean.length]
  );

  const handleBackspace = useCallback(() => {
    if (resolved || questionType !== 'decode') return;
    setTypedChars((prev) => prev.slice(0, -1));
    audioEngine.playDialClick();
  }, [resolved, questionType]);

  const handleSubmitDecode = useCallback(() => {
    if (resolved || questionType !== 'decode') return;
    if (!typedChars.trim()) return;
    const isRight = typedChars.toLowerCase() === targetClean;
    commitAnswer(isRight, typedChars.toLowerCase());
  }, [resolved, questionType, typedChars, targetClean, commitAnswer]);

  // Physical keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (guideOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (resolved) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleNext();
        }
        return;
      }

      if (questionType === 'capture') {
        const num = Number(e.key);
        if (num >= 1 && num <= 4 && captureOptions[num - 1]) {
          e.preventDefault();
          const picked = captureOptions[num - 1];
          commitAnswer(picked.toLowerCase() === targetClean, picked);
        }
      } else if (questionType === 'boss' && currentSentence.bossQuestion) {
        const num = Number(e.key);
        if (num >= 1 && num <= 4 && currentSentence.bossQuestion.options[num - 1]) {
          e.preventDefault();
          commitAnswer(
            num - 1 === currentSentence.bossQuestion.correctIndex,
            currentSentence.bossQuestion.options[num - 1]
          );
        }
      } else if (questionType === 'decode') {
        if (/^[a-zA-Z]$/.test(e.key)) {
          e.preventDefault();
          handleLetterInput(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handleBackspace();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          handleSubmitDecode();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    guideOpen,
    resolved,
    handleNext,
    questionType,
    captureOptions,
    commitAnswer,
    targetClean,
    currentSentence.bossQuestion,
    handleLetterInput,
    handleBackspace,
    handleSubmitDecode,
  ]);

  const handleReplay = () => {
    if (replaysLeft !== null && replaysLeft <= 0) return;
    audioEngine.playDialClick();
    if (replaysLeft !== null) setReplaysLeft((r) => (r !== null ? r - 1 : null));
    playCurrentAudio();
  };

  const handleSlowCapacitor = () => {
    if (slowCapCharges <= 0) return;
    audioEngine.playDialClick();
    setSlowCapCharges((c) => c - 1);
    playCurrentAudio(0.75);
  };

  const handleContextFilter = () => {
    if (showChinese) return;
    if (contextFilterCharges <= 0) return;
    audioEngine.playDialClick();
    setContextFilterCharges((c) => c - 1);
    setShowChinese(true);
  };

  const handleSpliceTap = (poolIdx: number) => {
    if (resolved) return;
    audioEngine.playKeyTick(spliceSelected.length);
    if (spliceSelected.includes(poolIdx)) {
      setSpliceSelected((prev) => prev.filter((i) => i !== poolIdx));
    } else {
      setSpliceSelected((prev) => [...prev, poolIdx]);
    }
  };

  const handleSpliceSubmit = () => {
    if (resolved || spliceSelected.length !== splicePool.length) return;
    const assembled = spliceSelected.map((idx) => splicePool[idx].text).join(' ');
    const expected = currentSentence.spliceChunks.join(' ');
    commitAnswer(assembled === expected, assembled);
  };

  // Sentence tokenization with word-sweep highlighting
  const words = useMemo(() => currentSentence.sentence.split(/\s+/), [currentSentence.sentence]);
  const targetLower = currentSentence.targetWord.toLowerCase();

  const progressRatio =
    mode === 'endless' ? ((currentIndex % 10) + 1) / 10 : (currentIndex + (resolved ? 1 : 0)) / sentences.length;

  const questionTypeLabel: Record<QuestionType, string> = {
    capture: '题型 A · 频段捕获',
    splice: '题型 B · 磁带拼接',
    decode: '题型 C · 盲听解码',
    boss: '题型 D · 关底终极译码',
  };

  return (
    <div className={`w-full max-w-4xl mx-auto flex flex-col gap-3 ${shakeTrigger ? 'animate-hit-shake' : ''}`}>
      {/* Compact Top Gameplay HUD */}
      <div className="pixel-panel px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              audioEngine.stopSpeech();
              audioEngine.playDialClick();
              onAbort();
            }}
            className="pixel-btn bg-[#1B2640] text-slate-200 px-2.5 py-1.5 text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
            aria-label="返回大厅"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回
          </button>
          <div className="min-w-0">
            <div className="text-xs text-slate-400 flex items-center gap-1.5 truncate">
              <span className="font-pixel text-amber-400">{tape.code}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-slate-200 font-medium">
                {mode === 'daily' ? `每日电波 ${dailyDateKey}` : mode === 'repair' ? '错词检修' : tape.title}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono-num">
              {mode === 'endless'
                ? `第 ${currentIndex + 1} 波 · ${effectiveRate.toFixed(2)}x`
                : `信号 ${currentIndex + 1} / ${sentences.length} · ${config.name}`}
            </div>
          </div>
        </div>

        {/* Right HUD Metrics */}
        <div className="flex items-center gap-4 shrink-0">
          {/* Signal HP */}
          <div className="flex items-center gap-1" title="信号生命值">
            {Array.from({ length: config.maxHp }).map((_, i) => (
              <Heart
                key={i}
                className={`w-4 h-4 ${
                  i < hp ? 'text-rose-400 fill-rose-400' : 'text-slate-700'
                }`}
              />
            ))}
            {shieldReady && (
              <Shield className="w-4 h-4 text-sky-400 fill-sky-400/20 ml-1" aria-label="静电护盾已就绪" />
            )}
          </div>

          {/* Combo */}
          <div className="text-right font-mono-num">
            <div className={`font-pixel text-xs ${overdrive ? 'text-yellow-300' : 'text-sky-300'}`}>
              {overdrive ? `OVERDRIVE ×${comboMul}` : `COMBO ${combo} (×${comboMul})`}
            </div>
            <div className="text-xs text-amber-300 font-bold">{score.toLocaleString()} PTS</div>
          </div>

          {onOpenGuide && (
            <button
              type="button"
              onClick={() => {
                audioEngine.playDialClick();
                onOpenGuide();
              }}
              className="pixel-btn bg-[#1B2640] text-amber-200 px-2.5 py-1.5 text-xs flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="打开游戏指南"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              指南
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            className="pixel-btn bg-[#1B2640] text-slate-200 p-2 shrink-0"
            aria-label={profile.muted ? '开启声音' : '静音'}
          >
            {profile.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-sky-300" />}
          </button>
        </div>
      </div>

      {/* Live Canvas 2D Pixel Radio Stage */}
      <PixelStage
        tapeCode={tape.code}
        tapeAccent={tape.accentColor}
        tapeShell={tape.shellColor}
        frequency={tape.frequency}
        isSpeaking={isSpeaking}
        playbackRate={effectiveRate}
        combo={combo}
        overdrive={overdrive}
        hp={hp}
        maxHp={config.maxHp}
        stageEvent={stageEvent}
        isBoss={questionType === 'boss'}
        progressRatio={progressRatio}
      />

      {/* Timer Strip (when active) */}
      {timeLeft !== null && config.timeLimitSec && (
        <div className="w-full h-2 bg-[#0D1322] border border-[#243252] overflow-hidden">
          <div
            className={`h-full transition-all duration-100 ${
              timeLeft <= 3.5 ? 'bg-rose-500' : overdrive ? 'bg-yellow-400' : 'bg-sky-400'
            }`}
            style={{ width: `${Math.max(0, (timeLeft / config.timeLimitSec) * 100)}%` }}
          />
        </div>
      )}

      {/* Main Decoding Console */}
      <div className="pixel-panel p-4 sm:p-5 flex flex-col gap-4">
        {/* Console Meta Header & Audio Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243252] pb-3">
          <div className="flex items-center gap-2 text-xs">
            <span className={questionType === 'boss' ? 'text-purple-300 font-semibold' : 'text-amber-300 font-semibold'}>
              {questionTypeLabel[questionType]}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400 font-mono-num">{currentSentence.cefr}</span>
            {timeLeft !== null && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className={`font-mono-num font-semibold ${timeLeft <= 3.5 ? 'text-rose-400' : 'text-slate-300'}`}>
                  {timeLeft.toFixed(1)}s
                </span>
              </>
            )}
          </div>

          {/* Audio & Plugin Action Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReplay}
              disabled={replaysLeft !== null && replaysLeft <= 0}
              className="pixel-btn bg-[#1B2640] text-slate-100 px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
              重听原声{replaysLeft !== null ? ` (${replaysLeft})` : ''}
            </button>

            {hasSlowCap && (
              <button
                type="button"
                onClick={handleSlowCapacitor}
                disabled={slowCapCharges <= 0}
                className="pixel-btn bg-[#14273D] text-sky-200 px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5 text-sky-400" />
                0.75x慢放 ({slowCapCharges})
              </button>
            )}

            {!showChinese && hasContextFilter && (
              <button
                type="button"
                onClick={handleContextFilter}
                disabled={contextFilterCharges <= 0}
                className="pixel-btn bg-[#241E3D] text-purple-200 px-3 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5 text-purple-300" />
                中文透视 ({contextFilterCharges})
              </button>
            )}
          </div>
        </div>

        {/* Word-Sweep Subtitle Console */}
        <div className="pixel-panel-dark p-4 text-center">
          {config.showEnglishSubtitle || resolved || questionType === 'boss' ? (
            <p className="text-base sm:text-lg leading-relaxed text-slate-100 font-medium tracking-wide">
              {words.map((rawWord, idx) => {
                const clean = rawWord.replace(/[^a-zA-Z]/g, '').toLowerCase();
                const isTarget = clean === targetLower;
                const isSwept = idx === activeWordIdx;

                if (isTarget && !resolved && questionType === 'capture') {
                  return (
                    <span
                      key={idx}
                      className={`inline-block mx-1 px-2.5 py-0.5 font-mono-num border-b-2 ${
                        isSwept
                          ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                          : 'bg-[#1A2642] border-sky-400 text-sky-300'
                      }`}
                    >
                      {'▓'.repeat(Math.max(4, Math.min(8, targetLower.length)))}
                    </span>
                  );
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => audioEngine.speakWord(clean || rawWord, 0.85)}
                    className={`inline-block mx-0.5 px-1 rounded-xs transition-colors cursor-pointer ${
                      isTarget && resolved
                        ? resolved.correct
                          ? 'bg-emerald-500/25 text-emerald-300 font-bold'
                          : 'bg-amber-500/30 text-amber-300 font-bold underline decoration-amber-400'
                        : isSwept
                        ? 'bg-sky-500/30 text-sky-200'
                        : 'hover:text-sky-300'
                    }`}
                    title="点击单听发音"
                  >
                    {rawWord}
                  </button>
                );
              })}
            </p>
          ) : (
            <div className="py-2 flex flex-col items-center gap-1.5">
              <p className="text-sm text-slate-300">
                {questionType === 'decode'
                  ? '盲听频道已开启 — 聆听原声并拼出受损关键词'
                  : '听音重组频道 — 聆听原声并按正确语序拼接磁带片段'}
              </p>
              <div className="font-mono-num text-sm text-amber-300">
                {currentSentence.phonetic} · {currentSentence.partOfSpeech}
              </div>
            </div>
          )}

          {(showChinese || resolved) && (
            <p className="mt-2.5 text-sm text-slate-400">{currentSentence.translation}</p>
          )}
        </div>

        {/* ======================================================= */}
        {/* INTERACTION ZONE BY QUESTION TYPE                       */}
        {/* ======================================================= */}

        {/* TYPE A: BAND CAPTURE (4 Choices) */}
        {questionType === 'capture' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {captureOptions.map((word, idx) => {
              const isCorrectOption = word.toLowerCase() === targetClean;
              const isPicked = resolved?.playerAnswer.toLowerCase() === word.toLowerCase();

              let btnStyle = 'bg-[#19233A] hover:bg-[#223050] text-slate-100';
              if (resolved) {
                if (isCorrectOption) {
                  btnStyle = 'bg-emerald-900/60 border-emerald-400 text-emerald-200';
                } else if (isPicked && !resolved.correct) {
                  btnStyle = 'bg-rose-900/60 border-rose-400 text-rose-200';
                } else {
                  btnStyle = 'bg-[#111829] text-slate-500 opacity-60';
                }
              }

              return (
                <button
                  key={word}
                  type="button"
                  disabled={Boolean(resolved)}
                  onClick={() => commitAnswer(isCorrectOption, word)}
                  className={`pixel-btn px-4 py-3.5 text-left flex items-center justify-between gap-3 cursor-pointer ${btnStyle}`}
                >
                  <span className="flex items-center gap-3">
                    <span className="font-pixel text-xs text-amber-400 w-5">{idx + 1}</span>
                    <span className="font-mono-num text-base font-semibold tracking-wide">{word}</span>
                  </span>
                  {resolved && isCorrectOption && (
                    <span className="text-xs text-emerald-300 font-semibold">正确信号</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* TYPE B: TAPE SPLICE (Ordered Chunk Assembly) */}
        {questionType === 'splice' && (
          <div className="flex flex-col gap-3">
            <div className="pixel-panel-dark p-3 min-h-[60px] flex flex-wrap items-center gap-2">
              {spliceSelected.length === 0 ? (
                <span className="text-xs text-slate-500">
                  按听到的原声语序，依次点击下方磁带碎片进行拼接...
                </span>
              ) : (
                spliceSelected.map((poolIdx, orderIdx) => (
                  <button
                    key={`${poolIdx}-${orderIdx}`}
                    type="button"
                    disabled={Boolean(resolved)}
                    onClick={() => handleSpliceTap(poolIdx)}
                    className="pixel-btn bg-sky-900/60 border-sky-400 text-sky-100 px-3 py-2 text-sm font-mono-num"
                  >
                    <span className="text-amber-300 mr-1.5 text-xs">{orderIdx + 1}.</span>
                    {splicePool[poolIdx].text}
                  </button>
                ))
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {splicePool.map((chunk, poolIdx) => {
                const used = spliceSelected.includes(poolIdx);
                return (
                  <button
                    key={poolIdx}
                    type="button"
                    disabled={used || Boolean(resolved)}
                    onClick={() => handleSpliceTap(poolIdx)}
                    className={`pixel-btn px-3.5 py-2.5 text-sm font-mono-num ${
                      used
                        ? 'bg-[#0F1524] text-slate-600 border-slate-800 opacity-50'
                        : 'bg-[#1D2A45] hover:bg-[#27385C] text-slate-100'
                    }`}
                  >
                    {chunk.text}
                  </button>
                );
              })}
            </div>

            {!resolved && (
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSpliceSelected([])}
                  disabled={spliceSelected.length === 0}
                  className="pixel-btn bg-[#1B2640] text-slate-300 px-3.5 py-2 text-xs disabled:opacity-40"
                >
                  清空重排
                </button>
                <button
                  type="button"
                  onClick={handleSpliceSubmit}
                  disabled={spliceSelected.length !== splicePool.length}
                  className="pixel-btn pixel-btn-amber px-5 py-2 text-xs font-bold disabled:opacity-40"
                >
                  确认磁带拼接
                </button>
              </div>
            )}
          </div>
        )}

        {/* TYPE C: BLIND DECODE (Spelling Slots + Physical/Pixel Keyboard) */}
        {questionType === 'decode' && (
          <div className="flex flex-col gap-3.5">
            {/* Target word letter slots */}
            <div className="flex flex-col items-center gap-2">
              <div className="text-xs text-slate-400 font-mono-num">
                词长 {targetClean.length} 字母 · 音标 {currentSentence.phonetic}
                {hasInitialRadar ? ' · 首尾雷达已启用' : ''}
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {Array.from({ length: targetClean.length }).map((_, i) => {
                  const charTyped = typedChars[i];
                  const isEdgeHint =
                    hasInitialRadar && !charTyped && (i === 0 || i === targetClean.length - 1);
                  const displayChar = resolved
                    ? targetClean[i].toUpperCase()
                    : charTyped
                    ? charTyped.toUpperCase()
                    : isEdgeHint
                    ? targetClean[i].toUpperCase()
                    : '';

                  return (
                    <div
                      key={i}
                      className={`w-9 h-11 sm:w-10 sm:h-12 flex items-center justify-center font-pixel text-lg border-2 ${
                        resolved
                          ? resolved.correct
                            ? 'bg-emerald-900/50 border-emerald-400 text-emerald-200'
                            : 'bg-amber-900/50 border-amber-400 text-amber-200'
                          : charTyped
                          ? 'bg-[#1D2D4F] border-sky-400 text-sky-100'
                          : isEdgeHint
                          ? 'bg-[#112420] border-emerald-700 text-emerald-400/70'
                          : 'bg-[#0C1220] border-[#2C3E63] text-slate-500'
                      }`}
                    >
                      {displayChar}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pixel Soft Keyboard (Mobile + Mouse Friendly) */}
            {!resolved && (
              <div className="flex flex-col items-center gap-1.5 select-none">
                {QWERTY_ROWS.map((row, rIdx) => (
                  <div key={rIdx} className="flex justify-center gap-1 sm:gap-1.5 w-full">
                    {row.map((letter) => (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => handleLetterInput(letter)}
                        className="pixel-btn bg-[#1B2640] hover:bg-[#27375C] text-slate-100 font-pixel text-xs sm:text-sm min-w-[30px] sm:min-w-[40px] h-10 flex items-center justify-center"
                      >
                        {letter}
                      </button>
                    ))}
                  </div>
                ))}
                <div className="flex items-center justify-center gap-2 mt-1">
                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="pixel-btn bg-[#242038] text-rose-200 px-4 py-2 text-xs flex items-center gap-1.5"
                  >
                    <Delete className="w-4 h-4" />
                    退格
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.speakWord(currentSentence.targetWord, 0.85)}
                    className="pixel-btn bg-[#182840] text-sky-200 px-3.5 py-2 text-xs"
                  >
                    单听目标词
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitDecode}
                    disabled={typedChars.length === 0}
                    className="pixel-btn pixel-btn-amber px-5 py-2 text-xs font-bold disabled:opacity-40"
                  >
                    发射破译 (Enter)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TYPE D: BOSS COMPREHENSION CHALLENGE */}
        {questionType === 'boss' && currentSentence.bossQuestion && (
          <div className="flex flex-col gap-3">
            <div className="bg-purple-950/40 border-2 border-purple-500/60 p-3.5">
              <div className="text-xs text-purple-300 font-semibold flex items-center gap-1.5 mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                关底 Boss 信号干扰 · 情景语义综合破译
              </div>
              <p className="text-sm sm:text-base text-slate-100 font-medium">
                {currentSentence.bossQuestion.promptCn}
              </p>
              <p className="text-xs text-slate-400 mt-1 font-mono-num">
                {currentSentence.bossQuestion.promptEn}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {currentSentence.bossQuestion.options.map((opt, idx) => {
                const isCorrectOpt = idx === currentSentence.bossQuestion?.correctIndex;
                const isPicked = resolved?.playerAnswer === opt;
                let style = 'bg-[#19233A] hover:bg-[#243252] text-slate-100';
                if (resolved) {
                  if (isCorrectOpt) style = 'bg-emerald-900/60 border-emerald-400 text-emerald-200';
                  else if (isPicked) style = 'bg-rose-900/60 border-rose-400 text-rose-200';
                  else style = 'bg-[#111829] text-slate-500 opacity-60';
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(resolved)}
                    onClick={() => commitAnswer(isCorrectOpt, opt)}
                    className={`pixel-btn px-4 py-3 text-left text-sm flex items-center gap-3 ${style}`}
                  >
                    <span className="font-pixel text-xs text-purple-300">{idx + 1}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* POST-ANSWER INSTANT LEARNING CARD */}
        {resolved && (
          <div
            className={`p-4 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              resolved.correct
                ? 'bg-emerald-950/40 border-emerald-500/70'
                : 'bg-amber-950/40 border-amber-500/80'
            }`}
          >
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`font-bold ${resolved.correct ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {resolved.correct
                    ? `破译成功 +${resolved.pointsEarned} PTS`
                    : resolved.usedShield
                    ? '静电护盾抵挡失误 · 连击已保全'
                    : '信号受扰 · 已标记琥珀橙错词并慢速回放'}
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => audioEngine.speakWord(currentSentence.targetWord, 0.82)}
                  className="font-mono-num text-amber-200 underline decoration-dotted hover:text-amber-100 cursor-pointer"
                >
                  {currentSentence.targetWord} {currentSentence.phonetic}
                </button>
                <span className="text-slate-300">
                  {currentSentence.partOfSpeech} {currentSentence.meaningCn}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {questionType === 'boss' && currentSentence.bossQuestion
                  ? currentSentence.bossQuestion.explanation
                  : `${currentSentence.grammarNote} ${currentSentence.etymology}`}
              </p>
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="pixel-btn pixel-btn-amber px-5 py-2.5 text-sm font-bold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              {hp <= 0
                ? '查看结算电报'
                : mode !== 'endless' && currentIndex + 1 >= sentences.length
                ? '完成磁带修复'
                : '下一段信号'}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
