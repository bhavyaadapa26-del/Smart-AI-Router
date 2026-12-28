import { useState } from 'react';
import { Loader2, Compass } from 'lucide-react';
import { signInWithGoogle } from '../services/firebase.ts';
import type { AppPage } from '../types.ts';

interface AuthPageProps {
  onSuccess: () => void;
  onNavigate: (page: AppPage) => void;
}

export function AuthPage({ onSuccess, onNavigate }: AuthPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccess();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (message.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed before completing.');
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[72vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-white border border-[#E2E6E1] rounded-2xl p-8">
        <div className="w-11 h-11 rounded-xl bg-[#144C3B]/10 text-[#144C3B] flex items-center justify-center mb-5">
          <Compass className="w-5 h-5" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-[#141916] tracking-tight mb-2">
          Sign in or register
        </h1>
        <p className="text-sm text-[#525B55] leading-relaxed mb-6">
          Continue with your Google account to save flexible trips, bookmark destinations across India, and sync your language preferences.
        </p>

        {error && (
          <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={loading}
          className="w-full py-3 px-4 rounded-xl bg-[#144C3B] text-white text-sm font-medium hover:bg-[#0F3B2E] disabled:opacity-50 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          Continue with Google
        </button>

        <p className="mt-6 text-xs text-[#525B55] text-center">
          Prefer to browse without signing in?{' '}
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-[#144C3B] font-medium underline cursor-pointer"
          >
            Explore India now
          </button>
        </p>
      </div>
    </div>
  );
}
