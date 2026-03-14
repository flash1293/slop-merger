/**
 * outline.ts — Extract a physics collision polygon from a processed image.
 *
 * The image should already have its background removed (transparent).
 * Pipeline:
 * 1. Downsample to ~render size
 * 2. Collect foreground boundary pixels (alpha > threshold)
 * 3. Compute the convex hull for a robust, valid polygon
 * 4. Simplify to reduce vertex count
 * 5. Center and scale to match game render dimensions
 */

type Point = [number, number];

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Extract a convex hull polygon from an image with transparent background.
 * Returns vertices in Matter.js format, centered at (0,0).
 */
export function extractOutline(
  image: HTMLImageElement,
  renderWidth: number,
  renderHeight: number,
): { x: number; y: number }[][] {
  const origW = image.naturalWidth || image.width;
  const origH = image.naturalHeight || image.height;

  // Downsample to roughly render size for fast processing
  const sampleScale = Math.min(1, Math.max(renderWidth, renderHeight) * 1.5 / Math.max(origW, origH));
  const w = Math.max(8, Math.round(origW * sampleScale));
  const h = Math.max(8, Math.round(origH * sampleScale));

  console.log(`[outline] ${origW}x${origH} → ${w}x${h} (render=${renderWidth.toFixed(0)}x${renderHeight.toFixed(0)})`);

  // Draw downsampled
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Collect boundary pixels (foreground pixels with alpha > 30 that border transparent pixels)
  const boundaryPts: Point[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = data[(y * w + x) * 4 + 3];
      if (alpha <= 30) continue;

      // Check if any neighbor is transparent → boundary
      const isBoundary =
        x === 0 || x === w - 1 || y === 0 || y === h - 1 ||
        data[(y * w + (x - 1)) * 4 + 3] <= 30 ||
        data[(y * w + (x + 1)) * 4 + 3] <= 30 ||
        data[((y - 1) * w + x) * 4 + 3] <= 30 ||
        data[((y + 1) * w + x) * 4 + 3] <= 30;

      if (isBoundary) {
        boundaryPts.push([x, y]);
      }
    }
  }

  console.log(`[outline] boundary pixels: ${boundaryPts.length}`);

  if (boundaryPts.length < 3) {
    // Fallback: rectangle
    const hull: Point[] = [[0, 0], [w, 0], [w, h], [0, h]];
    return [toMatterVerts(hull, w, h, renderWidth, renderHeight)];
  }

  // Compute convex hull
  let hull = convexHull(boundaryPts);
  console.log(`[outline] convex hull: ${hull.length} vertices`);

  // Simplify if too many vertices
  if (hull.length > 24) {
    hull = sampleEvenly(hull, 24);
  }

  // Scale and center to game coordinates
  return [toMatterVerts(hull, w, h, renderWidth, renderHeight)];
}

// ── Scale, center, and convert to Matter.js format ──────────────────────────

function toMatterVerts(
  pts: Point[], srcW: number, srcH: number, targetW: number, targetH: number,
): { x: number; y: number }[] {
  const scaleX = targetW / srcW;
  const scaleY = targetH / srcH;
  const cx = srcW / 2;
  const cy = srcH / 2;

  return pts.map(([px, py]) => ({
    x: (px - cx) * scaleX,
    y: (py - cy) * scaleY,
  }));
}

// ── Convex Hull (Andrew's monotone chain) ────────────────────────────────────

function convexHull(points: Point[]): Point[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length <= 1) return pts;

  // Build lower hull
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  // Build upper hull
  const upper: Point[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  // Remove last point of each half because it's repeated
  lower.pop();
  upper.pop();

  return lower.concat(upper);
}

function cross(o: Point, a: Point, b: Point): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

// ── Utility ──────────────────────────────────────────────────────────────────

function sampleEvenly(pts: Point[], n: number): Point[] {
  const result: Point[] = [];
  const step = pts.length / n;
  for (let i = 0; i < n; i++) {
    result.push(pts[Math.floor(i * step)]);
  }
  return result;
}
