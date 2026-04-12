/**
 * items.ts — Discover item images from /public/items/, extract outlines,
 * and build the tier progression.
 *
 * Convention: images are named 01.png, 02.png, … NN.png in ascending order.
 * The number determines the tier (01 = smallest, NN = largest).
 */

import type { ItemDef } from './types';
import { extractOutline } from './outline';

/** Minimum item size (longest axis in px) for tier 0 */
const MIN_SIZE = 45;
/** Size increment per tier */
const SIZE_STEP = 14;

/** Human-readable names for each tier (0-indexed) */
const ITEM_NAMES: string[] = [
  'Strawberry Kitten',
   'Chocolate Ladybug',
  'Mango Flamingo',
  'Cheese Deer',
  'Friendly Smiley Man',
  'Croco Airplane',
  'Banana Lion',
  'Cutlery Ballerina',
  'Melon Stallion',
  'Flower Sahur',
  'Brezel Man',
  'Fridge Camel',
  'Car Dog',
   'Flower Dolphin',
  'Couch Pelikan',
  'Fluffy Fish',
  'Pineapple Frog',
  'Evil Speck',
];

/** Color distance threshold for background removal */
const BG_TOLERANCE = 55;

/**
 * Load all item images from /items/ and build item definitions.
 */
export async function loadItems(): Promise<ItemDef[]> {
  const items: ItemDef[] = [];
  let tier = 0;

  while (true) {
    const num = String(tier + 1).padStart(2, '0');

    let img: HTMLImageElement | null = null;
    const base = import.meta.env.BASE_URL;
    for (const ext of ['webp', 'png', 'svg']) {
      try {
        img = await loadImage(`${base}items/${num}.${ext}`);
        break;
      } catch { /* try next */ }
    }
    if (!img) break;

    const size = MIN_SIZE + tier * SIZE_STEP;

    // Remove background, crop to foreground, and compute proper dimensions
    const processed = await processImage(img, size);

    let vertices: { x: number; y: number }[][];
    try {
      vertices = extractOutline(processed.image, processed.renderWidth, processed.renderHeight);
      console.log(`Tier ${tier}: outline with ${vertices.length} convex parts`);
    } catch (e) {
      console.warn(`Outline failed for tier ${tier}, circle fallback`);
      console.error(e);
      vertices = [createCircleVertices(Math.min(processed.renderWidth, processed.renderHeight) / 2, 16)];
    }

    items.push({
      tier,
      name: ITEM_NAMES[tier] ?? `Tier ${tier + 1}`,
      image: processed.image,
      size,
      renderWidth: processed.renderWidth,
      renderHeight: processed.renderHeight,
      vertices,
    });

    tier++;
  }

  if (items.length < 2) {
    throw new Error('Need at least 2 item images in /public/items/ (01.png, 02.png, …)');
  }

  console.log(`Loaded ${items.length} item tiers`);
  return items;
}

// ── Image processing: background removal + crop + scale ──────────────────────

interface ProcessedImage {
  image: HTMLImageElement;
  renderWidth: number;
  renderHeight: number;
}

async function processImage(img: HTMLImageElement, targetSize: number): Promise<ProcessedImage> {
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  // Draw onto canvas
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const totalPixels = w * h;

  // Check if already transparent
  let transparentCount = 0;
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 200) transparentCount++;
  }
  const alreadyTransparent = transparentCount > totalPixels / 80;

  if (!alreadyTransparent) {
    // Flood-fill background removal
    floodFillBackground(data, w, h);
    ctx.putImageData(imageData, 0, 0);
  }

  // Find foreground bounding box
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 30) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Add a small margin
  const margin = Math.max(2, Math.floor(Math.max(w, h) * 0.01));
  minX = Math.max(0, minX - margin);
  minY = Math.max(0, minY - margin);
  maxX = Math.min(w - 1, maxX + margin);
  maxY = Math.min(h - 1, maxY + margin);

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  // Compute render dimensions preserving aspect ratio
  const aspect = cropW / cropH;
  let renderWidth: number, renderHeight: number;
  if (aspect >= 1) {
    renderWidth = targetSize;
    renderHeight = targetSize / aspect;
  } else {
    renderHeight = targetSize;
    renderWidth = targetSize * aspect;
  }

  // Create cropped canvas at high resolution so images stay crisp when
  // the game canvas is scaled up to fill the viewport.
  // Use up to 4× render size, capped so we never upscale past the source.
  const outScale = Math.min(4, cropW / renderWidth, cropH / renderHeight);
  const outW = Math.round(renderWidth * Math.max(outScale, 1));
  const outH = Math.round(renderHeight * Math.max(outScale, 1));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d')!;
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, outW, outH);

  // Convert to image and wait for it to load
  const processedImg = await canvasToImage(outCanvas);

  return { image: processedImg, renderWidth, renderHeight };
}

function floodFillBackground(data: Uint8ClampedArray, w: number, h: number): void {
  const size = w * h;

  // Sample background color from corners
  let r = 0, g = 0, b = 0, n = 0;
  const s = Math.max(3, Math.floor(Math.min(w, h) * 0.03));
  for (const [ox, oy] of [[0, 0], [w - s, 0], [0, h - s], [w - s, h - s]] as [number, number][]) {
    for (let dy = 0; dy < s; dy++) {
      for (let dx = 0; dx < s; dx++) {
        const px = ox + dx, py = oy + dy;
        if (px < w && py < h) {
          const i = (py * w + px) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
        }
      }
    }
  }
  const bgR = Math.round(r / n), bgG = Math.round(g / n), bgB = Math.round(b / n);

  const visited = new Uint8Array(size);
  const queue: number[] = [];

  function seedIfBg(idx: number): void {
    if (visited[idx]) return;
    const i = idx * 4;
    const dr = data[i] - bgR, dg = data[i + 1] - bgG, db = data[i + 2] - bgB;
    if (Math.sqrt(dr * dr + dg * dg + db * db) < BG_TOLERANCE) {
      visited[idx] = 1;
      queue.push(idx);
    }
  }

  for (let x = 0; x < w; x++) {
    seedIfBg(x);
    seedIfBg((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    seedIfBg(y * w);
    seedIfBg(y * w + w - 1);
  }

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0)     seedIfBg(idx - 1);
    if (x < w - 1) seedIfBg(idx + 1);
    if (y > 0)     seedIfBg(idx - w);
    if (y < h - 1) seedIfBg(idx + w);
  }

  for (let i = 0; i < size; i++) {
    if (visited[i]) {
      data[i * 4 + 3] = 0;
    }
  }
}

function canvasToImage(canvas: HTMLCanvasElement): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.src = canvas.toDataURL('image/png');
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

function createCircleVertices(radius: number, segments: number): { x: number; y: number }[] {
  const verts: { x: number; y: number }[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (Math.PI * 2 * i) / segments;
    verts.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  }
  return verts;
}
