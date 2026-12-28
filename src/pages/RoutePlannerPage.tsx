import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Clock,
  ExternalLink,
  Loader2,
  LocateFixed,
  Navigation,
  Plus,
  Route as RouteIcon,
  Trash2,
  Bike,
  Car,
  Footprints,
  AlertCircle,
} from 'lucide-react';
import { SearchBox } from '../components/SearchBox.tsx';
import {
  IndiaMap,
  type GoogleRouteQuery,
  type MapMarkerItem,
} from '../components/IndiaMap.tsx';
import { computeRoute, fetchRouteStops } from '../services/api.ts';
import type {
  GeoPlace,
  RouteResult,
  RouteStopSuggestion,
  SupportedLang,
} from '../types.ts';

interface RoutePlannerPageProps {
  initialOrigin: GeoPlace | null;
  initialDestination: GeoPlace | null;
  onUseCurrentLocation: () => Promise<GeoPlace | null>;
  locatingGps: boolean;
  language: SupportedLang;
  onSaveTripFromRoute?: (origin: GeoPlace, destination: GeoPlace, stops: RouteStopSuggestion[]) => void;
}

function formatDuration(totalMin: number): string {
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

function buildGoogleMapsUrl(
  org: GeoPlace,
  dst: GeoPlace,
  selectedMode: 'driving' | 'walking' | 'cycling',
  waypointsList: RouteStopSuggestion[]
): string {
  const travelmode =
    selectedMode === 'walking'
      ? 'walking'
      : selectedMode === 'cycling'
        ? 'bicycling'
        : 'driving';
  const params = new URLSearchParams({
    api: '1',
    origin: `${org.lat},${org.lng}`,
    destination: `${dst.lat},${dst.lng}`,
    travelmode,
  });
  if (waypointsList.length > 0) {
    params.set(
      'waypoints',
      waypointsList.map((w) => `${w.lat},${w.lng}`).join('|')
    );
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function RoutePlannerPage({
  initialOrigin,
  initialDestination,
  onUseCurrentLocation,
  locatingGps,
  language,
  onSaveTripFromRoute,
}: RoutePlannerPageProps) {
  const [origin, setOrigin] = useState<GeoPlace | null>(initialOrigin);
  const [destination, setDestination] = useState<GeoPlace | null>(initialDestination);
  const [mode, setMode] = useState<'driving' | 'walking' | 'cycling'>('driving');
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [activeRouteId, setActiveRouteId] = useState<string>('');
  const [suggestedStops, setSuggestedStops] = useState<RouteStopSuggestion[]>([]);
  const [addedStops, setAddedStops] = useState<RouteStopSuggestion[]>([]);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [loadingStops, setLoadingStops] = useState(false);
  const [error, setError] = useState('');

  const mapsApiKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [useFallbackRoute, setUseFallbackRoute] = useState(false);
  const stopsFetchedForRef = useRef<string>('');

  useEffect(() => {
    if (initialOrigin && !origin) setOrigin(initialOrigin);
  }, [initialOrigin]);

  useEffect(() => {
    if (initialDestination) setDestination(initialDestination);
  }, [initialDestination]);

  const maybeFetchStops = useCallback(
    (org: GeoPlace, dst: GeoPlace, distanceKm: number) => {
      const pairKey = `${org.lat.toFixed(4)},${org.lng.toFixed(4)}->${dst.lat.toFixed(4)},${dst.lng.toFixed(4)}`;
      if (stopsFetchedForRef.current === pairKey) return;
      stopsFetchedForRef.current = pairKey;
      setLoadingStops(true);
      fetchRouteStops({
        originName: org.displayName || org.name,
        destinationName: dst.displayName || dst.name,
        origin: { lat: org.lat, lng: org.lng },
        destination: { lat: dst.lat, lng: dst.lng },
        distanceKm,
      })
        .then((list) => setSuggestedStops(list))
        .catch(() => setSuggestedStops([]))
        .finally(() => setLoadingStops(false));
    },
    []
  );

  const calculate = useCallback(
    async (
      org = origin,
      dst = destination,
      selectedMode = mode,
      waypointsList = addedStops
    ) => {
      if (!org || !dst) return;
      setError('');
      setLoadingRoute(true);
      try {
        const res = await computeRoute({
          origin: { lat: org.lat, lng: org.lng, name: org.name },
          destination: { lat: dst.lat, lng: dst.lng, name: dst.name },
          waypoints: waypointsList.map((w) => ({ lat: w.lat, lng: w.lng, name: w.name })),
          mode: selectedMode,
        });
        setRouteResult(res);
        setActiveRouteId(res.routes[0]?.id || '');

        if (waypointsList.length === 0 && res.routes[0]) {
          maybeFetchStops(org, dst, res.routes[0].distanceKm);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to calculate route.');
      } finally {
        setLoadingRoute(false);
      }
    },
    [origin, destination, mode, addedStops, maybeFetchStops]
  );

  // Trigger Google Routes (when key configured) or backend fallback when endpoints/mode change
  useEffect(() => {
    if (!origin || !destination) return;
    setError('');
    if (mapsApiKey) {
      setUseFallbackRoute(false);
      setLoadingRoute(true);
    } else {
      void calculate(origin, destination, mode, addedStops);
    }
  }, [origin?.lat, origin?.lng, destination?.lat, destination?.lng, mode, mapsApiKey]);

  const googleRouteQuery: GoogleRouteQuery | null = useMemo(() => {
    if (!origin || !destination || !mapsApiKey || useFallbackRoute) return null;
    const travelMode: GoogleRouteQuery['travelMode'] =
      mode === 'walking'
        ? 'WALKING'
        : mode === 'cycling'
          ? 'BICYCLING'
          : 'DRIVING';

    return {
      origin: { lat: origin.lat, lng: origin.lng },
      destination: { lat: destination.lat, lng: destination.lng },
      intermediates: addedStops.map((s) => ({ lat: s.lat, lng: s.lng })),
      travelMode,
      onRoutesComputed: (summaries) => {
        setRouteResult({
          mode,
          routes: summaries,
          googleMapsUrl: buildGoogleMapsUrl(origin, destination, mode, addedStops),
          origin,
          destination,
        });
        setActiveRouteId(summaries[0]?.id || '');
        setError('');
        setLoadingRoute(false);
        if (addedStops.length === 0 && summaries[0]) {
          maybeFetchStops(origin, destination, summaries[0].distanceKm);
        }
      },
      onRouteError: () => {
        setUseFallbackRoute(true);
        void calculate(origin, destination, mode, addedStops);
      },
    };
  }, [origin, destination, mapsApiKey, useFallbackRoute, mode, addedStops, maybeFetchStops, calculate]);

  const handleFindRoutesClick = () => {
    if (!origin || !destination) return;
    if (mapsApiKey && useFallbackRoute) {
      setError('');
      setLoadingRoute(true);
      setUseFallbackRoute(false);
    } else if (!mapsApiKey) {
      void calculate(origin, destination, mode, addedStops);
    }
  };

  const handleToggleStop = (stop: RouteStopSuggestion) => {
    const exists = addedStops.some((s) => s.name === stop.name);
    const next = exists
      ? addedStops.filter((s) => s.name !== stop.name)
      : [...addedStops, stop];
    setAddedStops(next);
    if (origin && destination) {
      if (mapsApiKey && !useFallbackRoute) {
        setLoadingRoute(true);
      } else {
        void calculate(origin, destination, mode, next);
      }
    }
  };

  const handleDetectOrigin = async () => {
    const loc = await onUseCurrentLocation();
    if (loc) {
      setOrigin(loc);
      setAddedStops([]);
      setSuggestedStops([]);
      stopsFetchedForRef.current = '';
    }
  };

  const activeRoute =
    routeResult?.routes.find((r) => r.id === activeRouteId) || routeResult?.routes[0];

  const markers: MapMarkerItem[] = useMemo(() => {
    const items: MapMarkerItem[] = [];
    if (origin) {
      items.push({
        id: 'origin',
        lat: origin.lat,
        lng: origin.lng,
        title: `Start: ${origin.name}`,
        subtitle: origin.displayName,
        badgeText: 'A',
        tone: 'origin',
      });
    }
    if (destination) {
      items.push({
        id: 'dest',
        lat: destination.lat,
        lng: destination.lng,
        title: `Destination: ${destination.name}`,
        subtitle: destination.displayName,
        badgeText: 'B',
        tone: 'destination',
        mapsUrl: routeResult?.googleMapsUrl,
      });
    }
    suggestedStops.forEach((s, idx) => {
      const added = addedStops.some((a) => a.name === s.name);
      items.push({
        id: `stop-${idx}`,
        lat: s.lat,
        lng: s.lng,
        title: s.name,
        subtitle: `${added ? 'Added Stop · ' : 'Suggested detour · '}${s.detourMinutes} min detour`,
        badgeText: added ? '✓' : `${idx + 1}`,
        tone: 'stop',
        mapsUrl: s.mapsUrl,
      });
    });
    return items;
  }, [origin, destination, suggestedStops, addedStops, routeResult?.googleMapsUrl]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-medium text-[#144C3B] mb-2">
          Live Journey &amp; Detour Planner
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight mb-2">
          Plan your route from where you actually are
        </h1>
        <p className="text-[#525B55] text-sm sm:text-base">
          Use your permitted GPS location or enter any starting point in India. Compare route alternatives, add interesting stops along the way, and launch live turn-by-turn navigation.
        </p>
      </div>

      {/* Origin + Destination + Mode bar */}
      <div className="bg-white border border-[#E2E6E1] rounded-2xl p-5 mb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[#525B55]">Starting Location</label>
              <button
                type="button"
                onClick={() => void handleDetectOrigin()}
                disabled={locatingGps}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#144C3B] hover:underline cursor-pointer disabled:opacity-50"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {locatingGps ? 'Detecting GPS...' : 'Use my live GPS'}
              </button>
            </div>
            <SearchBox
              compact
              language={language}
              placeholder="Enter any Indian city, station, or address"
              initialValue={origin?.displayName || origin?.name || ''}
              onSelect={(p) => {
                setOrigin(p);
                setAddedStops([]);
                setSuggestedStops([]);
                stopsFetchedForRef.current = '';
              }}
            />
          </div>

          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Destination
            </label>
            <SearchBox
              compact
              language={language}
              placeholder="Where do you want to explore in India?"
              initialValue={destination?.displayName || destination?.name || ''}
              onSelect={(p) => {
                setDestination(p);
                setAddedStops([]);
                setSuggestedStops([]);
                stopsFetchedForRef.current = '';
              }}
            />
          </div>

          <div className="lg:col-span-2 flex flex-col justify-end">
            <button
              type="button"
              onClick={handleFindRoutesClick}
              disabled={!origin || !destination || loadingRoute}
              className="w-full py-2.5 px-4 rounded-xl bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] disabled:opacity-40 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loadingRoute ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RouteIcon className="w-4 h-4" />
              )}
              Find Routes
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#E2E6E1] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#EAECE8] rounded-lg">
            {([
              { id: 'driving', label: 'Driving', Icon: Car },
              { id: 'walking', label: 'Walking', Icon: Footprints },
              { id: 'cycling', label: 'Cycling', Icon: Bike },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  mode === id
                    ? 'bg-white text-[#141916] shadow-xs'
                    : 'text-[#525B55] hover:text-[#141916]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          {routeResult && (
            <div className="flex flex-wrap items-center gap-3">
              {origin && destination && onSaveTripFromRoute && (
                <button
                  type="button"
                  onClick={() => onSaveTripFromRoute(origin, destination, addedStops)}
                  className="text-xs font-medium text-[#144C3B] hover:underline cursor-pointer"
                >
                  Save to My Trips
                </button>
              )}
              <a
                href={routeResult.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#144C3B] text-[#144C3B] text-xs font-medium hover:bg-[#144C3B]/8 transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                Open Navigation &amp; Transit in Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Map & Routes split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <IndiaMap
            markers={markers}
            routes={googleRouteQuery ? [] : routeResult?.routes || []}
            activeRouteId={activeRouteId}
            googleRouteQuery={googleRouteQuery}
            className="h-[460px] w-full"
          />

          {/* Added optional stops */}
          {addedStops.length > 0 && (
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-lg font-semibold text-[#141916]">
                  Your added stops ({addedStops.length})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setAddedStops([]);
                    if (origin && destination) {
                      if (mapsApiKey && !useFallbackRoute) {
                        setLoadingRoute(true);
                      } else {
                        void calculate(origin, destination, mode, []);
                      }
                    }
                  }}
                  className="text-xs text-[#525B55] hover:text-red-700 cursor-pointer"
                >
                  Clear stops
                </button>
              </div>
              <div className="space-y-2">
                {addedStops.map((s) => (
                  <div
                    key={s.name}
                    className="flex items-center justify-between gap-3 py-2 border-b border-[#E2E6E1] last:border-b-0 text-sm"
                  >
                    <div>
                      <span className="font-medium text-[#141916]">{s.name}</span>
                      <span className="text-xs text-[#525B55] ml-2">
                        +{s.detourMinutes} min · {s.recommendedDuration}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleStop(s)}
                      aria-label={`Remove ${s.name}`}
                      className="text-[#525B55] hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Route alternatives */}
          <div className="bg-white border border-[#E2E6E1] rounded-2xl p-5">
            <h2 className="font-display text-xl font-semibold text-[#141916] mb-3">
              Route Summary
            </h2>
            {!routeResult && !loadingRoute ? (
              <p className="text-sm text-[#525B55] leading-relaxed">
                Select both a starting location and destination above to calculate distances, durations, and route alternatives.
              </p>
            ) : loadingRoute ? (
              <div className="py-6 flex items-center gap-2 text-sm text-[#525B55]">
                <Loader2 className="w-4 h-4 animate-spin text-[#144C3B]" />
                Calculating route options...
              </div>
            ) : (
              <div className="space-y-3">
                {routeResult?.routes.map((r) => {
                  const selected = r.id === activeRoute?.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setActiveRouteId(r.id)}
                      className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#144C3B] bg-[#144C3B]/5'
                          : 'border-[#E2E6E1] hover:border-[#144C3B]/50'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-[#141916]">{r.label}</span>
                        <span className="text-xs font-mono tabular-nums text-[#144C3B] font-semibold">
                          {r.distanceKm} km
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-xs text-[#525B55] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatDuration(r.durationMin)}
                        </span>
                        <span>· {r.isEstimated ? 'Approx. estimate' : `${r.stepsCount} segments`}</span>
                      </div>
                      <p className="mt-2 text-[11px] text-[#525B55]">{r.trafficNote}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Must-Visit Places Along the Journey */}
          <div className="bg-white border border-[#E2E6E1] rounded-2xl p-5">
            <div className="mb-3">
              <p className="text-xs font-medium text-[#C47D1E] mb-1">Optional En-Route Stops</p>
              <h2 className="font-display text-xl font-semibold text-[#141916]">
                Worth pausing for along the way
              </h2>
            </div>

            {loadingStops ? (
              <div className="py-6 flex items-center gap-2 text-sm text-[#525B55]">
                <Loader2 className="w-4 h-4 animate-spin text-[#C47D1E]" />
                Discovering viewpoints, temples, and heritage stops along your corridor...
              </div>
            ) : suggestedStops.length === 0 ? (
              <p className="text-sm text-[#525B55]">
                Calculate a route to see optional attractions and scenic detours between your starting point and destination.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E6E1]">
                {suggestedStops.map((stop) => {
                  const isAdded = addedStops.some((s) => s.name === stop.name);
                  return (
                    <div key={stop.name} className="py-4 first:pt-1 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs text-[#525B55] tabular-nums">
                            {stop.category} · {stop.distanceFromMainRouteKm} km off route · +{stop.detourMinutes} min detour
                          </div>
                          <div className="font-medium text-[#141916] mt-0.5">{stop.name}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleStop(stop)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            isAdded
                              ? 'bg-[#144C3B] text-white'
                              : 'border border-[#E2E6E1] text-[#141916] hover:border-[#144C3B]'
                          }`}
                        >
                          <Plus className={`w-3.5 h-3.5 ${isAdded ? 'rotate-45 transition-transform' : ''}`} />
                          {isAdded ? 'Added' : 'Add stop'}
                        </button>
                      </div>
                      <p className="text-xs text-[#525B55] mt-1.5 leading-relaxed">
                        {stop.shortDescription}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#525B55]">
                        <span>Duration: {stop.recommendedDuration}</span>
                        <span>Best: {stop.bestTime}</span>
                        <span>Hours: {stop.openingHours}</span>
                        <span>Entry: {stop.entryFee}</span>
                      </div>
                      <a
                        href={stop.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#144C3B] hover:underline"
                      >
                        Navigate
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
