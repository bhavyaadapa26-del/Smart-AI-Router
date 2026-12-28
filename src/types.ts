export type AppPage =
  | 'home'
  | 'explore'
  | 'destination'
  | 'nearby'
  | 'route'
  | 'must-visit'
  | 'food-markets'
  | 'hotels'
  | 'assistant'
  | 'trips'
  | 'saved'
  | 'profile'
  | 'auth';

export type SupportedLang = 'en' | 'hi' | 'te';

export interface GeoPlace {
  name: string;
  displayName: string;
  city: string;
  state: string;
  country?: string;
  category?: string;
  lat: number;
  lng: number;
  imageUrl?: string;
}

export interface WeatherInfo {
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  condition: string;
  weatherCode: number;
  sunrise: string;
  sunset: string;
  daily: Array<{
    date: string;
    maxC: number;
    minC: number;
    precipProb: number;
    condition: string;
  }>;
}

export interface RouteAlternative {
  id: string;
  label: string;
  distanceKm: number;
  durationMin: number;
  coords: [number, number][]; // [lat, lng]
  stepsCount: number;
  trafficNote: string;
  isEstimated: boolean;
}

export interface RouteResult {
  mode: 'driving' | 'walking' | 'cycling';
  routes: RouteAlternative[];
  googleMapsUrl: string;
  origin: { lat: number; lng: number; name?: string };
  destination: { lat: number; lng: number; name?: string };
}

export interface NearbyPOI {
  id: string;
  name: string;
  category: string;
  subCategory: string;
  address: string;
  distanceKm: number;
  lat: number;
  lng: number;
  openingHours?: string;
  phone?: string;
  website?: string;
  cuisine?: string;
  priceTier?: string;
  isLocalBusiness: boolean;
  mapsUrl: string;
}

export interface AttractionItem {
  name: string;
  category:
    | 'Famous'
    | 'Hidden Gem'
    | 'Historical'
    | 'Natural'
    | 'Cultural'
    | 'Religious'
    | 'Photography'
    | 'Family'
    | 'Adventure'
    | 'Local Experience';
  description: string;
  bestTime: string;
  bestTimeReason: string;
  recommendedDuration: string;
  openingHours: string;
  entryFee: string;
  distanceFromCenterKm: number;
  lat: number;
  lng: number;
  mapsUrl: string;
}

export interface RouteStopSuggestion {
  name: string;
  category: string;
  shortDescription: string;
  distanceFromMainRouteKm: number;
  detourMinutes: number;
  recommendedDuration: string;
  openingHours: string;
  entryFee: string;
  bestTime: string;
  lat: number;
  lng: number;
  mapsUrl: string;
}

export interface DishItem {
  name: string;
  type: 'Main Dish' | 'Street Food' | 'Beverage' | 'Sweet' | 'Breakfast' | 'Snack';
  vegStatus: 'Veg' | 'Non-Veg' | 'Both Available';
  description: string;
  bestTimeToEat: string;
  whereToLook: string;
  priceNote: string;
}

export interface DestinationBriefing {
  name: string;
  state: string;
  tagline: string;
  overview: string;
  bestSeason: string;
  idealTimeOfDay: string;
  bestTimeSummary: string;
  bestTimeReasons: string[];
  crowdAndClosureNotes: string;
  safetyAndWeatherNote: string;
  attractions: AttractionItem[];
  signatureDishes: DishItem[];
  localCraftHighlights: Array<{
    name: string;
    description: string;
    marketHint: string;
  }>;
  sources: Array<{ title?: string; url: string }>;
}

export interface ItineraryStop {
  id: string;
  dayNumber: number;
  orderIndex: number;
  name: string;
  category: string;
  description: string;
  bestTime: string;
  duration: string;
  lat: number;
  lng: number;
  detourInfo: string;
}

export interface TripRecord {
  id: string;
  ownerId: string;
  title: string;
  originName: string;
  destinationName: string;
  state: string;
  durationDays: number;
  budgetTier: 'Budget' | 'Moderate' | 'Luxury';
  startDate: string;
  notes: string;
  stopsCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedPlaceRecord {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  city: string;
  state: string;
  description: string;
  bestTime: string;
  address: string;
  lat: number;
  lng: number;
  mapsUrl: string;
  createdAt?: unknown;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: SupportedLang;
  homeCity: string;
  travelStyle: 'Heritage' | 'Nature' | 'Food & Culture' | 'Spiritual' | 'Adventure' | 'Balanced';
  budgetTier: 'Budget' | 'Moderate' | 'Luxury';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: SupportedLang;
  sources?: Array<{ title?: string; url: string }>;
  suggestedPlaces?: Array<{ name: string; query: string }>;
  timestamp: string;
}
