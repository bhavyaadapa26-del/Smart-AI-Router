import { useEffect, useState, useMemo } from 'react';
import { ExternalLink, Loader2, MapPin, Search, Utensils, ShoppingBag, HeartPulse } from 'lucide-react';
import { fetchDestinationBriefing, fetchNearbyPOIs } from '../services/api.ts';
import { SearchBox } from '../components/SearchBox.tsx';
import { IndiaMap, type MapMarkerItem } from '../components/IndiaMap.tsx';
import type { DishItem, GeoPlace, NearbyPOI, SupportedLang } from '../types.ts';

interface FoodMarketsPageProps {
  destination: GeoPlace | null;
  onSelectDestination: (place: GeoPlace) => void;
  language: SupportedLang;
  onUseCurrentLocation: () => void;
  locatingGps: boolean;
}

export function FoodMarketsPage({
  destination,
  onSelectDestination,
  language,
  onUseCurrentLocation,
  locatingGps,
}: FoodMarketsPageProps) {
  const [category, setCategory] = useState<'food' | 'markets' | 'services'>('food');
  const [localOnly, setLocalOnly] = useState(true);
  const [maxDistanceKm, setMaxDistanceKm] = useState(5);
  const [filterText, setFilterText] = useState('');
  const [items, setItems] = useState<NearbyPOI[]>([]);
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingDishes, setLoadingDishes] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!destination) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchNearbyPOIs({
      lat: destination.lat,
      lng: destination.lng,
      category,
      radius: Math.max(maxDistanceKm * 1000, 2000),
    })
      .then((res) => {
        if (!cancelled) setItems(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to fetch nearby businesses.');
          setItems([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [destination?.lat, destination?.lng, category, maxDistanceKm]);

  useEffect(() => {
    if (!destination) return;
    let cancelled = false;
    setLoadingDishes(true);
    fetchDestinationBriefing({
      name: destination.name,
      state: destination.state,
      lat: destination.lat,
      lng: destination.lng,
    })
      .then((b) => {
        if (!cancelled) setDishes(b.signatureDishes || []);
      })
      .catch(() => {
        if (!cancelled) setDishes([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDishes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [destination?.name, destination?.lat, destination?.lng]);

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return items.filter((item) => {
      if (localOnly && !item.isLocalBusiness) return false;
      if (item.distanceKm > maxDistanceKm) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.subCategory.toLowerCase().includes(q) ||
        (item.cuisine || '').toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q)
      );
    });
  }, [items, localOnly, maxDistanceKm, filterText]);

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
      ...filteredItems.slice(0, 18).map((item, idx) => ({
        id: item.id,
        lat: item.lat,
        lng: item.lng,
        title: item.name,
        subtitle: `${item.subCategory} · ${item.distanceKm} km`,
        badgeText: `${idx + 1}`,
        tone: category === 'food' ? ('food' as const) : ('poi' as const),
        mapsUrl: item.mapsUrl,
      })),
    ];
  }, [destination, filteredItems, category]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-medium text-[#144C3B] mb-2">
          Regional Cuisine &amp; Neighborhood Economy
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight mb-2">
          Local food, small businesses, and markets
        </h1>
        <p className="text-[#525B55] text-sm sm:text-base mb-6">
          Discover authentic dishes unique to each Indian region and locate real nearby eateries, craft shops, bazaars, and traveler services—prioritizing independent local listings.
        </p>
        <SearchBox
          compact
          language={language}
          initialValue={destination?.name || ''}
          placeholder="Search any Indian city to explore local food & markets..."
          onSelect={onSelectDestination}
          onUseCurrentLocation={onUseCurrentLocation}
          locatingGps={locatingGps}
        />
      </div>

      {!destination ? (
        <div className="bg-white border border-[#E2E6E1] rounded-2xl p-12 text-center text-sm text-[#525B55]">
          Search or detect your current location above to explore regional dishes and real local shops.
        </div>
      ) : (
        <>
          {/* Regional Dishes Intelligence */}
          <section className="mb-12">
            <h2 className="font-display text-2xl font-semibold text-[#141916] mb-4">
              Signature dishes in {destination.name}
            </h2>
            {loadingDishes ? (
              <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6 flex items-center gap-2 text-sm text-[#525B55]">
                <Loader2 className="w-4 h-4 animate-spin text-[#144C3B]" />
                Curating regional culinary specialties...
              </div>
            ) : dishes.length === 0 ? (
              <p className="text-sm text-[#525B55]">
                Regional dish notes are temporarily unavailable. Browse live local eateries below.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {dishes.map((dish) => (
                  <div
                    key={dish.name}
                    className="bg-white border border-[#E2E6E1] rounded-2xl p-5"
                  >
                    <div className="text-xs text-[#525B55] mb-1">
                      {dish.type} · {dish.vegStatus} · {dish.bestTimeToEat}
                    </div>
                    <h3 className="font-display text-xl font-semibold text-[#141916]">
                      {dish.name}
                    </h3>
                    <p className="text-sm text-[#525B55] mt-2 leading-relaxed">
                      {dish.description}
                    </p>
                    <div className="mt-3 pt-3 border-t border-[#E2E6E1] text-xs space-y-1">
                      <div className="text-[#144C3B] font-medium">
                        Where to look: {dish.whereToLook}
                      </div>
                      <div className="text-[#525B55]">{dish.priceNote}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-5 border-b border-[#E2E6E1]">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECE8] rounded-xl w-fit">
              {([
                { id: 'food', label: 'Food & Cafes', Icon: Utensils },
                { id: 'markets', label: 'Markets & Crafts', Icon: ShoppingBag },
                { id: 'services', label: 'Services & Transit', Icon: HeartPulse },
              ] as const).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCategory(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    category === id
                      ? 'bg-white text-[#141916] shadow-xs'
                      : 'text-[#525B55] hover:text-[#141916]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 text-[#141916] cursor-pointer">
                <input
                  type="checkbox"
                  checked={localOnly}
                  onChange={(e) => setLocalOnly(e.target.checked)}
                  className="accent-[#144C3B] w-4 h-4"
                />
                Prioritize local businesses
              </label>

              <label className="inline-flex items-center gap-2 text-[#525B55] tabular-nums">
                Within {maxDistanceKm} km
                <input
                  type="range"
                  min={2}
                  max={10}
                  step={1}
                  value={maxDistanceKm}
                  onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                  className="accent-[#144C3B] w-24"
                />
              </label>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#525B55] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter listings..."
                  className="pl-8 pr-3 py-1.5 bg-white border border-[#E2E6E1] rounded-lg text-xs focus:outline-none focus:border-[#144C3B]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7">
              {loading ? (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl p-10 text-center">
                  <Loader2 className="w-5 h-5 animate-spin text-[#144C3B] mx-auto mb-2" />
                  <p className="text-sm text-[#525B55]">Fetching real local listings...</p>
                </div>
              ) : error ? (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                  {error}
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl p-10 text-center text-sm text-[#525B55]">
                  No mapped places match your current filter. Try widening the distance slider or switching categories.
                </div>
              ) : (
                <div className="bg-white border border-[#E2E6E1] rounded-2xl divide-y divide-[#E2E6E1] px-6">
                  {filteredItems.map((item) => (
                    <div key={item.id} className="py-4 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs text-[#525B55] tabular-nums">
                          {item.subCategory} · {item.distanceKm} km
                          {item.isLocalBusiness ? ' · Independent / local' : ''}
                        </div>
                        <div className="font-medium text-[#141916] mt-0.5">{item.name}</div>
                        {item.address && (
                          <div className="text-xs text-[#525B55] mt-0.5 flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {item.address}
                          </div>
                        )}
                        {(item.cuisine || item.openingHours || item.phone) && (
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
                  className="h-[460px] w-full"
                />
                <p className="text-xs text-[#525B55] mt-3">
                  Listings reflect real mapped OpenStreetMap locations; hours and prices appear only when verified in source tags.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
