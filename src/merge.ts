/**
 * merge.ts — Collision-based merge logic.
 *
 * When two bodies of the same tier collide, they merge into the next tier.
 */

import Matter from 'matter-js';
import type { ItemDef } from './types';
import {
  engine,
  findGameBody,
  removeGameBody,
  createItemBody,
  checkWidenMilestone,
} from './physics';
import { spawnParticles, spawnWidenEffect } from './effects';
import { playPop, playLevelUp, unlockTierSong } from './audio';

/** Score tracking */
export let score = 0;
export function resetScore(): void {
  score = 0;
  highestTierReached = 0;
}
export function addScore(points: number): void {
  score += points;
}
export function setScore(v: number): void {
  score = v;
}

/** Highest tier produced so far (drives drop range scaling in game.ts) */
export let highestTierReached = 0;
export function setHighestTier(v: number): void {
  highestTierReached = v;
}

/** Callback for when a merge produces the highest tier */
let onMaxTierReached: (() => void) | null = null;
export function setMaxTierCallback(cb: () => void): void {
  onMaxTierReached = cb;
}

/** Pairs currently being merged this frame (to avoid double-processing) */
const mergingThisFrame = new Set<number>();

/**
 * Initialize the collision listener for merging.
 * Call once after items are loaded.
 */
export function initMergeSystem(items: ItemDef[]): void {
  const maxTier = items.length - 1;

  Matter.Events.on(engine, 'collisionStart', (event) => {
    for (const pair of event.pairs) {
      const gbA = findGameBody(pair.bodyA);
      const gbB = findGameBody(pair.bodyB);

      if (!gbA || !gbB) continue;
      if (gbA.merging || gbB.merging) continue;
      if (gbA.tier !== gbB.tier) continue;

      // Avoid processing the same body twice in one frame
      if (mergingThisFrame.has(gbA.body.id) || mergingThisFrame.has(gbB.body.id)) continue;

      const tier = gbA.tier;

      // If it's already the max tier, just remove both (they "pop")
      if (tier >= maxTier) {
        gbA.merging = true;
        gbB.merging = true;
        mergingThisFrame.add(gbA.body.id);
        mergingThisFrame.add(gbB.body.id);

        const midX = (gbA.body.position.x + gbB.body.position.x) / 2;
        const midY = (gbA.body.position.y + gbB.body.position.y) / 2;

        removeGameBody(gbA);
        removeGameBody(gbB);

        score += (tier + 1) * 20;
        spawnParticles(midX, midY, items[tier].size, '#FFD700');
        playPop();

        if (onMaxTierReached) onMaxTierReached();
        continue;
      }

      // Mark both as merging
      gbA.merging = true;
      gbB.merging = true;
      mergingThisFrame.add(gbA.body.id);
      mergingThisFrame.add(gbB.body.id);

      // Midpoint for the new item
      const midX = (gbA.body.position.x + gbB.body.position.x) / 2;
      const midY = (gbA.body.position.y + gbB.body.position.y) / 2;

      // Remove old bodies
      removeGameBody(gbA);
      removeGameBody(gbB);

      // Spawn next-tier item
      const nextDef = items[tier + 1];
      createItemBody(nextDef, midX, midY);

      // Unlock tier song (adds to shuffle pool if applicable)
      unlockTierSong(tier + 1);

      // Track highest tier reached
      if (tier + 1 > highestTierReached) {
        highestTierReached = tier + 1;
      }

      // Check if this new tier triggers a container widening
      if (checkWidenMilestone(tier + 1)) {
        spawnWidenEffect();
        playLevelUp();
      }

      // Score
      score += (tier + 1) * 10;

      // Effects
      spawnParticles(midX, midY, nextDef.size, '#FFF');
      playPop();
    }
  });

  // Clear the merge set at the end of each update
  Matter.Events.on(engine, 'afterUpdate', () => {
    mergingThisFrame.clear();
  });
}
