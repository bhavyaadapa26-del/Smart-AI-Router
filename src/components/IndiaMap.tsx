import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { RouteAlternative } from '../types.ts';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  badgeText?: string;
  tone: 'origin' | 'destination' | 'stop' | 'poi' | 'food' | 'hotel';
  mapsUrl?: string;
}

export interface GoogleRouteQuery {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  intermediates?: Array<{ lat: number; lng: number }>;
  travelMode: 'DRIVING' | 'WALKING' | 'BICYCLING';
  onRoutesComputed?: (routes: RouteAlternative[]) => void;
  onRouteError?: (message: string) => void;
}

interface IndiaMapProps {
  center?: [number, number];
  zoom?: number;
  markers?: MapMarkerItem[];
  routes?: RouteAlternative[];
  activeRouteId?: string;
  googleRouteQuery?: GoogleRouteQuery | null;
  className?: string;
  onMarkerClick?: (id: string) => void;
}

const TONE_COLOR: Record<MapMarkerItem['tone'], string> = {
  origin: '#1D4ED8',
  destination: '#144C3B',
  stop: '#C47D1E',
  poi: '#334155',
  food: '#9A3412',
  hotel: '#4338CA',
};

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}

function BoundsFitter({
  markers,
  hasActiveGoogleRoute,
}: {
  markers: MapMarkerItem[];
  hasActiveGoogleRoute: boolean;
}) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');
  const markersKey = markers
    .map((m) => `${m.lat.toFixed(4)},${m.lng.toFixed(4)}`)
    .join('|');

  useEffect(() => {
    if (!map || !coreLib || hasActiveGoogleRoute || markers.length === 0) return;
    const valid = markers.filter(
      (m) => Number.isFinite(m.lat) && Number.isFinite(m.lng)
    );
    if (valid.length === 0) return;
    if (valid.length === 1) {
      map.panTo({ lat: valid[0].lat, lng: valid[0].lng });
      const currentZoom = map.getZoom() ?? 5;
      if (currentZoom < 11) map.setZoom(12);
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    valid.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
    map.fitBounds(bounds, 52);
  }, [map, coreLib, markersKey, hasActiveGoogleRoute]);

  return null;
}

/**
 * Renders routes calculated using the modern Routes API (`Route.computeRoutes`)
 * via @vis.gl/react-google-maps with strict request-key deduplication.
 */
function GoogleRoutesLayer({
  query,
  activeRouteId,
}: {
  query: GoogleRouteQuery;
  activeRouteId?: string;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const computedRoutesRef = useRef<google.maps.routes.Route[]>([]);
  const lastKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);
  const queryRef = useRef(query);

  useEffect(() => {
    queryRef.current = query;
  });

  const originKey = `${query.origin.lat.toFixed(5)},${query.origin.lng.toFixed(5)}`;
  const destKey = `${query.destination.lat.toFixed(5)},${query.destination.lng.toFixed(5)}`;
  const interKey = (query.intermediates || [])
    .map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`)
    .join('|');
  const travelMode = query.travelMode;

  useEffect(() => {
    if (!map || !routesLib) return;

    const requestKey = `${originKey}->${interKey}->${destKey}:${travelMode}`;
    if (lastKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      computedRoutesRef.current = [];
      const current = queryRef.current;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: current.origin,
        destination: current.destination,
        ...(current.intermediates && current.intermediates.length > 0
          ? {
              intermediates: current.intermediates.map((location) => ({
                location,
              })),
            }
          : {}),
        travelMode: current.travelMode,
        computeAlternativeRoutes:
          !current.intermediates || current.intermediates.length === 0,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          queryRef.current.onRouteError?.('No routes found between these locations.');
          return;
        }

        computedRoutesRef.current = routes;
        const summaries: RouteAlternative[] = routes.slice(0, 3).map((r, idx) => ({
          id: `groute-${idx + 1}`,
          label: idx === 0 ? 'Recommended Route' : `Alternative Route ${idx}`,
          distanceKm: Math.round(((r.distanceMeters ?? 0) / 1000) * 10) / 10,
          durationMin: Math.max(1, Math.round((r.durationMillis ?? 0) / 60000)),
          coords: [],
          stepsCount: (r.legs || []).reduce(
            (sum, leg) => sum + ((leg as { steps?: unknown[] }).steps?.length || 1),
            0
          ),
          trafficNote:
            'Calculated via Google Maps Routes API. Open Google Maps for live turn-by-turn traffic.',
          isEstimated: false,
        }));

        const activeIdx = 0;
        const newPolylines: google.maps.Polyline[] = [];
        routes.slice(0, 3).forEach((route, idx) => {
          const isPrimary = idx === activeIdx;
          const lines = route.createPolylines();
          lines.forEach((line) => {
            line.setOptions({
              strokeColor: isPrimary ? '#144C3B' : '#64748B',
              strokeWeight: isPrimary ? 5 : 4,
              strokeOpacity: isPrimary ? 0.94 : 0.55,
              zIndex: isPrimary ? 20 : 10,
            });
            line.setMap(map);
            newPolylines.push(line);
          });
        });
        polylinesRef.current = newPolylines;

        if (routes[0].viewport) {
          map.fitBounds(routes[0].viewport, 48);
        }

        queryRef.current.onRoutesComputed?.(summaries);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Google Routes compute error:', err);
        queryRef.current.onRouteError?.(
          err instanceof Error
            ? err.message
            : 'Unable to calculate route with Google Maps.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, originKey, destKey, interKey, travelMode]);

  // Restyle polylines when user selects an alternative route without re-fetching
  useEffect(() => {
    if (!map || computedRoutesRef.current.length === 0) return;
    polylinesRef.current.forEach((p) => p.setMap(null));
    const selectedIdx = activeRouteId
      ? Math.max(0, Number(activeRouteId.replace('groute-', '')) - 1)
      : 0;
    const next: google.maps.Polyline[] = [];
    computedRoutesRef.current.slice(0, 3).forEach((route, idx) => {
      const isPrimary = idx === selectedIdx;
      const lines = route.createPolylines();
      lines.forEach((line) => {
        line.setOptions({
          strokeColor: isPrimary ? '#144C3B' : '#64748B',
          strokeWeight: isPrimary ? 5 : 4,
          strokeOpacity: isPrimary ? 0.94 : 0.5,
          zIndex: isPrimary ? 20 : 10,
        });
        line.setMap(map);
        next.push(line);
      });
    });
    polylinesRef.current = next;
  }, [activeRouteId, map]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

/** Draws precomputed polylines (e.g., fallback routes) on Google Maps. */
function FallbackPolylines({
  routes,
  activeRouteId,
}: {
  routes: RouteAlternative[];
  activeRouteId?: string;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const linesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map || !mapsLib) return;
    linesRef.current.forEach((p) => p.setMap(null));
    linesRef.current = [];

    const next: google.maps.Polyline[] = [];
    routes.forEach((route, idx) => {
      if (!route.coords || route.coords.length < 2) return;
      const isPrimary = activeRouteId ? route.id === activeRouteId : idx === 0;
      const line = new mapsLib.Polyline({
        path: route.coords.map(([lat, lng]) => ({ lat, lng })),
        strokeColor: isPrimary ? '#144C3B' : '#64748B',
        strokeWeight: isPrimary ? 5 : 4,
        strokeOpacity: isPrimary ? 0.92 : 0.5,
        zIndex: isPrimary ? 20 : 10,
      });
      line.setMap(map);
      next.push(line);
    });
    linesRef.current = next;

    return () => {
      linesRef.current.forEach((p) => p.setMap(null));
      linesRef.current = [];
    };
  }, [map, mapsLib, routes, activeRouteId]);

  return null;
}

export function IndiaMap({
  center = [22.5937, 78.9629],
  zoom = 5,
  markers = [],
  routes = [],
  activeRouteId,
  googleRouteQuery = null,
  className = 'h-[420px] w-full',
  onMarkerClick,
}: IndiaMapProps) {
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const selectedMarker = markers.find((m) => m.id === selectedMarkerId) || null;
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div
        className={`relative rounded-xl overflow-hidden border border-[#E2E6E1] bg-[#EAECE8] flex items-center justify-center p-6 text-center ${className}`}
      >
        <div className="max-w-sm">
          <div className="font-display text-lg font-semibold text-[#141916]">
            Map unavailable
          </div>
          <p className="text-xs text-[#525B55] mt-1">
            Google Maps API key is not configured for this preview environment.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-xl overflow-hidden border border-[#E2E6E1] bg-[#E8ECE7] ${className}`}
    >
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: center[0], lng: center[1] }}
        defaultZoom={zoom}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={true}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <BoundsFitter
          markers={markers}
          hasActiveGoogleRoute={Boolean(googleRouteQuery)}
        />

        {googleRouteQuery ? (
          <GoogleRoutesLayer
            query={googleRouteQuery}
            activeRouteId={activeRouteId}
          />
        ) : routes.length > 0 ? (
          <FallbackPolylines routes={routes} activeRouteId={activeRouteId} />
        ) : null}

        {markers.map((m) => {
          if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return null;
          const color = TONE_COLOR[m.tone];
          const isLarge = m.tone === 'origin' || m.tone === 'destination';
          const size = isLarge ? 32 : 26;
          return (
            <AdvancedMarker
              key={m.id}
              position={{ lat: m.lat, lng: m.lng }}
              title={m.title}
              zIndex={isLarge ? 30 : 15}
              onClick={() => {
                setSelectedMarkerId(m.id);
                onMarkerClick?.(m.id);
              }}
            >
              <div
                style={{
                  width: `${size}px`,
                  height: `${size}px`,
                  backgroundColor: color,
                }}
                className="flex items-center justify-center rounded-full border-2 border-white text-white text-[11px] font-bold shadow-md transition-transform hover:scale-110 cursor-pointer"
              >
                {(m.badgeText || '').slice(0, 3)}
              </div>
            </AdvancedMarker>
          );
        })}

        {selectedMarker && (
          <InfoWindow
            position={{ lat: selectedMarker.lat, lng: selectedMarker.lng }}
            onCloseClick={() => setSelectedMarkerId(null)}
            pixelOffset={[0, -28]}
          >
            <div className="min-w-[170px] max-w-[240px] pr-2">
              <div className="text-sm font-semibold text-[#141916] leading-snug">
                {selectedMarker.title}
              </div>
              {selectedMarker.subtitle && (
                <div className="text-xs text-[#525B55] mt-1">
                  {selectedMarker.subtitle}
                </div>
              )}
              {selectedMarker.mapsUrl &&
                /^https?:\/\//i.test(selectedMarker.mapsUrl) && (
                  <a
                    href={selectedMarker.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block mt-2 text-xs font-semibold text-[#144C3B] underline"
                  >
                    Open in Google Maps
                  </a>
                )}
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}
