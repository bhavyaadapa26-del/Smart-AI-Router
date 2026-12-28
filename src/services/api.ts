import type {
  DestinationBriefing,
  GeoPlace,
  ItineraryStop,
  NearbyPOI,
  RouteResult,
  RouteStopSuggestion,
  SupportedLang,
  WeatherInfo,
} from '../types.ts';

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = (data as { error?: string }).error || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function searchIndiaPlaces(query: string): Promise<GeoPlace[]> {
  if (!query || query.trim().length < 2) return [];
  const res = await fetch(`/api/places/search?q=${encodeURIComponent(query.trim())}`);
  const data = await parseJson<{ results: GeoPlace[] }>(res);
  return data.results || [];
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeoPlace> {
  const res = await fetch(`/api/places/reverse?lat=${lat}&lng=${lng}`);
  return parseJson<GeoPlace>(res);
}

export async function fetchWeather(lat: number, lng: number): Promise<WeatherInfo> {
  const res = await fetch(`/api/weather?lat=${lat}&lng=${lng}`);
  return parseJson<WeatherInfo>(res);
}

export async function computeRoute(params: {
  origin: { lat: number; lng: number; name?: string };
  destination: { lat: number; lng: number; name?: string };
  waypoints?: Array<{ lat: number; lng: number; name?: string }>;
  mode: 'driving' | 'walking' | 'cycling';
}): Promise<RouteResult> {
  const res = await fetch('/api/route', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJson<RouteResult>(res);
}

export async function fetchNearbyPOIs(params: {
  lat: number;
  lng: number;
  category: 'food' | 'markets' | 'accommodation' | 'services' | 'attractions';
  radius?: number;
}): Promise<NearbyPOI[]> {
  const res = await fetch(
    `/api/places/nearby?lat=${params.lat}&lng=${params.lng}&category=${params.category}&radius=${params.radius ?? 4000}`
  );
  const data = await parseJson<{ items: NearbyPOI[] }>(res);
  return data.items || [];
}

export async function fetchDestinationBriefing(params: {
  name: string;
  state?: string;
  lat: number;
  lng: number;
  weatherSummary?: string;
  sunrise?: string;
  sunset?: string;
  travelPreference?: string;
}): Promise<DestinationBriefing> {
  const res = await fetch('/api/ai/destination', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJson<DestinationBriefing>(res);
}

export async function fetchRouteStops(params: {
  originName: string;
  destinationName: string;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  distanceKm: number;
}): Promise<RouteStopSuggestion[]> {
  const res = await fetch('/api/ai/route-stops', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await parseJson<{ stops: RouteStopSuggestion[] }>(res);
  return data.stops || [];
}

export async function generateFlexibleItinerary(params: {
  originName?: string;
  destinationName: string;
  lat: number;
  lng: number;
  durationDays: number;
  budgetTier: 'Budget' | 'Moderate' | 'Luxury';
  travelStyle: string;
  weatherSummary?: string;
}): Promise<{ title: string; summary: string; stops: Omit<ItineraryStop, 'id'>[] }> {
  const res = await fetch('/api/ai/itinerary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJson<{ title: string; summary: string; stops: Omit<ItineraryStop, 'id'>[] }>(res);
}

export async function askTravelAssistant(params: {
  message: string;
  language: 'auto' | SupportedLang;
  destinationName?: string;
  userLocation?: { lat: number; lng: number; label?: string };
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<{
  text: string;
  detectedLanguage: SupportedLang;
  sources: Array<{ title?: string; url: string }>;
}> {
  const res = await fetch('/api/ai/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJson<{
    text: string;
    detectedLanguage: SupportedLang;
    sources: Array<{ title?: string; url: string }>;
  }>(res);
}
