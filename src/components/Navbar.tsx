import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppPage } from '../types.ts';

interface NavbarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  user: User | null;
}

const PRIMARY_LINKS: Array<{ label: string; page: AppPage }> = [
  { label: 'Explore India', page: 'explore' },
  { label: 'Route Planner', page: 'route' },
  { label: 'Food & Markets', page: 'food-markets' },
  { label: 'Assistant', page: 'assistant' },
  { label: 'My Trips', page: 'trips' },
];

export function Navbar({ currentPage, onNavigate, user }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const go = (page: AppPage) => {
    setMobileOpen(false);
    onNavigate(page);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#F7F8F6]/92 backdrop-blur-md border-b border-[#E2E6E1]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="font-display text-lg font-semibold tracking-tight text-[#141916] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#144C3B] transition-colors"
        >
          Smart AI Router
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#525B55]">
          {PRIMARY_LINKS.map((link) => {
            const active = currentPage === link.page;
            return (
              <button
                key={link.page}
                type="button"
                onClick={() => go(link.page)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  active
                    ? 'text-[#144C3B] border-b border-[#144C3B]'
                    : 'hover:text-[#141916]'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go(user ? 'profile' : 'auth')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-medium rounded-lg bg-[#144C3B] text-white hover:bg-[#0F3B2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user ? 'Profile' : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-lg text-[#141916] hover:bg-[#E2E6E1]/50 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-white border-b border-[#E2E6E1] px-4 py-3 space-y-1">
          {PRIMARY_LINKS.map((link) => (
            <button
              key={link.page}
              type="button"
              onClick={() => go(link.page)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentPage === link.page
                  ? 'bg-[#144C3B]/8 text-[#144C3B]'
                  : 'text-[#141916] hover:bg-[#F7F8F6]'
              }`}
            >
              {link.label}
            </button>
          ))}
          <div className="pt-2 border-t border-[#E2E6E1] mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => go('saved')}
              className="flex-1 px-3 py-2.5 rounded-lg text-sm font-medium border border-[#E2E6E1] text-[#141916]"
            >
              Saved Places
            </button>
            <button
              type="button"
              onClick={() => go(user ? 'profile' : 'auth')}
              className="flex-1 px-3 py-2.5 rounded-lg text-sm font-medium bg-[#144C3B] text-white"
            >
              {user ? 'Profile' : 'Sign In'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
