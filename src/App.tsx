import { useEffect, useState, useMemo, useCallback } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  ensureUserProfile,
  fetchSavedPlaces,
  removeSavedPlace,
  savePlaceRecord,
  signOutUser,
} from './services/firebase.ts';
import { reverseGeocode } from './services/api.ts';
import { Navbar } from './components/Navbar.tsx';
import { FloatingAssistant } from './components/FloatingAssistant.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ExplorePage } from './pages/ExplorePage.tsx';
import { DestinationPage } from './pages/DestinationPage.tsx';
import { RoutePlannerPage } from './pages/RoutePlannerPage.tsx';
import { FoodMarketsPage } from './pages/FoodMarketsPage.tsx';
import { HotelsPage } from './pages/HotelsPage.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { TripsPage } from './pages/TripsPage.tsx';
import { SavedPlacesPage } from './pages/SavedPlacesPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import type {
  AppPage,
  GeoPlace,
  ItineraryStop,
  RouteStopSuggestion,
  SavedPlaceRecord,
  SupportedLang,
  UserProfileRecord,
} from './types.ts';

function AppShell() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [language, setLanguage] = useState<SupportedLang>('en');
  const [userLocation, setUserLocation] = useState<GeoPlace | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [activeDestination, setActiveDestination] = useState<GeoPlace | null>(null);
  const [routeDestination, setRouteDestination] = useState<GeoPlace | null>(null);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceRecord[]>([]);
  const [toast, setToast] = useState<string>('');
  const [pendingRouteTrip, setPendingRouteTrip] = useState<{
    origin: GeoPlace;
    destination: GeoPlace;
    stops: Omit<ItineraryStop, 'id'>[];
  } | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 3200);
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        try {
          const prof = await ensureUserProfile(fbUser);
          setProfile(prof);
          if (prof.preferredLanguage) setLanguage(prof.preferredLanguage);
          const list = await fetchSavedPlaces(fbUser.uid);
          setSavedPlaces(list);
        } catch (err) {
          console.error('Auth hydration error:', err);
        }
      } else {
        setProfile(null);
        setSavedPlaces([]);
      }
    });
    return unsub;
  }, []);

  const navigate = (page: AppPage) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUseCurrentLocation = async (): Promise<GeoPlace | null> => {
    if (!navigator.geolocation) {
      showToast('Location detection is not supported in this browser.');
      return null;
    }
    setLocatingGps(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          try {
            const place = await reverseGeocode(lat, lng);
            setUserLocation(place);
            showToast(`Location detected: ${place.city || place.name}`);
            resolve(place);
          } catch {
            const fallback: GeoPlace = {
              name: 'Current Location',
              displayName: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
              city: '',
              state: '',
              lat,
              lng,
            };
            setUserLocation(fallback);
            resolve(fallback);
          } finally {
            setLocatingGps(false);
          }
        },
        (geoErr) => {
          setLocatingGps(false);
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            showToast('Location permission denied. You can enter any starting point manually.');
          } else {
            showToast('Unable to detect your GPS location right now.');
          }
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  };

  const handleSelectDestination = (place: GeoPlace) => {
    setActiveDestination(place);
    navigate('destination');
  };

  const handlePlanRoute = (dest: GeoPlace) => {
    setRouteDestination(dest);
    setActiveDestination(dest);
    navigate('route');
  };

  const savedPlaceNames = useMemo(
    () => new Set(savedPlaces.map((p) => p.name.toLowerCase())),
    [savedPlaces]
  );

  const handleToggleSavePlace = async (
    place: Omit<SavedPlaceRecord, 'id' | 'ownerId' | 'createdAt'>
  ) => {
    if (!user) {
      showToast('Sign in with Google to save places to your atlas.');
      navigate('auth');
      return;
    }
    const existing = savedPlaces.find(
      (p) => p.name.toLowerCase() === place.name.toLowerCase()
    );
    try {
      if (existing) {
        await removeSavedPlace(user.uid, existing.id);
        setSavedPlaces((prev) => prev.filter((p) => p.id !== existing.id));
        showToast(`Removed ${place.name} from saved places.`);
      } else {
        const created = await savePlaceRecord(user.uid, place);
        setSavedPlaces((prev) => [created, ...prev]);
        showToast(`Saved ${place.name}.`);
      }
    } catch {
      showToast('Could not update saved places right now.');
    }
  };

  const handleRemoveSavedPlace = async (placeId: string) => {
    if (!user) return;
    try {
      await removeSavedPlace(user.uid, placeId);
      setSavedPlaces((prev) => prev.filter((p) => p.id !== placeId));
      showToast('Removed from saved places.');
    } catch {
      showToast('Could not remove place.');
    }
  };

  const handleSaveTripFromRoute = (
    origin: GeoPlace,
    destination: GeoPlace,
    stops: RouteStopSuggestion[]
  ) => {
    const converted: Omit<ItineraryStop, 'id'>[] = stops.map((s, idx) => ({
      dayNumber: 1,
      orderIndex: idx,
      name: s.name,
      category: s.category,
      description: s.shortDescription,
      bestTime: s.bestTime,
      duration: s.recommendedDuration,
      lat: s.lat,
      lng: s.lng,
      detourInfo: `${s.distanceFromMainRouteKm} km off route`,
    }));
    converted.push({
      dayNumber: 1,
      orderIndex: converted.length,
      name: destination.name,
      category: destination.category || 'Destination',
      description: destination.displayName,
      bestTime: 'Check destination guide',
      duration: 'Flexible',
      lat: destination.lat,
      lng: destination.lng,
      detourInfo: 'Final destination',
    });
    setPendingRouteTrip({ origin, destination, stops: converted });
    navigate('trips');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F6] text-[#141916]">
      {gmpQuotaExceeded && (
        <div
          role="alert"
          className="sticky top-0 z-50 bg-amber-100 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-center text-xs sm:text-sm font-medium"
        >
          Google Maps Platform demo quota reached or key restricted. Visit the{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold hover:text-amber-800"
          >
            maps developer site
          </a>{' '}
          to configure your own API key.
        </div>
      )}
      <Navbar currentPage={currentPage} onNavigate={navigate} user={user} />

      <main className="flex-1">
        {!authReady && currentPage === 'auth' ? null : currentPage === 'home' ? (
          <HomePage
            onSelectDestination={handleSelectDestination}
            onNavigate={navigate}
            onUseCurrentLocation={() => void handleUseCurrentLocation()}
            locatingGps={locatingGps}
            userLocation={userLocation}
            language={language}
          />
        ) : currentPage === 'explore' ? (
          <ExplorePage onSelectDestination={handleSelectDestination} />
        ) : currentPage === 'destination' || currentPage === 'must-visit' || currentPage === 'nearby' ? (
          <DestinationPage
            destination={activeDestination}
            userLocation={userLocation}
            onSelectDestination={handleSelectDestination}
            onPlanRoute={handlePlanRoute}
            onNavigate={navigate}
            onToggleSavePlace={handleToggleSavePlace}
            savedPlaceNames={savedPlaceNames}
            language={language}
            initialSection={
              currentPage === 'must-visit'
                ? 'must-visit'
                : currentPage === 'nearby'
                  ? 'nearby'
                  : 'overview'
            }
            onUseCurrentLocation={() => void handleUseCurrentLocation()}
            locatingGps={locatingGps}
          />
        ) : currentPage === 'route' ? (
          <RoutePlannerPage
            initialOrigin={userLocation}
            initialDestination={routeDestination || activeDestination}
            onUseCurrentLocation={handleUseCurrentLocation}
            locatingGps={locatingGps}
            language={language}
            onSaveTripFromRoute={handleSaveTripFromRoute}
          />
        ) : currentPage === 'food-markets' ? (
          <FoodMarketsPage
            destination={activeDestination}
            onSelectDestination={(p) => setActiveDestination(p)}
            language={language}
            onUseCurrentLocation={async () => {
              const loc = await handleUseCurrentLocation();
              if (loc) setActiveDestination(loc);
            }}
            locatingGps={locatingGps}
          />
        ) : currentPage === 'hotels' ? (
          <HotelsPage
            destination={activeDestination}
            onSelectDestination={(p) => setActiveDestination(p)}
            language={language}
            onUseCurrentLocation={async () => {
              const loc = await handleUseCurrentLocation();
              if (loc) setActiveDestination(loc);
            }}
            locatingGps={locatingGps}
          />
        ) : currentPage === 'assistant' ? (
          <AssistantPage
            activeDestination={activeDestination}
            userLocation={userLocation}
            language={language}
            onLanguageChange={setLanguage}
            onUseCurrentLocation={() => void handleUseCurrentLocation()}
            locatingGps={locatingGps}
          />
        ) : currentPage === 'trips' ? (
          <TripsPage
            user={user}
            activeDestination={activeDestination}
            userLocation={userLocation}
            language={language}
            onNavigate={navigate}
            onPlanRoute={handlePlanRoute}
            pendingRouteTrip={pendingRouteTrip}
            onClearPendingRouteTrip={() => setPendingRouteTrip(null)}
          />
        ) : currentPage === 'saved' ? (
          <SavedPlacesPage
            user={user}
            savedPlaces={savedPlaces}
            onRemovePlace={handleRemoveSavedPlace}
            onSelectDestination={handleSelectDestination}
            onPlanRoute={handlePlanRoute}
            onNavigate={navigate}
          />
        ) : currentPage === 'profile' ? (
          <ProfilePage
            user={user}
            profile={profile}
            onProfileUpdated={(updates) => {
              setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
              if (updates.preferredLanguage) setLanguage(updates.preferredLanguage);
            }}
            onSignOut={async () => {
              await signOutUser();
              navigate('home');
              showToast('Signed out.');
            }}
            onNavigate={navigate}
          />
        ) : (
          <AuthPage
            onSuccess={() => {
              navigate('trips');
              showToast('Welcome to Smart AI Router.');
            }}
            onNavigate={navigate}
          />
        )}
      </main>

      {/* Clean quiet footer linking all main site sections */}
      <footer className="bg-white border-t border-[#E2E6E1] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-4">
              <div className="font-display text-lg font-semibold text-[#141916]">
                Smart AI Router
              </div>
              <p className="text-xs text-[#525B55] mt-2 leading-relaxed max-w-xs">
                Independent travel discovery across all 28 states and 8 union territories of India, with Google Maps navigation, live weather, regional cuisine guidance, and multilingual voice support.
              </p>
            </div>

            <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-6 text-xs">
              <div className="space-y-2">
                <div className="font-semibold text-[#141916]">Discover</div>
                <button type="button" onClick={() => navigate('explore')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Explore India</button>
                <button type="button" onClick={() => navigate('destination')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Destination Details</button>
                <button type="button" onClick={() => navigate('must-visit')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Must-Visit Places</button>
                <button type="button" onClick={() => navigate('nearby')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Nearby Discoveries</button>
              </div>
              <div className="space-y-2">
                <div className="font-semibold text-[#141916]">Plan &amp; Go</div>
                <button type="button" onClick={() => navigate('route')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Route Planner</button>
                <button type="button" onClick={() => navigate('food-markets')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Food &amp; Local Markets</button>
                <button type="button" onClick={() => navigate('hotels')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Hotels &amp; Stays</button>
                <button type="button" onClick={() => navigate('assistant')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Voice Assistant</button>
              </div>
              <div className="space-y-2">
                <div className="font-semibold text-[#141916]">Account</div>
                <button type="button" onClick={() => navigate('trips')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">My Trips</button>
                <button type="button" onClick={() => navigate('saved')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Saved Places</button>
                <button type="button" onClick={() => navigate('profile')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Traveler Profile</button>
                <button type="button" onClick={() => navigate('auth')} className="block text-[#525B55] hover:text-[#144C3B] cursor-pointer">Sign In / Register</button>
              </div>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-[#E2E6E1] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#525B55]">
            <span>&copy; {new Date().getFullYear()} Smart AI Router</span>
            <span>Maps powered by Google Maps Platform · Local directory &copy; OpenStreetMap · Weather by Open-Meteo</span>
          </div>
        </div>
      </footer>

      {currentPage !== 'assistant' && (
        <FloatingAssistant
          activeDestination={activeDestination}
          userLocation={userLocation}
          language={language}
          onLanguageChange={setLanguage}
          onOpenFullPage={() => navigate('assistant')}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-50 px-4 py-2.5 rounded-xl bg-[#141916] text-white text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const mapsApiKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

  return (
    <ErrorBoundary>
      {mapsApiKey ? (
        <APIProvider apiKey={mapsApiKey} language="en" region="IN">
          <AppShell />
        </APIProvider>
      ) : (
        <AppShell />
      )}
    </ErrorBoundary>
  );
}
