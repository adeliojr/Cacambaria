import {useEffect, useState} from 'react';
import {User} from 'firebase/auth';
import {AppMode} from './types';
import {
  checkIsAdmin,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuth,
} from './firebase';
import {AuthGate} from './components/AuthGate';
import {VisitorCheckInApp} from './apps/VisitorCheckInApp';
import {ManagementApp} from './apps/ManagementApp';

function getForcedEnvMode(): AppMode | null {
  const raw = String(import.meta.env.VITE_APP_MODE || '')
    .trim()
    .toLowerCase();
  if (raw === 'checkin') return 'checkin';
  if (raw === 'gestao') return 'gestao';
  return null;
}

function resolveModeFromUrl(): AppMode {
  if (typeof window === 'undefined') return 'checkin';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path.startsWith('/gestao') || hash.includes('gestao')) {
    return 'gestao';
  }
  return 'checkin';
}

export default function App() {
  const forcedMode = getForcedEnvMode();
  const [routeMode, setRouteMode] = useState<AppMode>(
    () => forcedMode ?? resolveModeFromUrl()
  );

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authFatalError, setAuthFatalError] = useState<Error | null>(null);

  if (authFatalError) {
    throw authFatalError;
  }

  const activeMode: AppMode = forcedMode ?? routeMode;

  useEffect(() => {
    if (forcedMode) return;
    const handleRouteChange = () => {
      setRouteMode(resolveModeFromUrl());
    };
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, [forcedMode]);

  useEffect(() => {
    document.title =
      activeMode === 'gestao'
        ? 'Caçambaria Gestão — Painel do Atelier'
        : 'Caçambaria — Check-in de Visitantes';
  }, [activeMode]);

  useEffect(() => {
    const unsubscribe = subscribeAuth(async (signedInUser) => {
      setUser(signedInUser);
      if (signedInUser) {
        try {
          const adminFlag = await checkIsAdmin(signedInUser);
          setIsAdmin(adminFlag);
        } catch (err) {
          setAuthFatalError(
            err instanceof Error ? err : new Error(String(err))
          );
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const navigateDualMode = (target: AppMode) => {
    if (forcedMode) return;
    setRouteMode(target);
    const isGitHubPages =
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('github.io');

    if (isGitHubPages) {
      window.location.hash = target === 'gestao' ? '#gestao' : '';
      return;
    }

    const nextUrl = target === 'gestao' ? '/gestao' : '/';
    try {
      window.history.pushState({}, '', nextUrl);
    } catch {
      window.location.hash = target === 'gestao' ? '#gestao' : '';
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('O login foi cancelado. Tente novamente quando quiser.');
      } else {
        setAuthError(
          'Não foi possível entrar com o Google. Libere pop-ups no navegador e tente novamente.'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
  };

  // App 1 (Check-in): Opens IMMEDIATELY without Google Sign-In!
  if (activeMode === 'checkin') {
    return (
      <VisitorCheckInApp
        isAdmin={isAdmin}
        onOpenManagement={
          forcedMode ? undefined : () => navigateDualMode('gestao')
        }
      />
    );
  }

  // App 2 (Gestão da Carol): Protected behind Google Sign-In + Admin check
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F9F8F5] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-serif text-2xl text-[#171614]">
            Caçambaria Gestão
          </p>
          <p className="text-xs text-[#5C5953]">Verificando acesso...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        mode="gestao"
        onSignIn={handleGoogleSignIn}
        isSigningIn={isSigningIn}
        errorMessage={authError}
      />
    );
  }

  return (
    <ManagementApp
      user={user}
      isAdmin={isAdmin}
      onSignOut={handleSignOut}
      onOpenCheckIn={forcedMode ? undefined : () => navigateDualMode('checkin')}
    />
  );
}
