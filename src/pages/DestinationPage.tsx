import { useEffect, useState, useMemo } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Utensils,
  BedDouble,
  CalendarDays,
  AlertCircle,
} from 'lucide-react';
import {
  fetchDestinationBriefing,
  fetchNearbyPOIs,
  fetchWeather,
} from '../services/api.ts';
import { IndiaMap, type MapMarkerItem } from '../components/IndiaMap.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import { SearchBox } from '../components/SearchBox.tsx';
import type {
  AppPage,
  AttractionItem,
  DestinationBriefing,
  GeoPlace,
  NearbyPOI,
  SavedPlaceRecord,
  SupportedLang,
  WeatherInfo,
} from '../types.ts';

interface DestinationPageProps {
  destination: GeoPlace | null;
  userLocation: GeoPlace | null;
  onSelectDestination: (place: GeoPlace) => void;
  onPlanRoute: (dest: GeoPlace) => void;
  onNavigate: (page: AppPage) => void;
  onToggleSavePlace: (place: Omit<SavedPlaceRecord, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  savedPlaceNames: Set<string>;
  language: SupportedLang;
  initialSection?: 'overview' | 'must-visit' | 'nearby';
  onUseCurrentLocation: () => void;
  locatingGps: boolean;
}

const ATTRACTION_CATEGORIES = [
  'All',
  'Famous',
  'Hidden Gem',
  'Historical',
  'Natural',
  'Cultural',
  'Religious',
  'Photography',
  'Family',
  'Adventure',
  'Local Experience',
] as const;

export function DestinationPage({
  destination,
  userLocation,
  onSelectDestination,
  onPlanRoute,
  onNavigate,
  onToggleSavePlace,
  savedPlaceNames,
  language,
  initialSection = 'overview',
  onUseCurrentLocation,
  locatingGps,
}: DestinationPageProps) {
  const [section, setSection] = useState<'overview' | 'must-visit' | 'nearby'>(initialSection);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [briefing, setBriefing] = useState<DestinationBriefing | null>(null);
  const [nearby, setNearby] = useState<NearbyPOI[]>([]);
  const [nearbyCategory, setNearbyCategory] = useState<'attractions' | 'services' | 'food' | 'markets'>('attractions');
  const [attrCategory, setAttrCategory] = useState<string>('All');
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [error, setError] = useState('');
  const [nearbyError, setNearbyError] = useState('');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!destination) return;
    let cancelled = false;
    setError('');
    setBriefing(null);
    setWeather(null);
    setLoadingBriefing(true);

    const load = async () => {
      let wx: WeatherInfo | null = null;
      try {
        wx = await fetchWeather(destination.lat, destination.lng);
        if (!cancelled) setWeather(wx);
      } catch {
        // Weather is helpful context; continue even if temporarily unavailable
      }

      try {
        const data = await fetchDestinationBriefing({
          name: destination.name,
          state: destination.state,
          lat: destination.lat,
          lng: destination.lng,
          weatherSummary: wx
            ? `${wx.temperatureC}°C, ${wx.condition}, humidity ${wx.humidity}%`
            : undefined,
          sunrise: wx?.sunrise,
          sunset: wx?.sunset,
        });
        if (!cancelled) setBriefing(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to generate destination guide.');
        }
      } finally {
        if (!cancelled) setLoadingBriefing(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [destination?.name, destination?.lat, destination?.lng]);

  useEffect(() => {
    if (!destination) return;
    let cancelled = false;
    setLoadingNearby(true);
    setNearbyError('');
    fetchNearbyPOIs({
      lat: destination.lat,
      lng: destination.lng,
      category: nearbyCategory,
      radius: 4500,
    })
      .then((items) => {
        if (!cancelled) setNearby(items);
      })
      .catch((err) => {
        if (!cancelled) {
          setNearbyError(err instanceof Error ? err.message : 'Could not fetch nearby places.');
          setNearby([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingNearby(false);
      });
    return () => {
      cancelled = true;
    };
  }, [destination?.lat, destination?.lng, nearbyCategory]);

  const filteredAttractions = useMemo(() => {
    const list = briefing?.attractions || [];
    if (attrCategory === 'All') return list;
    return list.filter((a) => a.category === attrCategory);
  }, [briefing, attrCategory]);

  const markers: MapMarkerItem[] = useMemo(() => {
    if (!destination) return [];
    const list: MapMarkerItem[] = [
      {
        id: 'dest',
        lat: destination.lat,
        lng: destination.lng,
        title: destination.name,
        subtitle: destination.state || destination.city,
        badgeText: 'D',
        tone: 'destination',
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${destination.lat},${destination.lng}`,
      },
    ];
    if (userLocation) {
      list.push({
        id: 'origin',
        lat: userLocation.lat,
        lng: userLocation.lng,
        title: 'Your Location',
        subtitle: userLocation.displayName,
        badgeText: 'You',
        tone: 'origin',
      });
    }
    if (section === 'nearby') {
      nearby.slice(0, 16).forEach((n, idx) => {
        list.push({
          id: n.id,
          lat: n.lat,
          lng: n.lng,
          title: n.name,
          subtitle: `${n.subCategory} · ${n.distanceKm} km`,
          badgeText: `${idx + 1}`,
          tone: nearbyCategory === 'food' ? 'food' : 'poi',
          mapsUrl: n.mapsUrl,
        });
      });
    } else {
      filteredAttractions.forEach((a, idx) => {
        list.push({
          id: `attr-${idx}`,
          lat: a.lat,
          lng: a.lng,
          title: a.name,
          subtitle: `${a.category} · Best: ${a.bestTime}`,
          badgeText: `${idx + 1}`,
          tone: 'stop',
          mapsUrl: a.mapsUrl,
        });
      });
    }
    return list;
  }, [destination, userLocation, section, nearby, nearbyCategory, filteredAttractions]);

  if (!destination) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#141916] mb-3">
          Choose any destination in India
        </h1>
        <p className="text-[#525B55] mb-8">
          Search a monument, city, beach, temple, hill station, or wildlife reserve to unlock live weather, best visiting times, attractions, and nearby local businesses.
        </p>
        <SearchBox
          language={language}
          onSelect={onSelectDestination}
          onUseCurrentLocation={onUseCurrentLocation}
          locatingGps={locatingGps}
        />
      </div>
    );
  }

  const isMainSaved = savedPlaceNames.has(destination.name.toLowerCase());

  const saveAttraction = (a: AttractionItem) =>
    onToggleSavePlace({
      name: a.name,
      category: a.category,
      city: destination.city || destination.name,
      state: briefing?.state || destination.state,
      description: a.description,
      bestTime: a.bestTime,
      address: `${destination.name}, ${destination.state || 'India'}`,
      lat: a.lat,
      lng: a.lng,
      mapsUrl: a.mapsUrl,
    });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch mb-10">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-medium text-[#144C3B] mb-2">
            {briefing?.state || destination.state || 'India'} · {destination.category || 'Destination'}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#141916] tracking-tight mb-3">
            {destination.name}
          </h1>
          <p className="text-base text-[#525B55] leading-relaxed mb-6">
            {briefing?.tagline || destination.displayName}
          </p>

          {/* Live weather strip */}
          {weather && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#141916] pb-6 mb-6 border-b border-[#E2E6E1] tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Sun className="w-4 h-4 text-[#C47D1E]" />
                {weather.temperatureC}°C · {weather.condition}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#525B55]">
                <Sunrise className="w-4 h-4 text-[#C47D1E]" />
                Sunrise {weather.sunrise}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#525B55]">
                <Sunset className="w-4 h-4 text-[#C47D1E]" />
                Sunset {weather.sunset}
              </span>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onPlanRoute(destination)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Navigation className="w-4 h-4" />
              Plan Route Here
            </button>
            <button
              type="button"
              onClick={() =>
                void onToggleSavePlace({
                  name: destination.name,
                  category: destination.category || 'Destination',
                  city: destination.city || destination.name,
                  state: briefing?.state || destination.state,
                  description: briefing?.overview?.slice(0, 300) || destination.displayName,
                  bestTime: briefing?.idealTimeOfDay || 'Check seasonal weather',
                  address: destination.displayName,
                  lat: destination.lat,
                  lng: destination.lng,
                  mapsUrl: `https://www.google.com/maps/search/?api=1&query=${destination.lat},${destination.lng}`,
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2E6E1] bg-white text-[#141916] text-sm font-medium hover:border-[#144C3B] transition-colors cursor-pointer whitespace-nowrap"
            >
              {isMainSaved ? <BookmarkCheck className="w-4 h-4 text-[#144C3B]" /> : <Bookmark className="w-4 h-4" />}
              {isMainSaved ? 'Saved' : 'Save Place'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('food-markets')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2E6E1] bg-white text-[#141916] text-sm font-medium hover:border-[#144C3B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Utensils className="w-4 h-4" />
              Local Food
            </button>
            <button
              type="button"
              onClick={() => onNavigate('hotels')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2E6E1] bg-white text-[#141916] text-sm font-medium hover:border-[#144C3B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <BedDouble className="w-4 h-4" />
              Stays
            </button>
            <button
              type="button"
              onClick={() => onNavigate('trips')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2E6E1] bg-white text-[#141916] text-sm font-medium hover:border-[#144C3B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <CalendarDays className="w-4 h-4" />
              Build Itinerary
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 min-h-[260px] rounded-2xl overflow-hidden border border-[#E2E6E1]">
          {destination.imageUrl ? (
            <SafeImage
              src={destination.imageUrl}
              alt={destination.name}
              className="w-full h-full object-cover"
              fallbackTitle={destination.name}
              fallbackSubtitle={destination.state}
            />
          ) : (
            <IndiaMap
              center={[destination.lat, destination.lng]}
              zoom={12}
              markers={markers}
              className="h-full min-h-[260px] w-full rounded-none border-0"
            />
          )}
        </div>
      </div>

      {/* Sub-view segmented tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EAECE8] rounded-xl w-fit mb-8">
        {([
          { id: 'overview', label: 'Overview & Best Time' },
          { id: 'must-visit', label: 'Must-Visit Places' },
          { id: 'nearby', label: 'Nearby Live Directory' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              section === tab.id ? 'bg-white text-[#141916] shadow-xs' : 'text-[#525B55] hover:text-[#141916]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-8 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {loadingBriefing && !briefing && (
        <div className="bg-white border border-[#E2E6E1] rounded-2xl p-12 text-center mb-10">
          <Loader2 className="w-6 h-6 animate-spin text-[#144C3B] mx-auto mb-3" />
          <div className="text-sm font-medium text-[#141916]">
            Preparing regional travel insights for {destination.name}...
          </div>
          <p className="text-xs text-[#525B55] mt-1">
            Checking weather, sunrise &amp; sunset windows, local highlights, and regional cuisine.
          </p>
        </div>
      )}

      {/* Overview & AI Best Time to Visit */}
      {section === 'overview' && briefing && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-8">
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6 sm:p-8">
              <p className="text-xs font-medium text-[#144C3B] mb-2">Destination Overview</p>
              <p className="text-[15px] text-[#141916] leading-relaxed">{briefing.overview}</p>
              <div className="mt-6 pt-5 border-t border-[#E2E6E1] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs text-[#525B55]">Best Season</div>
                  <div className="font-medium text-[#141916] mt-0.5">{briefing.bestSeason}</div>
                </div>
                <div>
                  <div className="text-xs text-[#525B55]">Closure &amp; Crowd Notes</div>
                  <div className="font-medium text-[#141916] mt-0.5">{briefing.crowdAndClosureNotes}</div>
                </div>
              </div>
            </div>

            {/* AI Best Time to Visit */}
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6 sm:p-8">
              <div className="flex items-center gap-2 text-xs font-medium text-[#C47D1E] mb-2">
                <Clock className="w-4 h-4" />
                Best Time to Visit
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#141916] mb-2">
                {briefing.idealTimeOfDay}
              </h2>
              <p className="text-sm text-[#525B55] leading-relaxed mb-5">
                {briefing.bestTimeSummary}
              </p>
              <ul className="space-y-2.5 text-sm text-[#141916]">
                {briefing.bestTimeReasons.map((reason, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono text-xs text-[#C47D1E] pt-0.5 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 pt-4 border-t border-[#E2E6E1] text-xs text-[#525B55]">
                Weather &amp; safety note: {briefing.safetyAndWeatherNote}
              </p>
            </div>

            {/* Local Cuisine & Crafts Preview */}
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6 sm:p-8">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-xs font-medium text-[#144C3B] mb-1">Regional Food Intelligence</p>
                  <h2 className="font-display text-2xl font-semibold text-[#141916]">
                    Signature dishes to look for
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('food-markets')}
                  className="text-xs font-medium text-[#144C3B] hover:underline cursor-pointer"
                >
                  Find nearby eateries
                </button>
              </div>
              <div className="divide-y divide-[#E2E6E1]">
                {briefing.signatureDishes.map((dish) => (
                  <div key={dish.name} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium text-[#141916]">{dish.name}</span>
                      <span className="text-xs text-[#525B55]">
                        {dish.type} · {dish.vegStatus} · {dish.bestTimeToEat}
                      </span>
                    </div>
                    <p className="text-sm text-[#525B55] mt-1">{dish.description}</p>
                    <p className="text-xs text-[#144C3B] mt-1">Where to look: {dish.whereToLook}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <IndiaMap
              center={[destination.lat, destination.lng]}
              zoom={12}
              markers={markers}
              className="h-[380px] w-full"
            />
            {briefing.localCraftHighlights.length > 0 && (
              <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6">
                <p className="text-xs font-medium text-[#144C3B] mb-1">Local Crafts &amp; Markets</p>
                <h3 className="font-display text-xl font-semibold text-[#141916] mb-4">
                  Small businesses to support
                </h3>
                <div className="space-y-4">
                  {briefing.localCraftHighlights.map((c) => (
                    <div key={c.name} className="border-b border-[#E2E6E1] last:border-b-0 pb-3 last:pb-0">
                      <div className="text-sm font-semibold text-[#141916]">{c.name}</div>
                      <p className="text-xs text-[#525B55] mt-1 leading-relaxed">{c.description}</p>
                      <p className="text-xs text-[#C47D1E] mt-1">{c.marketHint}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Must-Visit Places at Destination */}
      {section === 'must-visit' && briefing && (
        <div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECE8] rounded-xl w-fit mb-6">
            {ATTRACTION_CATEGORIES.filter(
              (c) => c === 'All' || briefing.attractions.some((a) => a.category === c)
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setAttrCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  attrCategory === cat
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525B55] hover:text-[#141916]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {filteredAttractions.map((a, idx) => {
                const isSaved = savedPlaceNames.has(a.name.toLowerCase());
                return (
                  <div
                    key={a.name}
                    className="bg-white border border-[#E2E6E1] rounded-2xl p-5 hover:border-[#144C3B]/60 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs text-[#525B55] mb-1 tabular-nums">
                          {String(idx + 1).padStart(2, '0')} · {a.category} · ~{a.distanceFromCenterKm} km away · {a.recommendedDuration}
                        </div>
                        <h3 className="font-display text-xl font-semibold text-[#141916]">
                          {a.name}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => void saveAttraction(a)}
                        aria-label={isSaved ? 'Remove saved place' : 'Save place'}
                        className="p-2 rounded-lg border border-[#E2E6E1] hover:border-[#144C3B] text-[#144C3B] cursor-pointer shrink-0"
                      >
                        {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-sm text-[#525B55] mt-2 leading-relaxed">{a.description}</p>
                    <div className="mt-4 pt-3 border-t border-[#E2E6E1] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-[#525B55]">Best time: </span>
                        <span className="font-medium text-[#C47D1E]">{a.bestTime}</span>
                        <div className="text-[#525B55] mt-0.5">{a.bestTimeReason}</div>
                      </div>
                      <div className="space-y-1">
                        <div>
                          <span className="text-[#525B55]">Hours: </span>
                          <span className="text-[#141916]">{a.openingHours}</span>
                        </div>
                        <div>
                          <span className="text-[#525B55]">Entry fee: </span>
                          <span className="text-[#141916]">{a.entryFee}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-medium">
                      <a
                        href={a.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#144C3B] hover:underline"
                      >
                        Open in Google Maps
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          onPlanRoute({
                            name: a.name,
                            displayName: `${a.name}, ${destination.name}`,
                            city: destination.city,
                            state: briefing.state,
                            lat: a.lat,
                            lng: a.lng,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[#141916] hover:text-[#144C3B] cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Route from my location
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-24">
                <IndiaMap
                  center={[destination.lat, destination.lng]}
                  zoom={12}
                  markers={markers}
                  className="h-[480px] w-full"
                />
                <p className="mt-3 text-xs text-[#525B55] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#144C3B]" />
                  Hours and fees are advisory; always verify locally before visiting.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Real Nearby Discoveries via OpenStreetMap Overpass */}
      {section === 'nearby' && (
        <div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECE8] rounded-xl w-fit mb-6">
            {([
              { id: 'attractions', label: 'Attractions & Monuments' },
              { id: 'food', label: 'Food & Cafes' },
              { id: 'markets', label: 'Markets & Crafts' },
              { id: 'services', label: 'Parking, Medical & Transit' },
            ] as const).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setNearbyCategory(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  nearbyCategory === cat.id
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525B55] hover:text-[#141916]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7">
              {loadingNearby ? (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl p-10 text-center">
                  <Loader2 className="w-5 h-5 animate-spin text-[#144C3B] mx-auto mb-2" />
                  <p className="text-sm text-[#525B55]">Loading real mapped listings near {destination.name}...</p>
                </div>
              ) : nearbyError ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                  {nearbyError}
                </div>
              ) : nearby.length === 0 ? (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl p-10 text-center text-sm text-[#525B55]">
                  No mapped {nearbyCategory} listings found within 4.5 km. Try switching categories or exploring in Google Maps.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E6E1] bg-white border border-[#E2E6E1] rounded-2xl px-6">
                  {nearby.map((item) => (
                    <div key={item.id} className="py-4 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs text-[#525B55] tabular-nums">
                          {item.subCategory} · {item.distanceKm} km away
                          {item.isLocalBusiness ? ' · Local listing' : ''}
                        </div>
                        <div className="font-medium text-[#141916] mt-0.5">{item.name}</div>
                        {item.address && (
                          <div className="text-xs text-[#525B55] mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {item.address}
                          </div>
                        )}
                        {(item.openingHours || item.phone || item.cuisine) && (
                          <div className="text-xs text-[#525B55] mt-1">
                            {[
                              item.cuisine ? `Cuisine: ${item.cuisine}` : '',
                              item.openingHours ? `Hours: ${item.openingHours}` : '',
                              item.phone ? `Phone: ${item.phone}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                      <a
                        href={item.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#144C3B] hover:underline whitespace-nowrap shrink-0 pt-1"
                      >
                        Directions
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-24">
                <IndiaMap
                  center={[destination.lat, destination.lng]}
                  zoom={13}
                  markers={markers}
                  className="h-[480px] w-full"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
