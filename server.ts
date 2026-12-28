import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

const geminiApiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey: geminiApiKey,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const USER_AGENT = 'SmartAIRouterIndiaTravel/1.0 (https://smart-ai-router.app)';

function assertGeminiKey(res: Response): boolean {
  if (!geminiApiKey) {
    res.status(503).json({
      error: 'AI service key is not configured. Please check Settings > Secrets.',
    });
    return false;
  }
  return true;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function wmoCondition(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Misty / Fog';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code >= 66 && code <= 67) return 'Cold rain';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable conditions';
}

function buildGoogleMapsDirUrl(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  mode: string
): string {
  const travelmode = mode === 'walking' ? 'walking' : mode === 'cycling' ? 'bicycling' : 'driving';
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}&destination=${dest.lat.toFixed(5)},${dest.lng.toFixed(5)}&travelmode=${travelmode}`;
}

function buildGoogleMapsSearchUrl(name: string, lat?: number, lng?: number): string {
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=&center=${lat.toFixed(5)},${lng.toFixed(5)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + ', India')}`;
}

function extractUrlCitations(steps: unknown): Array<{ title?: string; url: string }> {
  const seen = new Set<string>();
  const out: Array<{ title?: string; url: string }> = [];
  if (!Array.isArray(steps)) return out;
  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = (step as { content?: unknown }).content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
            const anns = (block as { annotations?: unknown }).annotations;
            if (Array.isArray(anns)) {
              for (const ann of anns) {
                if (
                  ann &&
                  typeof ann === 'object' &&
                  (ann as { type?: string }).type === 'url_citation' &&
                  typeof (ann as { url?: unknown }).url === 'string'
                ) {
                  const url = (ann as { url: string }).url;
                  if (!seen.has(url) && /^https?:\/\//i.test(url)) {
                    seen.add(url);
                    out.push({
                      url,
                      title: typeof (ann as { title?: unknown }).title === 'string' ? (ann as { title: string }).title : undefined,
                    });
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  return out.slice(0, 6);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// 1. Live India-wide place search via OpenStreetMap Nominatim
app.get('/api/places/search', async (req: Request, res: Response) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (rawQuery.length < 2 || rawQuery.length > 160) {
    res.json({ results: [] });
    return;
  }
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&addressdetails=1&limit=8&q=${encodeURIComponent(rawQuery)}`;
    const upstream = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Place search service temporarily unavailable.', results: [] });
      return;
    }
    const items = (await upstream.json()) as Array<{
      display_name: string;
      name?: string;
      type?: string;
      category?: string;
      lat: string;
      lon: string;
      address?: {
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state_district?: string;
        state?: string;
        country?: string;
      };
    }>;

    const results = items.map((item) => {
      const addr = item.address || {};
      const city = addr.city || addr.town || addr.village || addr.state_district || addr.county || '';
      const state = addr.state || '';
      const shortName = item.name || item.display_name.split(',')[0].trim();
      return {
        name: shortName,
        displayName: item.display_name,
        city,
        state,
        country: addr.country || 'India',
        category: item.type || item.category || 'destination',
        lat: Number(item.lat),
        lng: Number(item.lon),
      };
    });

    res.json({ results });
  } catch (err) {
    console.error('Nominatim search error:', err);
    res.status(502).json({ error: 'Unable to reach destination search service.', results: [] });
  }
});

// 2. Reverse geocode current GPS location
app.get('/api/places/reverse', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`;
    const upstream = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Reverse geocoding unavailable.' });
      return;
    }
    const data = (await upstream.json()) as {
      display_name?: string;
      name?: string;
      address?: {
        suburb?: string;
        neighbourhood?: string;
        city?: string;
        town?: string;
        village?: string;
        state_district?: string;
        state?: string;
        country?: string;
      };
    };
    const addr = data.address || {};
    const city = addr.city || addr.town || addr.village || addr.state_district || '';
    const area = addr.neighbourhood || addr.suburb || '';
    const state = addr.state || '';
    const label = [area, city, state].filter(Boolean).join(', ') || data.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    res.json({
      name: data.name || area || city || 'Current Location',
      displayName: label,
      city,
      state,
      country: addr.country || '',
      lat,
      lng,
    });
  } catch (err) {
    console.error('Reverse geocode error:', err);
    res.status(502).json({ error: 'Could not identify address for this location.' });
  }
});

// 3. Real live weather & sunrise/sunset via Open-Meteo
app.get('/api/weather', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max&timezone=Asia%2FKolkata&forecast_days=4`;
    const upstream = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Weather service unavailable.' });
      return;
    }
    const data = (await upstream.json()) as {
      current: {
        temperature_2m: number;
        apparent_temperature: number;
        relative_humidity_2m: number;
        wind_speed_10m: number;
        weather_code: number;
      };
      daily: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        sunrise: string[];
        sunset: string[];
        precipitation_probability_max: number[];
      };
    };

    const formatClock = (iso?: string) => {
      if (!iso || !iso.includes('T')) return 'N/A';
      return iso.split('T')[1].slice(0, 5);
    };

    res.json({
      temperatureC: Math.round(data.current.temperature_2m),
      feelsLikeC: Math.round(data.current.apparent_temperature),
      humidity: Math.round(data.current.relative_humidity_2m),
      windKmh: Math.round(data.current.wind_speed_10m),
      weatherCode: data.current.weather_code,
      condition: wmoCondition(data.current.weather_code),
      sunrise: formatClock(data.daily.sunrise?.[0]),
      sunset: formatClock(data.daily.sunset?.[0]),
      daily: (data.daily.time || []).map((date, idx) => ({
        date,
        maxC: Math.round(data.daily.temperature_2m_max[idx] ?? 0),
        minC: Math.round(data.daily.temperature_2m_min[idx] ?? 0),
        precipProb: Math.round(data.daily.precipitation_probability_max[idx] ?? 0),
        condition: wmoCondition(data.daily.weather_code[idx] ?? 0),
      })),
    });
  } catch (err) {
    console.error('Weather error:', err);
    res.status(502).json({ error: 'Unable to load weather forecast.' });
  }
});

// 4. Real route calculation via OSRM with alternatives + Google Maps handoff
const routeSchema = z.object({
  origin: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), name: z.string().max(180).optional() }),
  destination: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), name: z.string().max(180).optional() }),
  waypoints: z.array(z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), name: z.string().max(120).optional() })).max(8).optional(),
  mode: z.enum(['driving', 'walking', 'cycling']).default('driving'),
});

app.post('/api/route', async (req: Request, res: Response) => {
  const parsed = routeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid route request parameters.' });
    return;
  }
  const { origin, destination, waypoints = [], mode } = parsed.data;
  const profile = mode === 'walking' ? 'foot' : mode === 'cycling' ? 'bike' : 'driving';
  const points = [origin, ...waypoints, destination];
  const coordStr = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');

  try {
    const url = `https://router.project-osrm.org/route/v1/${profile}/${coordStr}?alternatives=true&overview=full&geometries=geojson&steps=true`;
    const upstream = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10000),
    });

    if (upstream.ok) {
      const data = (await upstream.json()) as {
        code: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry: { coordinates: [number, number][] };
          legs?: Array<{ steps?: unknown[] }>;
        }>;
      };

      if (data.code === 'Ok' && Array.isArray(data.routes) && data.routes.length > 0) {
        const routes = data.routes.slice(0, 3).map((r, idx) => {
          const distanceKm = Math.round((r.distance / 1000) * 10) / 10;
          // OSRM foot/bike public server often returns driving speeds; normalize walking/cycling realistically
          let durationMin = Math.round(r.duration / 60);
          if (mode === 'walking' && distanceKm > 0 && durationMin < distanceKm * 10) {
            durationMin = Math.round(distanceKm * 13);
          } else if (mode === 'cycling' && distanceKm > 0 && durationMin < distanceKm * 3) {
            durationMin = Math.round(distanceKm * 4.5);
          }
          const coords: [number, number][] = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          const stepsCount = (r.legs || []).reduce((sum, leg) => sum + (leg.steps?.length || 0), 0);
          return {
            id: `route-${idx + 1}`,
            label: idx === 0 ? 'Recommended Route' : `Alternative Route ${idx}`,
            distanceKm,
            durationMin,
            coords,
            stepsCount,
            trafficNote: 'Live traffic overlay available in Google Maps navigation handoff.',
            isEstimated: false,
          };
        });

        res.json({
          mode,
          routes,
          googleMapsUrl: buildGoogleMapsDirUrl(origin, destination, mode),
          origin,
          destination,
        });
        return;
      }
    }
  } catch (err) {
    console.warn('OSRM routing fallback:', err);
  }

  // Transparent straight-line distance fallback when OSRM is temporarily unreachable
  const straightKm = haversineKm(origin.lat, origin.lng, destination.lat, destination.lng);
  const roadFactor = 1.28;
  const estKm = Math.round(straightKm * roadFactor * 10) / 10;
  const speedKmh = mode === 'walking' ? 4.5 : mode === 'cycling' ? 14 : 46;
  const estMin = Math.max(5, Math.round((estKm / speedKmh) * 60));

  res.json({
    mode,
    routes: [
      {
        id: 'route-est',
        label: 'Estimated Corridor',
        distanceKm: estKm,
        durationMin: estMin,
        coords: points.map((p) => [p.lat, p.lng] as [number, number]),
        stepsCount: points.length - 1,
        trafficNote: 'Routing server unavailable; distance is an approximate corridor estimate. Open Google Maps for live turn-by-turn traffic.',
        isEstimated: true,
      },
    ],
    googleMapsUrl: buildGoogleMapsDirUrl(origin, destination, mode),
    origin,
    destination,
  });
});

// 5. Real nearby POIs via OpenStreetMap Overpass API
const OVERPASS_CATEGORY_FILTERS: Record<string, string> = {
  food: `nwr["amenity"~"restaurant|cafe|fast_food|bakery|ice_cream|street_vendor|food_court"]`,
  markets: `nwr["shop"~"craft|gift|clothes|saree|textiles|souvenir|spices|antiques|bakery|confectionery"];nwr["amenity"="marketplace"]`,
  accommodation: `nwr["tourism"~"hotel|guest_house|hostel|resort|motel|homestay"]`,
  services: `nwr["amenity"~"parking|hospital|clinic|pharmacy|bus_station|taxi|toilets"];nwr["tourism"="information"]`,
  attractions: `nwr["tourism"~"attraction|museum|viewpoint|monument|gallery|zoo|theme_park"];nwr["historic"~"monument|memorial|fort|palace|ruins|temple|castle"]`,
};

app.get('/api/places/nearby', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const category = typeof req.query.category === 'string' && OVERPASS_CATEGORY_FILTERS[req.query.category]
    ? req.query.category
    : 'food';
  const radiusRaw = Number(req.query.radius) || 3500;
  const radius = Math.min(Math.max(radiusRaw, 500), 15000);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    res.status(400).json({ error: 'Invalid coordinates.' });
    return;
  }

  const filterExpr = OVERPASS_CATEGORY_FILTERS[category]
    .split(';')
    .map((part) => `${part}(around:${radius},${lat.toFixed(5)},${lng.toFixed(5)});`)
    .join('\n');

  const query = `[out:json][timeout:12];(\n${filterExpr}\n);out center 40;`;

  try {
    const upstream = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(12000),
    });

    if (!upstream.ok) {
      res.status(502).json({ error: 'Local directory service temporarily busy. Please retry.', items: [] });
      return;
    }

    const data = (await upstream.json()) as {
      elements?: Array<{
        id: number;
        type: string;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };

    const bigChains = ['mcdonald', 'kfc', 'domino', 'starbucks', 'subway', 'pizza hut', 'burger king', 'ccd', 'cafe coffee day'];
    const seen = new Set<string>();
    const items = (data.elements || [])
      .filter((el) => el.tags && el.tags.name && el.tags.name.trim().length > 1)
      .map((el) => {
        const tags = el.tags!;
        const pLat = el.lat ?? el.center?.lat ?? lat;
        const pLng = el.lon ?? el.center?.lon ?? lng;
        const name = tags.name.trim();
        const lower = name.toLowerCase();
        const isLocal = !bigChains.some((c) => lower.includes(c));
        const subCategory = tags.amenity || tags.tourism || tags.shop || tags.historic || category;
        const address = [
          tags['addr:housenumber'],
          tags['addr:street'],
          tags['addr:suburb'] || tags['addr:neighbourhood'],
          tags['addr:city'],
        ]
          .filter(Boolean)
          .join(', ') || tags['addr:full'] || '';
        const dist = haversineKm(lat, lng, pLat, pLng);

        return {
          id: `${el.type}-${el.id}`,
          name,
          category,
          subCategory: subCategory.replace(/_/g, ' '),
          address,
          distanceKm: dist,
          lat: pLat,
          lng: pLng,
          openingHours: tags.opening_hours,
          phone: tags.phone || tags['contact:phone'],
          website: tags.website || tags['contact:website'],
          cuisine: tags.cuisine ? tags.cuisine.replace(/;/g, ', ').replace(/_/g, ' ') : undefined,
          priceTier: tags.price_range || undefined,
          isLocalBusiness: isLocal,
          mapsUrl: buildGoogleMapsSearchUrl(name, pLat, pLng),
        };
      })
      .filter((item) => {
        const key = item.name.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => {
        if (a.isLocalBusiness !== b.isLocalBusiness) return a.isLocalBusiness ? -1 : 1;
        return a.distanceKm - b.distanceKm;
      })
      .slice(0, 32);

    res.json({ items });
  } catch (err) {
    console.error('Overpass error:', err);
    res.status(502).json({ error: 'Could not reach nearby local listings right now.', items: [] });
  }
});

// 6. Gemini AI Destination Discovery & Best Time Intelligence
const destinationAiSchema = z.object({
  name: z.string().min(2).max(160),
  state: z.string().max(100).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  weatherSummary: z.string().max(300).optional(),
  sunrise: z.string().max(20).optional(),
  sunset: z.string().max(20).optional(),
  travelPreference: z.string().max(80).optional(),
});

app.post('/api/ai/destination', async (req: Request, res: Response) => {
  if (!assertGeminiKey(res)) return;
  const parsed = destinationAiSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid destination details.' });
    return;
  }
  const { name, state, lat, lng, weatherSummary, sunrise, sunset, travelPreference } = parsed.data;

  try {
    const prompt = `Create a deeply helpful, culturally accurate All-India travel discovery briefing for: "${name}"${state ? ` in ${state}, India` : ', India'} (coordinates: ${lat.toFixed(4)}, ${lng.toFixed(4)}).
Current weather context: ${weatherSummary || 'not provided'}. Sunrise: ${sunrise || 'check locally'}, Sunset: ${sunset || 'check locally'}.
Traveler preference: ${travelPreference || 'balanced exploration'}.

STRICT ACCURACY RULES:
- Work accurately for ANY Indian state or union territory.
- Tailor "idealTimeOfDay", "bestTimeSummary", and "bestTimeReasons" specifically to THIS exact place (its heat, light, crowd, closure days like Taj Mahal on Fridays, temple timings, beach sunset, mountain mist, bazaar evenings, etc.).
- DO NOT invent fake user ratings, review counts, fake phone numbers, or fabricated restaurant names.
- For "openingHours" and "entryFee", provide generally well-known guidance if standard (e.g., "Typically closed Fridays; verify current ASI schedule"), otherwise write "Verify locally before visiting".
- Provide 8–10 real must-visit attractions covering diverse categories: Famous, Hidden Gem, Historical, Natural, Cultural, Religious, Photography, Family, Adventure, Local Experience. Give approximate real latitudes/longitudes near (${lat.toFixed(4)}, ${lng.toFixed(4)}).
- Provide 4–5 authentic signature regional dishes unique to this city/state (never invent fake restaurant names; describe what to look for in "whereToLook").
- Provide 3 authentic local handicraft/market highlights.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'You are a knowledgeable Indian travel expert and regional geographer. Always respond with valid JSON matching the requested schema. Never fabricate ratings, reviews, phone numbers, or unverifiable ticket prices.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            state: { type: 'string' },
            tagline: { type: 'string' },
            overview: { type: 'string' },
            bestSeason: { type: 'string' },
            idealTimeOfDay: { type: 'string' },
            bestTimeSummary: { type: 'string' },
            bestTimeReasons: { type: 'array', items: { type: 'string' } },
            crowdAndClosureNotes: { type: 'string' },
            safetyAndWeatherNote: { type: 'string' },
            attractions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  category: {
                    type: 'string',
                    enum: ['Famous', 'Hidden Gem', 'Historical', 'Natural', 'Cultural', 'Religious', 'Photography', 'Family', 'Adventure', 'Local Experience'],
                  },
                  description: { type: 'string' },
                  bestTime: { type: 'string' },
                  bestTimeReason: { type: 'string' },
                  recommendedDuration: { type: 'string' },
                  openingHours: { type: 'string' },
                  entryFee: { type: 'string' },
                  distanceFromCenterKm: { type: 'number' },
                  lat: { type: 'number' },
                  lng: { type: 'number' },
                },
                required: ['name', 'category', 'description', 'bestTime', 'bestTimeReason', 'recommendedDuration', 'openingHours', 'entryFee', 'distanceFromCenterKm', 'lat', 'lng'],
              },
            },
            signatureDishes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  type: { type: 'string', enum: ['Main Dish', 'Street Food', 'Beverage', 'Sweet', 'Breakfast', 'Snack'] },
                  vegStatus: { type: 'string', enum: ['Veg', 'Non-Veg', 'Both Available'] },
                  description: { type: 'string' },
                  bestTimeToEat: { type: 'string' },
                  whereToLook: { type: 'string' },
                  priceNote: { type: 'string' },
                },
                required: ['name', 'type', 'vegStatus', 'description', 'bestTimeToEat', 'whereToLook', 'priceNote'],
              },
            },
            localCraftHighlights: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  description: { type: 'string' },
                  marketHint: { type: 'string' },
                },
                required: ['name', 'description', 'marketHint'],
              },
            },
          },
          required: [
            'name', 'state', 'tagline', 'overview', 'bestSeason', 'idealTimeOfDay',
            'bestTimeSummary', 'bestTimeReasons', 'crowdAndClosureNotes', 'safetyAndWeatherNote',
            'attractions', 'signatureDishes', 'localCraftHighlights',
          ],
        },
      },
      generation_config: { thinking_level: 'low' },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'AI did not return a destination guide.' });
      return;
    }

    const data = JSON.parse(jsonText);
    data.attractions = (data.attractions || []).map((a: { name: string; lat?: number; lng?: number }) => ({
      ...a,
      mapsUrl: buildGoogleMapsSearchUrl(`${a.name} ${name}`, a.lat, a.lng),
    }));
    data.sources = [];

    res.json(data);
  } catch (err) {
    console.error('AI destination error:', err);
    res.status(502).json({ error: 'Unable to generate destination intelligence right now. Please try again.' });
  }
});

// 7. Must-Visit Places Along the Journey
const routeStopsSchema = z.object({
  originName: z.string().min(2).max(160),
  destinationName: z.string().min(2).max(160),
  origin: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  destination: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  distanceKm: z.number().min(0).max(5000),
});

app.post('/api/ai/route-stops', async (req: Request, res: Response) => {
  if (!assertGeminiKey(res)) return;
  const parsed = routeStopsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid route stops request.' });
    return;
  }
  const { originName, destinationName, origin, destination, distanceKm } = parsed.data;

  try {
    const prompt = `A traveler in India is traveling from "${originName}" (${origin.lat.toFixed(4)}, ${origin.lng.toFixed(4)}) to "${destinationName}" (${destination.lat.toFixed(4)}, ${destination.lng.toFixed(4)}), total distance ~${distanceKm} km.
Suggest 5 to 6 genuinely interesting, real tourist stops ALONG or reasonably NEAR the route corridor between these two places (historical sites, viewpoints, famous temples, heritage towns, nature spots, or iconic local tea/food stops).
Do NOT force an itinerary; these are optional stops the traveler can add.
If it is a short city trip (< 30 km), pick real landmarks along the city corridor.
If it is an interstate highway journey, pick real highway-corridor attractions between the origin and destination.
Never fabricate ratings or exact unverifiable ticket prices — write "Verify locally" if unsure.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You are an Indian road-trip geography expert. Respond strictly in JSON matching the schema.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            stops: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  category: { type: 'string' },
                  shortDescription: { type: 'string' },
                  distanceFromMainRouteKm: { type: 'number' },
                  detourMinutes: { type: 'number' },
                  recommendedDuration: { type: 'string' },
                  openingHours: { type: 'string' },
                  entryFee: { type: 'string' },
                  bestTime: { type: 'string' },
                  lat: { type: 'number' },
                  lng: { type: 'number' },
                },
                required: [
                  'name', 'category', 'shortDescription', 'distanceFromMainRouteKm',
                  'detourMinutes', 'recommendedDuration', 'openingHours', 'entryFee',
                  'bestTime', 'lat', 'lng',
                ],
              },
            },
          },
          required: ['stops'],
        },
      },
      generation_config: { thinking_level: 'low' },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'No route stops returned.' });
      return;
    }
    const parsedOut = JSON.parse(jsonText) as { stops: Array<{ name: string; lat: number; lng: number }> };
    const stops = (parsedOut.stops || []).map((s) => ({
      ...s,
      mapsUrl: buildGoogleMapsSearchUrl(s.name, s.lat, s.lng),
    }));
    res.json({ stops });
  } catch (err) {
    console.error('AI route stops error:', err);
    res.status(502).json({ error: 'Could not discover journey stops right now.' });
  }
});

// 8. Flexible Itinerary Builder
const itinerarySchema = z.object({
  originName: z.string().max(160).optional(),
  destinationName: z.string().min(2).max(160),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  durationDays: z.number().int().min(1).max(14),
  budgetTier: z.enum(['Budget', 'Moderate', 'Luxury']),
  travelStyle: z.string().max(80),
  weatherSummary: z.string().max(260).optional(),
});

app.post('/api/ai/itinerary', async (req: Request, res: Response) => {
  if (!assertGeminiKey(res)) return;
  const parsed = itinerarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid itinerary request.' });
    return;
  }
  const { originName, destinationName, lat, lng, durationDays, budgetTier, travelStyle, weatherSummary } = parsed.data;

  try {
    const prompt = `Create a flexible, realistic ${durationDays}-day itinerary for "${destinationName}" in India (coords ${lat.toFixed(4)}, ${lng.toFixed(4)})${originName ? ` starting from "${originName}"` : ''}.
Budget tier: ${budgetTier}. Travel style: ${travelStyle}. Current weather: ${weatherSummary || 'check seasonal forecast'}.
Keep pacing comfortable (3 to 4 meaningful stops per day, clustered geographically to minimize backtracking, matching sunrise/evening light and standard opening hours).
Return flat list of stops with dayNumber (1..${durationDays}) and orderIndex (0, 1, 2...).`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You are an experienced Indian trip planner. Respond in valid JSON only. Never invent fake ratings or phone numbers.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            summary: { type: 'string' },
            stops: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  dayNumber: { type: 'number' },
                  orderIndex: { type: 'number' },
                  name: { type: 'string' },
                  category: { type: 'string' },
                  description: { type: 'string' },
                  bestTime: { type: 'string' },
                  duration: { type: 'string' },
                  lat: { type: 'number' },
                  lng: { type: 'number' },
                  detourInfo: { type: 'string' },
                },
                required: ['dayNumber', 'orderIndex', 'name', 'category', 'description', 'bestTime', 'duration', 'lat', 'lng', 'detourInfo'],
              },
            },
          },
          required: ['title', 'summary', 'stops'],
        },
      },
      generation_config: { thinking_level: 'low' },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: 'Itinerary could not be generated.' });
      return;
    }
    const out = JSON.parse(jsonText);
    res.json(out);
  } catch (err) {
    console.error('AI itinerary error:', err);
    res.status(502).json({ error: 'Could not generate itinerary right now.' });
  }
});

// 9. Multilingual AI Travel Assistant (Telugu, Hindi, English) with Google Search Grounding
const assistantSchema = z.object({
  message: z.string().min(1).max(1200),
  language: z.enum(['auto', 'en', 'hi', 'te']).default('auto'),
  destinationName: z.string().max(160).optional(),
  userLocation: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      label: z.string().max(200).optional(),
    })
    .optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1200),
      })
    )
    .max(10)
    .optional(),
});

app.post('/api/ai/assistant', async (req: Request, res: Response) => {
  if (!assertGeminiKey(res)) return;
  const parsed = assistantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assistant message.' });
    return;
  }
  const { message, language, destinationName, userLocation, history = [] } = parsed.data;

  const langRule =
    language === 'te'
      ? 'Respond fluently in natural Telugu (తెలుగు).'
      : language === 'hi'
        ? 'Respond fluently in natural Hindi (हिन्दी).'
        : language === 'en'
          ? 'Respond clearly in natural English.'
          : 'Auto-detect the user language (Telugu, Hindi, or English) and respond in that EXACT same language.';

  const contextBlock = [
    destinationName ? `Selected Destination: ${destinationName}` : 'Selected Destination: none selected yet (all of India open)',
    userLocation
      ? `User GPS / Current Location: ${userLocation.label || `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`}`
      : 'User GPS: not shared yet',
  ].join('\n');

  const historyText = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Traveler' : 'Guide'}: ${h.text}`)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `${contextBlock}\n${historyText ? `\nRecent conversation:\n${historyText}\n` : ''}\nTraveler says: "${message}"`,
      system_instruction: `You are SMART AI ROUTER, a warm, knowledgeable local travel companion covering ALL 28 states and 8 union territories of India.
${langRule}
Rules:
- Ground your answer using live Google Search when helpful for timings, closures, seasons, or local dishes.
- Be practical, concise, and warm — like a knowledgeable local friend without sounding robotic.
- Mention ideal visiting times with clear reasons (light, heat, crowds, food, sunsets, closure days).
- Never fabricate ratings, review scores, phone numbers, or fake business names.
- Never force a rigid tour schedule; empower independent travelers.
- Format cleanly with short paragraphs or concise bullets.`,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const text = interaction.output_text?.trim() || 'I could not formulate a response. Please try asking again.';
    const sources = extractUrlCitations(interaction.steps);

    // Simple language detection for TTS voice selection on client
    let detectedLanguage: 'en' | 'hi' | 'te' = language === 'auto' ? 'en' : language;
    if (language === 'auto') {
      if (/[\u0C00-\u0C7F]/.test(text) || /[\u0C00-\u0C7F]/.test(message)) detectedLanguage = 'te';
      else if (/[\u0900-\u097F]/.test(text) || /[\u0900-\u097F]/.test(message)) detectedLanguage = 'hi';
    }

    res.json({
      text,
      detectedLanguage,
      sources,
    });
  } catch (err) {
    console.error('AI assistant error:', err);
    res.status(502).json({ error: 'The travel assistant is temporarily unavailable. Please try again.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SMART AI ROUTER server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
