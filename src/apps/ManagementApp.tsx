import {useEffect, useMemo, useState} from 'react';
import {User} from 'firebase/auth';
import {
  BarChart3,
  Lock,
  LogOut,
  QrCode,
  Trophy,
  Users,
} from 'lucide-react';
import {
  AdminEmailEntry,
  ManagementView,
  VisitRecord,
  Visitor,
} from '../types';
import {loadWebhookUrl, saveWebhookUrl} from '../utils/storage';
import {
  addAdminEmailInFirestore,
  deleteVisitInFirestore,
  deleteVisitorAndVisitsInFirestore,
  removeAdminEmailInFirestore,
  seedDemoDataInFirestore,
  subscribeAdminEmails,
  subscribeVisitorsAdmin,
  subscribeVisitsAdmin,
} from '../firebase';
import {AnalyticsView} from '../components/AnalyticsView';
import {TopVisitorsView} from '../components/TopVisitorsView';
import {ContactsView} from '../components/ContactsView';
import {QrCodePosterView} from '../components/QrCodePosterView';
import {ExportModal} from '../components/ExportModal';

const MANAGEMENT_NAV_ITEMS: {id: ManagementView; label: string}[] = [
  {id: 'ambientes', label: 'Ambientes'},
  {id: 'frequentadores', label: 'Frequentadores'},
  {id: 'cadastros', label: 'Cadastros'},
  {id: 'qrcode', label: 'QR Code'},
];

interface ManagementAppProps {
  user: User;
  isAdmin: boolean;
  onSignOut: () => void;
  onOpenCheckIn?: () => void;
}

/**
 * Dedicated Application 2: Caçambaria Gestão (Carol & Authorized Team)
 * Protected by Google Auth + Admin allowlist; joins full unmasked PII from /visitors onto /visits.
 */
export function ManagementApp({
  user,
  isAdmin,
  onSignOut,
  onOpenCheckIn,
}: ManagementAppProps) {
  const [view, setView] = useState<ManagementView>('ambientes');
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [rawVisits, setRawVisits] = useState<VisitRecord[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailEntry[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);
  const [webhookUrl, setWebhookUrl] = useState<string>(() => loadWebhookUrl());
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  if (firestoreError) {
    throw firestoreError;
  }

  const uid = user.uid;

  useEffect(() => {
    if (!isAdmin) {
      setIsLoadingData(false);
      return;
    }

    setIsLoadingData(true);
    let visitorsLoaded = false;
    let visitsLoaded = false;
    const markDone = () => {
      if (visitorsLoaded && visitsLoaded) {
        setIsLoadingData(false);
      }
    };

    const unsubVisitors = subscribeVisitorsAdmin(
      (list) => {
        setVisitors(list);
        visitorsLoaded = true;
        markDone();
      },
      (err) => setFirestoreError(err)
    );

    const unsubVisits = subscribeVisitsAdmin(
      (list) => {
        setRawVisits(list);
        visitsLoaded = true;
        markDone();
      },
      (err) => setFirestoreError(err)
    );

    const unsubAdmins = subscribeAdminEmails(
      (list) => setAdminEmails(list),
      (err) => setFirestoreError(err)
    );

    return () => {
      unsubVisitors();
      unsubVisits();
      unsubAdmins();
    };
  }, [uid, isAdmin]);

  // Enrich visits with full unmasked contact info from /visitors for Carol's tables, rankings & CSV exports
  const visits = useMemo(() => {
    const byId = new Map(visitors.map((v) => [v.id, v]));
    return rawVisits.map((visit) => {
      const fullVisitor = byId.get(visit.visitorId);
      if (!fullVisitor) return visit;
      return {
        ...visit,
        visitorName: fullVisitor.fullName,
        visitorWhatsapp: fullVisitor.whatsapp,
        visitorCpf: fullVisitor.cpf,
        visitorCity: fullVisitor.city,
        visitorEmail: fullVisitor.email,
      };
    });
  }, [rawVisits, visitors]);

  const showNotice = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3400);
  };

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F9F8F5] text-[#171614] flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#E6E3DC] bg-white p-8 space-y-6 text-center">
          <div className="w-12 h-12 rounded-full bg-[#F4F2EC] text-[#5C5953] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-serif text-2xl font-medium text-[#171614]">
              Acesso restrito à gestão
            </h1>
            <p className="text-sm text-[#5C5953] leading-relaxed">
              A conta <span className="font-mono text-xs">{user.email}</span>{' '}
              não possui permissão de administração da Caçambaria. Solicite a
              liberação do seu e-mail na aba Equipe da gestão.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            {onOpenCheckIn && (
              <button
                type="button"
                onClick={onOpenCheckIn}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#144D3A] text-white text-sm font-semibold hover:bg-[#0F3D2E] transition-colors cursor-pointer"
              >
                Ir para o Check-in de visitantes
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl border border-[#D4CFC4] text-sm font-medium text-[#171614] hover:bg-[#F9F8F5] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Trocar de conta Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleDeleteVisitor = async (visitorId: string) => {
    const relatedVisitIds = rawVisits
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

  const handleAddAdminEmail = async (email: string, label: string) => {
    await addAdminEmailInFirestore(email, label);
    showNotice(`Acesso de gestão liberado para ${label}.`);
  };

  const handleRemoveAdminEmail = async (email: string) => {
    await removeAdminEmailInFirestore(email);
    showNotice(`Acesso de ${email} revogado.`);
  };

  const handleSaveWebhookUrl = (url: string) => {
    setWebhookUrl(url);
    saveWebhookUrl(url);
  };

  const handleLoadDemoData = async () => {
    try {
      await seedDemoDataInFirestore();
      showNotice('Visitas de teste salvas no Firebase.');
    } catch (err) {
      setFirestoreError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const renderMobileIcon = (id: ManagementView) => {
    switch (id) {
      case 'ambientes':
        return <BarChart3 className="w-5 h-5" aria-hidden="true" />;
      case 'frequentadores':
        return <Trophy className="w-5 h-5" aria-hidden="true" />;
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
          <button
            type="button"
            onClick={() => setView('ambientes')}
            className="font-serif text-2xl font-medium tracking-tight text-[#171614] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Caçambaria Gestão
          </button>

          <nav
            aria-label="Navegação da gestão"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {MANAGEMENT_NAV_ITEMS.map((item) => {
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

          <button
            type="button"
            onClick={() => setIsExportOpen(true)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#144D3A] rounded-xl hover:bg-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Exportar planilha
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-24 md:pb-12">
        {isLoadingData ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-2xl border border-[#E6E3DC] bg-white p-5 animate-pulse"
                />
              ))}
            </div>
            <div className="h-96 rounded-2xl border border-[#E6E3DC] bg-white animate-pulse" />
          </div>
        ) : (
          <>
            {view === 'ambientes' && (
              <AnalyticsView
                visitors={visitors}
                visits={visits}
                onGoToTopVisitors={() => setView('frequentadores')}
                onGoToQrCode={() => setView('qrcode')}
                onOpenExport={() => setIsExportOpen(true)}
                onLoadDemoData={handleLoadDemoData}
              />
            )}

            {view === 'frequentadores' && (
              <TopVisitorsView
                visitors={visitors}
                visits={visits}
                onOpenExport={() => setIsExportOpen(true)}
                onLoadDemoData={handleLoadDemoData}
              />
            )}

            {view === 'cadastros' && (
              <ContactsView
                visitors={visitors}
                visits={visits}
                adminEmails={adminEmails}
                onDeleteVisitor={handleDeleteVisitor}
                onDeleteVisit={handleDeleteVisit}
                onAddAdminEmail={handleAddAdminEmail}
                onRemoveAdminEmail={handleRemoveAdminEmail}
                onOpenExport={() => setIsExportOpen(true)}
                onLoadDemoData={handleLoadDemoData}
              />
            )}

            {view === 'qrcode' && <QrCodePosterView />}
          </>
        )}
      </main>

      <footer className="no-print border-t border-[#E6E3DC] bg-[#F9F8F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#78746C]">
          <span>Caçambaria Gestão · Banco Firebase sincronizado</span>
          <div className="flex flex-wrap items-center gap-4">
            {onOpenCheckIn && (
              <button
                type="button"
                onClick={onOpenCheckIn}
                className="text-[#144D3A] font-medium hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
              >
                Ver app de Check-in
              </button>
            )}
            <span className="truncate max-w-[200px]">{user.email}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="text-[#171614] hover:text-[#144D3A] font-medium underline underline-offset-4 whitespace-nowrap cursor-pointer"
            >
              Sair da conta
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navegação móvel da gestão"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E6E3DC]"
      >
        <div className="grid grid-cols-4 h-14">
          {MANAGEMENT_NAV_ITEMS.map((item) => {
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

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        visitors={visitors}
        visits={visits}
        webhookUrl={webhookUrl}
        onSaveWebhookUrl={handleSaveWebhookUrl}
        onNotify={showNotice}
      />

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
