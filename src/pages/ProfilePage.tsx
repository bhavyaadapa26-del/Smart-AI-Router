import { useState, useEffect } from 'react';
import { Loader2, LogOut, Save } from 'lucide-react';
import { updateUserProfile } from '../services/firebase.ts';
import type { User } from 'firebase/auth';
import type { AppPage, SupportedLang, UserProfileRecord } from '../types.ts';

interface ProfilePageProps {
  user: User | null;
  profile: UserProfileRecord | null;
  onProfileUpdated: (next: Partial<UserProfileRecord>) => void;
  onSignOut: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function ProfilePage({
  user,
  profile,
  onProfileUpdated,
  onSignOut,
  onNavigate,
}: ProfilePageProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [homeCity, setHomeCity] = useState(profile?.homeCity || '');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLang>(
    profile?.preferredLanguage || 'en'
  );
  const [travelStyle, setTravelStyle] = useState<UserProfileRecord['travelStyle']>(
    profile?.travelStyle || 'Balanced'
  );
  const [budgetTier, setBudgetTier] = useState<UserProfileRecord['budgetTier']>(
    profile?.budgetTier || 'Moderate'
  );
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || user?.displayName || '');
      setHomeCity(profile.homeCity || '');
      setPreferredLanguage(profile.preferredLanguage || 'en');
      setTravelStyle(profile.travelStyle || 'Balanced');
      setBudgetTier(profile.budgetTier || 'Moderate');
    }
  }, [profile]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#141916] mb-3">
          Your Traveler Profile
        </h1>
        <p className="text-sm text-[#525B55] mb-6">
          Sign in to customize your default language, travel preferences, and home city.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="px-5 py-2.5 rounded-lg bg-[#144C3B] text-white text-sm font-medium cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      await updateUserProfile(user.uid, {
        displayName,
        homeCity,
        preferredLanguage,
        travelStyle,
        budgetTier,
      });
      onProfileUpdated({ displayName, homeCity, preferredLanguage, travelStyle, budgetTier });
      setMsg('Preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8 pb-6 border-b border-[#E2E6E1]">
        <div>
          <p className="text-xs font-medium text-[#144C3B] mb-1">Account &amp; Preferences</p>
          <h1 className="font-display text-3xl font-semibold text-[#141916]">
            {displayName || 'Traveler Profile'}
          </h1>
          <p className="text-sm text-[#525B55] mt-0.5">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E2E6E1] bg-white text-sm font-medium text-[#141916] hover:border-red-300 hover:text-red-700 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <div className="flex flex-wrap gap-3 mb-8">
        <button
          type="button"
          onClick={() => onNavigate('trips')}
          className="px-4 py-2 rounded-lg bg-white border border-[#E2E6E1] text-sm font-medium text-[#141916] hover:border-[#144C3B] cursor-pointer"
        >
          My Trips
        </button>
        <button
          type="button"
          onClick={() => onNavigate('saved')}
          className="px-4 py-2 rounded-lg bg-white border border-[#E2E6E1] text-sm font-medium text-[#141916] hover:border-[#144C3B] cursor-pointer"
        >
          Saved Places
        </button>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-[#E2E6E1] rounded-2xl p-6 sm:p-8 space-y-5">
        {msg && (
          <div className="p-3 rounded-lg bg-[#144C3B]/8 text-[#144C3B] text-sm">{msg}</div>
        )}
        {error && (
          <div className="p-3 rounded-lg bg-red-50 text-red-800 text-sm">{error}</div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              required
              className="w-full px-3 py-2.5 rounded-lg border border-[#E2E6E1] text-sm text-[#141916]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Home City (Optional)
            </label>
            <input
              type="text"
              value={homeCity}
              onChange={(e) => setHomeCity(e.target.value)}
              maxLength={100}
              placeholder="e.g. Bengaluru, Jaipur, Kochi..."
              className="w-full px-3 py-2.5 rounded-lg border border-[#E2E6E1] text-sm text-[#141916]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Preferred Assistant Language
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as SupportedLang)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E2E6E1] text-sm text-[#141916] bg-white"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="te">తెలుగు (Telugu)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Default Travel Style
            </label>
            <select
              value={travelStyle}
              onChange={(e) => setTravelStyle(e.target.value as UserProfileRecord['travelStyle'])}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E2E6E1] text-sm text-[#141916] bg-white"
            >
              <option value="Balanced">Balanced</option>
              <option value="Heritage">Heritage</option>
              <option value="Nature">Nature</option>
              <option value="Food & Culture">Food &amp; Culture</option>
              <option value="Spiritual">Spiritual</option>
              <option value="Adventure">Adventure</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525B55] mb-1.5">
              Preferred Budget Tier
            </label>
            <select
              value={budgetTier}
              onChange={(e) => setBudgetTier(e.target.value as UserProfileRecord['budgetTier'])}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E2E6E1] text-sm text-[#141916] bg-white"
            >
              <option value="Budget">Budget</option>
              <option value="Moderate">Moderate</option>
              <option value="Luxury">Luxury</option>
            </select>
          </div>
        </div>

        <div className="pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Preferences
          </button>
        </div>
      </form>
    </div>
  );
}
