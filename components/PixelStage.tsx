'use client';

import React, { useEffect, useRef } from 'react';

export type StageEventState = 'idle' | 'speaking' | 'correct' | 'wrong' | 'shield' | 'boss';

interface PixelStageProps {
  tapeCode: string;
  tapeAccent: string;
  tapeShell: string;
  frequency: string;
  isSpeaking: boolean;
  playbackRate: number;
  combo: number;
  overdrive: boolean;
  hp: number;
  maxHp: number;
  stageEvent: StageEventState;
  isBoss: boolean;
  progressRatio: number; // 0..1
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

const LOGICAL_W = 320;
const LOGICAL_H = 116;

export default function PixelStage({
  tapeCode,
  tapeAccent,
  tapeShell,
  frequency,
  isSpeaking,
  playbackRate,
  combo,
  overdrive,
  hp,
  maxHp,
  stageEvent,
  isBoss,
  progressRatio,
}: PixelStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    tapeCode,
    tapeAccent,
    tapeShell,
    frequency,
    isSpeaking,
    playbackRate,
    combo,
    overdrive,
    hp,
    maxHp,
    stageEvent,
    isBoss,
    progressRatio,
  });

  useEffect(() => {
    propsRef.current = {
      tapeCode,
      tapeAccent,
      tapeShell,
      frequency,
      isSpeaking,
      playbackRate,
      combo,
      overdrive,
      hp,
      maxHp,
      stageEvent,
      isBoss,
      progressRatio,
    };
  }, [
    tapeCode,
    tapeAccent,
    tapeShell,
    frequency,
    isSpeaking,
    playbackRate,
    combo,
    overdrive,
    hp,
    maxHp,
    stageEvent,
    isBoss,
    progressRatio,
  ]);

  const particlesRef = useRef<Particle[]>([]);
  const prevEventRef = useRef<StageEventState>('idle');

  useEffect(() => {
    if (stageEvent !== prevEventRef.current) {
      prevEventRef.current = stageEvent;
      if (stageEvent === 'correct') {
        for (let i = 0; i < 18; i++) {
          particlesRef.current.push({
            x: 256,
            y: 44,
            vx: (Math.random() - 0.5) * 3.2,
            vy: (Math.random() - 0.7) * 2.6,
            life: 24 + Math.random() * 14,
            color: overdrive ? '#FACC15' : '#34D399',
            size: Math.random() > 0.5 ? 2 : 3,
          });
        }
      } else if (stageEvent === 'wrong') {
        for (let i = 0; i < 16; i++) {
          particlesRef.current.push({
            x: 256,
            y: 48,
            vx: (Math.random() - 0.5) * 3.5,
            vy: (Math.random() - 0.5) * 2.5,
            life: 20 + Math.random() * 12,
            color: i % 2 === 0 ? '#FB7185' : '#F59E0B',
            size: 2,
          });
        }
      } else if (stageEvent === 'shield') {
        for (let i = 0; i < 14; i++) {
          particlesRef.current.push({
            x: 160,
            y: 56,
            vx: (Math.random() - 0.5) * 2.8,
            vy: (Math.random() - 0.5) * 2.4,
            life: 22,
            color: '#38BDF8',
            size: 2,
          });
        }
      }
    }
  }, [stageEvent, overdrive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let tick = 0;
    let scrollX = 0;
    let reelAngle = 0;

    // Pre-generate deterministic stars
    const stars = Array.from({ length: 24 }, (_, i) => ({
      x: (i * 37 + 11) % 102,
      y: (i * 19 + 5) % 44,
      phase: i * 0.7,
    }));

    const drawPixelRect = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
    };

    const render = () => {
      tick += 1;
      const p = propsRef.current;
      ctx.imageSmoothingEnabled = false;

      const speedMul = p.overdrive ? 2.4 : 1.0;
      scrollX = (scrollX + 0.55 * speedMul) % 120;
      if (p.isSpeaking) {
        reelAngle += 0.08 * p.playbackRate;
      } else {
        reelAngle += 0.012;
      }

      // Base console metal housing
      drawPixelRect(0, 0, LOGICAL_W, LOGICAL_H, '#0E1526');
      // Metallic top/bottom trim
      drawPixelRect(0, 0, LOGICAL_W, 3, '#243252');
      drawPixelRect(0, LOGICAL_H - 3, LOGICAL_W, 3, '#070B14');

      // ============================================================
      // ZONE 1: MIDNIGHT EXPRESS TRAIN WINDOW (x: 6..110, y: 8..106)
      // ============================================================
      const wx = 6;
      const wy = 8;
      const ww = 104;
      const wh = 98;

      // Window frame
      drawPixelRect(wx - 2, wy - 2, ww + 4, wh + 4, '#29385A');
      drawPixelRect(wx, wy, ww, wh, '#070D1D');

      // Night sky bands
      drawPixelRect(wx, wy, ww, 26, p.overdrive ? '#141B3D' : '#091124');
      drawPixelRect(wx, wy + 26, ww, 24, p.overdrive ? '#1C254F' : '#101B36');
      drawPixelRect(wx, wy + 50, ww, 22, '#162544');

      // Pixel crescent moon
      drawPixelRect(wx + 80, wy + 9, 10, 10, p.overdrive ? '#FDE047' : '#FEF08A');
      drawPixelRect(wx + 84, wy + 9, 6, 8, p.overdrive ? '#141B3D' : '#091124');

      // Stars or Overdrive star streaks
      stars.forEach((s) => {
        const sx = wx + ((s.x - scrollX * (p.overdrive ? 1.8 : 0.15) + 1040) % ww);
        const sy = wy + 4 + s.y;
        const twinkle = Math.sin(tick * 0.08 + s.phase) > 0.1;
        if (p.overdrive) {
          drawPixelRect(sx, sy, 5, 1, '#FACC15');
          drawPixelRect(sx + 5, sy, 2, 1, '#38BDF8');
        } else if (twinkle) {
          drawPixelRect(sx, sy, 1, 1, '#E2E8F0');
        } else {
          drawPixelRect(sx, sy, 1, 1, '#64748B');
        }
      });

      // Distant pixel pine hills (parallax layer 1)
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();

      for (let i = -1; i < 6; i++) {
        const hx = wx + i * 28 - ((scrollX * 0.45) % 28);
        drawPixelRect(hx, wy + 60, 28, 38, '#0D172B');
        drawPixelRect(hx + 4, wy + 55, 20, 6, '#0D172B');
        drawPixelRect(hx + 8, wy + 51, 12, 5, '#0D172B');
      }

      // Foreground silhouetted trees + passing telegraph poles (parallax layer 2)
      for (let i = -1; i < 4; i++) {
        const px = wx + i * 48 - ((scrollX * 1.4) % 48);
        // Telegraph pole
        drawPixelRect(px + 12, wy + 34, 2, 64, '#050914');
        drawPixelRect(px + 8, wy + 40, 10, 2, '#050914');
        // Subtle amber lamp dot on pole
        drawPixelRect(px + 12, wy + 38, 2, 2, p.overdrive ? '#38BDF8' : '#F59E0B');
      }

      // Train track sill + window glass sheen
      drawPixelRect(wx, wy + 84, ww, 14, '#090F1E');
      drawPixelRect(wx, wy + 83, ww, 2, '#1E2D4B');
      // Subtle diagonal window reflection
      drawPixelRect(wx + 8, wy + 12, 2, 24, 'rgba(148,163,184,0.12)');
      drawPixelRect(wx + 12, wy + 18, 1, 16, 'rgba(148,163,184,0.08)');
      ctx.restore();

      // Tiny Farway Express nameplate under window
      drawPixelRect(wx + 2, wy + wh - 11, 58, 9, 'rgba(11,15,26,0.82)');
      ctx.fillStyle = p.overdrive ? '#FACC15' : '#94A3B8';
      ctx.font = 'bold 6px monospace';
      ctx.fillText(p.overdrive ? 'OVERDRIVE!' : 'FARWAY EXP', wx + 5, wy + wh - 4);

      // ============================================================
      // ZONE 2: RETRO PIXEL CASSETTE DECK (x: 118..218, y: 8..106)
      // ============================================================
      const cx = 118;
      const cy = 8;
      const cw = 100;
      const ch = 98;

      // Deck bay recess
      drawPixelRect(cx, cy, cw, ch, '#0A0F1D');
      drawPixelRect(cx, cy, cw, 2, '#1E2942');
      drawPixelRect(cx, cy + ch - 2, cw, 2, '#243252');

      // Cassette body
      const tx = cx + 6;
      const ty = cy + 12;
      const tw = 88;
      const th = 58;
      drawPixelRect(tx, ty, tw, th, p.tapeShell);
      drawPixelRect(tx + 2, ty + 2, tw - 4, th - 4, '#182238');
      // Top colorful sticker label
      drawPixelRect(tx + 5, ty + 5, tw - 10, 16, p.tapeAccent);
      drawPixelRect(tx + 7, ty + 7, tw - 14, 12, '#0B101D');
      ctx.fillStyle = p.tapeAccent;
      ctx.font = 'bold 7px monospace';
      ctx.fillText(`${p.tapeCode}  ${p.frequency}`, tx + 11, ty + 15);

      // Center tape window
      drawPixelRect(tx + 12, ty + 25, tw - 24, 20, '#070B14');
      drawPixelRect(tx + 13, ty + 26, tw - 26, 18, '#10182C');

      // Animated tape ribbon inside window
      const leftTapeRadius = Math.max(4, Math.floor(8 - p.progressRatio * 3));
      const rightTapeRadius = Math.max(4, Math.floor(5 + p.progressRatio * 3));

      const drawReel = (rx: number, ry: number, tapeR: number) => {
        // Magnetic tape spool ring
        drawPixelRect(rx - tapeR, ry - tapeR, tapeR * 2, tapeR * 2, '#2B1F1E');
        // White hub
        drawPixelRect(rx - 4, ry - 4, 8, 8, '#CBD5E1');
        drawPixelRect(rx - 2, ry - 2, 4, 4, '#0B0F1A');
        // Rotating pixel spokes
        for (let k = 0; k < 3; k++) {
          const a = reelAngle + (k * Math.PI * 2) / 3;
          const sx = rx + Math.round(Math.cos(a) * 3);
          const sy = ry + Math.round(Math.sin(a) * 3);
          drawPixelRect(sx, sy, 1, 1, '#0F172A');
        }
      };

      drawReel(tx + 27, ty + 35, leftTapeRadius);
      drawReel(tx + 61, ty + 35, rightTapeRadius);
      // Connecting ribbon strip
      drawPixelRect(tx + 35, ty + 34, 18, 2, '#475569');
      if (p.isSpeaking) {
        const pulseX = tx + 35 + (Math.floor(tick * 0.7) % 16);
        drawPixelRect(pulseX, ty + 34, 3, 2, p.overdrive ? '#FACC15' : '#38BDF8');
      }

      // Cassette trapezoid bottom pins
      drawPixelRect(tx + 14, ty + th - 8, tw - 28, 8, '#0F172A');
      drawPixelRect(tx + 22, ty + th - 5, 4, 3, '#475569');
      drawPixelRect(tx + tw - 26, ty + th - 5, 4, 3, '#475569');
      // Corner screws
      drawPixelRect(tx + 3, ty + 3, 2, 2, '#64748B');
      drawPixelRect(tx + tw - 5, ty + 3, 2, 2, '#64748B');
      drawPixelRect(tx + 3, ty + th - 5, 2, 2, '#64748B');
      drawPixelRect(tx + tw - 5, ty + th - 5, 2, 2, '#64748B');

      // Deck progress bar & Signal HP LEDs beneath cassette
      drawPixelRect(cx + 6, cy + 76, 88, 6, '#151E33');
      const fillW = Math.floor(86 * Math.min(1, Math.max(0.05, p.progressRatio)));
      drawPixelRect(cx + 7, cy + 77, fillW, 4, p.overdrive ? '#FACC15' : p.tapeAccent);

      // Signal HP LED blocks
      for (let i = 0; i < p.maxHp; i++) {
        const lx = cx + 6 + i * 11;
        const alive = i < p.hp;
        drawPixelRect(lx, cy + 87, 8, 6, alive ? (p.hp === 1 ? '#FB7185' : '#34D399') : '#1E293B');
        if (alive) {
          drawPixelRect(lx + 1, cy + 88, 3, 2, '#ECFDF5');
        }
      }
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 6px monospace';
      ctx.fillText(`×${p.combo >= 5 ? 5 : p.combo >= 3 ? 3 : p.combo >= 2 ? 2 : 1}`, cx + 78, cy + 93);

      // ============================================================
      // ZONE 3: OSCILLOSCOPE & STATIC GLITCH SPRITE (x: 224..314)
      // ============================================================
      const ox = 224;
      const oy = 8;
      const ow = 90;
      const oh = 98;

      // CRT housing
      drawPixelRect(ox - 1, oy - 1, ow + 2, oh + 2, '#2B3A5C');
      drawPixelRect(ox, oy, ow, oh, '#061114');

      // Subtle phosphor grid
      for (let gx = ox + 10; gx < ox + ow; gx += 12) {
        drawPixelRect(gx, oy, 1, oh, 'rgba(56,189,248,0.08)');
      }
      for (let gy = oy + 12; gy < oy + oh; gy += 12) {
        drawPixelRect(ox, gy, ow, 1, 'rgba(56,189,248,0.08)');
      }

      // Static Glitch Sprite (静电噪点怪) at top of CRT (y: 16..56)
      const wobbleY = Math.round(Math.sin(tick * 0.12) * 2);
      const glitchBaseX = ox + 35 + (p.stageEvent === 'wrong' ? (tick % 4) - 2 : 0);
      const glitchBaseY = oy + 16 + wobbleY;

      const spriteColor =
        p.stageEvent === 'correct'
          ? '#34D399'
          : p.stageEvent === 'wrong'
          ? '#FB7185'
          : p.isBoss
          ? '#C084FC'
          : p.overdrive
          ? '#FACC15'
          : '#F59E0B';

      // Boss crown if boss question
      if (p.isBoss) {
        drawPixelRect(glitchBaseX + 3, glitchBaseY - 6, 14, 4, '#FACC15');
        drawPixelRect(glitchBaseX + 3, glitchBaseY - 9, 3, 3, '#FACC15');
        drawPixelRect(glitchBaseX + 8, glitchBaseY - 10, 4, 4, '#FACC15');
        drawPixelRect(glitchBaseX + 14, glitchBaseY - 9, 3, 3, '#FACC15');
      }

      // Glitch antenna & jagged pixel body
      drawPixelRect(glitchBaseX + 4, glitchBaseY - 2, 2, 3, spriteColor);
      drawPixelRect(glitchBaseX + 14, glitchBaseY - 2, 2, 3, spriteColor);
      drawPixelRect(glitchBaseX + 2, glitchBaseY + 1, 16, 14, spriteColor);
      drawPixelRect(glitchBaseX, glitchBaseY + 4, 20, 8, spriteColor);
      // Pixel glitch legs
      const legOffset = (Math.floor(tick / 8) % 2) * 2;
      drawPixelRect(glitchBaseX + 2, glitchBaseY + 15, 4, 3 + legOffset, spriteColor);
      drawPixelRect(glitchBaseX + 8, glitchBaseY + 15, 4, 4 - legOffset, spriteColor);
      drawPixelRect(glitchBaseX + 14, glitchBaseY + 15, 4, 3 + legOffset, spriteColor);

      // Eyes
      if (p.stageEvent === 'correct') {
        // X X defeated eyes
        drawPixelRect(glitchBaseX + 4, glitchBaseY + 5, 4, 2, '#061114');
        drawPixelRect(glitchBaseX + 12, glitchBaseY + 5, 4, 2, '#061114');
      } else {
        drawPixelRect(glitchBaseX + 4, glitchBaseY + 5, 4, 4, '#061114');
        drawPixelRect(glitchBaseX + 12, glitchBaseY + 5, 4, 4, '#061114');
        drawPixelRect(glitchBaseX + 5, glitchBaseY + 6, 2, 2, '#F8FAFC');
        drawPixelRect(glitchBaseX + 13, glitchBaseY + 6, 2, 2, '#F8FAFC');
      }
      // Mouth
      drawPixelRect(glitchBaseX + 6, glitchBaseY + 11, 8, 2, '#061114');

      // Occasional static noise bars across sprite
      if (p.isSpeaking || p.stageEvent === 'wrong' || p.isBoss) {
        if (tick % 6 < 2) {
          drawPixelRect(glitchBaseX - 3, glitchBaseY + (tick % 12), 26, 1, 'rgba(255,255,255,0.45)');
        }
      }

      // Live Pixel Oscilloscope Spectrum (y: 62..98)
      const bars = 14;
      const barW = 4;
      const barGap = 2;
      const startBarX = ox + 4;
      const baseLineY = oy + 90;

      for (let b = 0; b < bars; b++) {
        let amp = 3;
        if (p.isSpeaking) {
          const wave =
            Math.abs(Math.sin(tick * 0.24 + b * 0.65)) * 16 +
            Math.abs(Math.cos(tick * 0.17 - b * 0.4)) * 10;
          amp = Math.max(3, Math.min(26, Math.round(wave)));
        } else {
          amp = 2 + Math.round(Math.abs(Math.sin(tick * 0.05 + b * 0.5)) * 3);
        }

        const bx = startBarX + b * (barW + barGap);
        const barColor =
          p.stageEvent === 'wrong'
            ? '#FB7185'
            : p.overdrive
            ? b % 2 === 0
              ? '#FACC15'
              : '#38BDF8'
            : p.isBoss
            ? '#C084FC'
            : '#38BDF8';

        drawPixelRect(bx, baseLineY - amp, barW, amp, barColor);
        // Bright cap pixel
        drawPixelRect(bx, baseLineY - amp - 2, barW, 1, '#E0F2FE');
      }

      // Label at bottom of CRT
      ctx.fillStyle = p.isSpeaking ? '#38BDF8' : '#64748B';
      ctx.font = 'bold 6px monospace';
      ctx.fillText(
        p.isBoss ? 'BOSS SIGNAL' : p.isSpeaking ? `RX ${p.playbackRate.toFixed(2)}X` : 'STANDBY',
        ox + 6,
        oy + oh - 3
      );

      // Update & draw pixel particles
      const aliveParticles: Particle[] = [];
      for (const pt of particlesRef.current) {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.08;
        pt.life -= 1;
        if (pt.life > 0) {
          drawPixelRect(pt.x, pt.y, pt.size, pt.size, pt.color);
          aliveParticles.push(pt);
        }
      }
      particlesRef.current = aliveParticles;

      // Ambient overdrive golden sparks
      if (p.overdrive && tick % 5 === 0) {
        particlesRef.current.push({
          x: 118 + Math.random() * 190,
          y: 100,
          vx: (Math.random() - 0.5) * 0.6,
          vy: -0.9 - Math.random() * 0.8,
          life: 28,
          color: Math.random() > 0.5 ? '#FACC15' : '#38BDF8',
          size: 2,
        });
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative w-full pixel-panel-dark p-1.5 overflow-hidden">
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        className="w-full h-auto block pixel-canvas"
      />
      <div className="scanline-overlay absolute inset-0" />
    </div>
  );
}
