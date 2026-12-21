/** Web: Ton über Web Audio und Vibration (wo der Browser sie kann). */

type AudioCtx = AudioContext;
let ctx: AudioCtx | null = null;

function getCtx(): AudioCtx | null {
  if (ctx) return ctx;
  const Ctor =
    (globalThis as { AudioContext?: typeof AudioContext }).AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Muss bei einem Antippen laufen (iOS Safari gibt Ton erst nach einer Geste frei). */
export function primeAlarm(): void {
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

/**
 * Browser geben Ton erst nach einem Antippen frei (z. B. nach dem Neuladen).
 * true = der Timer-Ton würde gerade stumm bleiben.
 */
export function alarmNeedsGesture(): boolean {
  const c = getCtx();
  return !!c && c.state !== 'running';
}

function vibrate(pattern: number | number[]): void {
  try {
    (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate?.(pattern);
  } catch {
    // nicht unterstützt
  }
}

export function alarm(): void {
  vibrate([300, 150, 300, 150, 300]);
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  const start = c.currentTime + 0.05;
  // drei Doppel-Pieptöne
  for (let i = 0; i < 6; i++) {
    const t = start + Math.floor(i / 2) * 0.7 + (i % 2) * 0.22;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }
}

export function tapNext(): void {
  vibrate(15);
}

export function tapBack(): void {
  vibrate(8);
}
