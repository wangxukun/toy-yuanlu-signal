'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Coins,
  Flame,
  Lock,
  Play,
  Radio,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AppView,
  CassetteTape,
  CefrBand,
  DifficultyTier,
  PlayerProfile,
  RunMode,
  RunResult,
  SentenceItem,
} from '@/lib/types';
import {
  CASSETTE_TAPES,
  DIFFICULTY_CONFIGS,
  RADIO_PLUGINS,
  getAllSentences,
  getBeijingDateString,
  getDailySignalSentences,
  getTapeById,
} from '@/lib/podcastData';
import {
  checkCreatorRelation,
  createDefaultProfile,
  loadPlayerProfile,
  savePlayerProfileBatched,
  submitScoreIfRecord,
} from '@/lib/toyBridge';
import { audioEngine } from '@/lib/audioEngine';
import PixelStage from './PixelStage';
import GameWorkbench from './GameWorkbench';
import GameGuideModal from './GameGuideModal';
import ProgressGaugePanel from './ProgressGaugePanel';
import {
  BoardsView,
  CodexView,
  PixelCassetteCardArt,
  PluginsView,
  RepairRoomView,
  TelegraphSummaryView,
} from './SubViews';

interface ActiveSession {
  tape: CassetteTape;
  sentences: SentenceItem[];
  difficulty: DifficultyTier;
  mode: RunMode;
  dailyDateKey?: string;
}

export default function SignalGameApp() {
  const [profile, setProfile] = useState<PlayerProfile>(() => createDefaultProfile());
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<AppView>('boot');

  // Lobby selections
  const [cefrFilter, setCefrFilter] = useState<'ALL' | CefrBand>('ALL');
  const [selectedTapeId, setSelectedTapeId] = useState<string>(CASSETTE_TAPES[2].id); // VOA Idioms default showcase
  const [difficulty, setDifficulty] = useState<DifficultyTier>('normal');
  const [runMode, setRunMode] = useState<RunMode>('express');

  // Active game session & summary
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const allSentences = useMemo(() => getAllSentences(), []);
  const todayBeijing = useMemo(() => getBeijingDateString(), []);

  // Load persisted state + creator relation on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      const loaded = await loadPlayerProfile();
      const rel = await checkCreatorRelation();
      const merged: PlayerProfile = {
        ...loaded,
        followedAuthor: loaded.followedAuthor || rel.followed,
        tripleLikedVideo: loaded.tripleLikedVideo || rel.tripleLiked,
      };
      if (!mounted) return;
      setProfile(merged);
      setDifficulty(merged.preferredDifficulty || 'normal');
      setRunMode(merged.preferredMode === 'repair' ? 'express' : merged.preferredMode || 'express');
      audioEngine.setMuted(merged.muted);
      setHydrated(true);
    })();

    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        savePlayerProfileBatched(profileRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, []);

  const persistProfile = useCallback((next: PlayerProfile) => {
    setProfile(next);
    savePlayerProfileBatched(next);
  }, []);

  const clearedTapesCount = useMemo(
    () => CASSETTE_TAPES.filter((t) => (profile.stageRecords[t.id]?.stars || 0) > 0).length,
    [profile.stageRecords]
  );

  const hasClearedAnyTape = clearedTapesCount > 0;

  const isMasterUnlocked = profile.followedAuthor || hasClearedAnyTape;

  const isTapeUnlocked = useCallback(
    (tape: CassetteTape) => {
      if (!tape.requiresFollowOrClear) return true;
      return profile.followedAuthor || hasClearedAnyTape;
    },
    [profile.followedAuthor, hasClearedAnyTape]
  );

  const selectedTape = useMemo(
    () => getTapeById(selectedTapeId) || CASSETTE_TAPES[0],
    [selectedTapeId]
  );

  const filteredTapes = useMemo(
    () =>
      cefrFilter === 'ALL'
        ? CASSETTE_TAPES
        : CASSETTE_TAPES.filter((t) => t.cefr === cefrFilter),
    [cefrFilter]
  );

  const wrongWordCount = useMemo(
    () => Object.keys(profile.wrongWords).length,
    [profile.wrongWords]
  );

  const handlePowerOn = () => {
    audioEngine.unlockAudio();
    audioEngine.playBoot();
    setView('lobby');
  };

  const handleToggleMute = () => {
    const nextMuted = !profile.muted;
    audioEngine.setMuted(nextMuted);
    if (!nextMuted) audioEngine.playDialClick();
    persistProfile({ ...profile, muted: nextMuted });
  };

  const startTapeRun = (
    tapeId: string,
    overrideDifficulty?: DifficultyTier,
    overrideMode?: RunMode
  ) => {
    const tape = getTapeById(tapeId) || CASSETTE_TAPES[0];
    if (!isTapeUnlocked(tape)) {
      setNotice('完成任意 1 卷 A1–B2 磁带或在「榜单生态」验证关注「远路漫漫」即可解锁《圣诞颂歌》极客频段。');
      return;
    }

    const diff = overrideDifficulty || difficulty;
    if (diff === 'master' && !isMasterUnlocked) {
      setNotice('静默深空 (Master) 需通关任意 1 卷磁带或验证关注 UP主「远路漫漫」解锁。');
      return;
    }

    const modeToUse = overrideMode || runMode;
    audioEngine.unlockAudio();
    audioEngine.playDialClick();

    if (modeToUse === 'daily') {
      const daily = getDailySignalSentences(todayBeijing);
      setActiveSession({
        tape: CASSETTE_TAPES[2],
        sentences: daily.sentences,
        difficulty: diff,
        mode: 'daily',
        dailyDateKey: daily.dateKey,
      });
      setView('playing');
      return;
    }

    // Build sentence queue for Express (6), Standard (10), or Endless (all band sentences)
    let pool: SentenceItem[] = [...tape.sentences];
    if (modeToUse === 'standard') {
      const extras = allSentences.filter((s) => s.tapeId !== tape.id && s.cefr === tape.cefr).slice(0, 4);
      pool = [...tape.sentences.slice(0, 5), ...extras, tape.sentences[tape.sentences.length - 1]];
    } else if (modeToUse === 'endless') {
      const others = allSentences.filter((s) => s.tapeId !== tape.id);
      pool = [...tape.sentences, ...others];
    }

    persistProfile({
      ...profile,
      preferredDifficulty: diff,
      preferredMode: modeToUse,
    });

    setActiveSession({
      tape,
      sentences: pool,
      difficulty: diff,
      mode: modeToUse,
    });
    setView('playing');
  };

  const startDailyChallenge = () => {
    audioEngine.unlockAudio();
    audioEngine.playDialClick();
    const daily = getDailySignalSentences(todayBeijing);
    const safeDiff = difficulty === 'master' && !isMasterUnlocked ? 'normal' : difficulty;
    setActiveSession({
      tape: CASSETTE_TAPES[2],
      sentences: daily.sentences,
      difficulty: safeDiff,
      mode: 'daily',
      dailyDateKey: daily.dateKey,
    });
    setView('playing');
  };

  const startRepairRun = (sentencesToFix: SentenceItem[]) => {
    if (sentencesToFix.length === 0) return;
    audioEngine.unlockAudio();
    audioEngine.playDialClick();
    setActiveSession({
      tape: CASSETTE_TAPES[0],
      sentences: sentencesToFix,
      difficulty: difficulty === 'master' ? 'hard' : difficulty,
      mode: 'repair',
    });
    setView('playing');
  };

  const handleFinishRun = useCallback(
    async (result: RunResult) => {
      const prev = profileRef.current;
      const nextXp = prev.xp + result.xpEarned;
      const nextLevel = Math.max(1, Math.floor(nextXp / 300) + 1);
      const nextCoins = prev.coins + result.coinsEarned;
      const nextTotalDecoded = prev.totalDecoded + result.logs.filter((l) => l.correct).length;

      // Update stage stars & best score
      const nextStages = { ...prev.stageRecords };
      if (result.mode === 'express' || result.mode === 'standard') {
        const cur = nextStages[result.tapeId];
        nextStages[result.tapeId] = {
          stars: Math.max(cur?.stars || 0, result.stars),
          bestScore: Math.max(cur?.bestScore || 0, result.score),
          bestAccuracy: Math.max(cur?.bestAccuracy || 0, result.accuracy),
          clearedCount: (cur?.clearedCount || 0) + (result.cleared ? 1 : 0),
        };
      }

      // Update Leitner Wrong Words archive (always preserves everMissed amber flag)
      const nextWrongWords = { ...prev.wrongWords };
      const now = Date.now();
      for (const log of result.logs) {
        const s = log.sentence;
        const existing = nextWrongWords[s.id];
        if (!log.correct) {
          nextWrongWords[s.id] = {
            sentenceId: s.id,
            tapeId: s.tapeId,
            targetWord: s.targetWord,
            phonetic: s.phonetic,
            meaningCn: s.meaningCn,
            sentence: s.sentence,
            translation: s.translation,
            grammarNote: s.grammarNote,
            box: 1,
            missCount: (existing?.missCount || 0) + 1,
            everMissed: true,
            lastMissedAt: now,
            nextReviewAt: now + 3600_000,
          };
        } else if (existing) {
          const nextBox = Math.min(5, existing.box + 1);
          nextWrongWords[s.id] = {
            ...existing,
            box: nextBox,
            nextReviewAt: now + nextBox * 86400_000,
          };
        }
      }

      // Mirror-gated leaderboard submissions
      const nextBestScores = { ...prev.bestScores };
      if (result.mode === 'daily') {
        const broke = await submitScoreIfRecord(1, result.score, prev.bestScores.daily);
        if (broke) nextBestScores.daily = result.score;
      } else if (result.mode === 'endless') {
        const broke = await submitScoreIfRecord(2, result.score, prev.bestScores.endless);
        if (broke) nextBestScores.endless = result.score;
      }
      const brokeXp = await submitScoreIfRecord(3, nextXp, prev.bestScores.totalXp);
      if (brokeXp) nextBestScores.totalXp = nextXp;

      const updated: PlayerProfile = {
        ...prev,
        xp: nextXp,
        level: nextLevel,
        coins: nextCoins,
        totalDecoded: nextTotalDecoded,
        stageRecords: nextStages,
        wrongWords: nextWrongWords,
        bestScores: nextBestScores,
        dailyCompletedDate: result.mode === 'daily' ? todayBeijing : prev.dailyCompletedDate,
      };

      persistProfile(updated);
      setLastResult(result);
      setView('summary');
    },
    [persistProfile, todayBeijing]
  );

  const handleBuyPlugin = (pluginId: string) => {
    const item = RADIO_PLUGINS.find((p) => p.id === pluginId);
    if (!item || profile.ownedPlugins.includes(pluginId) || profile.coins < item.cost) return;
    audioEngine.playCorrect(2);
    const nextEquipped =
      profile.equippedPlugins.length < 3
        ? [...profile.equippedPlugins, pluginId]
        : profile.equippedPlugins;
    persistProfile({
      ...profile,
      coins: profile.coins - item.cost,
      ownedPlugins: [...profile.ownedPlugins, pluginId],
      equippedPlugins: nextEquipped,
    });
    setNotice(`已兑换电波插件「${item.name}」${nextEquipped.includes(pluginId) ? '并自动装配上机' : ''}！`);
  };

  const handleToggleEquipPlugin = (pluginId: string) => {
    if (!profile.ownedPlugins.includes(pluginId)) return;
    audioEngine.playDialClick();
    const equipped = profile.equippedPlugins.includes(pluginId);
    if (equipped) {
      persistProfile({
        ...profile,
        equippedPlugins: profile.equippedPlugins.filter((id) => id !== pluginId),
      });
    } else if (profile.equippedPlugins.length < 3) {
      persistProfile({
        ...profile,
        equippedPlugins: [...profile.equippedPlugins, pluginId],
      });
    }
  };

  const handleClaimFollowBonus = async () => {
    audioEngine.playOverdrive();
    await checkCreatorRelation();
    persistProfile({
      ...profile,
      followedAuthor: true,
    });
    setNotice('感谢关注 UP主「远路漫漫」！已解锁静默深空 (Master) 难度与《圣诞颂歌》极客频段磁带。');
  };

  const handleClaimTripleBonus = async () => {
    audioEngine.playVictory();
    await checkCreatorRelation();
    persistProfile({
      ...profile,
      tripleLikedVideo: true,
      coins: profile.coins + 150,
    });
    setNotice('已收到一键三连电波应援！赠送 150 电波币，可用于列车维修台兑换调谐插件。');
  };

  // =========================================================================
  // VIEW 0: BOOT / AUDIO UNLOCK SCREEN (TAP TO TUNE IN)
  // =========================================================================
  if (view === 'boot') {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-[#0B0F1A]">
        <div className="w-full max-w-3xl flex flex-col gap-6">
          <div className="text-center flex flex-col items-center gap-2">
            <span className="font-pixel text-xs tracking-widest text-amber-400">
              SIGNAL: YUANLU · FARWAY EXPRESS
            </span>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-50 text-balance">
              电波破译局：远路信号
            </h1>
            <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
              登上深夜像素列车「远路号」，调准分级英语播客频段，在原声扫光中捕获受损词块、重组错乱磁带，点亮全球像素磁带馆藏。
            </p>
          </div>

          <PixelStage
            tapeCode="YL-03"
            tapeAccent="#F59E0B"
            tapeShell="#78350F"
            frequency="96.8 FM"
            isSpeaking={true}
            playbackRate={1.0}
            combo={3}
            overdrive={false}
            hp={3}
            maxHp={3}
            stageEvent="idle"
            isBoss={false}
            progressRatio={0.45}
          />

          <div className="pixel-panel p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-xs sm:text-sm text-slate-300 space-y-1">
              <div className="font-semibold text-slate-100">
                公有领域 VOA 与经典文学原声 · A1–C2 三维难度调制
              </div>
              <div className="text-slate-400">
                频段捕获 · 磁带拼接 · 盲听拼写 · 电波插件构筑 · 琥珀橙错词检修
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  audioEngine.unlockAudio();
                  audioEngine.playDialClick();
                  setGuideOpen(true);
                }}
                className="pixel-btn bg-[#1B2640] text-slate-100 px-4 py-3.5 text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-sky-400" />
                游戏指南
              </button>

              <button
                type="button"
                onClick={handlePowerOn}
                className="pixel-btn pixel-btn-amber px-7 py-3.5 text-sm sm:text-base font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Radio className="w-5 h-5" />
                点击开机调频
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-slate-500">
            远路漫漫 · 远路播客出品 · 点击开机将同步解锁浏览器原声语音与 8-bit 复古音效
          </p>
        </div>

        <GameGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} inGame={false} />
      </main>
    );
  }

  // =========================================================================
  // MAIN SHELL WITH STRICT 3-ZONE TOP BAR CONTRACT
  // =========================================================================
  const navItems: { id: AppView; label: string }[] = [
    { id: 'lobby', label: '电台大厅' },
    { id: 'codex', label: '磁带图鉴' },
    { id: 'plugins', label: '电波插件' },
    { id: 'repair', label: wrongWordCount > 0 ? `错词检修(${wrongWordCount})` : '错词检修' },
    { id: 'boards', label: '榜单生态' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F1A] text-slate-100">
      {/* Strict 3-Zone Top Bar: [Wordmark] — [5 single-line nav links] — [1 Primary Action] */}
      <header className="sticky top-0 z-30 bg-[#0D1322]/95 backdrop-blur-sm border-b-2 border-[#233150]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              audioEngine.stopSpeech();
              audioEngine.playDialClick();
              setView('lobby');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            电波破译局
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    audioEngine.stopSpeech();
                    audioEngine.playDialClick();
                    setView(item.id);
                  }}
                  className={`whitespace-nowrap shrink-0 pb-0.5 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-amber-300 border-amber-400'
                      : 'border-transparent hover:text-white hover:border-slate-500'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={startDailyChallenge}
              className="pixel-btn pixel-btn-amber px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              今日电波
            </button>
          </div>
        </div>

        {/* Mobile Compact Nav Row */}
        <div className="md:hidden border-t border-[#1D2944] px-2 py-1.5 flex items-center justify-around gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  audioEngine.stopSpeech();
                  audioEngine.playDialClick();
                  setView(item.id);
                }}
                className={`px-2 py-1 text-xs whitespace-nowrap shrink-0 ${
                  active ? 'text-amber-300 font-bold' : 'text-slate-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Dismissible Notice Banner */}
      {notice && (
        <div className="max-w-6xl w-full mx-auto px-4 pt-3">
          <div className="bg-sky-950/70 border-2 border-sky-500/60 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-sky-100">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-sky-300 hover:text-white shrink-0"
              aria-label="关闭提示"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5">
        {view === 'lobby' && (
          <div className="flex flex-col gap-5">
            {/* Top Row: Personal Status Bar (7 cols) + Visual Progress Dashboard with SVG Rings (5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7 pixel-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono-num">
                  <div>
                    <span className="text-slate-400">破译员等级 </span>
                    <span className="text-sky-300 font-bold">Lv.{profile.level}</span>
                    <span className="text-slate-500 ml-1">({profile.xp} XP)</span>
                  </div>
                  <div className="flex items-center gap-1 text-amber-300 font-bold">
                    <Coins className="w-3.5 h-3.5" />
                    <span>{profile.coins} 电波币</span>
                  </div>
                  <div className="flex items-center gap-1 text-orange-300">
                    <Flame className="w-3.5 h-3.5" />
                    <span>连续收听 {profile.streakDays} 天</span>
                  </div>
                  <div>
                    <span className="text-slate-400">累计破译 </span>
                    <span className="text-emerald-300 font-bold">{profile.totalDecoded} 句</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playDialClick();
                      setGuideOpen(true);
                    }}
                    className="pixel-btn bg-[#1B2640] text-amber-200 px-3 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                    游戏指南
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="pixel-btn bg-[#1B2640] text-slate-200 px-3 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {profile.muted ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                        已静音
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                        音效开启
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col [&>div]:flex-1">
                <ProgressGaugePanel
                  profile={profile}
                  totalLibrarySentences={allSentences.length}
                  clearedTapesCount={clearedTapesCount}
                  totalTapesCount={CASSETTE_TAPES.length}
                />
              </div>
            </div>

            {/* 2-Column Balanced Main Deck */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left 7 cols: Live Stage + Cassette Tuner Deck */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                <PixelStage
                  tapeCode={selectedTape.code}
                  tapeAccent={selectedTape.accentColor}
                  tapeShell={selectedTape.shellColor}
                  frequency={selectedTape.frequency}
                  isSpeaking={false}
                  playbackRate={DIFFICULTY_CONFIGS[difficulty].rate}
                  combo={difficulty === 'master' ? 5 : 1}
                  overdrive={difficulty === 'master'}
                  hp={DIFFICULTY_CONFIGS[difficulty].maxHp}
                  maxHp={DIFFICULTY_CONFIGS[difficulty].maxHp}
                  stageEvent="idle"
                  isBoss={false}
                  progressRatio={
                    (profile.stageRecords[selectedTape.id]?.stars || 0) / 3 || 0.2
                  }
                />

                {/* Dimension 1: CEFR Band Filter & Cassette List */}
                <div className="pixel-panel p-4 flex-1 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-100">
                      01. 选择播客磁带（CEFR 分级频段）
                    </h2>
                    <div className="flex items-center gap-1 bg-[#0B101D] p-1 border border-[#243252]">
                      {(['ALL', 'A1-A2', 'B1-B2', 'C1-C2'] as const).map((band) => (
                        <button
                          key={band}
                          type="button"
                          onClick={() => {
                            audioEngine.playDialClick();
                            setCefrFilter(band);
                          }}
                          className={`px-2.5 py-1 text-xs font-mono-num whitespace-nowrap ${
                            cefrFilter === band
                              ? 'bg-sky-600 text-white font-bold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {band === 'ALL' ? '全部' : band}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredTapes.map((tape) => {
                      const active = tape.id === selectedTape.id;
                      const unlocked = isTapeUnlocked(tape);
                      const stars = profile.stageRecords[tape.id]?.stars || 0;

                      return (
                        <button
                          key={tape.id}
                          type="button"
                          onClick={() => {
                            audioEngine.playDialClick();
                            setSelectedTapeId(tape.id);
                          }}
                          className={`p-3 text-left border-2 transition-colors flex flex-col gap-2 cursor-pointer ${
                            active
                              ? 'bg-[#1A2744] border-amber-400'
                              : 'bg-[#0F1627] border-[#243252] hover:border-slate-500'
                          }`}
                        >
                          <PixelCassetteCardArt tape={tape} stars={stars} locked={!unlocked} />
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-mono-num">
                              <span className="text-sky-300">{tape.cefr}</span>
                              <span className="flex items-center gap-0.5">
                                {unlocked ? (
                                  [1, 2, 3].map((n) => (
                                    <Star
                                      key={n}
                                      className={`w-3 h-3 ${
                                        n <= stars
                                          ? 'text-yellow-400 fill-yellow-400'
                                          : 'text-slate-700'
                                      }`}
                                    />
                                  ))
                                ) : (
                                  <Lock className="w-3 h-3 text-slate-500" />
                                )}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-slate-100 mt-0.5 truncate">
                              {tape.title}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {tape.sourceLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right 5 cols: 3D Difficulty Tuner, Run Mode & Launch Console */}
              <div className="lg:col-span-5 pixel-panel p-4 sm:p-5 flex flex-col justify-between gap-5">
                <div className="flex flex-col gap-5">
                  {/* Selected Tape Info Header */}
                  <div className="pb-3 border-b border-[#243252]">
                    <div className="text-xs font-mono-num text-amber-400">
                      {selectedTape.code} · {selectedTape.frequency} · {selectedTape.cefr}
                    </div>
                    <h2 className="text-xl font-bold text-slate-50 mt-1">{selectedTape.title}</h2>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {selectedTape.description}
                    </p>
                  </div>

                  {/* Dimension 2: Game Challenge Tier */}
                  <div className="flex flex-col gap-2">
                    <div className="text-xs font-bold text-slate-200">
                      02. 调制挑战档位（语速 · 题型 · 容错）
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(['easy', 'normal', 'hard', 'master'] as DifficultyTier[]).map((tier) => {
                        const cfg = DIFFICULTY_CONFIGS[tier];
                        const locked = tier === 'master' && !isMasterUnlocked;
                        const selected = difficulty === tier;

                        return (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => {
                              audioEngine.playDialClick();
                              if (locked) {
                                setNotice('静默深空 (Master) 需先通关任意 1 卷磁带，或在「榜单生态」验证关注「远路漫漫」解锁。');
                                return;
                              }
                              setDifficulty(tier);
                            }}
                            className={`p-2.5 text-left border-2 transition-colors cursor-pointer ${
                              selected
                                ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                                : locked
                                ? 'bg-[#0C111E] border-[#1D2740] text-slate-500'
                                : 'bg-[#0F1627] border-[#243252] hover:border-slate-500 text-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-bold">{cfg.name}</span>
                              {locked ? (
                                <Lock className="w-3.5 h-3.5 text-slate-500" />
                              ) : (
                                <span className="font-mono-num text-[11px] text-amber-300">
                                  ×{cfg.scoreMultiplier.toFixed(1)}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono-num text-slate-400 mt-0.5">
                              {cfg.rate}x · {cfg.maxHp}HP · {cfg.timeLimitSec ? `${cfg.timeLimitSec}s` : '不限时'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {DIFFICULTY_CONFIGS[difficulty].description}
                    </p>
                  </div>

                  {/* Dimension 3: Run Mode */}
                  <div className="flex flex-col gap-2">
                    <div className="text-xs font-bold text-slate-200">03. 选择单局班次</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['express', '极速 6 句', '~2 分钟碎片局'],
                          ['standard', '标准 10 句', '含同频段拓展句'],
                          ['endless', '无尽生存', '渐进加速冲榜'],
                          ['daily', '今日电波', `${todayBeijing} 同题`],
                        ] as const
                      ).map(([mId, title, sub]) => (
                        <button
                          key={mId}
                          type="button"
                          onClick={() => {
                            audioEngine.playDialClick();
                            setRunMode(mId);
                          }}
                          className={`p-2.5 text-left border-2 transition-colors cursor-pointer ${
                            runMode === mId
                              ? 'bg-sky-500/15 border-sky-400 text-sky-100'
                              : 'bg-[#0F1627] border-[#243252] hover:border-slate-500 text-slate-300'
                          }`}
                        >
                          <div className="text-xs font-bold">{title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Equipped Plugins Strip */}
                  <div className="pixel-panel-dark p-3 flex items-center justify-between gap-2">
                    <div className="text-xs min-w-0">
                      <span className="text-slate-400">当前装配插件：</span>
                      <span className="text-amber-200">
                        {profile.equippedPlugins.length === 0
                          ? '未装配（点击右侧前往维修台）'
                          : profile.equippedPlugins
                              .map((id) => RADIO_PLUGINS.find((p) => p.id === id)?.name)
                              .filter(Boolean)
                              .join(' · ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playDialClick();
                        setView('plugins');
                      }}
                      className="text-xs text-sky-300 hover:text-sky-200 underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      调配 ({profile.equippedPlugins.length}/3)
                    </button>
                  </div>
                </div>

                {/* Single Dominant Primary CTA */}
                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => startTapeRun(selectedTape.id)}
                    className="pixel-btn pixel-btn-amber w-full py-3.5 text-base font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    开始破译电波
                  </button>
                  {!hydrated && (
                    <span className="text-[11px] text-center text-slate-500">正在同步存档...</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {view === 'playing' && activeSession && (
          <GameWorkbench
            tape={activeSession.tape}
            sentences={activeSession.sentences}
            difficulty={activeSession.difficulty}
            mode={activeSession.mode}
            dailyDateKey={activeSession.dailyDateKey}
            profile={profile}
            guideOpen={guideOpen}
            onOpenGuide={() => setGuideOpen(true)}
            onToggleMute={handleToggleMute}
            onAbort={() => setView('lobby')}
            onFinish={handleFinishRun}
          />
        )}

        {view === 'summary' && lastResult && (
          <TelegraphSummaryView
            result={lastResult}
            onPlayAgain={() => {
              if (activeSession) {
                setView('playing');
              } else {
                startTapeRun(lastResult.tapeId, lastResult.difficulty, lastResult.mode);
              }
            }}
            onRepairMissedNow={startRepairRun}
            onBackLobby={() => setView('lobby')}
            onShowEcosystemNote={(msg) => setNotice(msg)}
          />
        )}

        {view === 'codex' && (
          <CodexView
            profile={profile}
            isTapeUnlocked={isTapeUnlocked}
            onPlayTape={(tapeId) => {
              setSelectedTapeId(tapeId);
              startTapeRun(tapeId);
            }}
          />
        )}

        {view === 'plugins' && (
          <PluginsView
            profile={profile}
            onBuyPlugin={handleBuyPlugin}
            onToggleEquipPlugin={handleToggleEquipPlugin}
          />
        )}

        {view === 'repair' && (
          <RepairRoomView
            profile={profile}
            allSentences={allSentences}
            onStartRepairRun={startRepairRun}
          />
        )}

        {view === 'boards' && (
          <BoardsView
            profile={profile}
            onClaimFollowBonus={handleClaimFollowBonus}
            onClaimTripleBonus={handleClaimTripleBonus}
            onShowEcosystemNote={(msg) => setNotice(msg)}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[#1C2740] py-4 px-4 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span>《电波破译局：远路信号》</span>
          <span aria-hidden="true">·</span>
          <span>远路漫漫 · 远路播客出品</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" />
            公有领域 VOA 与经典文学分级素材
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => {
              audioEngine.playDialClick();
              setGuideOpen(true);
            }}
            className="text-slate-400 hover:text-amber-300 underline decoration-dotted cursor-pointer"
          >
            游戏指南
          </button>
        </div>
      </footer>

      <GameGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} inGame={view === 'playing'} />
    </div>
  );
}
