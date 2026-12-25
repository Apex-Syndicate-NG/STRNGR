import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AuthModal } from './components/AuthModal';
import { ChatWorkspace } from './components/ChatWorkspace';
import { DashboardView, type DashboardTab } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer, type LegalTopic } from './components/Footer';
import { IntroSplash } from './components/IntroSplash';
import { LandingPage } from './components/LandingPage';
import { LegalModal } from './components/LegalModal';
import { Navbar } from './components/Navbar';
import { OnboardingFlow } from './components/OnboardingFlow';
import { RoomChatView } from './components/RoomChatView';
import { AuthProvider, useAuth } from './context/AuthContext';
import type { AppView } from './types/strngr';

function StrngrAppShell() {
  const { user, profile, authReady, profileLoaded } = useAuth();
  const [view, setView] = useState<AppView>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [pendingView, setPendingView] = useState<AppView | null>(null);
  const [legalTopic, setLegalTopic] = useState<LegalTopic | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>('profile');
  const [dashboardTabTick, setDashboardTabTick] = useState(0);

  const appReady = authReady && (!user || profileLoaded);
  const needsOnboarding = Boolean(user && profileLoaded && !profile);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    if (user && profile && pendingView) {
      setView(pendingView);
      setPendingView(null);
    }
  }, [user, profile, pendingView]);

  const openAuth = (mode: 'login' | 'signup', targetView?: AppView) => {
    setAuthModalMode(mode);
    if (targetView) setPendingView(targetView);
    setAuthModalOpen(true);
  };

  const handleNavigate = (target: AppView, sectionId?: string) => {
    if (target === 'landing') {
      setView('landing');
      if (sectionId) {
        setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (!user) {
      openAuth('signup', target);
      return;
    }
    if (target === 'dashboard') {
      setDashboardTab('profile');
      setDashboardTabTick((t) => t + 1);
    }
    setView(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAccountSettings = () => {
    if (!user) {
      openAuth('login', 'dashboard');
      return;
    }
    setDashboardTab('account');
    setDashboardTabTick((t) => t + 1);
    setView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartChatting = () => {
    if (!user) {
      openAuth('signup', 'chat');
      return;
    }
    setView('chat');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {appReady && (
        <motion.div
          initial={{ opacity: showSplash ? 0 : 1, scale: showSplash ? 0.985 : 1 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen bg-[#080812] text-slate-100 flex flex-col"
        >
          <Navbar
            currentView={view}
            isAuthenticated={Boolean(user)}
            profile={profile}
            fallbackName={user?.displayName || user?.email?.split('@')[0] || null}
            onNavigate={handleNavigate}
            onOpenAuth={(mode) => openAuth(mode)}
            onOpenAccountSettings={handleOpenAccountSettings}
            onStartChatting={handleStartChatting}
          />

          <main className="flex-1">
            {needsOnboarding ? (
              <OnboardingFlow
                onComplete={() => {
                  setView(pendingView || 'chat');
                  setPendingView(null);
                }}
              />
            ) : view === 'landing' ? (
              <LandingPage
                onStartChatting={handleStartChatting}
                onExploreRooms={() => handleNavigate('rooms')}
                onOpenAuth={(mode) => openAuth(mode, 'chat')}
              />
            ) : view === 'chat' ? (
              <ChatWorkspace onOpenRooms={() => setView('rooms')} />
            ) : view === 'rooms' ? (
              <RoomChatView />
            ) : (
              <DashboardView initialTab={dashboardTab} tabRequestTick={dashboardTabTick} />
            )}
          </main>

          {(view === 'landing' || needsOnboarding) && (
            <Footer
              onOpenLegal={setLegalTopic}
              onStartChatting={handleStartChatting}
            />
          )}

          <AuthModal
            open={authModalOpen}
            initialMode={authModalMode}
            onClose={() => setAuthModalOpen(false)}
            onSuccess={() => {
              if (pendingView && profile) {
                setView(pendingView);
                setPendingView(null);
              }
            }}
          />

          <LegalModal topic={legalTopic} onClose={() => setLegalTopic(null)} />
        </motion.div>
      )}

      {showSplash && (
        <IntroSplash readyToExit={appReady} onComplete={handleSplashComplete} />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StrngrAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
