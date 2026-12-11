// Generates a short "ding-dong" alert with the Web Audio API (no audio file needed).

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

/**
 * Browsers block audio until the user interacts with the page.
 * Call this from a click/keydown handler to unlock audio playback.
 */
export function unlockAudio() {
  const c = getContext();
  if (c && c.state === "suspended") void c.resume();
}

export function isAudioUnlocked() {
  return ctx?.state === "running";
}

function tone(c: AudioContext, freq: number, start: number, duration: number, volume = 0.35) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

export function playAlertSound() {
  const c = getContext();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const t = c.currentTime + 0.05;
  // Two-tone alert, repeated twice so it's noticeable in a noisy restaurant.
  for (let i = 0; i < 2; i++) {
    const base = t + i * 0.7;
    tone(c, 880, base, 0.3);
    tone(c, 660, base + 0.3, 0.4);
  }
}
