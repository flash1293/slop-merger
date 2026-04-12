/**
 * audio.ts — Web Audio API sound effects + shuffle background music.
 */

let audioCtx: AudioContext | null = null;
let popBuffer: AudioBuffer | null = null;

// ── Shuffle music pool ───────────────────────────────────────────────────────

const base = import.meta.env.BASE_URL;

/** Map from tier index → sound file path (only tiers that have a song) */
const TIER_SONGS: Record<number, string> = {
  0:  `${base}sounds/strawberry_kitten.mp3`,
   1:  `${base}sounds/chocolate_ladybug.mp3`,
  2:  `${base}sounds/mango_flamingo.mp3`,
   3:  `${base}sounds/cheese_deer.mp3`,
  4:  `${base}sounds/friendly_smiley.mp3`,
  5:  `${base}sounds/croco_airplane.mp3`,
  6:  `${base}sounds/banana_lion.mp3`,
  7:  `${base}sounds/cutlery_ballerina.mp3`,
  8:  `${base}sounds/melon_stallion.mp3`,
  9:  `${base}sounds/drumstick_flowers.mp3`,
  10: `${base}sounds/brezel_man.mp3`,
  11: `${base}sounds/fridge_camel.mp3`,
  12: `${base}sounds/car_dog.mp3`,
   13: `${base}sounds/flower_dolphin.mp3`,
  14: `${base}sounds/couch_pelikan.mp3`,
  15: `${base}sounds/fluffy_fish.mp3`,
  16: `${base}sounds/pineapple_frog.mp3`,
  17: `${base}sounds/evil_speck.mp3`,
};

/** Pre-decoded audio buffers keyed by file path */
const songBuffers = new Map<string, AudioBuffer>();

/** Paths of songs currently in the shuffle pool */
const songPool: string[] = [];

/** Index of the song currently playing in songPool (-1 = none) */
let currentSongIdx = -1;

let bgMusicSource: AudioBufferSourceNode | null = null;
let bgGainNode: GainNode | null = null;
let bgMusicPlaying = false;

const STARTER_SONG = `${base}sounds/pop.mp3`;

/**
 * Initialize the audio context (must be called after user interaction).
 */
export function initAudio(): void {
  if (audioCtx) return;
  audioCtx = new AudioContext();
}

/** Decode and cache a single song file. Returns null on failure. */
async function decodeSong(path: string): Promise<AudioBuffer | null> {
  if (songBuffers.has(path)) return songBuffers.get(path)!;
  if (!audioCtx) return null;
  try {
    const resp = await fetch(path);
    if (!resp.ok) return null;
    const buf = await audioCtx.decodeAudioData(await resp.arrayBuffer());
    songBuffers.set(path, buf);
    return buf;
  } catch {
    return null;
  }
}

/**
 * Preload sounds: synthetic pop + starter background music.
 * Also pre-decode all tier songs so they're ready when unlocked.
 */
export async function loadSounds(): Promise<void> {
  initAudio();
  if (!audioCtx) return;

  popBuffer = createSyntheticPop(audioCtx);

  // Decode starter + all tier songs in parallel
  const allPaths = [STARTER_SONG, ...Object.values(TIER_SONGS)];
  await Promise.all(allPaths.map((p) => decodeSong(p)));

  // Starter song is always in the pool
  if (songBuffers.has(STARTER_SONG) && !songPool.includes(STARTER_SONG)) {
    songPool.push(STARTER_SONG);
  }

  // Tier 0 song is always available (you never merge *into* tier 0)
  const tier0Song = TIER_SONGS[0];
  if (tier0Song && songBuffers.has(tier0Song) && !songPool.includes(tier0Song)) {
    songPool.push(tier0Song);
  }
}

/**
 * Called when a tier is first reached during gameplay.
 * If that tier has an associated song, add it to the shuffle pool
 * and immediately shuffle to a random song from the pool.
 */
export function unlockTierSong(tier: number): void {
  const path = TIER_SONGS[tier];
  if (!path) return; // this tier has no song
  if (songPool.includes(path)) return; // already unlocked
  if (!songBuffers.has(path)) return; // not decoded yet

  songPool.push(path);
  console.log(`🎵 Unlocked song for tier ${tier}: ${path} (pool size: ${songPool.length})`);

  // Play the newly unlocked song right away; when it ends, resume shuffling
  if (bgMusicPlaying) {
    const newIdx = songPool.indexOf(path);
    currentSongIdx = newIdx;
    playSong(path);
  }
}

/** Pick a random song from the pool (different from current if possible) and play it. */
function playRandomFromPool(): void {
  if (songPool.length === 0) return;
  let idx = Math.floor(Math.random() * songPool.length);
  if (songPool.length > 1 && idx === currentSongIdx) {
    idx = (idx + 1) % songPool.length;
  }
  currentSongIdx = idx;
  playSong(songPool[idx]);
}

/** Start playing a specific song by path, stopping the current one first. */
function playSong(path: string): void {
  if (!audioCtx) return;
  const buffer = songBuffers.get(path);
  if (!buffer) return;

  // Stop previous
  stopBgMusicInternal();

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  bgMusicSource = audioCtx.createBufferSource();
  bgMusicSource.buffer = buffer;
  bgMusicSource.loop = false; // we shuffle on end instead of looping

  bgGainNode = audioCtx.createGain();
  bgGainNode.gain.value = 0.15;

  bgMusicSource.connect(bgGainNode);
  bgGainNode.connect(audioCtx.destination);

  // When this song ends, pick another randomly
  bgMusicSource.onended = () => {
    if (bgMusicPlaying) playRandomFromPool();
  };

  bgMusicSource.start();
  bgMusicPlaying = true;
}

/**
 * Start background music (shuffle pool).
 */
export function startBgMusic(): void {
  if (bgMusicPlaying) return;
  if (songPool.length === 0) return;
  bgMusicPlaying = true;
  playRandomFromPool();
}

/** Internal stop without resetting bgMusicPlaying flag */
function stopBgMusicInternal(): void {
  if (bgMusicSource) {
    bgMusicSource.onended = null;
    try { bgMusicSource.stop(); } catch { /* already stopped */ }
    bgMusicSource = null;
  }
}

/**
 * Stop background music.
 */
export function stopBgMusic(): void {
  stopBgMusicInternal();
  bgMusicPlaying = false;
}

/**
 * Reset the music pool back to just the starter song (call on game restart).
 */
export function resetMusicPool(): void {
  stopBgMusicInternal();
  songPool.length = 0;
  currentSongIdx = -1;
  if (songBuffers.has(STARTER_SONG)) {
    songPool.push(STARTER_SONG);
  }
  const tier0Song = TIER_SONGS[0];
  if (tier0Song && songBuffers.has(tier0Song)) {
    songPool.push(tier0Song);
  }
  // Restart music immediately with the reset pool
  bgMusicPlaying = true;
  playRandomFromPool();
}

/**
 * Play the pop sound with slight pitch randomization.
 */
export function playPop(): void {
  if (!audioCtx || !popBuffer) return;

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const source = audioCtx.createBufferSource();
  source.buffer = popBuffer;

  // Random pitch shift: 0.85 – 1.15
  source.playbackRate.value = 0.85 + Math.random() * 0.3;

  const gain = audioCtx.createGain();
  gain.gain.value = 0.4;

  source.connect(gain);
  gain.connect(audioCtx.destination);
  source.start();
}

/**
 * Play a deep explosion sound (synthesized).
 */
export function playExplosion(): void {
  if (!audioCtx) return;

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const ctx = audioCtx;
  const now = ctx.currentTime;

  // Low rumble
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(120, now);
  osc.frequency.exponentialRampToValueAtTime(30, now + 0.5);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.6, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);

  // White noise burst for crackle
  const noiseLength = Math.floor(ctx.sampleRate * 0.3);
  const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseLength; i++) {
    noiseData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.08));
  }
  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = noiseBuffer;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.4, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.6);

  noiseSource.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noiseSource.start(now);
  noiseSource.stop(now + 0.3);
}

/**
 * Play an ascending "level up" chime (synthesized).
 */
export function playLevelUp(): void {
  if (!audioCtx) return;

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const ctx = audioCtx;
  const now = ctx.currentTime;

  // Three ascending notes: C5 → E5 → G5
  const notes = [523, 659, 784];
  const noteDur = 0.12;

  for (let i = 0; i < notes.length; i++) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = notes[i];

    const gain = ctx.createGain();
    const start = now + i * noteDur;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.35, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.01, start + noteDur + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + noteDur + 0.1);
  }

  // Shimmer overlay (high octave)
  const shimmer = ctx.createOscillator();
  shimmer.type = 'triangle';
  shimmer.frequency.value = 1568; // G6
  const sGain = ctx.createGain();
  const sStart = now + notes.length * noteDur;
  sGain.gain.setValueAtTime(0, sStart);
  sGain.gain.linearRampToValueAtTime(0.15, sStart + 0.03);
  sGain.gain.exponentialRampToValueAtTime(0.001, sStart + 0.5);
  shimmer.connect(sGain);
  sGain.connect(ctx.destination);
  shimmer.start(sStart);
  shimmer.stop(sStart + 0.5);
}

/**
 * Create a synthetic "pop" sound buffer.
 */
function createSyntheticPop(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const duration = 0.15;
  const length = Math.floor(sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Quick sine burst that decays rapidly
    const freq = 800 - t * 3000; // descending pitch
    const envelope = Math.exp(-t * 40);
    data[i] = Math.sin(2 * Math.PI * freq * t) * envelope * 0.5;
  }

  return buffer;
}
