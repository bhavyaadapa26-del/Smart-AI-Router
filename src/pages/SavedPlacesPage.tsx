import { ExternalLink, MapPin, Navigation, Trash2 } from 'lucide-react';
import { IndiaMap } from '../components/IndiaMap.tsx';
import type { User } from 'firebase/auth';
import type { AppPage, GeoPlace, SavedPlaceRecord } from '../types.ts';

interface SavedPlacesPageProps {
  user: User | null;
  savedPlaces: SavedPlaceRecord[];
  onRemovePlace: (placeId: string) => Promise<void>;
  onSelectDestination: (place: GeoPlace) => void;
  onPlanRoute: (dest: GeoPlace) => void;
  onNavigate: (page: AppPage) => void;
}

export function SavedPlacesPage({
  user,
  savedPlaces,
  onRemovePlace,
  onSelectDestination,
  onPlanRoute,
  onNavigate,
}: SavedPlacesPageProps) {
  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#141916] mb-3">
          Saved Places
        </h1>
        <p className="text-sm text-[#525B55] mb-6">
          Sign in to bookmark monuments, hidden gems, local dishes, and stays across India and keep them synced across devices.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="px-5 py-2.5 rounded-lg bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] cursor-pointer"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const markers = savedPlaces.map((p, idx) => ({
    id: p.id,
    lat: p.lat,
    lng: p.lng,
    title: p.name,
    subtitle: `${p.city || p.state} · ${p.category}`,
    badgeText: `${idx + 1}`,
    tone: 'destination' as const,
    mapsUrl: p.mapsUrl,
  }));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <p className="text-xs font-medium text-[#144C3B] mb-2">Your Personal Atlas</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight">
          Saved Places ({savedPlaces.length})
        </h1>
      </div>

      {savedPlaces.length === 0 ? (
        <div className="bg-white border border-[#E2E6E1] rounded-2xl p-12 text-center text-sm text-[#525B55]">
          You haven’t saved any destinations yet. Open any place across India and click <strong>Save Place</strong>.
          <div className="mt-5">
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="px-4 py-2 rounded-lg bg-[#144C3B] text-white text-xs font-medium cursor-pointer"
            >
              Explore India
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 divide-y divide-[#E2E6E1] bg-white border border-[#E2E6E1] rounded-2xl px-6">
            {savedPlaces.map((p) => (
              <div key={p.id} className="py-5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-[#525B55]">
                    {p.category} · {[p.city, p.state].filter(Boolean).join(', ') || 'India'}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectDestination({
                        name: p.name,
                        displayName: p.address || `${p.name}, ${p.state}`,
                        city: p.city,
                        state: p.state,
                        lat: p.lat,
                        lng: p.lng,
                      })
                    }
                    className="font-display text-xl font-semibold text-[#141916] hover:text-[#144C3B] transition-colors mt-0.5 text-left cursor-pointer"
                  >
                    {p.name}
                  </button>
                  {p.description && (
                    <p className="text-sm text-[#525B55] mt-1 line-clamp-2">{p.description}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium">
                    <span className="text-[#C47D1E]">Best time: {p.bestTime}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onPlanRoute({
                          name: p.name,
                          displayName: p.address || p.name,
                          city: p.city,
                          state: p.state,
                          lat: p.lat,
                          lng: p.lng,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[#141916] hover:text-[#144C3B] cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" /> Route
                    </button>
                    {p.mapsUrl && (
                      <a
                        href={p.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#144C3B] hover:underline"
                      >
                        <MapPin className="w-3.5 h-3.5" /> Maps
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onRemovePlace(p.id)}
                  aria-label={`Remove ${p.name}`}
                  className="p-2 text-[#525B55] hover:text-red-700 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-24">
              <IndiaMap markers={markers} className="h-[460px] w-full" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
