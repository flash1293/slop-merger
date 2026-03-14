/**
 * audio.ts — Web Audio API sound effects + background music.
 */

let audioCtx: AudioContext | null = null;
let popBuffer: AudioBuffer | null = null;
let bgMusicBuffer: AudioBuffer | null = null;
let bgMusicSource: AudioBufferSourceNode | null = null;
let bgMusicPlaying = false;

/**
 * Initialize the audio context (must be called after user interaction).
 */
export function initAudio(): void {
  if (audioCtx) return;
  audioCtx = new AudioContext();
}

/**
 * Preload sounds: synthetic pop + optional background music from /sounds/pop.mp3.
 */
export async function loadSounds(): Promise<void> {
  initAudio();
  if (!audioCtx) return;

  // Always use synthetic pop
  popBuffer = createSyntheticPop(audioCtx);

  // Try loading background music
  try {
    const response = await fetch('/sounds/pop.mp3');
    if (response.ok) {
      const arrayBuffer = await response.arrayBuffer();
      bgMusicBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    }
  } catch {
    // No background music available
  }
}

/**
 * Start background music (looping, low volume).
 */
export function startBgMusic(): void {
  if (!audioCtx || !bgMusicBuffer || bgMusicPlaying) return;

  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  bgMusicSource = audioCtx.createBufferSource();
  bgMusicSource.buffer = bgMusicBuffer;
  bgMusicSource.loop = true;

  const gain = audioCtx.createGain();
  gain.gain.value = 0.15; // quiet background

  bgMusicSource.connect(gain);
  gain.connect(audioCtx.destination);
  bgMusicSource.start();
  bgMusicPlaying = true;
}

/**
 * Stop background music.
 */
export function stopBgMusic(): void {
  if (bgMusicSource) {
    try { bgMusicSource.stop(); } catch { /* already stopped */ }
    bgMusicSource = null;
  }
  bgMusicPlaying = false;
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
