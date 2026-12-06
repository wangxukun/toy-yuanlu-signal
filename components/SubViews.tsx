'use client';

import React, { useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Compass,
  Download,
  Lock,
  Play,
  Radio,
  RotateCcw,
  Star,
  ThumbsUp,
  Trophy,
  UserPlus,
  Volume2,
  Wrench,
} from 'lucide-react';
import {
  CassetteTape,
  PlayerProfile,
  RunResult,
  SentenceItem,
} from '@/lib/types';
import { CASSETTE_TAPES, DIFFICULTY_CONFIGS, RADIO_PLUGINS } from '@/lib/podcastData';
import { AUTHOR_NAME, AUTHOR_UID, getLeaderboardSnapshot, navigateInBili } from '@/lib/toyBridge';
import { audioEngine } from '@/lib/audioEngine';

/**
 * Reusable pixel cassette thumbnail rendered via pure stepped pixel blocks
 */
export function PixelCassetteCardArt({
  tape,
  stars,
  locked,
  spinOnHover = false,
}: {
  tape: CassetteTape;
  stars: number;
  locked: boolean;
  spinOnHover?: boolean;
}) {
  const repaired = stars > 0;
  const shellBg = locked ? '#1B2030' : repaired ? tape.shellColor : '#1E273B';
  const stripeBg = locked ? '#334155' : repaired ? tape.accentColor : '#64748B';
  const reelClass = spinOnHover && !locked ? 'cassette-reel-spin' : '';

  const renderReel = () => (
    <div
      className={`relative w-6 h-6 rounded-full border-2 border-slate-300 bg-[#1B2640] flex items-center justify-center will-change-transform ${reelClass}`}
    >
      {/* 3 pixel spoke teeth for unmistakable rotation */}
      <span className="absolute top-0.5 left-1/2 -translate-x-1/2 w-1 h-1.5 bg-slate-200" />
      <span className="absolute bottom-1 left-1 w-1.5 h-1 bg-slate-200 rotate-45" />
      <span className="absolute bottom-1 right-1 w-1.5 h-1 bg-slate-200 -rotate-45" />
      <span className="w-2 h-2 rounded-full bg-[#080C16] border border-slate-500 z-10" />
    </div>
  );

  return (
    <div
      className="relative w-full h-24 border-2 border-[#0B0F1A] p-2 flex flex-col justify-between select-none"
      style={{
        backgroundColor: shellBg,
        boxShadow: 'inset 2px 2px 0px rgba(255,255,255,0.14), inset -2px -2px 0px rgba(0,0,0,0.45)',
      }}
    >
      {/* Top Label Strip */}
      <div className="flex items-center justify-between px-2 py-1 bg-[#0B0F1A] border border-black/40">
        <span className="font-pixel text-[10px]" style={{ color: stripeBg }}>
          {tape.code}
        </span>
        <span className="font-mono-num text-[10px] text-slate-300">{tape.frequency}</span>
      </div>

      {/* Center Dual Reels Window */}
      <div className="mx-3 h-8 bg-[#080C16] border border-[#2B3A5C] flex items-center justify-around px-3">
        {renderReel()}
        <div className="relative h-1.5 flex-1 mx-2 bg-[#1E293B] overflow-hidden">
          <div
            className="h-full w-full opacity-75 cassette-tape-feed transition-opacity duration-200"
            style={{ backgroundColor: repaired ? stripeBg : '#475569' }}
          />
        </div>
        {renderReel()}
      </div>

      {/* Color Accent Foot */}
      <div className="h-1.5 w-full" style={{ backgroundColor: stripeBg }} />
    </div>
  );
}

/* ============================================================================
   1. PIXEL CASSETTE CODEX WALL (复古像素磁带图鉴壁)
   ============================================================================ */
export function CodexView({
  profile,
  isTapeUnlocked,
  onPlayTape,
}: {
  profile: PlayerProfile;
  isTapeUnlocked: (tape: CassetteTape) => boolean;
  onPlayTape: (tapeId: string) => void;
}) {
  const clearedCount = CASSETTE_TAPES.filter((t) => (profile.stageRecords[t.id]?.stars || 0) > 0).length;
  const totalStars = CASSETTE_TAPES.reduce((sum, t) => sum + (profile.stageRecords[t.id]?.stars || 0), 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="pixel-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100">像素磁带图鉴壁</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            修复磨损磁带并冲击三星评级，点亮全彩霓虹电波馆藏
          </p>
        </div>
        <div className="flex items-center gap-5 text-xs font-mono-num">
          <div>
            <span className="text-slate-400">已修复 </span>
            <span className="text-amber-300 font-bold text-sm">
              {clearedCount} / {CASSETTE_TAPES.length}
            </span>
          </div>
          <div>
            <span className="text-slate-400">总星级 </span>
            <span className="text-yellow-300 font-bold text-sm">
              {totalStars} / {CASSETTE_TAPES.length * 3}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {CASSETTE_TAPES.map((tape) => {
          const rec = profile.stageRecords[tape.id];
          const stars = rec?.stars || 0;
          const unlocked = isTapeUnlocked(tape);

          return (
            <div
              key={tape.id}
              className={`pixel-panel p-4 flex flex-col justify-between gap-3 transition-colors ${
                unlocked ? 'codex-tape-card hover:border-amber-400/80' : 'opacity-85'
              }`}
            >
              <div className="flex flex-col gap-3">
                <PixelCassetteCardArt
                  tape={tape}
                  stars={stars}
                  locked={!unlocked}
                  spinOnHover={unlocked}
                />
                <div>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5">
                    <span className="font-mono-num text-sky-300">{tape.cefr}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{tape.sourceLabel}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-100 mt-1">{tape.title}</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{tape.description}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#243252] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-4 h-4 ${
                        n <= stars ? 'text-yellow-400 fill-yellow-400' : 'text-slate-700'
                      }`}
                    />
                  ))}
                  {rec && (
                    <span className="text-xs font-mono-num text-slate-400 ml-1.5">
                      {rec.bestScore} PTS
                    </span>
                  )}
                </div>

                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => onPlayTape(tape.id)}
                    className="pixel-btn pixel-btn-cyan px-3 py-1.5 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    调频破译
                  </button>
                ) : (
                  <span className="text-xs text-slate-500 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    通关任意1卷或关注解锁
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   2. ROGUELITE PLUGINS WORKBENCH (列车维修台 · 电波调谐插件)
   ============================================================================ */
export function PluginsView({
  profile,
  onBuyPlugin,
  onToggleEquipPlugin,
}: {
  profile: PlayerProfile;
  onBuyPlugin: (pluginId: string) => void;
  onToggleEquipPlugin: (pluginId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="pixel-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100">列车维修台 · 电波调谐插件</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            使用局内破译赚取的纯免费电波币解锁模块，单局最多同时装配 3 枚插件
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono-num text-sm">
          <div className="flex items-center gap-1.5 text-amber-300 font-bold">
            <Coins className="w-4 h-4" />
            {profile.coins} 电波币
          </div>
          <div className="text-xs text-sky-300">
            插槽已装 {profile.equippedPlugins.length} / 3
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {RADIO_PLUGINS.map((plugin) => {
          const owned = profile.ownedPlugins.includes(plugin.id);
          const equipped = profile.equippedPlugins.includes(plugin.id);
          const canAfford = profile.coins >= plugin.cost;
          const slotsFull = profile.equippedPlugins.length >= 3 && !equipped;

          return (
            <div
              key={plugin.id}
              className={`pixel-panel p-4 flex flex-col justify-between gap-3 ${
                equipped ? 'border-amber-400/80' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-pixel text-xs" style={{ color: plugin.accentColor }}>
                    {plugin.enName}
                  </span>
                  <span className="text-xs text-slate-400">
                    {equipped ? '已装配上机' : owned ? '仓库待命' : `${plugin.cost} 电波币`}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-100 mt-1">{plugin.name}</h3>
                <p className="text-xs text-amber-200/90 mt-1">{plugin.effectShort}</p>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{plugin.description}</p>
              </div>

              <div className="pt-3 border-t border-[#243252] flex items-center justify-end">
                {owned ? (
                  <button
                    type="button"
                    disabled={slotsFull}
                    onClick={() => onToggleEquipPlugin(plugin.id)}
                    className={`pixel-btn px-4 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-40 ${
                      equipped
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#1D2A45] text-slate-100'
                    }`}
                  >
                    {equipped ? '卸下插件' : slotsFull ? '插槽已满 (3/3)' : '装配到电台'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyPlugin(plugin.id)}
                    className="pixel-btn pixel-btn-amber px-4 py-1.5 text-xs font-bold disabled:opacity-40 whitespace-nowrap"
                  >
                    兑换 ({plugin.cost} 币)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   3. ORANGE WRONG-WORD REPAIR ROOM (错词磁带检修室)
   ============================================================================ */
export function RepairRoomView({
  profile,
  allSentences,
  onStartRepairRun,
}: {
  profile: PlayerProfile;
  allSentences: SentenceItem[];
  onStartRepairRun: (sentences: SentenceItem[]) => void;
}) {
  const wrongList = Object.values(profile.wrongWords).sort((a, b) => a.box - b.box || b.lastMissedAt - a.lastMissedAt);

  const handleLaunchRepair = () => {
    const ids = new Set(wrongList.map((w) => w.sentenceId));
    const matched = allSentences.filter((s) => ids.has(s.id));
    if (matched.length > 0) {
      onStartRepairRun(matched);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="pixel-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-100">错词磁带检修室</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            答错词汇自动标为琥珀橙印记并纳入 Leitner 间隔复习盒（Box 1–5）
          </p>
        </div>

        <button
          type="button"
          disabled={wrongList.length === 0}
          onClick={handleLaunchRepair}
          className="pixel-btn pixel-btn-amber px-4 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
        >
          <Wrench className="w-3.5 h-3.5" />
          只修全部错词 ({wrongList.length})
        </button>
      </div>

      {wrongList.length === 0 ? (
        <div className="pixel-panel p-8 text-center flex flex-col items-center gap-2">
          <Radio className="w-8 h-8 text-emerald-400" />
          <p className="text-sm font-medium text-slate-200">当前暂无受损错词磁带</p>
          <p className="text-xs text-slate-400">
            前往大厅破译播客电波，任何听漏或拼错的词都会自动归档至此，随时一键专项复训。
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {wrongList.map((w) => (
            <div
              key={w.sentenceId}
              className="pixel-panel p-4 border-amber-500/40 flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-base font-bold text-amber-300">
                    {w.targetWord}
                  </span>
                  <span className="font-mono-num text-xs text-slate-400">{w.phonetic}</span>
                  <span className="text-xs text-slate-200">{w.meaningCn}</span>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono-num">
                  <span className="text-amber-400">曾错 {w.missCount} 次</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-sky-300">Leitner Box {w.box}/5</span>
                  <button
                    type="button"
                    onClick={() => audioEngine.speakWord(w.targetWord, 0.82)}
                    className="pixel-btn bg-[#1B2640] text-sky-300 px-2 py-1 text-xs flex items-center gap-1"
                    title="听单词慢速发音"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    发音
                  </button>
                </div>
              </div>
              <p className="text-sm text-slate-200">{w.sentence}</p>
              <p className="text-xs text-slate-400">{w.translation}</p>
              <p className="text-xs text-slate-400 pt-1 border-t border-[#222F4D]">{w.grammarNote}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   4. LEADERBOARDS & BILIBILI STATION HUB (排行榜与远路站内生态)
   ============================================================================ */
export function BoardsView({
  profile,
  onClaimFollowBonus,
  onClaimTripleBonus,
  onShowEcosystemNote,
}: {
  profile: PlayerProfile;
  onClaimFollowBonus: () => void;
  onClaimTripleBonus: () => void;
  onShowEcosystemNote: (msg: string) => void;
}) {
  const [activeBoard, setActiveBoard] = useState<'daily' | 'endless' | 'xp'>('daily');
  const entries = getLeaderboardSnapshot(activeBoard, profile);

  const handleNavigateSpace = async () => {
    audioEngine.playDialClick();
    const res = await navigateInBili('space', AUTHOR_UID);
    if (res === 'fallback') {
      onShowEcosystemNote(
        `在 B站 Toy 内点击将调用 toy.navigate 站内直达 UP主「${AUTHOR_NAME}」(UID ${AUTHOR_UID}) 主页，主页简介与置顶动态提供远路播客网页版、Android版(AI音素级跟读)与微信小程序完整精听服务。`
      );
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: 3 Leaderboards */}
      <div className="lg:col-span-7 pixel-panel p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            电波破译局 · 站内榜单
          </h2>
          <div className="flex items-center gap-1 bg-[#0C1220] p-1 border border-[#243252]">
            {(
              [
                ['daily', '今日电波'],
                ['endless', '无尽生存'],
                ['xp', '总听译XP'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  audioEngine.playDialClick();
                  setActiveBoard(key);
                }}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeBoard === key
                    ? 'bg-amber-500 text-[#0B0F1A] font-bold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col divide-y divide-[#202C48]">
          {entries.map((row) => (
            <div
              key={`${row.rank}-${row.callsign}`}
              className={`py-2.5 px-3 flex items-center justify-between gap-3 text-sm ${
                row.isMe ? 'bg-sky-950/50 border border-sky-500/40' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`font-pixel text-xs w-6 text-center ${
                    row.rank === 1
                      ? 'text-yellow-300'
                      : row.rank === 2
                      ? 'text-slate-200'
                      : row.rank === 3
                      ? 'text-amber-500'
                      : 'text-slate-500'
                  }`}
                >
                  #{row.rank}
                </span>
                <span className={`truncate ${row.isMe ? 'text-sky-200 font-bold' : 'text-slate-200'}`}>
                  {row.callsign}
                </span>
                <span className="text-xs text-slate-400 hidden sm:inline">· {row.badge}</span>
              </div>
              <span className="font-mono-num font-bold text-amber-300 shrink-0">
                {row.score.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Right: Compliant UP 主「远路漫漫」Hub & Three-Platform Extension */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        <div className="pixel-panel p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-amber-400 font-mono-num">
                B站 UP主 · UID {AUTHOR_UID}
              </div>
              <h3 className="text-base font-bold text-slate-100 mt-0.5">
                {AUTHOR_NAME} · 远路播客信号站
              </h3>
            </div>
            <button
              type="button"
              onClick={handleNavigateSpace}
              className="pixel-btn pixel-btn-cyan px-3 py-1.5 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              访问主页
            </button>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            A1–B2 主线电波全部免交互免费畅玩。支持 UP 主互动即可解锁高阶盲听挑战与专属奖励（合规站内激励）。
          </p>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              disabled={profile.followedAuthor}
              onClick={onClaimFollowBonus}
              className={`pixel-btn px-3.5 py-2.5 text-xs flex items-center justify-between ${
                profile.followedAuthor
                  ? 'bg-emerald-950/50 border-emerald-500/60 text-emerald-200'
                  : 'bg-[#1B2640] hover:bg-[#243456] text-slate-100'
              }`}
            >
              <span className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-400" />
                关注「远路漫漫」解锁静默深空 + 圣诞颂歌
              </span>
              <span className="font-bold">
                {profile.followedAuthor ? '已解锁' : '验证领取'}
              </span>
            </button>

            <button
              type="button"
              disabled={profile.tripleLikedVideo}
              onClick={onClaimTripleBonus}
              className={`pixel-btn px-3.5 py-2.5 text-xs flex items-center justify-between ${
                profile.tripleLikedVideo
                  ? 'bg-emerald-950/50 border-emerald-500/60 text-emerald-200'
                  : 'bg-[#1B2640] hover:bg-[#243456] text-slate-100'
              }`}
            >
              <span className="flex items-center gap-2">
                <ThumbsUp className="w-4 h-4 text-amber-400" />
                联动视频一键三连 · 领 150 电波币勋章
              </span>
              <span className="font-bold">
                {profile.tripleLikedVideo ? '已领取' : '检测三连'}
              </span>
            </button>
          </div>
        </div>

        {/* Compliant Feature Card for Farway Podcast Full Ecosystem */}
        <div className="pixel-panel p-4 flex flex-col gap-2.5">
          <div className="text-xs text-sky-300 font-semibold">完整精听延展 · 远路播客全端</div>
          <div className="text-xs text-slate-300 leading-relaxed space-y-2">
            <p>
              <strong className="text-slate-100">网页版：</strong>2,100+ 集原声分级播客完整精读、词级扫光字幕与双语学习稿 PDF 导出。
            </p>
            <p>
              <strong className="text-slate-100">Android 版：</strong>整集离线缓存后台连播 + AI 音素级语音跟读评测与弱项闯关。
            </p>
            <p>
              <strong className="text-slate-100">微信小程序：</strong>生词本闪卡间隔复习与句子本影子跟读，三端进度实时同步。
            </p>
          </div>
          <p className="text-[11px] text-slate-500 pt-1 border-t border-[#222F4D]">
            前往 B站 UP主「远路漫漫」主页简介与置顶评论即可查看三端完整体验指南。
          </p>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   5. TELEGRAPH SUMMARY & CANVAS PIXEL POSTER EXPORTER (结算电报与战报存图)
   ============================================================================ */
export function TelegraphSummaryView({
  result,
  onPlayAgain,
  onRepairMissedNow,
  onBackLobby,
  onShowEcosystemNote,
}: {
  result: RunResult;
  onPlayAgain: () => void;
  onRepairMissedNow: (sentences: SentenceItem[]) => void;
  onBackLobby: () => void;
  onShowEcosystemNote: (msg: string) => void;
}) {
  const [posterSaved, setPosterSaved] = useState(false);
  const missedSentences = result.logs.filter((l) => !l.correct).map((l) => l.sentence);
  const tape = CASSETTE_TAPES.find((t) => t.id === result.tapeId);

  const exportPixelPoster = () => {
    audioEngine.playDialClick();
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 840;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;

    // Dark retro background
    ctx.fillStyle = '#0B0F1A';
    ctx.fillRect(0, 0, 640, 840);

    // Outer pixel border
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, 600, 800);
    ctx.strokeStyle = '#1E2942';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, 576, 776);

    // Header brand plate
    ctx.fillStyle = '#131B2E';
    ctx.fillRect(48, 52, 544, 110);
    ctx.fillStyle = '#F59E0B';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('SIGNAL: YUANLU', 72, 100);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('电波破译局：远路信号 · 破译战报', 72, 140);

    // Grade Stamp Box
    ctx.fillStyle = '#162038';
    ctx.fillRect(48, 186, 544, 190);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '18px sans-serif';
    ctx.fillText(`破译磁带：${result.tapeTitle}`, 72, 228);
    ctx.fillText(
      `难度档位：${DIFFICULTY_CONFIGS[result.difficulty].name} (${result.cefr})`,
      72,
      262
    );
    ctx.fillText(`最高连击：${result.maxCombo} COMBO · 准确率 ${result.accuracy}%`, 72, 296);
    ctx.fillStyle = '#FACC15';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${result.score.toLocaleString()} PTS`, 72, 348);

    // Big Grade Stamp on Right
    ctx.strokeStyle = result.grade === 'S' ? '#FACC15' : '#34D399';
    ctx.lineWidth = 5;
    ctx.strokeRect(450, 215, 112, 112);
    ctx.fillStyle = result.grade === 'S' ? '#FACC15' : '#34D399';
    ctx.font = 'bold 74px monospace';
    ctx.fillText(result.grade, 482, 296);

    // Decoded words preview
    ctx.fillStyle = '#0F1627';
    ctx.fillRect(48, 400, 544, 290);
    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('本轮核心词信号记录（琥珀橙为待修错词）', 72, 438);

    result.logs.slice(0, 7).forEach((log, idx) => {
      const y = 474 + idx * 30;
      ctx.fillStyle = log.correct ? '#34D399' : '#F59E0B';
      ctx.font = 'bold 18px monospace';
      ctx.fillText(log.correct ? '[OK]' : '[!!]', 72, y);
      ctx.fillStyle = log.correct ? '#E2E8F0' : '#FCD34D';
      ctx.fillText(log.sentence.targetWord, 128, y);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '16px sans-serif';
      ctx.fillText(log.sentence.meaningCn.slice(0, 16), 310, y);
    });

    // Footer Compliant Sign-Off (No external URL / No external QR)
    ctx.fillStyle = '#131B2E';
    ctx.fillRect(48, 712, 544, 72);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('远路漫漫 · 远路播客出品', 72, 745);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px sans-serif';
    ctx.fillText('B站搜索「远路漫漫」收听完整原声播客精讲', 72, 770);

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `signal-yuanlu-${result.tapeId}-${result.score}.png`;
    a.click();
    setPosterSaved(true);
  };

  const handleOpenVideo = async () => {
    audioEngine.playDialClick();
    const res = await navigateInBili('video', tape?.bvId || 'BV1C9ZtBAEyo');
    if (res === 'fallback') {
      onShowEcosystemNote(
        `在 B站 Toy 内点击将调用 toy.navigate 站内跳转至精讲视频 (${tape?.bvId || 'BV1C9ZtBAEyo'})，配合「远路漫漫」主页体验整集精听、AI 音素跟读与双语 PDF 导出。`
      );
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-4">
      {/* Telegraph Header Summary */}
      <div className="pixel-panel p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className={`w-16 h-16 border-2 flex items-center justify-center font-pixel text-3xl shrink-0 ${
              result.grade === 'S'
                ? 'bg-yellow-500/20 border-yellow-400 text-yellow-300'
                : result.grade === 'A'
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-sky-500/20 border-sky-400 text-sky-300'
            }`}
          >
            {result.grade}
          </div>
          <div>
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <span>{result.cleared ? '磁带修复完成' : '信号中断 · 战损复盘'}</span>
              <span aria-hidden="true">·</span>
              <span>{result.tapeTitle}</span>
            </div>
            <div className="flex items-center gap-3 mt-1">
              <span className="font-pixel text-2xl text-amber-300 font-mono-num">
                {result.score.toLocaleString()} PTS
              </span>
              <div className="flex items-center gap-0.5">
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      n <= result.stars ? 'text-yellow-400 fill-yellow-400' : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div className="text-xs text-slate-300 font-mono-num mt-1">
              准确率 {result.accuracy}% · 最高连击 {result.maxCombo} · +{result.coinsEarned} 电波币 · +{result.xpEarned} XP
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportPixelPoster}
            className="pixel-btn bg-[#1B2640] text-sky-200 px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            {posterSaved ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Download className="w-3.5 h-3.5" />}
            {posterSaved ? '战报已导出' : '生成像素战报'}
          </button>

          {missedSentences.length > 0 && (
            <button
              type="button"
              onClick={() => onRepairMissedNow(missedSentences)}
              className="pixel-btn pixel-btn-amber px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              只修本轮错词 ({missedSentences.length})
            </button>
          )}

          <button
            type="button"
            onClick={onPlayAgain}
            className="pixel-btn pixel-btn-cyan px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            再破译一轮
          </button>

          <button
            type="button"
            onClick={onBackLobby}
            className="pixel-btn bg-[#1B2640] text-slate-200 px-3.5 py-2 text-xs whitespace-nowrap"
          >
            返回大厅
          </button>
        </div>
      </div>

      {/* Sentence-by-Sentence Telegraph Breakdown (Orange Mark on Missed Words) */}
      <div className="pixel-panel p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#243252] pb-2.5">
          <h3 className="text-sm font-bold text-slate-100">
            电报译文解析卡（琥珀橙标注本轮与历史曾错词）
          </h3>
          <button
            type="button"
            onClick={handleOpenVideo}
            className="text-xs text-sky-300 hover:text-sky-200 underline decoration-dotted cursor-pointer flex items-center gap-1"
          >
            <Award className="w-3.5 h-3.5" />
            前往 B站「远路漫漫」看整集播客精讲
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          {result.logs.map((log, idx) => (
            <div
              key={`${log.sentence.id}-${idx}`}
              className={`p-3 border ${
                !log.correct
                  ? 'bg-amber-950/35 border-amber-500/60'
                  : log.wasEverMissed
                  ? 'bg-amber-950/15 border-amber-500/30'
                  : 'bg-[#0E1526] border-[#222F4D]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span
                    className={`font-mono-num font-bold ${
                      !log.correct
                        ? 'text-amber-400'
                        : log.wasEverMissed
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {log.sentence.targetWord}
                  </span>
                  <span className="font-mono-num text-xs text-slate-400">
                    {log.sentence.phonetic}
                  </span>
                  <span className="text-xs text-slate-200">
                    {log.sentence.partOfSpeech} {log.sentence.meaningCn}
                  </span>
                  {(!log.correct || log.wasEverMissed) && (
                    <span className="text-[11px] font-semibold text-amber-400">
                      · {log.correct ? '曾错已修复' : '本轮错词'}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => audioEngine.speakSentence(log.sentence.sentence, { rate: 0.9 })}
                  className="pixel-btn bg-[#1B2640] text-sky-300 px-2.5 py-1 text-xs flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  听原句
                </button>
              </div>
              <p className="text-sm text-slate-200 mt-1.5">{log.sentence.sentence}</p>
              <p className="text-xs text-slate-400 mt-0.5">{log.sentence.translation}</p>
              <p className="text-xs text-slate-400 mt-1.5 pt-1.5 border-t border-white/5">
                {log.sentence.grammarNote} {log.sentence.etymology}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
