export type GameVoiceCue =
  | 'well_done'
  | 'perfect'
  | 'wow'
  | 'your_turn'
  | 'opponent_turn'
  | 'timeout'
  | 'win'
  | 'lose'
  | 'draw';

const VOICE_STORAGE_KEY = 'studirad_voice_enabled';

const CUE_PHRASES: Record<GameVoiceCue, string> = {
  well_done: 'Well done!',
  perfect: 'Perfect!',
  wow: 'Wow!',
  your_turn: 'Your turn!',
  opponent_turn: 'Their turn!',
  timeout: "Time's up!",
  win: 'You win!',
  lose: 'You lose!',
  draw: "It's a draw!",
};

export function getVoiceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(VOICE_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setVoiceEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, String(enabled));
  } catch {}
}

export function pickPositiveCheerCue(points: number): GameVoiceCue {
  if (points >= 34) return 'wow';
  if (points >= 18) return 'perfect';
  return 'well_done';
}

export function getCueLabel(cue: GameVoiceCue): string {
  return CUE_PHRASES[cue];
}

let cachedVoice: SpeechSynthesisVoice | null = null;

function resolvePreferredVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  if (cachedVoice) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const preferred =
    voices.find((v) => v.lang.startsWith('en') && /natural|google|samantha|daniel|aria|jenny|karen/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('en')) ||
    voices[0];
  cachedVoice = preferred || null;
  return cachedVoice;
}

export function speakGameCue(cue: GameVoiceCue, enabled: boolean = true): void {
  if (!enabled || typeof window === 'undefined') return;
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;

  try {
    const text = CUE_PHRASES[cue];
    if (!text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = resolvePreferredVoice();
    if (voice) utter.voice = voice;
    utter.lang = voice?.lang || 'en-US';
    utter.rate = cue === 'wow' || cue === 'perfect' ? 1.06 : 1.0;
    utter.pitch = cue === 'lose' || cue === 'timeout' ? 0.94 : 1.1;
    utter.volume = 0.9;
    window.speechSynthesis.speak(utter);
  } catch {}
}
