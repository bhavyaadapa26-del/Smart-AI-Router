import type { SupportedLang } from '../types.ts';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechCtor());
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function langToLocale(lang: SupportedLang | 'auto'): string {
  if (lang === 'te') return 'te-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}

export function startListening(params: {
  lang: SupportedLang | 'auto';
  onResult: (transcript: string) => void;
  onError: (msg: string) => void;
  onEnd: () => void;
}): (() => void) | null {
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    params.onError('Voice input is not supported in this browser.');
    params.onEnd();
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = langToLocale(params.lang);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const first = event.results?.[0]?.[0]?.transcript;
    if (first && first.trim()) {
      params.onResult(first.trim());
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'not-allowed' || event.error === 'permission-denied') {
      params.onError('Microphone permission was denied. Please allow access in your browser.');
    } else if (event.error === 'no-speech') {
      params.onError('No speech detected. Try speaking clearly closer to the mic.');
    } else {
      params.onError('Voice recognition could not complete. Please type or try again.');
    }
  };

  recognition.onend = () => {
    params.onEnd();
  };

  try {
    recognition.start();
  } catch {
    params.onError('Could not start microphone.');
    params.onEnd();
  }

  return () => {
    try {
      recognition.stop();
    } catch {
      // Ignore already stopped
    }
  };
}

export function speakText(text: string, lang: SupportedLang, onDone?: () => void): void {
  if (!isSpeechSynthesisSupported()) {
    onDone?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[#*_`>[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = langToLocale(lang);
    utterance.rate = 0.96;

    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
    if (preferred) utterance.voice = preferred;

    utterance.onend = () => onDone?.();
    utterance.onerror = () => onDone?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    onDone?.();
  }
}

export function stopSpeaking(): void {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}
