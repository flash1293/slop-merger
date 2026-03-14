import type Matter from 'matter-js';

/** Definition of one item tier (loaded from images on disk) */
export interface ItemDef {
  /** 0-based tier index (0 = smallest) */
  tier: number;
  /** Display name derived from filename */
  name: string;
  /** HTMLImageElement ready to draw (background removed, cropped) */
  image: HTMLImageElement;
  /** Nominal size (longest axis) in game-world pixels */
  size: number;
  /** Actual render width in game pixels (respects aspect ratio) */
  renderWidth: number;
  /** Actual render height in game pixels (respects aspect ratio) */
  renderHeight: number;
  /** Convex hull vertices for Matter.Bodies.fromVertices */
  vertices: Matter.Vector[][];
}

/** Runtime state of the game */
export type GameState =
  | 'loading'   // assets loading
  | 'ready'     // waiting for first input
  | 'aiming'    // player is positioning the drop
  | 'dropping'  // item was just released, cooldown active
  | 'gameover'; // items overflowed

/** A single visual particle used in merge effects */
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;    // remaining life in ms
  maxLife: number;  // total life in ms
}

/** A body in the physics world that represents a game item */
export interface GameBody {
  body: Matter.Body;
  tier: number;
  merging: boolean;
}
