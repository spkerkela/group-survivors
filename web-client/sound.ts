// Short original chiptune phrases. Schedule on the audio clock so that a busy
// frame at the start of a wave doesn't affect the rhythm.
const phrases = {
  select: [72, 79],
  roll: [67, 74, 71],
  confirm: [67, 72, 76, 79],
  level: [76, 79, 84],
  wave: [55, 62, 67, 71, 74],
  boss: [50, 57, 53, 49],
  warning: [65, 53, 65],
  clear: [72, 76, 79, 84, 88],
  victory: [60, 67, 72, 76, 79, 76, 79, 84],
  defeat: [67, 63, 60, 55],
};

let context: AudioContext | undefined;
let output: GainNode | undefined;
let muted = false;
const listeners = new Set<() => void>();
try {
  muted = localStorage.getItem("gs-muted") === "true";
} catch {
  // Storage may be disabled in an embedded or private browser.
}

export const isMuted = () => muted;
export function onSoundChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleSound() {
  muted = !muted;
  if (output) output.gain.value = muted ? 0 : 1;
  try {
    localStorage.setItem("gs-muted", String(muted));
  } catch {
    // Keep the session preference even if it can't be persisted.
  }
  for (const listener of listeners) listener();
  if (!muted) playCue("select");
}

export function playCue(name: keyof typeof phrases) {
  if (muted || !window.AudioContext || document.hidden) return;
  if (!context) {
    try {
      context = new AudioContext();
      output = context.createGain();
      output.connect(context.destination);
    } catch {
      return;
    }
  }
  if (!output) return;
  if (context.state === "suspended") void context.resume();
  const step =
    name === "defeat" || name === "boss"
      ? 0.19
      : name === "select"
        ? 0.042
        : 0.084;
  const now = context.currentTime;
  for (const [i, pitch] of phrases[name].entries()) {
    const start = now + step * i;
    const end = start + step * 2.8;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.07, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain).connect(output);
    oscillator.start(start);
    oscillator.stop(end);
  }
}
