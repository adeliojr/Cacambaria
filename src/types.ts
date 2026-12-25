export type EnvironmentId =
  | 'biblioteca-eu-passarinho'
  | 'cinema-na-laje'
  | 'estudio-wilson-moraes'
  | 'passarinhando-cafe'
  | 'outros';

export interface EnvironmentOption {
  id: EnvironmentId;
  name: string;
  shortName: string;
  description: string;
  image?: string;
  accentColor: string;
}

export interface Visitor {
  id: string;
  fullName: string;
  whatsapp: string;
  cpf: string;
  city: string;
  email: string;
  lgpdAccepted: boolean;
  lgpdAcceptedAt: string;
  createdAt: string;
}

export interface VisitRecord {
  id: string;
  visitorId: string;
  visitorName: string;
  visitorWhatsapp: string;
  visitorCpf: string;
  visitorCity: string;
  visitorEmail: string;
  environmentId: EnvironmentId;
  environmentName: string;
  otherDetail?: string;
  timestamp: string; // ISO string
  dateFormatted: string; // DD/MM/AAAA
  timeFormatted: string; // HH:MM:SS
  syncedToWebhook?: boolean;
}

export type AppView = 'checkin' | 'ambientes' | 'cadastros' | 'qrcode';

export type PeriodFilter = 'hoje' | '7dias' | '30dias' | 'tudo';

export interface SearchMatch {
  visitor: Visitor;
  score: number;
  matchedFields: string[];
  visitCount: number;
}
