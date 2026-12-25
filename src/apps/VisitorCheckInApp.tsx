import {useEffect, useState} from 'react';
import {User} from 'firebase/auth';
import {LogOut} from 'lucide-react';
import {EnvironmentId, VisitRecord, Visitor} from '../types';
import {postToWebhook} from '../utils/formatters';
import {loadWebhookUrl} from '../utils/storage';
import {
  createVisitInFirestore,
  createVisitorInFirestore,
  subscribeVisitors,
  subscribeVisits,
} from '../firebase';
import {CheckInFlow} from '../components/CheckInFlow';

interface VisitorCheckInAppProps {
  user: User;
  isAdmin: boolean;
  onSignOut: () => void;
  onOpenManagement?: () => void;
}

/**
 * Dedicated Application 1: Caçambaria Check-in (Visitors)
 * Strictly contains ONLY the visitor check-in flow with zero management UI.
 */
export function VisitorCheckInApp({
  user,
  isAdmin,
  onSignOut,
  onOpenManagement,
}: VisitorCheckInAppProps) {
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);
  const [webhookUrl] = useState<string>(() => loadWebhookUrl());

  if (firestoreError) {
    throw firestoreError;
  }

  const uid = user.uid;

  useEffect(() => {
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
  }, [uid, isAdmin]);

  const handleRegisterVisitor = async (
    data: Omit<Visitor, 'id' | 'createdAt' | 'lgpdAcceptedAt'>
  ): Promise<Visitor> => {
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

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F5] text-[#171614]">
      {/* Pure Visitor Header — ZERO management tabs or admin controls */}
      <header className="sticky top-0 z-30 bg-[#F9F8F5]/95 backdrop-blur-md border-b border-[#E6E3DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <span className="font-serif text-2xl font-medium tracking-tight text-[#171614] whitespace-nowrap shrink-0">
            Caçambaria
          </span>

          <span className="hidden sm:inline text-xs text-[#78746C] whitespace-nowrap">
            Recepção de visitantes
          </span>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#171614] border border-[#D4CFC4] rounded-xl hover:border-[#144D3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sair
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {isLoadingData ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 h-[320px] lg:h-[560px] rounded-2xl border border-[#E6E3DC] bg-[#ECEAE3]/60 animate-pulse" />
            <div className="lg:col-span-7 h-[320px] lg:h-[560px] rounded-2xl border border-[#E6E3DC] bg-white p-8 space-y-6">
              <div className="h-4 w-40 rounded bg-[#ECEAE3] animate-pulse" />
              <div className="h-10 w-3/4 rounded bg-[#ECEAE3] animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6">
                <div className="h-28 rounded-xl bg-[#ECEAE3]/70 animate-pulse" />
                <div className="h-28 rounded-xl bg-[#ECEAE3]/70 animate-pulse" />
              </div>
            </div>
          </div>
        ) : (
          <CheckInFlow
            visitors={visitors}
            visits={visits}
            onRegisterVisitor={handleRegisterVisitor}
            onRecordVisit={handleRecordVisit}
            isKioskMode={true}
          />
        )}
      </main>

      <footer className="border-t border-[#E6E3DC] bg-[#F9F8F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#78746C]">
          <span>
            Caçambaria · Biblioteca Eu Passarinho · Cinema na Laje · Estúdio
            Wilson Moraes · Passarinhando Café
          </span>
          {/* Discreet link shown ONLY to verified admins in dual-route preview mode; never rendered for visitors or when VITE_APP_MODE=checkin */}
          {isAdmin && onOpenManagement && (
            <button
              type="button"
              onClick={onOpenManagement}
              className="text-[#144D3A] font-medium hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
            >
              Abrir app de Gestão →
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
