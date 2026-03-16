/**
 * renderer.ts — Canvas rendering: background, container, items, UI, particles.
 */

import type { ItemDef, GameBody, GameState } from './types';
import { GAME_WIDTH, GAME_HEIGHT, CONTAINER, DANGER_Y, gameBodies } from './physics';
import { particles, screenFlashes } from './effects';
import { score } from './merge';

let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;

// ── Setup ────────────────────────────────────────────────────────────────────

export function initRenderer(): HTMLCanvasElement {
  canvas = document.getElementById('game') as HTMLCanvasElement;
  ctx = canvas.getContext('2d')!;
  fitToViewport();
  window.addEventListener('resize', fitToViewport);
  return canvas;
}

/** Resize the canvas so it fills the viewport **preserving the game
 *  aspect ratio**, centered horizontally with dark bars on the sides. */
function fitToViewport(): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;

  // Uniform scale — pick whichever axis is the tighter fit
  const scale = Math.min(vw / GAME_WIDTH, vh / GAME_HEIGHT);
  const cssW = Math.round(GAME_WIDTH * scale);
  const cssH = Math.round(GAME_HEIGHT * scale);

  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = cssW + 'px';
  canvas.style.height = cssH + 'px';

  canvasScale = { dpr, scale };
  lastFitWidth = GAME_WIDTH;
}

let canvasScale = { dpr: 1, scale: 1 };
let lastFitWidth = 400;

/** Re-fit the viewport if the logical game width changed (e.g. container widened). */
function ensureViewportFits(): void {
  if (GAME_WIDTH !== lastFitWidth) {
    fitToViewport();
  }
}

/** Apply the resolution transform at the start of each frame. */
function applyTransform(): void {
  const { dpr, scale } = canvasScale;
  const s = dpr * scale;
  ctx.setTransform(s, 0, 0, s, 0, 0);
}

export function getCanvas(): HTMLCanvasElement {
  return canvas;
}

// ── Main draw ────────────────────────────────────────────────────────────────

export function draw(
  state: GameState,
  items: ItemDef[],
  currentTier: number,
  nextQueue: number[],
  dropX: number,
  bombs: number,
  bombMode: boolean,
  bombTargetX: number,
  bombTargetY: number,
): void {
  // Re-fit viewport if game width changed (container widened)
  ensureViewportFits();

  // Reset transform and clear at device resolution
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  applyTransform();

  drawBackground();
  drawContainer();
  drawDangerLine(state);
  drawItems(items);
  drawDropPreview(state, items, currentTier, dropX, bombMode, bombTargetX, bombTargetY);
  drawParticles();
  drawScreenFlashes();
  drawUI(items, currentTier, nextQueue, bombs, bombMode);
  drawProgressionBar(items);

  if (state === 'gameover') {
    drawGameOver();
  }
}

// ── Background ───────────────────────────────────────────────────────────────

function drawBackground(): void {
  // Soft gradient background
  const grad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  grad.addColorStop(0, '#F5E6D3');
  grad.addColorStop(0.7, '#E8D5C4');
  grad.addColorStop(1, '#C4956A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
}

// ── Container ────────────────────────────────────────────────────────────────

function drawContainer(): void {
  const { x, y, width, height, wallThickness: wt } = CONTAINER;
  const r = 12; // corner radius

  // Outer border/shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.15)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  // Container back fill
  ctx.beginPath();
  roundedRect(x - wt, y, width + wt * 2, height + wt, r);
  ctx.fillStyle = '#B8CCE0';
  ctx.fill();
  ctx.restore();

  // Inner area
  ctx.beginPath();
  roundedRect(x, y, width, height, r - 4);
  ctx.fillStyle = '#DCE8F4';
  ctx.fill();
}

function roundedRect(x: number, y: number, w: number, h: number, r: number): void {
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── Danger line ──────────────────────────────────────────────────────────────

function drawDangerLine(state: GameState): void {
  if (state === 'gameover') return;
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(255, 80, 80, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(CONTAINER.x, DANGER_Y);
  ctx.lineTo(CONTAINER.x + CONTAINER.width, DANGER_Y);
  ctx.stroke();
  ctx.restore();
}

// ── Draw physics items ───────────────────────────────────────────────────────

function drawItems(items: ItemDef[]): void {
  for (const gb of gameBodies) {
    drawGameBody(gb, items);
  }
}

function drawGameBody(gb: GameBody, items: ItemDef[]): void {
  const { body, tier } = gb;
  const def = items[tier];
  if (!def) return;

  const { x, y } = body.position;
  const angle = body.angle;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(x, y);
  ctx.rotate(angle);

  const hw = def.renderWidth / 2;
  const hh = def.renderHeight / 2;
  ctx.drawImage(def.image, -hw, -hh, def.renderWidth, def.renderHeight);

  ctx.restore();
}

// ── Drop preview ─────────────────────────────────────────────────────────────

function drawDropPreview(
  state: GameState,
  items: ItemDef[],
  currentTier: number,
  dropX: number,
  bombMode: boolean,
  bombTargetX: number,
  bombTargetY: number,
): void {
  if (state !== 'ready' && state !== 'aiming') return;

  if (bombMode) {
    // Draw bomb preview at cursor position with blast radius hint
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(bombTargetX, bombTargetY, 160, 0, Math.PI * 2);
    ctx.fillStyle = '#FF4500';
    ctx.fill();
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(bombTargetX, bombTargetY, 60, 0, Math.PI * 2);
    ctx.fillStyle = '#FF0000';
    ctx.fill();
    ctx.restore();
    drawBombIcon(bombTargetX, bombTargetY, 22, 0.9);
  } else {
    // Vertical guide line
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(100, 100, 100, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dropX, CONTAINER.y);
    ctx.lineTo(dropX, CONTAINER.y + CONTAINER.height);
    ctx.stroke();
    ctx.restore();

    const def = items[currentTier];
    if (!def) return;
    // Ghost item at top
    ctx.save();
    ctx.globalAlpha = 0.7;
    const hw = def.renderWidth / 2;
    const hh = def.renderHeight / 2;
    const previewY = CONTAINER.y + 15;
    ctx.drawImage(def.image, dropX - hw, previewY - hh, def.renderWidth, def.renderHeight);
    ctx.restore();
  }
}

// ── UI ───────────────────────────────────────────────────────────────────────

function drawUI(items: ItemDef[], _currentTier: number, nextQueue: number[], bombs: number, bombMode: boolean): void {
  // Score
  ctx.save();
  ctx.font = 'bold 24px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#4A3728';
  ctx.textAlign = 'center';
  ctx.fillText(`Score: ${score}`, GAME_WIDTH / 2, 35);
  ctx.restore();

  // Reset button (top-left corner)
  ctx.save();
  ctx.font = '18px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#B0A090';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('\u21BB', 20, 20);
  ctx.restore();

  // Bomb indicator (top-left)
  if (bombs > 0 && !bombMode) {
    const bx = 45;
    const by = 75;
    drawBombIcon(bx, by, 16, 0.85);
    ctx.save();
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#4A3728';
    ctx.textAlign = 'left';
    ctx.fillText(`x${bombs}`, bx + 22, by + 6);
    ctx.font = '10px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#7A6A5A';
    ctx.textAlign = 'center';
    ctx.fillText('drag me!', bx + 15, by + 24);
    ctx.restore();
  }

  // Next items queue (horizontal, top-right area)
  ctx.save();
  ctx.font = '12px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#7A6A5A';
  ctx.textAlign = 'right';
  ctx.fillText('next', GAME_WIDTH - 10, 55);
  ctx.restore();

  const queueY = 80;
  let queueX = GAME_WIDTH - 15;
  for (let i = nextQueue.length - 1; i >= 0; i--) {
    const def = items[nextQueue[i]];
    if (!def) continue;
    const previewSize = i === 0 ? 36 : 26;
    const alpha = i === 0 ? 1.0 : 0.55;
    const aspect = def.renderWidth / def.renderHeight;
    const pw = aspect >= 1 ? previewSize : previewSize * aspect;
    const ph = aspect >= 1 ? previewSize / aspect : previewSize;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(def.image, queueX - pw, queueY - ph / 2, pw, ph);
    ctx.restore();
    queueX -= pw + 6;
  }
}

// ── Progression bar ──────────────────────────────────────────────────────────

function drawProgressionBar(items: ItemDef[]): void {
  const barY = GAME_HEIGHT - 55;
  const barH = 50;
  const padding = 8;
  const totalWidth = GAME_WIDTH - 40;
  const slotSize = Math.min(40, (totalWidth - padding * 2) / items.length);

  // Bar background
  ctx.save();
  ctx.fillStyle = 'rgba(107, 142, 35, 0.3)';
  ctx.strokeStyle = 'rgba(107, 142, 35, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  roundedRect(20, barY, totalWidth, barH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Draw each tier icon
  const startX = 20 + (totalWidth - items.length * slotSize) / 2;

  for (let i = 0; i < items.length; i++) {
    const ix = startX + i * slotSize + slotSize / 2;
    const iy = barY + barH / 2;
    const s = slotSize * 0.75;

    const iAspect = items[i].renderWidth / items[i].renderHeight;
    const iw = iAspect >= 1 ? s : s * iAspect;
    const ih = iAspect >= 1 ? s / iAspect : s;
    ctx.drawImage(items[i].image, ix - iw / 2, iy - ih / 2, iw, ih);
  }
}

// ── Bomb icon ────────────────────────────────────────────────────────────────

function drawBombIcon(cx: number, cy: number, radius: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;

  // Body
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
  grad.addColorStop(0, '#555');
  grad.addColorStop(1, '#1a1a1a');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Fuse nub
  ctx.beginPath();
  ctx.rect(cx - 3, cy - radius - 5, 6, 7);
  ctx.fillStyle = '#8B7355';
  ctx.fill();

  // Fuse string
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius - 5);
  ctx.quadraticCurveTo(cx + 8, cy - radius - 14, cx + 4, cy - radius - 18);
  ctx.strokeStyle = '#C49A6C';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Spark
  ctx.beginPath();
  ctx.arc(cx + 4, cy - radius - 18, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#FFD700';
  ctx.shadowColor = '#FF6600';
  ctx.shadowBlur = 6;
  ctx.fill();

  // Highlight
  ctx.beginPath();
  ctx.arc(cx - radius * 0.3, cy - radius * 0.3, radius * 0.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.shadowBlur = 0;
  ctx.fill();

  ctx.restore();
}

// ── Particles ────────────────────────────────────────────────────────────────

function drawParticles(): void {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ── Screen flashes ──────────────────────────────────────────────────────

function drawScreenFlashes(): void {
  for (const f of screenFlashes) {
    ctx.save();
    ctx.globalAlpha = f.alpha;
    ctx.fillStyle = f.color;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    ctx.restore();
  }
}

// ── Game Over ────────────────────────────────────────────────────────────────

function drawGameOver(): void {
  // Dim overlay
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Text
  ctx.font = 'bold 48px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#FFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Game Over', GAME_WIDTH / 2, GAME_HEIGHT / 2 - 30);

  ctx.font = '24px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Score: ${score}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 20);

  ctx.font = '16px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#CCC';
  ctx.fillText('Click to restart', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 60);
  ctx.restore();
}
