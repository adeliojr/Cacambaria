import {useCallback, useState} from 'react';
import {DirectoryVisitor, EnvironmentId, VisitRecord, Visitor} from '../types';
import {postToWebhook} from '../utils/formatters';
import {loadWebhookUrl} from '../utils/storage';
import {
  findDuplicateInDirectory,
  recordVisitPublicInFirestore,
  registerVisitorPublicInFirestore,
  searchVisitorDirectoryInFirestore,
} from '../firebase';
import {CheckInFlow} from '../components/CheckInFlow';

interface VisitorCheckInAppProps {
  isAdmin: boolean;
  onOpenManagement?: () => void;
}

/**
 * Dedicated Application 1: Caçambaria Check-in (Visitors)
 * Opens DIRECTLY on the "Você já fez seu cadastro?" question with ZERO Google login required.
 */
export function VisitorCheckInApp({
  isAdmin,
  onOpenManagement,
}: VisitorCheckInAppProps) {
  const [webhookUrl] = useState<string>(() => loadWebhookUrl());

  const handleSearchDirectory = useCallback((query: string) => {
    return searchVisitorDirectoryInFirestore(query);
  }, []);

  const handleFindDuplicate = useCallback((cpf: string, whatsapp: string) => {
    return findDuplicateInDirectory(cpf, whatsapp);
  }, []);

  const handleRegisterVisitor = useCallback(
    async (
      data: Omit<Visitor, 'id' | 'createdAt' | 'lgpdAcceptedAt'>
    ): Promise<DirectoryVisitor> => {
      const created = await registerVisitorPublicInFirestore(data);
      if (webhookUrl) {
        void postToWebhook(webhookUrl, {
          type: 'cadastro',
          fullName: data.fullName,
          whatsapp: data.whatsapp,
          cpf: data.cpf,
          city: data.city,
          email: data.email,
          lgpdAccepted: true,
          createdAt: created.createdAt,
        });
      }
      return created;
    },
    [webhookUrl]
  );

  const handleRecordVisit = useCallback(
    async (
      visitor: DirectoryVisitor,
      environmentId: EnvironmentId,
      otherDetail?: string
    ): Promise<VisitRecord> => {
      const recorded = await recordVisitPublicInFirestore(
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
    },
    [webhookUrl]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F5] text-[#171614]">
      {/* Clean Visitor Header — ZERO Google login and ZERO management controls */}
      <header className="sticky top-0 z-30 bg-[#F9F8F5]/95 backdrop-blur-md border-b border-[#E6E3DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <span className="font-serif text-2xl font-medium tracking-tight text-[#171614] whitespace-nowrap shrink-0">
            Caçambaria
          </span>
          <span className="text-xs text-[#78746C] whitespace-nowrap">
            Recepção de visitantes
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <CheckInFlow
          onSearchDirectory={handleSearchDirectory}
          onFindDuplicate={handleFindDuplicate}
          onRegisterVisitor={handleRegisterVisitor}
          onRecordVisit={handleRecordVisit}
        />
      </main>

      <footer className="border-t border-[#E6E3DC] bg-[#F9F8F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#78746C]">
          <span>
            Caçambaria · Biblioteca Eu Passarinho · Cinema na Laje · Estúdio
            Wilson Moraes · Passarinhando Café
          </span>
          {/* Shown ONLY if a verified admin is already signed in during dual-route preview */}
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
