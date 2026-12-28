import { useEffect, useState, useMemo } from 'react';
import { BedDouble, ExternalLink, Loader2, MapPin } from 'lucide-react';
import { fetchNearbyPOIs } from '../services/api.ts';
import { SearchBox } from '../components/SearchBox.tsx';
import { IndiaMap, type MapMarkerItem } from '../components/IndiaMap.tsx';
import type { GeoPlace, NearbyPOI, SupportedLang } from '../types.ts';

interface HotelsPageProps {
  destination: GeoPlace | null;
  onSelectDestination: (place: GeoPlace) => void;
  language: SupportedLang;
  onUseCurrentLocation: () => void;
  locatingGps: boolean;
}

const STAY_TYPES = ['All', 'hotel', 'guest house', 'homestay', 'hostel', 'resort'] as const;

export function HotelsPage({
  destination,
  onSelectDestination,
  language,
  onUseCurrentLocation,
  locatingGps,
}: HotelsPageProps) {
  const [stays, setStays] = useState<NearbyPOI[]>([]);
  const [stayType, setStayType] = useState<string>('All');
  const [maxDistanceKm, setMaxDistanceKm] = useState(8);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!destination) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchNearbyPOIs({
      lat: destination.lat,
      lng: destination.lng,
      category: 'accommodation',
      radius: maxDistanceKm * 1000,
    })
      .then((res) => {
        if (!cancelled) setStays(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load nearby accommodation.');
          setStays([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [destination?.lat, destination?.lng, maxDistanceKm]);

  const filtered = useMemo(() => {
    return stays.filter((s) => {
      if (s.distanceKm > maxDistanceKm) return false;
      if (stayType === 'All') return true;
      return s.subCategory.toLowerCase().includes(stayType);
    });
  }, [stays, stayType, maxDistanceKm]);

  const markers: MapMarkerItem[] = useMemo(() => {
    if (!destination) return [];
    return [
      {
        id: 'dest',
        lat: destination.lat,
        lng: destination.lng,
        title: destination.name,
        badgeText: 'D',
        tone: 'destination',
      },
      ...filtered.slice(0, 20).map((item, idx) => ({
        id: item.id,
        lat: item.lat,
        lng: item.lng,
        title: item.name,
        subtitle: `${item.subCategory} · ${item.distanceKm} km`,
        badgeText: `${idx + 1}`,
        tone: 'hotel' as const,
        mapsUrl: item.mapsUrl,
      })),
    ];
  }, [destination, filtered]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-medium text-[#144C3B] mb-2">Stays Across India</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight mb-2">
          Hotels, homestays, hostels &amp; resorts
        </h1>
        <p className="text-[#525B55] text-sm sm:text-base mb-6">
          Browse real mapped accommodation near any Indian destination with distance filtering and direct directions. Check current room pricing directly with each property.
        </p>
        <SearchBox
          compact
          language={language}
          initialValue={destination?.name || ''}
          placeholder="Search any city or tourist spot for nearby stays..."
          onSelect={onSelectDestination}
          onUseCurrentLocation={onUseCurrentLocation}
          locatingGps={locatingGps}
        />
      </div>

      {!destination ? (
        <div className="bg-white border border-[#E2E6E1] rounded-2xl p-12 text-center text-sm text-[#525B55]">
          Choose a destination above to find nearby hotels, homestays, and guest houses.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-5 border-b border-[#E2E6E1]">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECE8] rounded-xl">
              {STAY_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setStayType(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer transition-colors ${
                    stayType === t
                      ? 'bg-white text-[#141916] shadow-xs'
                      : 'text-[#525B55] hover:text-[#141916]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#525B55] tabular-nums">
              Max distance: {maxDistanceKm} km
              <input
                type="range"
                min={2}
                max={15}
                step={1}
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                className="accent-[#144C3B] w-28"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7">
              {loading ? (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl p-10 text-center">
                  <Loader2 className="w-5 h-5 animate-spin text-[#144C3B] mx-auto mb-2" />
                  <p className="text-sm text-[#525B55]">Finding accommodation near {destination.name}...</p>
                </div>
              ) : error ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                  {error}
                </div>
              ) : filtered.length === 0 ? (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl p-10 text-center text-sm text-[#525B55]">
                  No mapped properties found for this filter. Try selecting “All” or increasing the distance radius.
                </div>
              ) : (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl divide-y divide-[#E2E6E1] px-6">
                  {filtered.map((item) => (
                    <div key={item.id} className="py-4 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs text-[#525B55] tabular-nums flex items-center gap-1.5">
                          <BedDouble className="w-3.5 h-3.5 text-[#144C3B]" />
                          <span className="capitalize">{item.subCategory}</span>
                          <span>·</span>
                          <span>{item.distanceKm} km away</span>
                        </div>
                        <div className="font-medium text-[#141916] mt-0.5">{item.name}</div>
                        {item.address && (
                          <div className="text-xs text-[#525B55] mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {item.address}
                          </div>
                        )}
                        {(item.phone || item.website) && (
                          <div className="text-xs text-[#525B55] mt-1">
                            {item.phone ? `Phone: ${item.phone}` : ''}
                            {item.phone && item.website ? ' · ' : ''}
                            {item.website && /^https?:\/\//i.test(item.website) ? (
                              <a
                                href={item.website}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#144C3B] underline"
                              >
                                Website
                              </a>
                            ) : null}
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
                  zoom={12}
                  markers={markers}
                  className="h-[460px] w-full"
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
