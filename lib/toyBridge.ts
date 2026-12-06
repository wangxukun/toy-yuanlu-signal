import { LeaderboardEntry, PlayerProfile } from './types';
import { getBeijingDateString } from './podcastData';

interface BiliToySDK {
  isSupport?: (ability: string) => Promise<boolean>;
  getUserProfile?: () => Promise<{ nickname?: string; avatar?: string; toyOpenId?: string }>;
  getAuthorRelation?: () => Promise<{ followed?: boolean; oldFan?: boolean }>;
  getVideoUserActions?: () => Promise<{ liked?: boolean; coined?: boolean; collected?: boolean }>;
  getCloudStorage?: (keys: string[]) => Promise<Record<string, string>>;
  setCloudStorage?: (entries: Record<string, string>) => Promise<void>;
  submitScore?: (params: { board: number; score: number }) => Promise<void>;
  navigate?: (params: { type: string; id: string }) => Promise<void>;
  saveImageToAlbum?: (params: { base64: string }) => Promise<void>;
}

declare global {
  interface Window {
    toy?: BiliToySDK;
  }
}

const STORAGE_PREFIX = 'yuanlu_toy_v1_';
export const AUTHOR_UID = '1439010402';
export const AUTHOR_NAME = '远路漫漫';

export function createDefaultProfile(): PlayerProfile {
  return {
    xp: 0,
    level: 1,
    coins: 80,
    streakDays: 1,
    lastPlayedDate: getBeijingDateString(),
    totalDecoded: 0,
    ownedPlugins: [],
    equippedPlugins: [],
    stageRecords: {},
    wrongWords: {},
    bestScores: {
      daily: 0,
      endless: 0,
      totalXp: 0,
    },
    dailyCompletedDate: null,
    followedAuthor: false,
    tripleLikedVideo: false,
    preferredDifficulty: 'normal',
    preferredMode: 'express',
    muted: false,
  };
}

export function isToyRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.toy);
}

async function checkSupport(ability: string): Promise<boolean> {
  if (typeof window === 'undefined' || !window.toy) return false;
  if (typeof window.toy.isSupport !== 'function') return false;
  try {
    return await window.toy.isSupport(ability);
  } catch {
    return false;
  }
}

/**
 * Splits player profile into compact <= 1024B shards compliant with Bilibili Toy Cloud Storage limits
 * and mirrors to namespaced localStorage for resilience.
 */
function serializeProfileShards(profile: PlayerProfile): Record<string, string> {
  const core = {
    xp: profile.xp,
    lv: profile.level,
    c: profile.coins,
    st: profile.streakDays,
    lp: profile.lastPlayedDate,
    td: profile.totalDecoded,
    op: profile.ownedPlugins,
    ep: profile.equippedPlugins,
    dd: profile.dailyCompletedDate,
    fa: profile.followedAuthor ? 1 : 0,
    tl: profile.tripleLikedVideo ? 1 : 0,
    pd: profile.preferredDifficulty,
    pm: profile.preferredMode,
    mu: profile.muted ? 1 : 0,
  };

  return {
    profile_v1: JSON.stringify(core),
    stages_v1: JSON.stringify(profile.stageRecords),
    wrong_words_0: JSON.stringify(profile.wrongWords),
    best_scores_v1: JSON.stringify(profile.bestScores),
  };
}

export async function loadPlayerProfile(): Promise<PlayerProfile> {
  const fallback = createDefaultProfile();
  if (typeof window === 'undefined') return fallback;

  let rawShards: Record<string, string> = {};
  const keys = ['profile_v1', 'stages_v1', 'wrong_words_0', 'best_scores_v1'];

  // 1. Try localStorage hot backup first
  for (const key of keys) {
    try {
      const val = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
      if (val) rawShards[key] = val;
    } catch {
      // ignore private browsing quota errors
    }
  }

  // 2. If inside Bilibili Toy container, merge cloud storage
  if (await checkSupport('getCloudStorage')) {
    try {
      const cloud = await window.toy?.getCloudStorage?.(keys);
      if (cloud) {
        rawShards = { ...rawShards, ...cloud };
      }
    } catch {
      // keep local backup silently
    }
  }

  try {
    const core = rawShards.profile_v1 ? JSON.parse(rawShards.profile_v1) : null;
    const stages = rawShards.stages_v1 ? JSON.parse(rawShards.stages_v1) : {};
    const wrongWords = rawShards.wrong_words_0 ? JSON.parse(rawShards.wrong_words_0) : {};
    const bestScores = rawShards.best_scores_v1 ? JSON.parse(rawShards.best_scores_v1) : fallback.bestScores;

    if (!core) return fallback;

    const today = getBeijingDateString();
    let streakDays = Number(core.st) || 1;
    if (core.lp && core.lp !== today) {
      const prev = new Date(core.lp);
      const curr = new Date(today);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
      if (diffDays === 1) streakDays += 1;
      else if (diffDays > 1) streakDays = 1;
    }

    return {
      xp: Number(core.xp) || 0,
      level: Math.max(1, Math.floor((Number(core.xp) || 0) / 300) + 1),
      coins: Number(core.c) ?? 80,
      streakDays,
      lastPlayedDate: today,
      totalDecoded: Number(core.td) || 0,
      ownedPlugins: Array.isArray(core.op) ? core.op : [],
      equippedPlugins: Array.isArray(core.ep) ? core.ep : [],
      stageRecords: stages || {},
      wrongWords: wrongWords || {},
      bestScores: {
        daily: Number(bestScores?.daily) || 0,
        endless: Number(bestScores?.endless) || 0,
        totalXp: Number(bestScores?.totalXp) || 0,
      },
      dailyCompletedDate: core.dd || null,
      followedAuthor: Boolean(core.fa),
      tripleLikedVideo: Boolean(core.tl),
      preferredDifficulty: core.pd || 'normal',
      preferredMode: core.pm || 'express',
      muted: Boolean(core.mu),
    };
  } catch {
    return fallback;
  }
}

/**
 * Batched cloud save with 307044 rate-limit exponential backoff + jitter
 */
export async function savePlayerProfileBatched(profile: PlayerProfile): Promise<void> {
  if (typeof window === 'undefined') return;
  const shards = serializeProfileShards(profile);

  for (const [k, v] of Object.entries(shards)) {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${k}`, v);
    } catch {
      // ignore storage quota errors
    }
  }

  if (!(await checkSupport('setCloudStorage'))) return;

  let delay = 1000;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await window.toy?.setCloudStorage?.(shards);
      return;
    } catch (err: unknown) {
      const e = err as { type?: string; code?: number };
      if (e?.type === 'http_error' && e?.code === 307044 && attempt < 2) {
        const jitter = Math.floor(Math.random() * 400);
        await new Promise((r) => setTimeout(r, delay + jitter));
        delay *= 2;
        continue;
      }
      return;
    }
  }
}

/**
 * Mirror-gated score submission: only calls Toy submitScore when beating local mirror best
 */
export async function submitScoreIfRecord(
  board: 1 | 2 | 3,
  score: number,
  currentBest: number
): Promise<boolean> {
  const safeScore = Math.max(0, Math.min(16777215, Math.floor(score)));
  if (safeScore <= currentBest) return false;

  if (await checkSupport('submitScore')) {
    try {
      await window.toy?.submitScore?.({ board, score: safeScore });
    } catch {
      // silent fallback
    }
  }
  return true;
}

export async function checkCreatorRelation(): Promise<{
  followed: boolean;
  tripleLiked: boolean;
  fromRealSdk: boolean;
}> {
  let followed = false;
  let tripleLiked = false;
  let fromRealSdk = false;

  if (await checkSupport('getAuthorRelation')) {
    try {
      const rel = await window.toy?.getAuthorRelation?.();
      followed = Boolean(rel?.followed);
      fromRealSdk = true;
    } catch {
      // ignore
    }
  }

  if (await checkSupport('getVideoUserActions')) {
    try {
      const act = await window.toy?.getVideoUserActions?.();
      tripleLiked = Boolean(act?.liked && act?.coined && act?.collected);
      fromRealSdk = true;
    } catch {
      // ignore
    }
  }

  return { followed, tripleLiked, fromRealSdk };
}

export async function navigateInBili(
  type: 'space' | 'video',
  id: string
): Promise<'navigated' | 'fallback'> {
  if (await checkSupport('navigate')) {
    try {
      await window.toy?.navigate?.({ type, id });
      return 'navigated';
    } catch {
      return 'fallback';
    }
  }
  return 'fallback';
}

export function getLeaderboardSnapshot(
  board: 'daily' | 'endless' | 'xp',
  profile: PlayerProfile
): LeaderboardEntry[] {
  const seedLists: Record<'daily' | 'endless' | 'xp', Omit<LeaderboardEntry, 'rank'>[]> = {
    daily: [
      { callsign: '电波猎手·林', score: 4280, badge: '静默深空' },
      { callsign: 'VOA夜行者', score: 3890, badge: '破译大师' },
      { callsign: '远路号乘务员', score: 3420, badge: '超频连击' },
      { callsign: '磁带修理师', score: 2950, badge: '习语通' },
      { callsign: '早八磨耳朵', score: 2410, badge: '稳定监听' },
    ],
    endless: [
      { callsign: '伦敦雾中听书', score: 9640, badge: '32连破' },
      { callsign: '黄石星轨', score: 7820, badge: '26连破' },
      { callsign: '短波调频员', score: 6150, badge: '21连破' },
      { callsign: '四六级冲刺中', score: 4580, badge: '16连破' },
      { callsign: '列车窗边客', score: 3120, badge: '11连破' },
    ],
    xp: [
      { callsign: '远路老电台', score: 12450, badge: 'Lv.42' },
      { callsign: '播客精听侠', score: 8920, badge: 'Lv.30' },
      { callsign: '英语破译局长', score: 6340, badge: 'Lv.22' },
      { callsign: '慢速复健党', score: 3980, badge: 'Lv.14' },
      { callsign: '像素磁带控', score: 2150, badge: 'Lv.8' },
    ],
  };

  const myScore =
    board === 'daily'
      ? profile.bestScores.daily
      : board === 'endless'
      ? profile.bestScores.endless
      : profile.xp;

  const combined: Omit<LeaderboardEntry, 'rank'>[] = [
    ...seedLists[board],
    {
      callsign: '我 (远路见习破译员)',
      score: myScore,
      badge: `Lv.${profile.level}`,
      isMe: true,
    },
  ];

  combined.sort((a, b) => b.score - a.score);

  return combined.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}
