/**
 * Difficulty Analysis for Slop Merger
 *
 * Calculates the "relative difficulty" per tier: expected number of item drops
 * needed to advance from tier t to tier t+1, given the spawn probabilities.
 *
 * Core mechanics:
 * - Drop range R depends on highest tier reached (getDropRange)
 * - Each drop uniformly random from tiers 0..R-1
 * - Merging: two same-tier items merge to next tier (consumes both, creates one)
 * - Advancement condition: obtain a second item of current tier (or drop a higher tier directly)
 *
 * We model total "power" S = sum(2^tier) of all items.
 * Starting from having one item of tier t (S0 = 2^t), we need to reach S >= 2^(t+1)
 * to be able to produce a tier t+1 item (either directly or via merge).
 * This is a Markov chain on S with increments 2^k (k in 0..R-1).
 * We compute expected steps via dynamic programming.
 */

// Game configuration
const BASE_DROP_RANGE = 4;
const DROP_THRESHOLDS = [5, 8, 10, 12, 14, 16];
const TOTAL_TIERS = 18;

function getDropRange(highestTierReached: number): number {
  let extra = 0;
  for (const t of DROP_THRESHOLDS) {
    if (highestTierReached >= t) extra++;
    else break;
  }
  return Math.min(BASE_DROP_RANGE + extra, TOTAL_TIERS - 1);
}

/**
 * Compute expected drops to advance from tier t to tier t+1.
 * Starting state: one item of tier t (power = 2^t), no other items.
 * R = getDropRange(t) (constant during this phase).
 * Goal: total power >= 2^(t+1).
 */
function computeExpectedDrops(t: number): number {
  const R = getDropRange(t);
  const T = 1 << (t + 1); // threshold = 2^(t+1)
  const s0 = 1 << t;      // initial power

  if (s0 >= T) return 0; // shouldn't happen

  // DP array for s = 0 .. T-1
  const E = new Float64Array(T);

  // Fill from high s downwards
  for (let s = T - 1; s >= 0; s--) {
    let sumNext = 0;
    for (let k = 0; k < R; k++) {
      const inc = 1 << k;
      const ns = s + inc;
      if (ns < T) {
        sumNext += E[ns];
      }
      // if ns >= T, that branch ends immediately (contributes 0 to sumNext)
    }
    E[s] = 1 + sumNext / R;
    // If all branches succeed (sumNext=0), E[s]=1
  }

  return E[s0];
}

function getTierName(tier: number): string {
  const names = [
    'Strawberry Kitten', 'Banana Rabbit Plan', 'Mango Flamingo', 'Poison Frog',
    'Friendly Smiley Man', 'Croco Airplane', 'Banana Lion', 'Cutlery Ballerina',
    'Melon Stallion', 'Flower Sahur', 'Brezel Man', 'Fridge Camel',
    'Car Dog', 'Syrup Jellyfish', 'Couch Pelikan', 'Fluffy Fish',
    'Pineapple Frog', 'Evil Speck',
  ];
  return names[tier] || `Tier ${tier + 1}`;
}

function printAnalysis(): void {
  console.log('=== Slop Merger: Relative Tier Difficulty ===\n');

  console.log('Drop range by highest tier reached:');
  for (let h = 0; h < TOTAL_TIERS; h++) {
    const dr = getDropRange(h);
    console.log(`  Highest ${h.toString().padStart(2)} → tiers 0-${dr - 1} droppable`);
  }
  console.log('');

  // Compute marginal expected drops for each advancement (tier t -> t+1)
  const difficulties: number[] = [];
  let cumulative = 0;
  console.log('Expected drops to advance to next tier (starting with one item of current tier):');
  console.log('(Exact DP solution; accounts for direct drops of higher tiers when available)\n');

  for (let t = 0; t < TOTAL_TIERS - 1; t++) {
    const drops = computeExpectedDrops(t);
    difficulties.push(drops);
    cumulative += drops;
    const nextTier = t + 1;
    const R = getDropRange(t);
    const directPct = nextTier < R ? (100 / R).toFixed(1) + '%' : '0%';
    const notes = nextTier < R ? ' (direct drop possible)' : ' (must merge)';
    console.log(`  Tier ${t} → ${nextTier} (${getTierName(nextTier)}): ${drops.toFixed(2)} drops  |  direct: ${directPct}${notes}`);
  }
  console.log('');

  // Relative ratios vs first advancement (tier0→1)
  const base = difficulties[0];
  console.log('Relative difficulty (normalized to Tier 0→1 = 1.00×):');
  for (let i = 0; i < difficulties.length; i++) {
    const ratio = difficulties[i] / base;
    console.log(`  Tier ${i}→${i + 1}: ${ratio.toFixed(2)}×`);
  }
  console.log('');

  // Cumulative to reach each tier from start (starting from tier0 with 1 item? Actually cumulative from tier0)
  console.log('Cumulative expected drops to first reach each tier (from scratch tier 0):');
  // Note: to reach tier 1, you need to advance from 0->1, which is difficulties[0].
  // To reach tier 2, you need first to reach tier 1 then additional from 1->2, etc.
  let cum = 0;
  for (let i = 0; i < difficulties.length; i++) {
    cum += difficulties[i];
    console.log(`  Tier ${i + 1}: ${cum.toFixed(1)} drops`);
  }
}

printAnalysis();
