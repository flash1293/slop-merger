/**
 * physics.ts — Matter.js engine, world, and container setup.
 */

import Matter from 'matter-js';
import * as decomp from 'poly-decomp-es';
import type { ItemDef, GameBody } from './types';

// Set poly-decomp for Matter.js concave body support
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(window as any).decomp = decomp;

// ── Game dimensions ──────────────────────────────────────────────────────────

/** Logical game width (the canvas is scaled to fit the viewport) — grows with container */
export let GAME_WIDTH = 400;
/** Logical game height */
export const GAME_HEIGHT = 700;

const GAME_WIDTH_INIT = 400;

/** Container inner area (the blue box where items fall into) — mutated by widenContainer() */
export const CONTAINER = {
  x: 30,          // left edge
  y: 130,         // top edge (leave room for UI)
  width: 340,     // inner width
  height: 500,    // inner height
  wallThickness: 12,
};

/** The original (narrowest) container values, for reset */
const CONTAINER_INIT = { x: 30, width: 340 };

/** The Y position of the danger line (game over if items stay above this) */
export const DANGER_Y = CONTAINER.y + 40;

/** Drop position Y (where the preview item sits before dropping) */
export const DROP_Y = CONTAINER.y + 20;

// ── Engine ───────────────────────────────────────────────────────────────────

export const engine = Matter.Engine.create({
  gravity: { x: 0, y: 1.5, scale: 0.001 },
});

export const world = engine.world;

// ── Container walls ──────────────────────────────────────────────────────────

const wallOptions: Matter.IChamferableBodyDefinition = {
  isStatic: true,
  friction: 0.5,
  restitution: 0.2,
  render: { visible: false },
  label: 'wall',
};

const { x, y, width, height, wallThickness: wt } = CONTAINER;

// Bottom wall
const bottom = Matter.Bodies.rectangle(
  x + width / 2,
  y + height + wt / 2,
  width + wt * 2,
  wt,
  wallOptions,
);

// Left wall
const left = Matter.Bodies.rectangle(
  x - wt / 2,
  y + height / 2,
  wt,
  height + wt,
  wallOptions,
);

// Right wall
const right = Matter.Bodies.rectangle(
  x + width + wt / 2,
  y + height / 2,
  wt,
  height + wt,
  wallOptions,
);

Matter.Composite.add(world, [bottom, left, right]);

// ── Container widening ───────────────────────────────────────────────────────

/** Tier thresholds that trigger a container width increase.
 *  Map: tier index → extra width added (cumulative per step). */
const WIDEN_MILESTONES: { tier: number; extraWidth: number }[] = [
  { tier: 6,   extraWidth: 56 },
  { tier: 8,   extraWidth: 56 },
  { tier: 9,   extraWidth: 56 },
  { tier: 10,  extraWidth: 56 },
  { tier: 11,  extraWidth: 56 },
  { tier: 12,  extraWidth: 56 },
  { tier: 13,  extraWidth: 56 },
  { tier: 14,  extraWidth: 56 },
  { tier: 15,  extraWidth: 56 },
  { tier: 16,  extraWidth: 56 },
  { tier: 17,  extraWidth: 56 },
];

/** Which widening milestones have already fired (reset on restart). */
const reachedMilestones = new Set<number>();

/** Get the list of reached milestone tiers (for persistence). */
export function getReachedWidenTiers(): number[] {
  return [...reachedMilestones];
}

/**
 * Restore widening milestones from a saved state.
 * Replays each milestone's widening without visual effects.
 */
export function restoreWidenMilestones(tiers: number[]): void {
  for (const tier of tiers) {
    for (const ms of WIDEN_MILESTONES) {
      if (ms.tier === tier && !reachedMilestones.has(ms.tier)) {
        reachedMilestones.add(ms.tier);
        widenContainer(ms.extraWidth);
      }
    }
  }
}

/**
 * Call when a new tier is produced by merging.
 * If the tier matches a milestone, widen the container.
 * Returns true if the container was widened.
 */
export function checkWidenMilestone(tier: number): boolean {
  for (const ms of WIDEN_MILESTONES) {
    if (tier >= ms.tier && !reachedMilestones.has(ms.tier)) {
      reachedMilestones.add(ms.tier);
      widenContainer(ms.extraWidth);
      return true;
    }
  }
  return false;
}

function widenContainer(extra: number): void {
  // Grow container symmetrically and expand game width to match
  CONTAINER.width += extra;
  GAME_WIDTH += extra;
  // Keep container centered: recalculate x from center of game
  CONTAINER.x = (GAME_WIDTH - CONTAINER.width) / 2;

  const { x: cx, y: cy, width: cw, height: ch, wallThickness: cwt } = CONTAINER;

  // Reposition left wall
  Matter.Body.setPosition(left, { x: cx - cwt / 2, y: cy + ch / 2 });
  // Reposition right wall
  Matter.Body.setPosition(right, { x: cx + cw + cwt / 2, y: cy + ch / 2 });
  // Resize and reposition bottom wall to span the new width
  Matter.Body.setPosition(bottom, { x: cx + cw / 2, y: cy + ch + cwt / 2 });
  // Scale the bottom wall to the new width
  const currentBottomW = (bottom.bounds.max.x - bottom.bounds.min.x);
  const targetBottomW = cw + cwt * 2;
  if (currentBottomW > 0) {
    Matter.Body.scale(bottom, targetBottomW / currentBottomW, 1);
  }

  console.log(`Container widened → x=${cx.toFixed(0)} w=${cw.toFixed(0)}`);
}

/** Reset the container to its original size (called on game restart). */
export function resetContainer(): void {
  reachedMilestones.clear();
  CONTAINER.x = CONTAINER_INIT.x;
  CONTAINER.width = CONTAINER_INIT.width;
  GAME_WIDTH = GAME_WIDTH_INIT;

  const { x: cx, y: cy, width: cw, height: ch, wallThickness: cwt } = CONTAINER;
  Matter.Body.setPosition(left, { x: cx - cwt / 2, y: cy + ch / 2 });
  Matter.Body.setPosition(right, { x: cx + cw + cwt / 2, y: cy + ch / 2 });
  Matter.Body.setPosition(bottom, { x: cx + cw / 2, y: cy + ch + cwt / 2 });
  const currentBottomW = (bottom.bounds.max.x - bottom.bounds.min.x);
  const targetBottomW = cw + cwt * 2;
  if (currentBottomW > 0) {
    Matter.Body.scale(bottom, targetBottomW / currentBottomW, 1);
  }
}

// ── Body management ──────────────────────────────────────────────────────────

/** All active game bodies (items in the container) */
export const gameBodies: GameBody[] = [];

/**
 * Create a physics body for an item at the given position.
 * Uses the pre-computed vertices from the item definition.
 */
export function createItemBody(
  itemDef: ItemDef,
  posX: number,
  posY: number,
): GameBody {
  const body = Matter.Bodies.fromVertices(posX, posY, itemDef.vertices, {
    restitution: 0.3,
    friction: 0.5,
    frictionAir: 0.01,
    density: 0.002,
    label: `item-${itemDef.tier}`,
  });

  // If fromVertices fails (returns undefined or weird shape), fall back to circle
  if (!body || !body.vertices || body.vertices.length < 3) {
    const fallbackBody = Matter.Bodies.circle(posX, posY, itemDef.size / 2, {
      restitution: 0.3,
      friction: 0.5,
      frictionAir: 0.01,
      density: 0.002,
      label: `item-${itemDef.tier}`,
    });
    Matter.Composite.add(world, fallbackBody);
    const gb: GameBody = { body: fallbackBody, tier: itemDef.tier, merging: false };
    gameBodies.push(gb);
    return gb;
  }

  // Correct position (fromVertices can shift the body center)
  Matter.Body.setPosition(body, { x: posX, y: posY });

  Matter.Composite.add(world, body);
  const gb: GameBody = { body, tier: itemDef.tier, merging: false };
  gameBodies.push(gb);
  return gb;
}

/**
 * Remove a game body from the world and the tracking array.
 */
export function removeGameBody(gb: GameBody): void {
  Matter.Composite.remove(world, gb.body);
  const idx = gameBodies.indexOf(gb);
  if (idx !== -1) gameBodies.splice(idx, 1);
}

/**
 * Find the GameBody associated with a Matter.Body, if any.
 */
export function findGameBody(body: Matter.Body): GameBody | undefined {
  return gameBodies.find((gb) => gb.body.id === body.id);
}

/**
 * Step the physics engine forward by dt milliseconds.
 */
export function stepPhysics(dt: number): void {
  Matter.Engine.update(engine, dt);
}
