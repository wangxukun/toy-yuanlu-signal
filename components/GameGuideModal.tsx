'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Headphones,
  Keyboard,
  Sliders,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { DIFFICULTY_CONFIGS, RADIO_PLUGINS } from '@/lib/podcastData';
import { DifficultyTier } from '@/lib/types';
import { audioEngine } from '@/lib/audioEngine';

interface GameGuideModalProps {
  open: boolean;
  onClose: () => void;
  inGame?: boolean;
}

type GuideTab = 'basics' | 'difficulty' | 'plugins' | 'shortcuts';

export default function GameGuideModal({ open, onClose, inGame = false }: GameGuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('basics');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const tabs: { id: GuideTab; label: string }[] = [
    { id: 'basics', label: '玩法与题型' },
    { id: 'difficulty', label: '难度与班次' },
    { id: 'plugins', label: '插件与错词' },
    { id: 'shortcuts', label: '操作与技巧' },
  ];

  const difficulties: DifficultyTier[] = ['easy', 'normal', 'hard', 'master'];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050811]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          audioEngine.playDialClick();
          onClose();
        }
      }}
    >
      <div className="pixel-panel w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b-2 border-[#243252] bg-[#0F1627] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="game-guide-title" className="text-base sm:text-lg font-bold text-slate-100 truncate">
                远路号电波破译员手册
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {inGame ? '阅读指南期间倒计时已自动暂停 · 按 Esc 返回破译台' : '30 秒掌握核心玩法、难度调制、电波插件与错词检修'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioEngine.playDialClick();
              onClose();
            }}
            className="pixel-btn bg-[#1B2640] text-slate-200 p-2 shrink-0 cursor-pointer"
            aria-label="关闭游戏指南"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Tab Switcher */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#0C1220] border-b border-[#222F4D] flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  audioEngine.playDialClick();
                  setTab(item.id);
                }}
                className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-[#0B0F1A] font-bold'
                    : 'bg-[#151F35] text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4 text-sm text-slate-300">
          {tab === 'basics' && (
            <>
              <div className="pixel-panel-dark p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Headphones className="w-4 h-4" />
                  核心目标：听音破译 · 修复受损播客磁带
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  收听公有领域 VOA 与经典文学分级原声，在示波器扫光推进时补全缺失词、重组语块或盲听拼写。答对击退静电噪点怪并累积连击；答错或超时扣除 1 格信号生命，同时自动以 0.85x 慢速回放目标词并记录进错词检修室。
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0F1627] border border-[#243252] p-3.5 space-y-1">
                  <div className="text-xs font-bold text-sky-300">题型 A · 频段捕获（4 选 1）</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    从 4 个音近/形近干扰词中选出听到的准确单词，重点训练真实语流中的音素辨别与连读识别。
                  </p>
                </div>
                <div className="bg-[#0F1627] border border-[#243252] p-3.5 space-y-1">
                  <div className="text-xs font-bold text-emerald-300">题型 B · 磁带拼接（语序重组）</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    按原声听到的顺序依次点选打乱的短语磁带块，强化固定搭配与地道语块语感。
                  </p>
                </div>
                <div className="bg-[#0F1627] border border-[#243252] p-3.5 space-y-1">
                  <div className="text-xs font-bold text-amber-300">题型 C · 盲听解码（精确拼写）</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    隐藏英文字幕、仅留音标与词长格，用物理键盘或底部像素软键盘逐字母拼出目标词。
                  </p>
                </div>
                <div className="bg-[#0F1627] border border-[#243252] p-3.5 space-y-1">
                  <div className="text-xs font-bold text-purple-300">题型 D · 关底终极译码（Boss）</div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    每卷磁带压轴触发情景语义理解挑战，击破 Boss 信号干扰后获得磁带星级评定与结算电报。
                  </p>
                </div>
              </div>

              <div className="bg-[#0F1627] border border-amber-500/40 p-3.5 space-y-1">
                <div className="text-xs font-bold text-yellow-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  连击超频（OVERDRIVE）与星级规则
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  连续答对触发 <span className="font-mono-num text-amber-300">×1 → ×2 → ×3 → ×5</span> 倍率递增；达成 <span className="font-mono-num text-yellow-300">5 连击</span> 进入 OVERDRIVE 超频状态，窗外星轨提速且得分大幅提升。单局存活且准确率达 50% / 70% / 90% 分别点亮 1 / 2 / 3 颗霓虹磁带星。
                </p>
              </div>
            </>
          )}

          {tab === 'difficulty' && (
            <>
              <div className="space-y-2">
                <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                  <Sliders className="w-4 h-4" />
                  四档挑战参数对比
                </div>
                <div className="overflow-x-auto border border-[#243252]">
                  <table className="w-full text-left text-xs font-mono-num">
                    <thead className="bg-[#0C1220] text-slate-400 border-b border-[#243252]">
                      <tr>
                        <th className="py-2 px-3">档位</th>
                        <th className="py-2 px-3">语速</th>
                        <th className="py-2 px-3">生命</th>
                        <th className="py-2 px-3">限时</th>
                        <th className="py-2 px-3">重听</th>
                        <th className="py-2 px-3">倍率</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2944] bg-[#0F1627]">
                      {difficulties.map((tier) => {
                        const cfg = DIFFICULTY_CONFIGS[tier];
                        return (
                          <tr key={tier}>
                            <td className="py-2.5 px-3 font-sans font-bold text-slate-100">{cfg.name}</td>
                            <td className="py-2.5 px-3 text-sky-300">{cfg.rate}x</td>
                            <td className="py-2.5 px-3 text-rose-300">{cfg.maxHp} HP</td>
                            <td className="py-2.5 px-3 text-slate-300">
                              {cfg.timeLimitSec ? `${cfg.timeLimitSec}s` : '不限时'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-300">
                              {cfg.maxReplays !== null ? `${cfg.maxReplays} 次` : '无限'}
                            </td>
                            <td className="py-2.5 px-3 text-amber-300 font-bold">
                              ×{cfg.scoreMultiplier.toFixed(1)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#0F1627] border border-[#243252] p-3.5 space-y-1.5">
                  <div className="font-bold text-slate-100">四种单局班次模式</div>
                  <p className="text-slate-400 leading-relaxed">
                    <strong className="text-slate-200">极速 6 句：</strong>2 分钟碎片精练。<br />
                    <strong className="text-slate-200">标准 10 句：</strong>融合同 CEFR 频段拓展语料。<br />
                    <strong className="text-slate-200">无尽生存：</strong>循环渐进加速，冲击无尽榜。<br />
                    <strong className="text-slate-200">今日电波：</strong>按北京时间每日固定种子抽 8 句，全服同题竞技。
                  </p>
                </div>
                <div className="bg-[#0F1627] border border-[#243252] p-3.5 space-y-1.5">
                  <div className="font-bold text-slate-100">高阶频段解锁方式</div>
                  <p className="text-slate-400 leading-relaxed">
                    A1–B2 全部 5 卷主线磁带免门槛直接畅玩。任意通关 1 卷磁带获得星级，或在「榜单生态」验证关注 UP主「远路漫漫」，即可解锁 C1–C2《圣诞颂歌》磁带与静默深空 (Master) 极限档位。
                  </p>
                </div>
              </div>
            </>
          )}

          {tab === 'plugins' && (
            <>
              <div className="space-y-2">
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Wrench className="w-4 h-4" />
                  5 枚电波调谐插件（单局最多同时装配 3 枚）
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {RADIO_PLUGINS.map((p) => (
                    <div key={p.id} className="bg-[#0F1627] border border-[#243252] p-3 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-100">{p.name}</span>
                        <span className="font-mono-num text-amber-300">{p.cost} 币</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{p.effectShort}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pixel-panel-dark p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-400">琥珀橙错词检修与 Leitner 间隔复习</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  任何答错过的单词都会永久标上琥珀橙色“曾错”印记，并归档至「错词检修室」的 Box 1 盒中。结算页可一键点击“只修本轮错词”立即复训；每次专项复习答对后盒子升级（Box 1 → Box 5），科学巩固听力盲区。
                </p>
              </div>
            </>
          )}

          {tab === 'shortcuts' && (
            <div className="space-y-3">
              <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <Keyboard className="w-4 h-4" />
                PC 键盘快捷键与高效听译技巧
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="bg-[#0F1627] border border-[#243252] p-3 flex items-center justify-between gap-2">
                  <span className="text-slate-300">频段捕获 / Boss 快速作答</span>
                  <span className="font-mono-num text-amber-300 font-bold">数字键 1 – 4</span>
                </div>
                <div className="bg-[#0F1627] border border-[#243252] p-3 flex items-center justify-between gap-2">
                  <span className="text-slate-300">盲听拼写输入 / 退格</span>
                  <span className="font-mono-num text-amber-300 font-bold">A–Z / Backspace</span>
                </div>
                <div className="bg-[#0F1627] border border-[#243252] p-3 flex items-center justify-between gap-2">
                  <span className="text-slate-300">提交拼写 / 进入下一段信号</span>
                  <span className="font-mono-num text-amber-300 font-bold">Enter / Space</span>
                </div>
                <div className="bg-[#0F1627] border border-[#243252] p-3 flex items-center justify-between gap-2">
                  <span className="text-slate-300">关闭当前手册弹窗</span>
                  <span className="font-mono-num text-amber-300 font-bold">Esc</span>
                </div>
              </div>

              <div className="pixel-panel-dark p-3.5 space-y-1.5 text-xs leading-relaxed text-slate-300">
                <div className="font-bold text-slate-100">实用操作小贴士</div>
                <p>1. <strong className="text-sky-300">点词即听：</strong>字幕区中所有已显示的英文单词均可直接点击，单独慢速朗读发音。</p>
                <p>2. <strong className="text-sky-300">盲听组合技：</strong>在 Hard / Master 档位同时装配「首尾雷达」+「慢放电容」+「静电护盾」，容错率与冲榜效率最高。</p>
                <p>3. <strong className="text-sky-300">一键存战报：</strong>结算电报页支持生成复古像素战报 PNG 图片，保留本轮成绩评级与错词清单便于复盘分享。</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Action */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#243252] bg-[#0F1627] flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            远路漫漫 · 远路播客出品
          </span>
          <button
            type="button"
            onClick={() => {
              audioEngine.playDialClick();
              onClose();
            }}
            className="pixel-btn pixel-btn-amber px-5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {inGame ? '继续破译电波' : '明白了，开始调频'}
          </button>
        </div>
      </div>
    </div>
  );
}
