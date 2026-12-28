import { useState, useEffect, useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Loader2,
  Navigation,
  Plus,
  Save,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { SearchBox } from '../components/SearchBox.tsx';
import { IndiaMap, type MapMarkerItem } from '../components/IndiaMap.tsx';
import { generateFlexibleItinerary } from '../services/api.ts';
import {
  createTripWithStops,
  fetchTrips,
  fetchTripStops,
  removeStopFromTrip,
  removeTrip,
  updateTripMeta,
} from '../services/firebase.ts';
import type { User } from 'firebase/auth';
import type {
  AppPage,
  GeoPlace,
  ItineraryStop,
  SupportedLang,
  TripRecord,
} from '../types.ts';

interface TripsPageProps {
  user: User | null;
  activeDestination: GeoPlace | null;
  userLocation: GeoPlace | null;
  language: SupportedLang;
  onNavigate: (page: AppPage) => void;
  onPlanRoute: (dest: GeoPlace) => void;
  pendingRouteTrip?: {
    origin: GeoPlace;
    destination: GeoPlace;
    stops: Omit<ItineraryStop, 'id'>[];
  } | null;
  onClearPendingRouteTrip?: () => void;
}

const DURATION_OPTIONS = [
  { days: 1, label: '1 Day' },
  { days: 2, label: '2 Days' },
  { days: 3, label: '3 Days' },
  { days: 7, label: '1 Week' },
];

export function TripsPage({
  user,
  activeDestination,
  userLocation,
  language,
  onNavigate,
  onPlanRoute,
  pendingRouteTrip,
  onClearPendingRouteTrip,
}: TripsPageProps) {
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [stops, setStops] = useState<ItineraryStop[]>([]);
  const [loadingStops, setLoadingStops] = useState(false);

  // Builder state
  const [dest, setDest] = useState<GeoPlace | null>(activeDestination);
  const [durationDays, setDurationDays] = useState(2);
  const [budgetTier, setBudgetTier] = useState<'Budget' | 'Moderate' | 'Luxury'>('Moderate');
  const [travelStyle, setTravelStyle] = useState('Balanced');
  const [startDate, setStartDate] = useState('');
  const [generating, setGenerating] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftStops, setDraftStops] = useState<ItineraryStop[]>([]);
  const [newStopName, setNewStopName] = useState('');
  const [newStopDay, setNewStopDay] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (pendingRouteTrip) {
      setDest(pendingRouteTrip.destination);
      setDraftTitle(`${pendingRouteTrip.origin.name} to ${pendingRouteTrip.destination.name}`);
      setDraftSummary('Flexible trip draft created from your planned route and added stops.');
      setDraftStops(
        pendingRouteTrip.stops.map((s, idx) => ({ ...s, id: `draft_${Date.now()}_${idx}` }))
      );
      setSelectedTripId(null);
      onClearPendingRouteTrip?.();
    }
  }, [pendingRouteTrip]);

  useEffect(() => {
    if (!user) {
      setTrips([]);
      return;
    }
    setLoadingTrips(true);
    fetchTrips(user.uid)
      .then((list) => setTrips(list))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load trips.'))
      .finally(() => setLoadingTrips(false));
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !selectedTripId) {
      setStops([]);
      return;
    }
    setLoadingStops(true);
    fetchTripStops(user.uid, selectedTripId)
      .then((list) => setStops(list))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load trip stops.'))
      .finally(() => setLoadingStops(false));
  }, [user?.uid, selectedTripId]);

  const handleGenerate = async () => {
    if (!dest) {
      setError('Please select a destination in India first.');
      return;
    }
    setError('');
    setStatusMsg('');
    setGenerating(true);
    setSelectedTripId(null);
    try {
      const result = await generateFlexibleItinerary({
        originName: userLocation?.displayName || undefined,
        destinationName: dest.name,
        lat: dest.lat,
        lng: dest.lng,
        durationDays,
        budgetTier,
        travelStyle,
      });
      setDraftTitle(result.title || `${dest.name} (${durationDays} Days)`);
      setDraftSummary(result.summary || '');
      setDraftStops(
        (result.stops || []).map((s, idx) => ({
          ...s,
          id: `draft_${idx}_${Date.now()}`,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate itinerary.');
    } finally {
      setGenerating(false);
    }
  };

  const moveDraftStop = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draftStops.length) return;
    const copy = [...draftStops];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setDraftStops(copy.map((s, i) => ({ ...s, orderIndex: i })));
  };

  const removeDraftStop = (id: string) => {
    setDraftStops((prev) => prev.filter((s) => s.id !== id));
  };

  const addCustomDraftStop = () => {
    const trimmed = newStopName.trim();
    if (!trimmed) return;
    setDraftStops((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}`,
        dayNumber: Math.min(Math.max(newStopDay, 1), durationDays),
        orderIndex: prev.length,
        name: trimmed,
        category: 'Custom Stop',
        description: 'Added manually by traveler.',
        bestTime: 'Flexible',
        duration: '1–2 hrs',
        lat: dest?.lat ?? 20.5937,
        lng: dest?.lng ?? 78.9629,
        detourInfo: 'Custom stop',
      },
    ]);
    setNewStopName('');
  };

  const handleSaveDraft = async () => {
    if (!user) {
      onNavigate('auth');
      return;
    }
    if (!dest && draftStops.length === 0) return;
    setSaving(true);
    setError('');
    setStatusMsg('');
    try {
      const created = await createTripWithStops(
        user.uid,
        {
          title: draftTitle || `${dest?.name || 'India'} Trip`,
          originName: userLocation?.displayName || '',
          destinationName: dest?.name || 'India',
          state: dest?.state || '',
          durationDays,
          budgetTier,
          startDate,
          notes: draftSummary,
        },
        draftStops.map(({ id: _unused, ...rest }, idx) => ({ ...rest, orderIndex: idx }))
      );
      setTrips((prev) => [created, ...prev]);
      setSelectedTripId(created.id);
      setDraftStops([]);
      setDraftTitle('');
      setDraftSummary('');
      setStatusMsg('Trip saved to your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save trip.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrip = async (tripId: string) => {
    if (!user) return;
    try {
      await removeTrip(user.uid, tripId);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
      if (selectedTripId === tripId) setSelectedTripId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete trip.');
    }
  };

  const handleDeleteSavedStop = async (stop: ItineraryStop) => {
    if (!user || !selectedTripId) return;
    const nextCount = Math.max(0, stops.length - 1);
    try {
      await removeStopFromTrip(user.uid, selectedTripId, stop.id, nextCount);
      setStops((prev) => prev.filter((s) => s.id !== stop.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove stop.');
    }
  };

  const handleUpdateStartDate = async (tripId: string, newDate: string) => {
    if (!user) return;
    try {
      await updateTripMeta(user.uid, tripId, { startDate: newDate });
      setTrips((prev) => prev.map((t) => (t.id === tripId ? { ...t, startDate: newDate } : t)));
      setStatusMsg('Travel date updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update date.');
    }
  };

  const activeStops = selectedTripId ? stops : draftStops;
  const selectedTrip = trips.find((t) => t.id === selectedTripId) || null;

  const markers: MapMarkerItem[] = useMemo(() => {
    return activeStops
      .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng))
      .map((s, idx) => ({
        id: s.id,
        lat: s.lat,
        lng: s.lng,
        title: `Day ${s.dayNumber}: ${s.name}`,
        subtitle: `${s.duration} · Best: ${s.bestTime}`,
        badgeText: `${idx + 1}`,
        tone: 'destination',
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`,
      }));
  }, [activeStops]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-medium text-[#144C3B] mb-2">
          Flexible Itinerary Builder &amp; My Trips
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141916] tracking-tight mb-2">
          Plan on your terms, change anytime
        </h1>
        <p className="text-[#525B55] text-sm sm:text-base">
          Build a 1-day to 1-week plan for any Indian destination. Add, remove, or reorder stops freely—nothing is locked into a rigid tour.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="mb-6 p-3.5 rounded-xl bg-[#144C3B]/8 border border-[#144C3B]/25 text-sm text-[#144C3B]">
          {statusMsg}
        </div>
      )}

      {/* Generator panel */}
      <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6 mb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Destination
            </label>
            <SearchBox
              compact
              language={language}
              initialValue={dest?.name || ''}
              placeholder="Where in India are you planning to go?"
              onSelect={setDest}
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Duration
            </label>
            <select
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="w-full h-[38px] px-3 rounded-lg border border-[#E2E6E1] bg-white text-sm text-[#141916]"
            >
              {DURATION_OPTIONS.map((o) => (
                <option key={o.days} value={o.days}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Budget
            </label>
            <select
              value={budgetTier}
              onChange={(e) => setBudgetTier(e.target.value as 'Budget' | 'Moderate' | 'Luxury')}
              className="w-full h-[38px] px-3 rounded-lg border border-[#E2E6E1] bg-white text-sm text-[#141916]"
            >
              <option value="Budget">Budget</option>
              <option value="Moderate">Moderate</option>
              <option value="Luxury">Luxury</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generating || !dest}
              className="w-full h-[38px] px-4 rounded-lg bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] disabled:opacity-40 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarDays className="w-4 h-4" />
              )}
              Build Flexible Plan
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#E2E6E1] flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[#525B55]">Style:</span>
            {['Balanced', 'Heritage', 'Nature', 'Food & Culture', 'Spiritual', 'Adventure'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTravelStyle(st)}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  travelStyle === st
                    ? 'bg-[#144C3B]/10 text-[#144C3B] font-medium'
                    : 'text-[#525B55] hover:text-[#141916]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 text-[#525B55] ml-auto">
            Start date:
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2 py-1 rounded border border-[#E2E6E1] text-[#141916] bg-white"
            />
          </label>
        </div>
      </div>

      {/* Main grid: Saved trips list + Active draft/trip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#141916]">
            Saved Trips
          </h2>
          {!user ? (
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6 text-sm text-[#525B55]">
              Sign in with Google to save unlimited flexible itineraries and access them from any device.
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="mt-4 w-full py-2 rounded-lg bg-[#144C3B] text-white text-xs font-medium cursor-pointer"
              >
                Sign In to Save Trips
              </button>
            </div>
          ) : loadingTrips ? (
            <div className="text-sm text-[#525B55] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#144C3B]" /> Loading your trips...
            </div>
          ) : trips.length === 0 ? (
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6 text-sm text-[#525B55]">
              No saved trips yet. Build a flexible plan above and click Save Trip.
            </div>
          ) : (
            <div className="space-y-2.5">
              {trips.map((t) => (
                <div
                  key={t.id}
                  className={`bg-white border rounded-xl p-4 transition-colors ${
                    selectedTripId === t.id ? 'border-[#144C3B]' : 'border-[#E2E6E1] hover:border-[#144C3B]/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedTripId(t.id)}
                    className="w-full text-left cursor-pointer"
                  >
                    <div className="font-medium text-sm text-[#141916]">{t.title}</div>
                    <div className="text-xs text-[#525B55] mt-1 tabular-nums">
                      {t.durationDays} days · {t.budgetTier} · {t.stopsCount} stops
                    </div>
                  </button>
                  <div className="mt-2 pt-2 border-t border-[#E2E6E1] flex items-center justify-between text-xs">
                    <span className="text-[#525B55]">{t.startDate || 'Dates flexible'}</span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTrip(t.id)}
                      className="text-[#525B55] hover:text-red-700 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {draftStops.length > 0 && !selectedTripId && (
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 mb-5 border-b border-[#E2E6E1]">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#C47D1E] mb-1">Editable Draft</div>
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="font-display text-2xl font-semibold text-[#141916] w-full bg-transparent outline-none focus:border-b focus:border-[#144C3B]"
                  />
                  {draftSummary && (
                    <p className="text-sm text-[#525B55] mt-1">{draftSummary}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveDraft()}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {user ? 'Save Trip' : 'Sign In to Save'}
                </button>
              </div>

              <div className="space-y-3 mb-6">
                {draftStops.map((s, idx) => (
                  <div
                    key={s.id}
                    className="flex items-start justify-between gap-3 py-3 border-b border-[#E2E6E1] last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#525B55] tabular-nums">
                        Day {s.dayNumber} · {s.category} · {s.duration} · Best: {s.bestTime}
                      </div>
                      <div className="font-medium text-[#141916] mt-0.5">{s.name}</div>
                      <p className="text-xs text-[#525B55] mt-1">{s.description}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveDraftStop(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move stop up"
                        className="p-1.5 rounded text-[#525B55] hover:bg-[#F7F8F6] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveDraftStop(idx, 1)}
                        disabled={idx === draftStops.length - 1}
                        aria-label="Move stop down"
                        className="p-1.5 rounded text-[#525B55] hover:bg-[#F7F8F6] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDraftStop(s.id)}
                        aria-label="Remove stop"
                        className="p-1.5 rounded text-[#525B55] hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add custom stop */}
              <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[#E2E6E1]">
                <input
                  type="text"
                  value={newStopName}
                  onChange={(e) => setNewStopName(e.target.value)}
                  placeholder="Add your own stop or cafe..."
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-[#E2E6E1] text-sm"
                />
                <select
                  value={newStopDay}
                  onChange={(e) => setNewStopDay(Number(e.target.value))}
                  className="px-2 py-2 rounded-lg border border-[#E2E6E1] text-sm bg-white"
                >
                  {Array.from({ length: durationDays }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      Day {d}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addCustomDraftStop}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#144C3B] text-[#144C3B] text-sm font-medium hover:bg-[#144C3B]/8 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add
                </button>
              </div>
            </div>
          )}

          {selectedTrip && (
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 mb-5 border-b border-[#E2E6E1]">
                <div>
                  <div className="text-xs text-[#525B55] tabular-nums">
                    {selectedTrip.durationDays} days · {selectedTrip.budgetTier}
                    {selectedTrip.state ? ` · ${selectedTrip.state}` : ''}
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#141916] mt-0.5">
                    {selectedTrip.title}
                  </h3>
                  {selectedTrip.notes && (
                    <p className="text-sm text-[#525B55] mt-1">{selectedTrip.notes}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="date"
                    value={selectedTrip.startDate}
                    onChange={(e) => void handleUpdateStartDate(selectedTrip.id, e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E2E6E1] text-xs bg-white"
                  />
                  {stops[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        onPlanRoute({
                          name: selectedTrip.destinationName,
                          displayName: selectedTrip.destinationName,
                          city: selectedTrip.destinationName,
                          state: selectedTrip.state,
                          lat: stops[0].lat,
                          lng: stops[0].lng,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#144C3B] text-white text-xs font-medium cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Recalculate Route
                    </button>
                  )}
                </div>
              </div>

              {loadingStops ? (
                <div className="py-6 flex items-center gap-2 text-sm text-[#525B55]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#144C3B]" /> Loading saved stops...
                </div>
              ) : (
                <div className="divide-y divide-[#E2E6E1]">
                  {stops.map((s) => (
                    <div key={s.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-[#525B55] tabular-nums">
                          Day {s.dayNumber} · {s.category} · {s.duration} · Best: {s.bestTime}
                        </div>
                        <div className="font-medium text-[#141916] mt-0.5">{s.name}</div>
                        <p className="text-xs text-[#525B55] mt-1">{s.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSavedStop(s)}
                        aria-label={`Remove ${s.name}`}
                        className="p-1.5 text-[#525B55] hover:text-red-700 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeStops.length > 0 && (
            <IndiaMap markers={markers} className="h-[360px] w-full" />
          )}

          {draftStops.length === 0 && !selectedTrip && (
            <div className="bg-white border border-[#E2E6E1] rounded-2xl p-12 text-center text-sm text-[#525B55]">
              Pick any destination across India above and click <strong>Build Flexible Plan</strong> to generate a day-by-day draft you can freely customize and save.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
