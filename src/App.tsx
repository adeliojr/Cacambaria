import {useEffect, useState} from 'react';
import {User} from 'firebase/auth';
import {BarChart3, ClipboardCheck, LogOut, QrCode, Users} from 'lucide-react';
import {AppView, EnvironmentId, VisitRecord, Visitor} from './types';
import {postToWebhook} from './utils/formatters';
import {loadWebhookUrl, saveWebhookUrl} from './utils/storage';
import {
  checkIsAdmin,
  createVisitInFirestore,
  createVisitorInFirestore,
  deleteVisitInFirestore,
  deleteVisitorAndVisitsInFirestore,
  seedDemoDataInFirestore,
  signInWithGoogle,
  signOutFirebase,
  subscribeAuth,
  subscribeVisitors,
  subscribeVisits,
} from './firebase';
import {AuthGate} from './components/AuthGate';
import {CheckInFlow} from './components/CheckInFlow';
import {AnalyticsView} from './components/AnalyticsView';
import {ContactsView} from './components/ContactsView';
import {QrCodePosterView} from './components/QrCodePosterView';
import {ExportModal} from './components/ExportModal';

const ADMIN_NAV_ITEMS: {id: AppView; label: string}[] = [
  {id: 'checkin', label: 'Check-in'},
  {id: 'ambientes', label: 'Ambientes'},
  {id: 'cadastros', label: 'Cadastros'},
  {id: 'qrcode', label: 'QR Code'},
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  const [isKioskMode, setIsKioskMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('modo') === 'checkin';
  });

  const [view, setView] = useState<AppView>('checkin');
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState<string>(() => loadWebhookUrl());
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Throw fatal Firestore errors to ErrorBoundary
  if (firestoreError) {
    throw firestoreError;
  }

  useEffect(() => {
    const unsubscribe = subscribeAuth(async (signedInUser) => {
      setUser(signedInUser);
      if (signedInUser) {
        try {
          const adminFlag = await checkIsAdmin(signedInUser);
          setIsAdmin(adminFlag);
          if (!adminFlag) {
            setView('checkin');
          }
        } catch (err) {
          setFirestoreError(
            err instanceof Error ? err : new Error(String(err))
          );
        }
      } else {
        setIsAdmin(false);
        setVisitors([]);
        setVisits([]);
        setIsLoadingData(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !user || !uid) return;
    setIsLoadingData(true);

    let visitorsLoaded = false;
    let visitsLoaded = false;
    const markDone = () => {
      if (visitorsLoaded && visitsLoaded) {
        setIsLoadingData(false);
      }
    };

    const unsubVisitors = subscribeVisitors(
      user,
      isAdmin,
      (list) => {
        setVisitors(list);
        visitorsLoaded = true;
        markDone();
      },
      (err) => setFirestoreError(err)
    );

    const unsubVisits = subscribeVisits(
      user,
      isAdmin,
      (list) => {
        setVisits(list);
        visitsLoaded = true;
        markDone();
      },
      (err) => setFirestoreError(err)
    );

    return () => {
      unsubVisitors();
      unsubVisits();
    };
  }, [authReady, uid, isAdmin]);

  const showNotice = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3400);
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
    setView('checkin');
  };

  const handleRegisterVisitor = async (
    data: Omit<Visitor, 'id' | 'createdAt' | 'lgpdAcceptedAt'>
  ): Promise<Visitor> => {
    if (!user) {
      throw new Error('Usuário não autenticado.');
    }
    const created = await createVisitorInFirestore(user, data);

    if (webhookUrl) {
      void postToWebhook(webhookUrl, {
        type: 'cadastro',
        ...created,
      });
    }

    return created;
  };

  const handleRecordVisit = async (
    visitor: Visitor,
    environmentId: EnvironmentId,
    otherDetail?: string
  ): Promise<VisitRecord> => {
    if (!user) {
      throw new Error('Usuário não autenticado.');
    }
    const recorded = await createVisitInFirestore(
      user,
      visitor,
      environmentId,
      otherDetail
    );

    if (webhookUrl) {
      void postToWebhook(webhookUrl, {
        type: 'visita',
        dateFormatted: recorded.dateFormatted,
        timeFormatted: recorded.timeFormatted,
        visitorName: recorded.visitorName,
        visitorWhatsapp: recorded.visitorWhatsapp,
        visitorCpf: recorded.visitorCpf,
        visitorCity: recorded.visitorCity,
        visitorEmail: recorded.visitorEmail,
        environmentName: recorded.environmentName,
        otherDetail: recorded.otherDetail ?? '',
      });
    }

    return recorded;
  };

  const handleDeleteVisitor = async (visitorId: string) => {
    const relatedVisitIds = visits
      .filter((v) => v.visitorId === visitorId)
      .map((v) => v.id);
    try {
      await deleteVisitorAndVisitsInFirestore(visitorId, relatedVisitIds);
      showNotice('Cadastro removido do Firebase.');
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleDeleteVisit = async (visitId: string) => {
    try {
      await deleteVisitInFirestore(visitId);
      showNotice('Registro de visita removido.');
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleSaveWebhookUrl = (url: string) => {
    setWebhookUrl(url);
    saveWebhookUrl(url);
  };

  const handleLoadDemoData = async () => {
    if (!user || !isAdmin) return;
    try {
      await seedDemoDataInFirestore(user);
      showNotice('5 visitas de teste salvas no Firebase.');
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F9F8F5] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-serif text-2xl text-[#171614]">Caçambaria</p>
          <p className="text-xs text-[#5C5953]">Conectando ao Firebase...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onSignIn={handleGoogleSignIn}
        isSigningIn={isSigningIn}
        errorMessage={authError}
      />
    );
  }

  const showAdminNavigation = isAdmin && !isKioskMode;

  const renderMobileIcon = (id: AppView) => {
    switch (id) {
      case 'checkin':
        return <ClipboardCheck className="w-5 h-5" aria-hidden="true" />;
      case 'ambientes':
        return <BarChart3 className="w-5 h-5" aria-hidden="true" />;
      case 'cadastros':
        return <Users className="w-5 h-5" aria-hidden="true" />;
      case 'qrcode':
        return <QrCode className="w-5 h-5" aria-hidden="true" />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F5] text-[#171614]">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="no-print sticky top-0 z-30 bg-[#F9F8F5]/95 backdrop-blur-md border-b border-[#E6E3DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => {
              if (isAdmin) setIsKioskMode(false);
              setView('checkin');
            }}
            className="font-serif text-2xl font-medium tracking-tight text-[#171614] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Caçambaria
          </button>

          {/* Zone 2: 4 concise single-line text navigation links (Admin only) */}
          {showAdminNavigation ? (
            <nav
              aria-label="Navegação principal"
              className="hidden md:flex items-center gap-7 text-sm font-medium"
            >
              {ADMIN_NAV_ITEMS.map((item) => {
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[#144D3A] text-[#171614]'
                        : 'border-transparent text-[#5C5953] hover:text-[#171614]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <div className="hidden md:block" />
          )}

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {isAdmin ? (
              isKioskMode ? (
                <button
                  type="button"
                  onClick={() => setIsKioskMode(false)}
                  className="px-4 py-2 text-xs font-medium text-[#171614] border border-[#D4CFC4] rounded-xl hover:border-[#144D3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Abrir painel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsExportOpen(true)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#144D3A] rounded-xl hover:bg-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Exportar planilha
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#171614] border border-[#D4CFC4] rounded-xl hover:border-[#144D3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sair
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 ${
          showAdminNavigation ? 'pb-24 md:pb-12' : 'pb-12'
        }`}
      >
        {isLoadingData ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 h-[360px] lg:h-[560px] rounded-2xl border border-[#E6E3DC] bg-[#ECEAE3]/60 animate-pulse" />
            <div className="lg:col-span-7 h-[360px] lg:h-[560px] rounded-2xl border border-[#E6E3DC] bg-white p-8 space-y-6">
              <div className="h-4 w-40 rounded bg-[#ECEAE3] animate-pulse" />
              <div className="h-10 w-3/4 rounded bg-[#ECEAE3] animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6">
                <div className="h-28 rounded-xl bg-[#ECEAE3]/70 animate-pulse" />
                <div className="h-28 rounded-xl bg-[#ECEAE3]/70 animate-pulse" />
              </div>
            </div>
          </div>
        ) : (
          <>
            {view === 'checkin' && (
              <CheckInFlow
                visitors={visitors}
                visits={visits}
                onRegisterVisitor={handleRegisterVisitor}
                onRecordVisit={handleRecordVisit}
                isKioskMode={isKioskMode}
              />
            )}

            {isAdmin && view === 'ambientes' && (
              <AnalyticsView
                visitors={visitors}
                visits={visits}
                onGoToCheckIn={() => setView('checkin')}
                onOpenExport={() => setIsExportOpen(true)}
                onLoadDemoData={handleLoadDemoData}
              />
            )}

            {isAdmin && view === 'cadastros' && (
              <ContactsView
                visitors={visitors}
                visits={visits}
                onDeleteVisitor={handleDeleteVisitor}
                onDeleteVisit={handleDeleteVisit}
                onOpenExport={() => setIsExportOpen(true)}
                onLoadDemoData={handleLoadDemoData}
              />
            )}

            {isAdmin && view === 'qrcode' && <QrCodePosterView />}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer with Account & Sign Out */}
      <footer className="no-print border-t border-[#E6E3DC] bg-[#F9F8F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#78746C]">
          <span>
            Caçambaria · Banco sincronizado no Firebase Firestore
          </span>
          <div className="flex items-center gap-4">
            <span className="truncate max-w-[220px]">{user.email}</span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-[#171614] hover:text-[#144D3A] font-medium underline underline-offset-4 whitespace-nowrap cursor-pointer"
            >
              Sair da conta
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (Admin only, thumb-zone nav) */}
      {showAdminNavigation && (
        <nav
          aria-label="Navegação móvel"
          className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E6E3DC]"
        >
          <div className="grid grid-cols-4 h-14">
            {ADMIN_NAV_ITEMS.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active ? 'text-[#144D3A] font-semibold' : 'text-[#78746C]'
                  }`}
                >
                  {renderMobileIcon(item.id)}
                  <span className="text-[10px] tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Spreadsheet Export & Optional Webhook Modal (Admin only) */}
      {isAdmin && (
        <ExportModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          visitors={visitors}
          visits={visits}
          webhookUrl={webhookUrl}
          onSaveWebhookUrl={handleSaveWebhookUrl}
          onNotify={showNotice}
        />
      )}

      {/* Non-blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-50 rounded-xl bg-[#171614] text-[#F9F8F5] px-4 py-3 text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
