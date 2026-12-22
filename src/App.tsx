import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { ChatWorkspace } from './components/ChatWorkspace';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer, type LegalTopic } from './components/Footer';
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

  const needsOnboarding = Boolean(user && profileLoaded && !profile);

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
    setView(target);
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

  if (!authReady || (user && !profileLoaded)) {
    return (
      <div className="min-h-screen bg-[#080812] text-slate-300 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
        <p className="text-xs text-slate-500">Loading STRNGR...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080812] text-slate-100 flex flex-col">
      <Navbar
        currentView={view}
        isAuthenticated={Boolean(user)}
        profile={profile}
        onNavigate={handleNavigate}
        onOpenAuth={(mode) => openAuth(mode)}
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
          <DashboardView />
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
    </div>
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
