/**
 * effects.ts — Particle system for merge visual effects.
 */

import type { Particle } from './types';

/** All active particles */
export const particles: Particle[] = [];

const COLORS = ['#FF6B6B', '#FFE66D', '#4ECDC4', '#45B7D1', '#96E6A1', '#DDA0DD', '#F0E68C'];

/**
 * Spawn particles at a point (used on merge).
 */
export function spawnParticles(
  x: number,
  y: number,
  size: number,
  _tint: string,
): void {
  const count = 12 + Math.floor(Math.random() * 8);

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const speed = 1.5 + Math.random() * 3;
    const life = 200 + Math.random() * 200;

    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1, // slight upward bias
      radius: 2 + Math.random() * (size * 0.06),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      alpha: 1,
      life,
      maxLife: life,
    });
  }
}

/**
 * Spawn a large explosion burst (used for bomb).
 */
export function spawnExplosion(x: number, y: number): void {
  const EXPLOSION_COLORS = ['#FF4500', '#FF6600', '#FFD700', '#FFA500', '#FF0000', '#FFFF00', '#FFF'];

  // Shockwave ring particles
  const ringCount = 36;
  for (let i = 0; i < ringCount; i++) {
    const angle = (Math.PI * 2 * i) / ringCount;
    const speed = 5 + Math.random() * 3;
    const life = 300 + Math.random() * 200;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 3 + Math.random() * 4,
      color: EXPLOSION_COLORS[Math.floor(Math.random() * EXPLOSION_COLORS.length)],
      alpha: 1,
      life,
      maxLife: life,
    });
  }

  // Inner burst
  const burstCount = 24;
  for (let i = 0; i < burstCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 6;
    const life = 400 + Math.random() * 300;
    particles.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      radius: 2 + Math.random() * 6,
      color: EXPLOSION_COLORS[Math.floor(Math.random() * EXPLOSION_COLORS.length)],
      alpha: 1,
      life,
      maxLife: life,
    });
  }

  // Smoke
  const smokeCount = 16;
  for (let i = 0; i < smokeCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 2;
    const life = 500 + Math.random() * 400;
    particles.push({
      x: x + (Math.random() - 0.5) * 30,
      y: y + (Math.random() - 0.5) * 30,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      radius: 5 + Math.random() * 8,
      color: `rgba(${80 + Math.random() * 60}, ${80 + Math.random() * 60}, ${80 + Math.random() * 60}, 0.6)`,
      alpha: 0.7,
      life,
      maxLife: life,
    });
  }
}

/**
 * Update all particles. Call each frame with delta time in ms.
 */
export function updateParticles(dt: number): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;

    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }

    const progress = 1 - p.life / p.maxLife;
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.05; // gravity on particles
    p.alpha = 1 - progress;
    p.radius *= 0.98;
  }
}

// ── Screen flash overlay ───────────────────────────────────────────────────

export interface ScreenFlash {
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export const screenFlashes: ScreenFlash[] = [];

export function addScreenFlash(color: string, duration: number, startAlpha: number): void {
  screenFlashes.push({ color, alpha: startAlpha, life: duration, maxLife: duration });
}

export function updateScreenFlashes(dt: number): void {
  for (let i = screenFlashes.length - 1; i >= 0; i--) {
    const f = screenFlashes[i];
    f.life -= dt;
    if (f.life <= 0) {
      screenFlashes.splice(i, 1);
      continue;
    }
    f.alpha = (f.life / f.maxLife) * (f.life / f.maxLife); // quadratic fade
  }
}

// ── Container widen celebration ──────────────────────────────────────────

import { CONTAINER } from './physics';

const WIDEN_COLORS = ['#FFD700', '#FFA500', '#FF6347', '#7FFFD4', '#87CEEB', '#DDA0DD', '#F0E68C', '#FFFACD'];

/**
 * Spawn a celebration effect when the container widens:
 * — sparkle cascades along both side walls
 * — golden screen flash
 * — celebration burst from center
 */
export function spawnWidenEffect(): void {
  const { x, y, width, height } = CONTAINER;
  const leftX = x;
  const rightX = x + width;

  // ── Sparkle cascades along the side walls ─────────────────────
  for (let i = 0; i < 30; i++) {
    const wallY = y + (height * i) / 30 + Math.random() * (height / 30);
    const life = 600 + Math.random() * 400;

    // Left wall sparkles (fly left)
    particles.push({
      x: leftX,
      y: wallY,
      vx: -1.5 - Math.random() * 2,
      vy: (Math.random() - 0.5) * 2 - 0.5,
      radius: 2 + Math.random() * 3,
      color: WIDEN_COLORS[Math.floor(Math.random() * WIDEN_COLORS.length)],
      alpha: 1,
      life,
      maxLife: life,
    });

    // Right wall sparkles (fly right)
    particles.push({
      x: rightX,
      y: wallY,
      vx: 1.5 + Math.random() * 2,
      vy: (Math.random() - 0.5) * 2 - 0.5,
      radius: 2 + Math.random() * 3,
      color: WIDEN_COLORS[Math.floor(Math.random() * WIDEN_COLORS.length)],
      alpha: 1,
      life,
      maxLife: life,
    });
  }

  // ── Central starburst ────────────────────────────────────────
  const cx = x + width / 2;
  const cy = y + height * 0.35;
  for (let i = 0; i < 20; i++) {
    const angle = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.3;
    const speed = 2 + Math.random() * 3;
    const life = 500 + Math.random() * 300;
    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      radius: 3 + Math.random() * 4,
      color: WIDEN_COLORS[Math.floor(Math.random() * WIDEN_COLORS.length)],
      alpha: 1,
      life,
      maxLife: life,
    });
  }

  // ── Screen flash ─────────────────────────────────────────────
  addScreenFlash('rgba(255, 215, 0, 0.35)', 800, 0.35);
}
