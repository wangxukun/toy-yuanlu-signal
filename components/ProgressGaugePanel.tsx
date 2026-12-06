'use client';

import React from 'react';
import { PlayerProfile } from '@/lib/types';

interface ProgressGaugePanelProps {
  profile: PlayerProfile;
  totalLibrarySentences: number;
  clearedTapesCount: number;
  totalTapesCount: number;
}

const XP_PER_LEVEL = 300;

interface SvgRingProps {
  percent: number;
  strokeColor: string;
  trackColor?: string;
  centerTop: string;
  centerBottom: string;
  ariaLabel: string;
}

function SvgProgressRing({
  percent,
  strokeColor,
  trackColor = '#1E2942',
  centerTop,
  centerBottom,
  ariaLabel,
}: SvgRingProps) {
  const size = 64;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative w-16 h-16 shrink-0" role="img" aria-label={ariaLabel}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 block"
      >
        {/* Background segmented dial track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        {/* Subtle inner scale ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius - 5}
          fill="none"
          stroke="#19233B"
          strokeWidth={1}
          strokeDasharray="2 3"
        />
        {/* Active progress arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="butt"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none pointer-events-none">
        <span className="font-pixel text-[11px] font-bold text-slate-100 font-mono-num">
          {centerTop}
        </span>
        <span className="text-[9px] text-slate-400 font-mono-num mt-0.5">
          {centerBottom}
        </span>
      </div>
    </div>
  );
}

export default function ProgressGaugePanel({
  profile,
  totalLibrarySentences,
  clearedTapesCount,
  totalTapesCount,
}: ProgressGaugePanelProps) {
  const safeTotal = Math.max(1, totalLibrarySentences);
  const decodePercent = Math.min(100, Math.round((profile.totalDecoded / safeTotal) * 100));

  const currentLevelXp = profile.xp % XP_PER_LEVEL;
  const xpToNextLevel = XP_PER_LEVEL - currentLevelXp;
  const levelPercent = Math.round((currentLevelXp / XP_PER_LEVEL) * 100);

  return (
    <div className="pixel-panel px-4 py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
      {/* Gauge 1: Cumulative Decoding Progress */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <SvgProgressRing
          percent={decodePercent}
          strokeColor="#34D399"
          centerTop={`${decodePercent}%`}
          centerBottom="破译"
          ariaLabel={`累计破译进度 ${decodePercent}%`}
        />
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-100 whitespace-nowrap">
            累计破译进度
          </div>
          <div className="text-xs font-mono-num text-emerald-300 font-semibold mt-0.5">
            {profile.totalDecoded} / {safeTotal} 句
          </div>
          <div className="text-[11px] text-slate-400 font-mono-num truncate">
            磁带修复 {clearedTapesCount} / {totalTapesCount} 卷
          </div>
        </div>
      </div>

      {/* Subtle hairline divider */}
      <div className="hidden sm:block w-px self-stretch bg-[#243252]" aria-hidden="true" />

      {/* Gauge 2: XP to Next Level */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <SvgProgressRing
          percent={levelPercent}
          strokeColor="#F59E0B"
          centerTop={`Lv.${profile.level}`}
          centerBottom={`${levelPercent}%`}
          ariaLabel={`等级 ${profile.level}，距离下一等级还需 ${xpToNextLevel} XP`}
        />
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-100 whitespace-nowrap">
            距离 Lv.{profile.level + 1}
          </div>
          <div className="text-xs font-mono-num text-amber-300 font-semibold mt-0.5">
            还需 {xpToNextLevel} XP
          </div>
          <div className="text-[11px] text-slate-400 font-mono-num truncate">
            本级进度 {currentLevelXp} / {XP_PER_LEVEL} XP
          </div>
        </div>
      </div>
    </div>
  );
}
