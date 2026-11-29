export const LOW_STOCK_MUTE_KEY = "stockpilot:low-stock-muted";

type WebkitAudioScope = typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
};

type RingTone = {
  frequency: number;
  start: number;
  duration: number;
};

const ALERT_NOTES: RingTone[] = [
  { frequency: 659.25, start: 0, duration: 0.18 },
  { frequency: 783.99, start: 0.16, duration: 0.18 },
  { frequency: 1046.5, start: 0.32, duration: 0.24 },
];

function audioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;

  const scope = globalThis as WebkitAudioScope;
  const candidate = scope.AudioContext ?? scope.webkitAudioContext;
  return candidate ?? null;
}

function closeContext(context: AudioContext | null): void {
  if (!context || typeof context.close !== "function") return;
  void context.close().catch(() => {
    // Closing is best-effort; a browser may have already released the context.
  });
}

export function readLowStockMutePreference(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(LOW_STOCK_MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeLowStockMutePreference(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOW_STOCK_MUTE_KEY, String(muted));
  } catch {
    // Private browsing may block localStorage; muting still works for this session.
  }
}

/**
 * Plays a short, gentle three-tone chime using only the Web Audio API.
 * Returns false when the browser has no AudioContext or audio is blocked.
 */
export async function playLowStockAlert(): Promise<boolean> {
  const AudioContextClass = audioContextConstructor();
  if (!AudioContextClass) return false;

  let context: AudioContext | null = null;

  try {
    context = new AudioContextClass();
    if (context.state === "suspended") {
      await context.resume();
    }

    const activeContext = context;
    const now = activeContext.currentTime;
    let lastOscillator: OscillatorNode | null = null;

    for (const note of ALERT_NOTES) {
      const oscillator = activeContext.createOscillator();
      const gain = activeContext.createGain();
      const start = now + note.start;
      const end = start + note.duration;

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(note.frequency, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      oscillator.connect(gain);
      gain.connect(activeContext.destination);
      oscillator.start(start);
      oscillator.stop(end + 0.02);
      lastOscillator = oscillator;
    }

    if (lastOscillator) {
      lastOscillator.onended = () => closeContext(activeContext);
    }

    return true;
  } catch {
    closeContext(context);
    return false;
  }
}
