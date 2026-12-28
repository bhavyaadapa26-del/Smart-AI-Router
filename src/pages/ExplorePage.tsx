import { useState, useMemo } from 'react';
import { ArrowRight, Loader2, Search } from 'lucide-react';
import { FEATURED_DESTINATIONS, INDIA_STATES_AND_UTS } from '../data/indiaCatalog.ts';
import { searchIndiaPlaces } from '../services/api.ts';
import { SafeImage } from '../components/SafeImage.tsx';
import type { GeoPlace } from '../types.ts';

interface ExplorePageProps {
  onSelectDestination: (place: GeoPlace) => void;
}

const REGIONS = ['All', 'North', 'South', 'East', 'West', 'Central', 'Northeast', 'Islands'] as const;

export function ExplorePage({ onSelectDestination }: ExplorePageProps) {
  const [region, setRegion] = useState<(typeof REGIONS)[number]>('All');
  const [filterText, setFilterText] = useState('');
  const [openingState, setOpeningState] = useState<string | null>(null);
  const [error, setError] = useState('');

  const filteredStates = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return INDIA_STATES_AND_UTS.filter((entry) => {
      if (region !== 'All' && entry.region !== region) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.capital.toLowerCase().includes(q) ||
        entry.highlightPlace.toLowerCase().includes(q)
      );
    });
  }, [region, filterText]);

  const filteredFeatured = useMemo(() => {
    if (region === 'All') return FEATURED_DESTINATIONS;
    return FEATURED_DESTINATIONS.filter((d) => d.region === region);
  }, [region]);

  const handleOpenState = async (name: string, query: string) => {
    setError('');
    setOpeningState(name);
    try {
      const results = await searchIndiaPlaces(query);
      if (results.length > 0) {
        onSelectDestination({ ...results[0], state: results[0].state || name });
      } else {
        const fallback = await searchIndiaPlaces(`${name}, India`);
        if (fallback.length > 0) {
          onSelectDestination({ ...fallback[0], state: name });
        } else {
          setError(`Could not locate coordinates for ${name}. Try searching directly in the bar above.`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load state destination.');
    } finally {
      setOpeningState(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-3xl mb-10">
        <p className="text-xs font-medium text-[#144C3B] mb-2">
          All-India Index · 28 States &amp; 8 Union Territories
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight mb-3">
          Explore every corner of India
        </h1>
        <p className="text-[#525B55] text-base leading-relaxed">
          Filter by region or search any state, union territory, hill station, coastline, wildlife reserve, or temple town to launch a live travel guide.
        </p>
      </div>

      {/* Controls row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-10 pb-6 border-b border-[#E2E6E1]">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAECE8] rounded-xl w-fit">
          {REGIONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegion(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                region === r
                  ? 'bg-white text-[#141916] shadow-xs'
                  : 'text-[#525B55] hover:text-[#141916]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#525B55] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter states, capitals, places..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E6E1] rounded-lg focus:outline-none focus:border-[#144C3B]"
          />
        </div>
      </div>

      {error && (
        <div className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Highlighted destinations for active region */}
      {filteredFeatured.length > 0 && (
        <div className="mb-14">
          <h2 className="font-display text-2xl font-semibold text-[#141916] mb-5">
            Recommended {region === 'All' ? 'across India' : `in ${region} India`}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredFeatured.map((dest) => (
              <button
                key={dest.name}
                type="button"
                onClick={() => onSelectDestination(dest)}
                className="group text-left bg-white border border-[#E2E6E1] rounded-2xl overflow-hidden hover:border-[#144C3B] transition-colors cursor-pointer flex flex-col"
              >
                <div className="h-44 overflow-hidden bg-[#1F2D27]">
                  <SafeImage
                    src={dest.imageUrl}
                    alt={dest.name}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    fallbackTitle={dest.name}
                    fallbackSubtitle={dest.state}
                    accentGradient={dest.accentBg}
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-xs text-[#525B55] mb-1">
                    {dest.state} · {dest.category}
                  </div>
                  <div className="font-display text-xl font-semibold text-[#141916] group-hover:text-[#144C3B] transition-colors">
                    {dest.name}
                  </div>
                  <p className="text-sm text-[#525B55] mt-2 leading-relaxed flex-1">
                    {dest.highlight}
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#144C3B]">
                    Open destination guide
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Full 28 States + 8 UTs directory */}
      <div>
        <div className="flex items-baseline justify-between mb-6">
          <h2 className="font-display text-2xl font-semibold text-[#141916]">
            States &amp; Union Territories
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#525B55]">
            {filteredStates.length} showing
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2">
          {filteredStates.map((entry) => (
            <button
              key={entry.name}
              type="button"
              onClick={() => void handleOpenState(entry.name, entry.signatureQuery)}
              disabled={openingState === entry.name}
              className="group text-left py-4 border-b border-[#E2E6E1] hover:border-[#144C3B] transition-colors flex items-start justify-between gap-3 cursor-pointer disabled:opacity-60"
            >
              <div className="min-w-0">
                <div className="text-xs text-[#525B55]">
                  {entry.type} · {entry.region} · Capital: {entry.capital}
                </div>
                <div className="font-display text-lg font-semibold text-[#141916] group-hover:text-[#144C3B] transition-colors mt-0.5 truncate">
                  {entry.name}
                </div>
                <div className="text-sm text-[#525B55] mt-0.5 truncate">
                  {entry.highlightPlace}
                </div>
              </div>
              <div className="pt-2 shrink-0 text-[#144C3B]">
                {openingState === entry.name ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRight className="w-4 h-4 opacity-50 group-hover:opacity-100 transition-opacity" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
