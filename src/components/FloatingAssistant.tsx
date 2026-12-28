import { useState, useRef, useEffect } from 'react';
import { Loader2, MessageSquare, Mic, MicOff, Send, Volume2, VolumeX, X, ArrowUpRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { askTravelAssistant } from '../services/api.ts';
import {
  isSpeechRecognitionSupported,
  speakText,
  startListening,
  stopSpeaking,
} from '../services/speech.ts';
import type { AssistantMessage, GeoPlace, SupportedLang } from '../types.ts';

interface FloatingAssistantProps {
  activeDestination: GeoPlace | null;
  userLocation: GeoPlace | null;
  language: SupportedLang;
  onLanguageChange: (lang: SupportedLang) => void;
  onOpenFullPage: () => void;
}

export function FloatingAssistant({
  activeDestination,
  userLocation,
  language,
  onLanguageChange,
  onOpenFullPage,
}: FloatingAssistantProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      language: 'en',
      text: 'Ask me anything about exploring India in English, हिन्दी, or తెలుగు — best visiting times, local food, or stops along your route.',
      timestamp: '',
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const stopVoiceRef = useRef<(() => void) | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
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
        language,
        destinationName: activeDestination?.displayName || activeDestination?.name,
        userLocation: userLocation
          ? { lat: userLocation.lat, lng: userLocation.lng, label: userLocation.displayName }
          : undefined,
        history: messages.slice(-4).map((m) => ({ role: m.role, text: m.text })),
      });
      const botMsg: AssistantMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: resp.text,
        language: resp.detectedLanguage,
        sources: resp.sources,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assistant.');
    } finally {
      setLoading(false);
    }
  };

  const toggleMic = () => {
    if (listening) {
      stopVoiceRef.current?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    setError('');
    setListening(true);
    stopVoiceRef.current = startListening({
      lang: language,
      onResult: (transcript) => {
        setInput(transcript);
        void sendMessage(transcript);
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
    <>
      {open && (
        <div className="fixed bottom-20 right-4 sm:right-6 z-40 w-[calc(100vw-2rem)] sm:w-[390px] max-h-[72vh] flex flex-col bg-white border border-[#E2E6E1] rounded-2xl shadow-[0_24px_60px_-20px_rgba(20,25,22,0.3)] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E6E1] flex items-center justify-between bg-[#F7F8F6]">
            <div>
              <div className="text-sm font-semibold text-[#141916]">Travel Guide</div>
              <div className="text-[11px] text-[#525B55] truncate max-w-[200px]">
                {activeDestination ? activeDestination.name : 'All-India companion'}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenFullPage();
                }}
                title="Open full assistant page"
                className="p-1.5 rounded-lg text-[#525B55] hover:bg-[#E2E6E1]/60 hover:text-[#141916] cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setOpen(false);
                }}
                aria-label="Close travel assistant"
                className="p-1.5 rounded-lg text-[#525B55] hover:bg-[#E2E6E1]/60 hover:text-[#141916] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-4 py-2 border-b border-[#E2E6E1]/70 flex items-center gap-1 bg-white">
            {([
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'हिन्दी' },
              { id: 'te', label: 'తెలుగు' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onLanguageChange(item.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  language === item.id
                    ? 'bg-[#144C3B] text-white'
                    : 'text-[#525B55] hover:bg-[#F7F8F6]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F8F6]/50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#144C3B] text-white'
                      : 'bg-white border border-[#E2E6E1] text-[#141916]'
                  }`}
                >
                  <div className="prose prose-sm max-w-none [&_p]:my-1 [&_ul]:my-1 [&_li]:my-0.5">
                    <ReactMarkdown>{m.text}</ReactMarkdown>
                  </div>
                  {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-[#E2E6E1] flex flex-wrap gap-x-3 gap-y-1">
                      {m.sources.slice(0, 3).map((s) => (
                        <a
                          key={s.url}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-[#144C3B] underline hover:text-[#0F3B2E]"
                        >
                          {s.title || 'Source'}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => toggleSpeak(m)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#525B55] hover:text-[#144C3B] cursor-pointer"
                  >
                    {speakingId === m.id ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5" /> Stop
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" /> Listen
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#525B55] px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#144C3B]" />
                Thinking with live India travel data...
              </div>
            )}
            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-3 bg-white border-t border-[#E2E6E1] flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? 'Stop listening' : 'Speak to assistant'}
              className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
                listening
                  ? 'bg-[#C47D1E] text-white'
                  : 'bg-[#F7F8F6] text-[#525B55] hover:text-[#141916]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'te'
                  ? 'తెలుగులో అడగండి...'
                  : language === 'hi'
                    ? 'हिन्दी में पूछें...'
                    : 'Ask about any place in India...'
              }
              className="flex-1 min-w-0 text-sm bg-transparent outline-none text-[#141916] placeholder:text-[#7A847D]"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="p-2 rounded-lg bg-[#144C3B] text-white disabled:opacity-40 hover:bg-[#0F3B2E] transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close travel assistant' : 'Open multilingual travel assistant'}
        className="fixed bottom-4 right-4 sm:right-6 z-40 h-12 px-4 rounded-full bg-[#144C3B] text-white shadow-[0_12px_28px_-8px_rgba(20,76,59,0.55)] hover:bg-[#0F3B2E] transition-transform active:scale-95 flex items-center gap-2 text-sm font-medium cursor-pointer"
      >
        {open ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
        <span className="hidden sm:inline">{open ? 'Close' : 'Ask Guide'}</span>
      </button>
    </>
  );
}
