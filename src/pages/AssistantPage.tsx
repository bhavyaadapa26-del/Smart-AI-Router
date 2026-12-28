import { useState, useRef, useEffect } from 'react';
import { Loader2, LocateFixed, Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { askTravelAssistant } from '../services/api.ts';
import {
  isSpeechRecognitionSupported,
  speakText,
  startListening,
  stopSpeaking,
} from '../services/speech.ts';
import type { AssistantMessage, GeoPlace, SupportedLang } from '../types.ts';

interface AssistantPageProps {
  activeDestination: GeoPlace | null;
  userLocation: GeoPlace | null;
  language: SupportedLang;
  onLanguageChange: (lang: SupportedLang) => void;
  onUseCurrentLocation: () => void;
  locatingGps: boolean;
}

const QUICK_PROMPTS: Record<SupportedLang, string[]> = {
  en: [
    'What is the best time of day to visit Taj Mahal and when is it closed?',
    'What famous local dishes should I try in Jaipur and where to look?',
    'Suggest calm hidden gems and viewpoints near Munnar in the morning.',
  ],
  hi: [
    'यहाँ आसपास घूमने की सबसे अच्छी जगहें कौन सी हैं?',
    'ताज महल घूमने का सबसे अच्छा समय कब है और यह किस दिन बंद रहता है?',
    'जयपुर के प्रसिद्ध स्थानीय व्यंजन कौन से हैं?',
  ],
  te: [
    'నాకు ఇక్కడ దగ్గరలో చూడాల్సిన మంచి ప్రదేశాలు చెప్పు.',
    'ఈ ప్రదేశానికి ఎప్పుడు వెళ్తే బాగుంటుంది?',
    'హైదరాబాద్‌లో తప్పకుండా రుచి చూడాల్సిన స్థానిక వంటకాలు ఏవి?',
  ],
};

export function AssistantPage({
  activeDestination,
  userLocation,
  language,
  onLanguageChange,
  onUseCurrentLocation,
  locatingGps,
}: AssistantPageProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'intro',
      role: 'assistant',
      language: 'en',
      text: 'Namaste! Ask anything about traveling across India in **English**, **हिन्दी**, or **తెలుగు**. Use the microphone to speak naturally, or tap a prompt below.',
      timestamp: '',
    },
  ]);
  const [input, setInput] = useState('');
  const [autoDetect, setAutoDetect] = useState(true);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const stopVoiceRef = useRef<(() => void) | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;
    setError('');
    setInput('');
    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: query,
      language,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const resp = await askTravelAssistant({
        message: query,
        language: autoDetect ? 'auto' : language,
        destinationName: activeDestination?.displayName || activeDestination?.name,
        userLocation: userLocation
          ? { lat: userLocation.lat, lng: userLocation.lng, label: userLocation.displayName }
          : undefined,
        history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      });
      const reply: AssistantMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: resp.text,
        language: resp.detectedLanguage,
        sources: resp.sources,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleMic = () => {
    if (listening) {
      stopVoiceRef.current?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setError('Speech recognition is not supported in this browser.');
      return;
    }
    setError('');
    setListening(true);
    stopVoiceRef.current = startListening({
      lang: language,
      onResult: (transcript) => {
        setInput(transcript);
        void send(transcript);
      },
      onError: (msg) => setError(msg),
      onEnd: () => setListening(false),
    });
  };

  const toggleSpeak = (msg: AssistantMessage) => {
    if (speakingId === msg.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(msg.id);
    speakText(msg.text, msg.language, () => setSpeakingId(null));
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-[#144C3B] mb-2">
            Multilingual Voice Companion
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight">
            Ask in Telugu, Hindi, or English
          </h1>
          <p className="text-sm text-[#525B55] mt-1">
            Context: {activeDestination ? activeDestination.name : 'All India'}
            {userLocation ? ` · From ${userLocation.city || userLocation.name}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onUseCurrentLocation}
          disabled={locatingGps}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E6E1] bg-white text-xs font-medium text-[#144C3B] hover:border-[#144C3B] cursor-pointer whitespace-nowrap shrink-0"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          {locatingGps ? 'Locating...' : userLocation ? 'Refresh GPS' : 'Share GPS context'}
        </button>
      </div>

      {/* Language selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-1 p-1 bg-[#EAECE8] rounded-xl">
          {([
            { id: 'en', label: 'English' },
            { id: 'hi', label: 'हिन्दी (Hindi)' },
            { id: 'te', label: 'తెలుగు (Telugu)' },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onLanguageChange(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                language === item.id
                  ? 'bg-white text-[#141916] shadow-xs'
                  : 'text-[#525B55] hover:text-[#141916]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#525B55] cursor-pointer">
          <input
            type="checkbox"
            checked={autoDetect}
            onChange={(e) => setAutoDetect(e.target.checked)}
            className="accent-[#144C3B] w-4 h-4"
          />
          Auto-detect reply language
        </label>
      </div>

      {/* Quick prompt suggestions */}
      <div className="flex flex-wrap gap-2 mb-5">
        {QUICK_PROMPTS[language].map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void send(prompt)}
            className="text-left text-xs px-3 py-2 rounded-lg bg-white border border-[#E2E6E1] text-[#141916] hover:border-[#144C3B] transition-colors cursor-pointer"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat panel */}
      <div className="bg-white border border-[#E2E6E1] rounded-2xl flex flex-col min-h-[440px] max-h-[60vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-[#F7F8F6]/40">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#144C3B] text-white'
                    : 'bg-white border border-[#E2E6E1] text-[#141916]'
                }`}
              >
                <div className="prose prose-sm max-w-none [&_p]:my-1.5 [&_ul]:my-1.5 [&_li]:my-0.5">
                  <ReactMarkdown>{m.text}</ReactMarkdown>
                </div>
                {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[#E2E6E1] flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                    <span className="text-[#525B55]">Sources:</span>
                    {m.sources.map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#144C3B] underline hover:text-[#0F3B2E]"
                      >
                        {s.title || s.url}
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-[#525B55] px-1">
                {m.timestamp && <span>{m.timestamp}</span>}
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => toggleSpeak(m)}
                    className="inline-flex items-center gap-1 hover:text-[#144C3B] cursor-pointer"
                  >
                    {speakingId === m.id ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5" /> Stop reading
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" /> Read aloud
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#525B55]">
              <Loader2 className="w-4 h-4 animate-spin text-[#144C3B]" />
              Researching live India travel details...
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="p-4 bg-white border-t border-[#E2E6E1] flex items-center gap-2.5"
        >
          <button
            type="button"
            onClick={handleMic}
            aria-label={listening ? 'Stop voice recognition' : 'Start speaking'}
            className={`h-11 w-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              listening
                ? 'bg-[#C47D1E] text-white'
                : 'bg-[#F7F8F6] text-[#141916] hover:bg-[#EAECE8]'
            }`}
          >
            {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              language === 'te'
                ? 'తెలుగులో మాట్లాడండి లేదా టైప్ చేయండి...'
                : language === 'hi'
                  ? 'हिन्दी में बोलें या टाइप करें...'
                  : 'Ask about routes, best visiting times, or local food...'
            }
            className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[#F7F8F6] text-sm text-[#141916] placeholder:text-[#7A847D] outline-none focus:ring-2 focus:ring-[#144C3B]/20"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="h-11 px-4 rounded-xl bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] disabled:opacity-40 transition-colors inline-flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
