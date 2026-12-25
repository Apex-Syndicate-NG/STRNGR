import { useState } from 'react';
import { Menu, User, X } from 'lucide-react';
import { avatarGradientClass } from '../lib/constants';
import { BrandLogo } from './BrandLogo';
import type { AppView, UserProfile } from '../types/strngr';

interface NavbarProps {
  currentView: AppView;
  isAuthenticated: boolean;
  profile: UserProfile | null;
  fallbackName?: string | null;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onOpenAccountSettings: () => void;
  onStartChatting: () => void;
}

export function Navbar({
  currentView,
  isAuthenticated,
  profile,
  fallbackName,
  onNavigate,
  onOpenAuth,
  onOpenAccountSettings,
  onStartChatting,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  const handleAccountClick = () => {
    setMobileOpen(false);
    onOpenAccountSettings();
  };

  const usernameLabel = profile?.handle
    ? `@${profile.handle}`
    : profile?.displayName || fallbackName || 'Account';
  const avatarInitial = (profile?.displayName?.[0] || fallbackName?.[0] || 'U').toUpperCase();

  return (
    <header className="sticky top-0 z-40 w-full bg-[#080812]/80 backdrop-blur-xl border-b border-violet-300/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Brand mark + single-line wordmark */}
        <button
          onClick={() => handleNav('landing')}
          className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
          aria-label="STRNGR Home"
        >
          <BrandLogo size="sm" showWordmark />
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          {isAuthenticated && profile ? (
            <>
              <button
                onClick={() => handleNav('landing')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  currentView === 'landing'
                    ? 'text-white border-b border-cyan-400'
                    : 'hover:text-white'
                }`}
              >
                Home
              </button>
              <button
                onClick={() => handleNav('chat')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  currentView === 'chat'
                    ? 'text-white border-b border-cyan-400'
                    : 'hover:text-white'
                }`}
              >
                Random Chat
              </button>
              <button
                onClick={() => handleNav('rooms')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  currentView === 'rooms'
                    ? 'text-white border-b border-cyan-400'
                    : 'hover:text-white'
                }`}
              >
                Group Rooms
              </button>
              <button
                onClick={() => handleNav('dashboard')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  currentView === 'dashboard'
                    ? 'text-white border-b border-cyan-400'
                    : 'hover:text-white'
                }`}
              >
                Dashboard
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => handleNav('landing')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  currentView === 'landing'
                    ? 'text-white border-b border-cyan-400'
                    : 'hover:text-white'
                }`}
              >
                Home
              </button>
              <button
                onClick={() => handleNav('landing', 'about')}
                className="whitespace-nowrap shrink-0 hover:text-white transition-colors cursor-pointer"
              >
                About
              </button>
              <button
                onClick={() => handleNav('landing', 'safety')}
                className="whitespace-nowrap shrink-0 hover:text-white transition-colors cursor-pointer"
              >
                Safety
              </button>
            </>
          )}
        </nav>

        {/* Zone 3: Sign In / Sign Up (or signed-in username -> Account Settings) on the left of Start Chatting */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={handleAccountClick}
              title="Open Account Settings"
              className="inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-violet-300/20 hover:border-cyan-400/45 text-sm font-medium text-slate-100 hover:text-white transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <span
                className={`h-6 w-6 rounded-lg bg-gradient-to-br ${avatarGradientClass(
                  profile?.avatarColor || 'violet'
                )} flex items-center justify-center font-display text-xs font-bold text-white shrink-0`}
              >
                {avatarInitial}
              </span>
              <span className="max-w-[140px] truncate">{usernameLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-violet-300/25 hover:border-cyan-400/50 text-sm font-medium text-slate-100 hover:text-white transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <User className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>Sign In / Sign Up</span>
            </button>
          )}

          <button
            onClick={onStartChatting}
            className="px-4 py-2 rounded-xl strngr-gradient-btn text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            Start Chatting
          </button>
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-violet-300/10 bg-[#0b0b19]/98 backdrop-blur-xl px-4 py-4 space-y-1">
          {isAuthenticated && profile ? (
            <>
              <button
                onClick={() => handleNav('landing')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                Home
              </button>
              <button
                onClick={() => handleNav('chat')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                Random Chat
              </button>
              <button
                onClick={() => handleNav('rooms')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                Group Rooms
              </button>
              <button
                onClick={() => handleNav('dashboard')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                Dashboard
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => handleNav('landing')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                Home
              </button>
              <button
                onClick={() => handleNav('landing', 'about')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                About
              </button>
              <button
                onClick={() => handleNav('landing', 'safety')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/5 cursor-pointer"
              >
                Safety
              </button>
            </>
          )}

          <div className="pt-2 space-y-2">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleAccountClick}
                className="w-full py-2.5 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-violet-300/20 text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <span
                  className={`h-6 w-6 rounded-lg bg-gradient-to-br ${avatarGradientClass(
                    profile?.avatarColor || 'violet'
                  )} flex items-center justify-center font-display text-xs font-bold text-white shrink-0`}
                >
                  {avatarInitial}
                </span>
                <span className="truncate">{usernameLabel}</span>
                <span className="text-xs text-slate-400">· Settings</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth('login');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-violet-300/25 text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <User className="w-4 h-4 text-cyan-300" />
                Sign In / Sign Up
              </button>
            )}

            <button
              onClick={() => {
                setMobileOpen(false);
                onStartChatting();
              }}
              className="w-full py-3 rounded-xl strngr-gradient-btn text-white text-sm font-semibold cursor-pointer"
            >
              Start Chatting
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
