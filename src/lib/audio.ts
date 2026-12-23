let audioCtx: AudioContext | null = null;
let soundEnabled = true;
let activeTimerIds: number[] = [];
let activeRunId = 0;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
  if (!enabled) {
    stopApproachBroadcast();
  }
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      // Autoplay policies may keep context suspended until direct user gesture.
    });
  }
  return audioCtx;
}

function clearTimers(): void {
  for (const id of activeTimerIds) {
    window.clearTimeout(id);
  }
  activeTimerIds = [];
}

export function stopApproachBroadcast(): void {
  activeRunId += 1;
  clearTimers();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors in restricted browsers.
    }
  }
}

interface NoteSpec {
  freq: number;
  start: number;
  duration: number;
  gain?: number;
  type?: OscillatorType;
}

function scheduleNotes(notes: NoteSpec[]): number {
  const ctx = getAudioContext();
  if (!ctx) return 0;

  const baseTime = ctx.currentTime + 0.02;
  let totalEnd = 0;

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gainNode = ctx.createGain();
    const harmGain = ctx.createGain();

    osc.type = note.type ?? 'sine';
    osc.frequency.setValueAtTime(note.freq, baseTime + note.start);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(note.freq * 2, baseTime + note.start);

    const peak = note.gain ?? 0.12;
    gainNode.gain.setValueAtTime(0.0001, baseTime + note.start);
    gainNode.gain.linearRampToValueAtTime(peak, baseTime + note.start + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, baseTime + note.start + note.duration);

    harmGain.gain.setValueAtTime(0.0001, baseTime + note.start);
    harmGain.gain.linearRampToValueAtTime(peak * 0.18, baseTime + note.start + 0.012);
    harmGain.gain.exponentialRampToValueAtTime(
      0.0001,
      baseTime + note.start + Math.min(note.duration * 0.7, 0.45)
    );

    osc.connect(gainNode);
    harmonic.connect(harmGain);
    harmGain.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(baseTime + note.start);
    harmonic.start(baseTime + note.start);
    osc.stop(baseTime + note.start + note.duration + 0.05);
    harmonic.stop(baseTime + note.start + note.duration + 0.05);

    totalEnd = Math.max(totalEnd, note.start + note.duration);
  }

  return Math.ceil(totalEnd * 1000);
}

// Bilog 1番線 接近メロディ（午後6時前の記事更新アナウンス専用）
const BILOG_APPROACH_MELODY: NoteSpec[] = [
  { freq: 783.99, start: 0.0, duration: 0.45 }, // G5
  { freq: 987.77, start: 0.22, duration: 0.45 }, // B5
  { freq: 1174.66, start: 0.44, duration: 0.5 }, // D6
  { freq: 1567.98, start: 0.68, duration: 0.75 }, // G6
  { freq: 1174.66, start: 1.05, duration: 0.45 }, // D6
  { freq: 987.77, start: 1.28, duration: 0.5 }, // B5
  { freq: 783.99, start: 1.52, duration: 0.9 }, // G5
];

// 接近放送の読み上げ専用辞書（画面上の表記は変更しません）
const TTS_PRONUNCIATION_RULES: ReadonlyArray<[RegExp, string]> = [
  [/Bilog/gi, 'バイログ'],
  [/山口街中/g, 'やまぐちまちなか'],
];

function applyTtsPronunciations(text: string): string {
  return TTS_PRONUNCIATION_RULES.reduce(
    (acc, [pattern, reading]) => acc.replace(pattern, reading),
    text
  );
}

function speakJapanese(text: string, runId: number): Promise<void> {
  return new Promise((resolve) => {
    if (
      runId !== activeRunId ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      resolve();
      return;
    }

    try {
      const spokenText = applyTtsPronunciations(text);
      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = 'ja-JP';
      utterance.rate = 1.0;
      utterance.pitch = 1.04;
      utterance.volume = 0.95;

      const voices = window.speechSynthesis.getVoices();
      const jaVoice =
        voices.find(
          (v) =>
            v.lang === 'ja-JP' && /Kyoko|O-Ren|Google 日本語|Haruka|Nanami/i.test(v.name)
        ) ?? voices.find((v) => v.lang.startsWith('ja'));
      if (jaVoice) {
        utterance.voice = jaVoice;
      }

      const fallbackTimer = window.setTimeout(() => resolve(), 9000);
      activeTimerIds.push(fallbackTimer);

      utterance.onend = () => {
        window.clearTimeout(fallbackTimer);
        resolve();
      };
      utterance.onerror = () => {
        window.clearTimeout(fallbackTimer);
        resolve();
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      resolve();
    }
  });
}

export async function playBilogApproachBroadcast(
  text: string,
  onEnd?: () => void
): Promise<void> {
  stopApproachBroadcast();
  const runId = activeRunId;

  if (!soundEnabled) {
    const timer = window.setTimeout(() => {
      if (runId === activeRunId) onEnd?.();
    }, 3500);
    activeTimerIds.push(timer);
    return;
  }

  const melodyMs = scheduleNotes(BILOG_APPROACH_MELODY);
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, Math.max(300, melodyMs - 150));
    activeTimerIds.push(timer);
  });

  if (runId !== activeRunId) return;
  await speakJapanese(text, runId);

  if (runId === activeRunId) {
    onEnd?.();
  }
}

export function playGateBeep(success = true): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  if (success) {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2093, now);
    osc.frequency.setValueAtTime(2637, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
    osc.start(now);
    osc.stop(now + 0.25);
  } else {
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.26);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}

export function playChime(): void {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.type = 'sine';
  osc.frequency.setValueAtTime(1318.5, now);
  osc.frequency.setValueAtTime(1567.98, now + 0.1);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

  osc.start(now);
  osc.stop(now + 0.36);
}
