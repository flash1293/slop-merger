/**
 * game.ts — Game controller: state machine, input, drop logic, game loop.
 */

import Matter from 'matter-js';
import type { ItemDef, GameState } from './types';
import {
  GAME_WIDTH,
  GAME_HEIGHT,
  CONTAINER,
  DANGER_Y,
  world,
  gameBodies,
  createItemBody,
  removeGameBody,
  stepPhysics,
  resetContainer,
} from './physics';
import { initMergeSystem, resetScore, setMaxTierCallback, addScore } from './merge';
import { initRenderer, getCanvas, draw } from './renderer';
import { initAudio, loadSounds, startBgMusic, playExplosion } from './audio';
import { updateParticles, particles, spawnExplosion, updateScreenFlashes, screenFlashes } from './effects';
import { loadItems } from './items';

// ── State ────────────────────────────────────────────────────────────────────

let state: GameState = 'loading';
let items: ItemDef[] = [];
let currentTier = 0;
let nextTier = 0;
let dropX = CONTAINER.x + CONTAINER.width / 2;
let dropCooldown = 0;
let dangerTimer = 0;
let lastTime = 0;

/** Bomb system */
let dropCount = 0;
let bombs = 0;
let bombDragging = false;   // true while the user is dragging a bomb
let bombTargetX = CONTAINER.x + CONTAINER.width / 2;
let bombTargetY = CONTAINER.y + CONTAINER.height / 2;

export function getBombs(): number { return bombs; }
export function isBombDragging(): boolean { return bombDragging; }

/** How many of the lowest tiers to use for random drops */
const DROP_TIER_RANGE = 4;

/** Cooldown after dropping (ms) */
const DROP_COOLDOWN_MS = 500;

/** How long items can stay above danger line before game over (ms) */
const DANGER_TIME_MS = 2000;

// ── Initialize ───────────────────────────────────────────────────────────────

export async function startGame(): Promise<void> {
  initRenderer();
  const canvas = getCanvas();

  // Show loading state
  state = 'loading';
  requestAnimationFrame(gameLoop);

  // Load assets
  try {
    items = await loadItems();
  } catch (e) {
    console.error(e);
    alert('Failed to load item images. Make sure /public/items/ contains 01.png, 02.png, etc.');
    return;
  }

  // Init systems
  initAudio();
  await loadSounds();
  initMergeSystem(items);

  setMaxTierCallback(() => {
    console.log('🎉 Maximum tier reached!');
  });

  // Pick initial items
  currentTier = randomDropTier();
  nextTier = randomDropTier();

  // Input
  setupInput(canvas);

  // Start background music on first interaction
  const startMusic = () => {
    startBgMusic();
    canvas.removeEventListener('click', startMusic);
    canvas.removeEventListener('touchstart', startMusic);
  };
  canvas.addEventListener('click', startMusic);
  canvas.addEventListener('touchstart', startMusic);

  state = 'ready';
}

// ── Input ────────────────────────────────────────────────────────────────────

function setupInput(canvas: HTMLCanvasElement): void {
  // Scale factor for translating screen coords → game coords
  function getScale(): { sx: number; sy: number; ox: number; oy: number } {
    const rect = canvas.getBoundingClientRect();
    return {
      sx: GAME_WIDTH / rect.width,
      sy: GAME_HEIGHT / rect.height,
      ox: rect.left,
      oy: rect.top,
    };
  }

  function gameX(clientX: number): number {
    const { sx, ox } = getScale();
    const x = (clientX - ox) * sx;
    // Clamp to container bounds
    const halfSize = items[currentTier] ? items[currentTier].size / 2 : 20;
    return Math.max(
      CONTAINER.x + halfSize,
      Math.min(CONTAINER.x + CONTAINER.width - halfSize, x),
    );
  }

  function gameY(clientY: number): number {
    const { sy, oy } = getScale();
    return (clientY - oy) * sy;
  }

  /** Check if a click hit the bomb icon area (drawn at ~45,75 with r=16) */
  function isBombIconHit(clientX: number, clientY: number): boolean {
    if (bombs <= 0) return false;
    const gx = (clientX - getScale().ox) * getScale().sx;
    const gy = gameY(clientY);
    const dx = gx - 45, dy = gy - 75;
    return dx * dx + dy * dy < 30 * 30; // generous tap area
  }

  /** Clamp game X to container bounds */
  function clampX(x: number): number {
    return Math.max(CONTAINER.x, Math.min(CONTAINER.x + CONTAINER.width, x));
  }

  /** Clamp game Y to container bounds */
  function clampY(y: number): number {
    return Math.max(CONTAINER.y, Math.min(CONTAINER.y + CONTAINER.height, y));
  }

  // ── Bomb drag helpers ──────────────────────────────────────────────────
  function startBombDrag(clientX: number, clientY: number): void {
    if (bombs <= 0 || (state !== 'ready' && state !== 'aiming')) return;
    if (!isBombIconHit(clientX, clientY)) return;
    bombDragging = true;
    const { sx, sy, ox, oy } = getScale();
    bombTargetX = clampX((clientX - ox) * sx);
    bombTargetY = clampY((clientY - oy) * sy);
  }

  function moveBombOrDrop(clientX: number, clientY: number): void {
    if (bombDragging) {
      const { sx, sy, ox, oy } = getScale();
      bombTargetX = clampX((clientX - ox) * sx);
      bombTargetY = clampY((clientY - oy) * sy);
    } else if (state === 'ready' || state === 'aiming') {
      state = 'aiming';
      dropX = gameX(clientX);
    }
  }

  function releaseBombOrDrop(clientX: number, clientY: number): void {
    if (bombDragging) {
      const { sx, sy, ox, oy } = getScale();
      bombTargetX = clampX((clientX - ox) * sx);
      bombTargetY = clampY((clientY - oy) * sy);
      detonateBomb();
      bombDragging = false;
      return;
    }
    if (state === 'gameover') {
      restartGame();
      return;
    }
    if (state === 'ready' || state === 'aiming') {
      dropX = gameX(clientX);
      dropItem();
    }
  }

  // ── Mouse ──────────────────────────────────────────────────────────────
  canvas.addEventListener('mousedown', (e) => startBombDrag(e.clientX, e.clientY));
  canvas.addEventListener('mousemove', (e) => moveBombOrDrop(e.clientX, e.clientY));
  canvas.addEventListener('mouseup', (e) => releaseBombOrDrop(e.clientX, e.clientY));

  // ── Touch ──────────────────────────────────────────────────────────────
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    startBombDrag(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    moveBombOrDrop(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });

  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    releaseBombOrDrop(t.clientX, t.clientY);
  }, { passive: false });
}

// ── Drop ─────────────────────────────────────────────────────────────────────

function dropItem(): void {
  if (dropCooldown > 0) return;

  const def = items[currentTier];
  createItemBody(def, dropX, CONTAINER.y + 15);

  // Bomb tracking
  dropCount++;
  if (dropCount % 10 === 0) {
    bombs++;
    console.log(`Bomb earned! Total: ${bombs}`);
  }

  // Advance to next
  currentTier = nextTier;
  nextTier = randomDropTier();

  state = 'dropping';
  dropCooldown = DROP_COOLDOWN_MS;
}

function detonateBomb(): void {
  if (bombs <= 0) return;
  bombs--;

  const bombX = bombTargetX;
  const bombY = bombTargetY;
  const BLAST_RADIUS = 200;
  const BLAST_FORCE = 0.12;
  const VELOCITY_KICK = 18;  // direct velocity impulse for nearby items

  // Apply radial force + velocity kick to all bodies
  for (const gb of gameBodies) {
    const dx = gb.body.position.x - bombX;
    const dy = gb.body.position.y - bombY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < BLAST_RADIUS && dist > 0) {
      const falloff = 1 - dist / BLAST_RADIUS;
      // Force (sustained push)
      const strength = BLAST_FORCE * falloff;
      Matter.Body.applyForce(gb.body, gb.body.position, {
        x: (dx / dist) * strength,
        y: (dy / dist) * strength - 0.03,
      });
      // Instant velocity impulse (gives a visible "throw")
      const kick = VELOCITY_KICK * falloff;
      Matter.Body.setVelocity(gb.body, {
        x: gb.body.velocity.x + (dx / dist) * kick,
        y: gb.body.velocity.y + (dy / dist) * kick - 4 * falloff,
      });
      // Spin
      Matter.Body.setAngularVelocity(
        gb.body,
        gb.body.angularVelocity + (Math.random() - 0.5) * 0.4 * falloff,
      );
    }
  }

  // Remove items very close to blast center
  const DESTROY_RADIUS = 55;
  for (const gb of [...gameBodies]) {
    const dx = gb.body.position.x - bombX;
    const dy = gb.body.position.y - bombY;
    if (Math.sqrt(dx * dx + dy * dy) < DESTROY_RADIUS) {
      removeGameBody(gb);
      addScore(5);
    }
  }

  // Effects
  spawnExplosion(bombX, bombY);
  playExplosion();

  state = 'dropping';
  dropCooldown = DROP_COOLDOWN_MS;
}

function randomDropTier(): number {
  const maxDrop = Math.min(DROP_TIER_RANGE, items.length - 1);
  return Math.floor(Math.random() * maxDrop);
}

// ── Game over / restart ──────────────────────────────────────────────────────

function checkDanger(dt: number): void {
  if (state === 'gameover' || state === 'loading') return;

  // Check if any non-merging body is above the danger line and has settled
  const anyAbove = gameBodies.some(
    (gb) =>
      !gb.merging &&
      gb.body.position.y < DANGER_Y &&
      gb.body.speed < 2, // only count if roughly settled
  );

  if (anyAbove) {
    dangerTimer += dt;
    if (dangerTimer >= DANGER_TIME_MS) {
      state = 'gameover';
    }
  } else {
    dangerTimer = 0;
  }
}

function restartGame(): void {
  // Remove all bodies
  for (const gb of [...gameBodies]) {
    Matter.Composite.remove(world, gb.body);
  }
  gameBodies.length = 0;
  particles.length = 0;
  screenFlashes.length = 0;

  resetScore();
  resetContainer();
  dangerTimer = 0;
  dropCooldown = 0;
  dropCount = 0;
  bombs = 0;
  bombDragging = false;
  bombTargetX = CONTAINER.x + CONTAINER.width / 2;
  bombTargetY = CONTAINER.y + CONTAINER.height / 2;
  currentTier = randomDropTier();
  nextTier = randomDropTier();
  dropX = CONTAINER.x + CONTAINER.width / 2;
  state = 'ready';
}

// ── Game loop ────────────────────────────────────────────────────────────────

function gameLoop(timestamp: number): void {
  const dt = lastTime ? Math.min(timestamp - lastTime, 33) : 16; // cap at ~30fps min
  lastTime = timestamp;

  // Update cooldown
  if (dropCooldown > 0) {
    dropCooldown -= dt;
    if (dropCooldown <= 0) {
      dropCooldown = 0;
      if (state === 'dropping') {
        state = 'aiming';
      }
    }
  }

  // Physics
  if (state !== 'loading') {
    stepPhysics(dt);
  }

  // Game over check
  checkDanger(dt);

  // Particles & screen effects
  updateParticles(dt);
  updateScreenFlashes(dt);

  // Render
  draw(state, items, currentTier, nextTier, dropX, bombs, bombDragging, bombTargetX, bombTargetY);

  requestAnimationFrame(gameLoop);
}
