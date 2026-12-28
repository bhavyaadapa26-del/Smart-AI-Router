import { useState, useEffect, useRef, useCallback } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Compass, Loader2, LocateFixed, Mic, MicOff, Search } from 'lucide-react';
import { searchIndiaPlaces } from '../services/api.ts';
import { isSpeechRecognitionSupported, startListening } from '../services/speech.ts';
import type { GeoPlace, SupportedLang } from '../types.ts';

interface SearchBoxProps {
  placeholder?: string;
  initialValue?: string;
  language?: SupportedLang;
  onSelect: (place: GeoPlace) => void;
  onUseCurrentLocation?: () => void;
  locatingGps?: boolean;
  compact?: boolean;
}

interface SearchOption {
  key: string;
  title: string;
  subtitle: string;
  googlePrediction?: google.maps.places.PlacePrediction;
  fallbackPlace?: GeoPlace;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

export function SearchBox({
  placeholder = 'Where do you want to explore in India?',
  initialValue = '',
  language = 'en',
  onSelect,
  onUseCurrentLocation,
  locatingGps = false,
  compact = false,
}: SearchBoxProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState(initialValue);
  const [options, setOptions] = useState<SearchOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);

  const stopVoiceRef = useRef<(() => void) | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setQuery(initialValue);
  }, [initialValue]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setOptions([]);
      setError('');
      return;
    }

    const requestKey = `${trimmed}::${placesLib ? 'gplaces' : 'osm'}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      setLoading(true);
      setError('');

      if (placesLib) {
        try {
          if (!sessionTokenRef.current) {
            sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
          }
          const res =
            await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
              input: trimmed,
              includedRegionCodes: ['in'],
              sessionToken: sessionTokenRef.current,
            });
          if (cancelled) return;
          const mapped: SearchOption[] = (res.suggestions || [])
            .filter((s) => Boolean(s.placePrediction))
            .map((s) => {
              const pred = s.placePrediction!;
              return {
                key: pred.placeId || pred.text.text,
                title: pred.mainText?.text || pred.text.text,
                subtitle: pred.secondaryText?.text || 'India',
                googlePrediction: pred,
              };
            });
          setOptions(mapped);
          setLoading(false);
          return;
        } catch (err) {
          if (cancelled) return;
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          console.warn('Google Places autocomplete unavailable, using backup search:', err);
        }
      }

      try {
        const list = await searchIndiaPlaces(trimmed);
        if (cancelled) return;
        setOptions(
          list.map((p, idx) => ({
            key: `${p.name}-${p.lat}-${idx}`,
            title: p.name,
            subtitle: [p.city, p.state].filter(Boolean).join(', ') || p.displayName,
            fallbackPlace: p,
          }))
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Search failed.');
          setOptions([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, placesLib]);

  const handleSelectOption = async (opt: SearchOption) => {
    setOpen(false);
    setError('');
    if (opt.googlePrediction) {
      setLoading(true);
      try {
        const place = opt.googlePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
        });
        resetSession();
        const loc = place.location;
        if (!loc) {
          throw new Error('Could not resolve coordinates for this place.');
        }
        const lat = typeof loc.lat === 'function' ? loc.lat() : (loc as unknown as { lat: number }).lat;
        const lng = typeof loc.lng === 'function' ? loc.lng() : (loc as unknown as { lng: number }).lng;
        const comps = place.addressComponents || [];
        const city =
          comps.find((c) => c.types.includes('locality'))?.longText ||
          comps.find((c) => c.types.includes('administrative_area_level_2'))?.longText ||
          '';
        const state =
          comps.find((c) => c.types.includes('administrative_area_level_1'))?.longText || '';
        const name = place.displayName || opt.title;
        const displayName = place.formattedAddress || `${name}, ${state || 'India'}`;
        setQuery(name);
        onSelect({ name, displayName, city, state, country: 'India', lat, lng });
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setError(err instanceof Error ? err.message : 'Could not fetch place details.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (opt.fallbackPlace) {
      setQuery(opt.fallbackPlace.name);
      onSelect(opt.fallbackPlace);
    }
  };

  const handleVoice = () => {
    if (listening) {
      stopVoiceRef.current?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setError('Voice search is unavailable in this browser.');
      return;
    }
    setError('');
    setListening(true);
    stopVoiceRef.current = startListening({
      lang: language,
      onResult: (text) => {
        setQuery(text);
        setOpen(true);
      },
      onError: (msg) => setError(msg),
      onEnd: () => setListening(false),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (options.length > 0) {
      await handleSelectOption(options[0]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const list = await searchIndiaPlaces(q);
      if (list.length > 0) {
        onSelect(list[0]);
        setOpen(false);
      } else {
        setError('No matching Indian location found. Try adding a city or state name.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className={`flex items-center bg-white border border-[#E2E6E1] rounded-xl transition-all focus-within:border-[#144C3B] focus-within:ring-2 focus-within:ring-[#144C3B]/15 ${
          compact
            ? 'px-3 py-1.5 gap-2'
            : 'px-4 py-2.5 gap-2.5 shadow-[0_12px_32px_-16px_rgba(20,25,22,0.18)]'
        }`}
      >
        <Search className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-[#525B55] shrink-0`} />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={`flex-1 min-w-0 bg-transparent text-[#141916] placeholder:text-[#7A847D] outline-none ${
            compact ? 'text-sm' : 'text-[15px]'
          }`}
        />

        {loading && <Loader2 className="w-4 h-4 text-[#144C3B] animate-spin shrink-0" />}

        <button
          type="button"
          onClick={handleVoice}
          title={listening ? 'Stop listening' : 'Voice search (English, Hindi, Telugu)'}
          aria-label={listening ? 'Stop voice search' : 'Start voice search'}
          className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
            listening
              ? 'bg-[#C47D1E] text-white'
              : 'text-[#525B55] hover:bg-[#F1F3F0] hover:text-[#141916]'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        {onUseCurrentLocation && (
          <button
            type="button"
            onClick={onUseCurrentLocation}
            disabled={locatingGps}
            title="Use current GPS location"
            aria-label="Detect current location"
            className="p-2 rounded-lg text-[#144C3B] hover:bg-[#144C3B]/8 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            {locatingGps ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LocateFixed className="w-4 h-4" />
            )}
          </button>
        )}

        <button
          type="submit"
          className={`rounded-lg bg-[#144C3B] text-white font-medium hover:bg-[#0F3B2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'
          }`}
        >
          Explore
        </button>
      </form>

      {error && (
        <p className="mt-2 text-xs text-red-700 px-1" role="alert">
          {error}
        </p>
      )}

      {open && (options.length > 0 || (query.trim().length >= 2 && !loading)) && (
        <div className="absolute left-0 right-0 mt-2 bg-white border border-[#E2E6E1] rounded-xl shadow-[0_18px_42px_-16px_rgba(20,25,22,0.22)] z-40 overflow-hidden max-h-80 overflow-y-auto">
          {options.length === 0 ? (
            <div className="px-4 py-4 text-sm text-[#525B55]">
              No locations found for “{query}”. Try entering a monument, city, or state in India.
            </div>
          ) : (
            options.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => void handleSelectOption(item)}
                className="w-full text-left px-4 py-3 hover:bg-[#F7F8F6] transition-colors border-b border-[#E2E6E1]/70 last:border-b-0 flex items-start gap-3 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#144C3B] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#141916] truncate">{item.title}</div>
                  <div className="text-xs text-[#525B55] truncate mt-0.5">{item.subtitle}</div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
