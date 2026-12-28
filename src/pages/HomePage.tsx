import { ArrowRight, Compass, MapPin, Mic, Utensils } from 'lucide-react';
import { SearchBox } from '../components/SearchBox.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import {
  FEATURED_DESTINATIONS,
  HERO_IMAGE,
  INDIA_STATES_AND_UTS,
} from '../data/indiaCatalog.ts';
import type { AppPage, GeoPlace, SupportedLang } from '../types.ts';

interface HomePageProps {
  onSelectDestination: (place: GeoPlace) => void;
  onNavigate: (page: AppPage) => void;
  onUseCurrentLocation: () => void;
  locatingGps: boolean;
  userLocation: GeoPlace | null;
  language: SupportedLang;
}

export function HomePage({
  onSelectDestination,
  onNavigate,
  onUseCurrentLocation,
  locatingGps,
  userLocation,
  language,
}: HomePageProps) {
  const visualHighlights = FEATURED_DESTINATIONS.slice(0, 5);
  const secondaryHighlights = FEATURED_DESTINATIONS.slice(5, 11);

  return (
    <div className="w-full">
      {/* Hero Section */}
      <section className="relative min-h-[540px] lg:min-h-[600px] flex items-center overflow-hidden bg-[#141916]">
        <div className="absolute inset-0">
          <SafeImage
            src={HERO_IMAGE}
            alt="Scenic carved sandstone pavilion overlooking an Indian river valley at golden hour"
            className="w-full h-full object-cover"
            accentGradient="from-[#144C3B] to-[#141916]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#141916]/68 via-[#141916]/55 to-[#141916]/82" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-3xl">
            <p className="text-xs sm:text-sm font-medium tracking-wide text-white/85 mb-4">
              All 28 States &amp; 8 Union Territories · Live Routing &amp; Local Guides
            </p>
            <h1 className="font-display text-white font-semibold tracking-tight leading-[1.08] text-[clamp(2.25rem,4.6vw,3.9rem)] mb-5">
              Travel India independently, from highway detours to local chai.
            </h1>
            <p className="text-base sm:text-lg text-white/85 max-w-2xl leading-relaxed mb-8">
              Search any monument, hill station, beach, temple, or city. Discover places worth stopping for along your route, ideal visiting times, authentic dishes, and neighborhood markets.
            </p>

            <SearchBox
              language={language}
              onSelect={onSelectDestination}
              onUseCurrentLocation={onUseCurrentLocation}
              locatingGps={locatingGps}
            />

            {userLocation && (
              <p className="mt-3 text-xs text-white/85 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#E8B15E]" />
                Starting point detected: {userLocation.displayName}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/80">
              <span className="text-white/60">Try:</span>
              {['Taj Mahal, Agra', 'Charminar, Hyderabad', 'Munnar', 'Varanasi Ghats', 'Rann of Kutch', 'Tawang Monastery'].map(
                (label) => {
                  const found = FEATURED_DESTINATIONS.find((d) =>
                    d.name.toLowerCase().includes(label.split(',')[0].toLowerCase())
                  );
                  if (!found) return null;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => onSelectDestination(found)}
                      className="hover:text-white underline decoration-white/30 underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {label}
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Bento: Popular Destinations Across India */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium text-[#144C3B] mb-2">Across India</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight">
              Destinations worth planning around
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#144C3B] hover:text-[#0F3B2E] cursor-pointer whitespace-nowrap shrink-0"
          >
            Browse all 36 states &amp; UTs
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Primary wide feature */}
          <button
            type="button"
            onClick={() => onSelectDestination(visualHighlights[0])}
            className="md:col-span-7 group relative h-[320px] sm:h-[380px] rounded-2xl overflow-hidden text-left cursor-pointer border border-[#E2E6E1]"
          >
            <SafeImage
              src={visualHighlights[0].imageUrl}
              alt={visualHighlights[0].name}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              fallbackTitle={visualHighlights[0].name}
              fallbackSubtitle={visualHighlights[0].state}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
              <div className="text-xs text-white/80 mb-1.5">
                {visualHighlights[0].state} · {visualHighlights[0].category}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-semibold">
                {visualHighlights[0].name}
              </div>
              <p className="text-sm text-white/85 mt-1.5 max-w-md">
                {visualHighlights[0].highlight}
              </p>
            </div>
          </button>

          {/* Right tall card */}
          <button
            type="button"
            onClick={() => onSelectDestination(visualHighlights[1])}
            className="md:col-span-5 group relative h-[320px] sm:h-[380px] rounded-2xl overflow-hidden text-left cursor-pointer border border-[#E2E6E1]"
          >
            <SafeImage
              src={visualHighlights[1].imageUrl}
              alt={visualHighlights[1].name}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              fallbackTitle={visualHighlights[1].name}
              fallbackSubtitle={visualHighlights[1].state}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
              <div className="text-xs text-white/80 mb-1.5">
                {visualHighlights[1].state} · {visualHighlights[1].category}
              </div>
              <div className="font-display text-2xl font-semibold">
                {visualHighlights[1].name}
              </div>
              <p className="text-sm text-white/85 mt-1.5">{visualHighlights[1].highlight}</p>
            </div>
          </button>

          {/* Three equal visual cards */}
          {visualHighlights.slice(2, 5).map((dest) => (
            <button
              key={dest.name}
              type="button"
              onClick={() => onSelectDestination(dest)}
              className="md:col-span-4 group relative h-[260px] rounded-2xl overflow-hidden text-left cursor-pointer border border-[#E2E6E1]"
            >
              <SafeImage
                src={dest.imageUrl}
                alt={dest.name}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                fallbackTitle={dest.name}
                fallbackSubtitle={dest.state}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
                <div className="text-xs text-white/80 mb-1">
                  {dest.state} · {dest.category}
                </div>
                <div className="font-display text-xl font-semibold">{dest.name}</div>
              </div>
            </button>
          ))}
        </div>

        {/* Typographic secondary row — no broken images, calm hierarchy */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6 pt-8 border-t border-[#E2E6E1]">
          {secondaryHighlights.map((dest) => (
            <button
              key={dest.name}
              type="button"
              onClick={() => onSelectDestination(dest)}
              className="group text-left py-2 border-b border-[#E2E6E1]/70 hover:border-[#144C3B] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#525B55] mb-1">
                <span>
                  {dest.state} · {dest.region} India
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#144C3B] opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="font-display text-lg font-semibold text-[#141916] group-hover:text-[#144C3B] transition-colors">
                {dest.name}
              </div>
              <p className="text-sm text-[#525B55] mt-1 line-clamp-2">{dest.highlight}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Core Travel Companion Features */}
      <section className="bg-white border-y border-[#E2E6E1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium text-[#144C3B] mb-2">Built for Independent Travelers</p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight">
              Every detail of the journey in one calm workspace
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <button
              type="button"
              onClick={() => onNavigate('route')}
              className="text-left group cursor-pointer"
            >
              <div className="text-xs font-mono tabular-nums text-[#C47D1E] mb-3">01.</div>
              <Compass className="w-5 h-5 text-[#144C3B] mb-3" />
              <h3 className="font-display text-xl font-semibold text-[#141916] group-hover:text-[#144C3B] transition-colors mb-2">
                Along-the-Way Stops
              </h3>
              <p className="text-sm text-[#525B55] leading-relaxed">
                Start from your real GPS location and discover viewpoints, forts, temples, and detours along your corridor with driving, walking, or cycling routes.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectDestination(FEATURED_DESTINATIONS[5])}
              className="text-left group cursor-pointer"
            >
              <div className="text-xs font-mono tabular-nums text-[#C47D1E] mb-3">02.</div>
              <MapPin className="w-5 h-5 text-[#144C3B] mb-3" />
              <h3 className="font-display text-xl font-semibold text-[#141916] group-hover:text-[#144C3B] transition-colors mb-2">
                Best Time to Visit
              </h3>
              <p className="text-sm text-[#525B55] leading-relaxed">
                Every monument, beach, and hill station gets tailored timing backed by live weather, sunrise, sunset, closure notes, and evening bazaar rhythm.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('food-markets')}
              className="text-left group cursor-pointer"
            >
              <div className="text-xs font-mono tabular-nums text-[#C47D1E] mb-3">03.</div>
              <Utensils className="w-5 h-5 text-[#144C3B] mb-3" />
              <h3 className="font-display text-xl font-semibold text-[#141916] group-hover:text-[#144C3B] transition-colors mb-2">
                Local Food &amp; Markets
              </h3>
              <p className="text-sm text-[#525B55] leading-relaxed">
                Learn regional dishes unique to each state and browse real nearby eateries, craft shops, bazaars, homestays, and essential traveler services.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="text-left group cursor-pointer"
            >
              <div className="text-xs font-mono tabular-nums text-[#C47D1E] mb-3">04.</div>
              <Mic className="w-5 h-5 text-[#144C3B] mb-3" />
              <h3 className="font-display text-xl font-semibold text-[#141916] group-hover:text-[#144C3B] transition-colors mb-2">
                Multilingual Voice Guide
              </h3>
              <p className="text-sm text-[#525B55] leading-relaxed">
                Speak naturally in Telugu, Hindi, or English to ask what to visit nearby, when to go, or what to eat—and hear clear spoken replies.
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* Compact State-wise Directory Teaser */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-[#144C3B] mb-2">State-Wise Discovery</p>
            <h2 className="font-display text-3xl font-semibold text-[#141916] tracking-tight">
              Not restricted to any single city
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="px-4 py-2 rounded-lg border border-[#E2E6E1] bg-white text-sm font-medium text-[#141916] hover:border-[#144C3B] hover:text-[#144C3B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Full India Index
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-4">
          {INDIA_STATES_AND_UTS.slice(0, 18).map((entry) => (
            <button
              key={entry.name}
              type="button"
              onClick={() => onNavigate('explore')}
              className="text-left py-2 border-b border-[#E2E6E1] hover:border-[#144C3B] transition-colors cursor-pointer"
            >
              <div className="text-sm font-medium text-[#141916] truncate">{entry.name}</div>
              <div className="text-xs text-[#525B55] truncate mt-0.5">{entry.highlightPlace}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
