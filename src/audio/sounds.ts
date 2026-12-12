let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Call on a user gesture (e.g. button click) so browser autoplay policy allows audio. */
export function unlockAudio(): void {
  audioContext();
}

function playTone(
  ac: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = "sine",
): void {
  const now = ac.currentTime + startOffset;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Soft, encouraging two-note chime played whenever a repetition is counted. */
export function playRepSound(): void {
  const ac = audioContext();
  if (!ac) return;
  playTone(ac, 523.25, 0, 0.14, 0.14, "sine"); // C5
  playTone(ac, 659.25, 0.09, 0.22, 0.16, "triangle"); // E5
}

/** Bright ascending 4-note victory fanfare played when a game is completed. */
export function playVictorySound(): void {
  const ac = audioContext();
  if (!ac) return;
  playTone(ac, 523.25, 0, 0.16, 0.16, "triangle"); // C5
  playTone(ac, 659.25, 0.11, 0.16, 0.16, "triangle"); // E5
  playTone(ac, 783.99, 0.22, 0.18, 0.18, "triangle"); // G5
  playTone(ac, 1046.5, 0.34, 0.45, 0.2, "sine"); // C6
}

/** Low-key party-popper pop + soft sparkle chimes for the session stats screen. */
export function playPartyPopperSound(): void {
  const ac = audioContext();
  if (!ac) return;

  // Soft filtered noise pop
  const bufferSize = Math.floor(ac.sampleRate * 0.08);
  const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
  }
  const noise = ac.createBufferSource();
  noise.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1100, ac.currentTime);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.14, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.08);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  noise.start();

  // Light sparkle chimes
  playTone(ac, 1318.5, 0.06, 0.14, 0.09, "sine"); // E6
  playTone(ac, 1567.98, 0.14, 0.16, 0.09, "sine"); // G6
  playTone(ac, 2093.0, 0.22, 0.28, 0.1, "sine"); // C7
}

/** Calm, warm ambient welcome chord for the intro screen. */
export function playWelcomeSound(): void {
  const ac = audioContext();
  if (!ac) return;
  playTone(ac, 261.63, 0, 0.55, 0.07, "sine"); // C4
  playTone(ac, 329.63, 0.1, 0.55, 0.06, "sine"); // E4
  playTone(ac, 392.0, 0.2, 0.65, 0.06, "sine"); // G4
  playTone(ac, 523.25, 0.32, 0.75, 0.05, "triangle"); // C5
}
