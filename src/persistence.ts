/**
 * persistence.ts — Save and restore game state to/from localStorage.
 */

const STORAGE_KEY = 'reuter-familien-spiel-save';

/** Serializable representation of one physics body */
interface SavedBody {
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVelocity: number;
}

/** Full serializable game state */
export interface SaveState {
  version: 4;
  score: number;
  highestTierReached: number;
  currentTier: number;
  nextQueue: number[];
  dropCount: number;
  bombs: number;
  bodies: SavedBody[];
  /** Which widening milestone tiers have already fired */
  reachedWidenTiers: number[];
}

/**
 * Build a save-state snapshot from the current game.
 */
export function buildSaveState(
  score: number,
  highestTierReached: number,
  currentTier: number,
  nextQueue: number[],
  dropCount: number,
  bombs: number,
  bodies: { tier: number; x: number; y: number; vx: number; vy: number; angle: number; angularVelocity: number }[],
  reachedWidenTiers: number[],
): SaveState {
  return {
    version: 4,
    score,
    highestTierReached,
    currentTier,
    nextQueue: [...nextQueue],
    dropCount,
    bombs,
    bodies,
    reachedWidenTiers,
  };
}

/**
 * Persist the save state to localStorage.
 */
export function saveToStorage(state: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable — silently ignore
  }
}

/**
 * Load a save state from localStorage, or null if none / invalid.
 */
export function loadFromStorage(): SaveState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 4) return null;
    return parsed as SaveState;
  } catch {
    return null;
  }
}

/**
 * Clear any saved game state.
 */
export function clearSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
