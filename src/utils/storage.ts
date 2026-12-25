import {VisitRecord, Visitor} from '../types';

const VISITORS_KEY = 'cacambaria_visitors_v1';
const VISITS_KEY = 'cacambaria_visits_v1';
const WEBHOOK_KEY = 'cacambaria_webhook_url_v1';

export function loadVisitors(): Visitor[] {
  try {
    const raw = localStorage.getItem(VISITORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVisitors(visitors: Visitor[]): void {
  try {
    localStorage.setItem(VISITORS_KEY, JSON.stringify(visitors));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadVisits(): VisitRecord[] {
  try {
    const raw = localStorage.getItem(VISITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVisits(visits: VisitRecord[]): void {
  try {
    localStorage.setItem(VISITS_KEY, JSON.stringify(visits));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadWebhookUrl(): string {
  try {
    return localStorage.getItem(WEBHOOK_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveWebhookUrl(url: string): void {
  try {
    localStorage.setItem(WEBHOOK_KEY, url.trim());
  } catch {
    // Ignore storage errors
  }
}

export function createDemoRecords(): {visitors: Visitor[]; visits: VisitRecord[]} {
  const now = new Date();
  const makeDate = (daysAgo: number, hour: number, minute: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, minute, 14, 0);
    return {
      iso: d.toISOString(),
      dateFormatted: d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
      timeFormatted: d.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
    };
  };

  const visitors: Visitor[] = [
    {
      id: 'demo-v1',
      fullName: 'Marina Alves Ribeiro',
      whatsapp: '(11) 98412-3301',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'marina.ribeiro@exemplo.com.br',
      lgpdAccepted: true,
      lgpdAcceptedAt: makeDate(12, 10, 15).iso,
      createdAt: makeDate(12, 10, 15).iso,
    },
    {
      id: 'demo-v2',
      fullName: 'João Pedro Nascimento',
      whatsapp: '(19) 99120-8844',
      cpf: '529.982.247-25',
      city: 'Campinas',
      email: 'joaopedro.n@exemplo.com.br',
      lgpdAccepted: true,
      lgpdAcceptedAt: makeDate(8, 15, 40).iso,
      createdAt: makeDate(8, 15, 40).iso,
    },
    {
      id: 'demo-v3',
      fullName: 'Clara Mendes Ferreira',
      whatsapp: '(11) 97231-6509',
      cpf: '111.444.777-35',
      city: 'São Paulo',
      email: 'clara.mendes@exemplo.com.br',
      lgpdAccepted: true,
      lgpdAcceptedAt: makeDate(5, 19, 5).iso,
      createdAt: makeDate(5, 19, 5).iso,
    },
    {
      id: 'demo-v4',
      fullName: 'Rafael Costa Oliveira',
      whatsapp: '(21) 99654-1120',
      cpf: '842.735.190-02',
      city: 'Niterói',
      email: 'rafael.costa@exemplo.com.br',
      lgpdAccepted: true,
      lgpdAcceptedAt: makeDate(2, 14, 22).iso,
      createdAt: makeDate(2, 14, 22).iso,
    },
    {
      id: 'demo-v5',
      fullName: 'Beatriz Duarte Lima',
      whatsapp: '(11) 96340-7782',
      cpf: '619.284.530-91',
      city: 'Guarulhos',
      email: 'bia.duarte@exemplo.com.br',
      lgpdAccepted: true,
      lgpdAcceptedAt: makeDate(0, 11, 10).iso,
      createdAt: makeDate(0, 11, 10).iso,
    },
  ];

  const byId = new Map(visitors.map((v) => [v.id, v]));
  const buildVisit = (
    id: string,
    visitorId: string,
    environmentId: VisitRecord['environmentId'],
    environmentName: string,
    daysAgo: number,
    hour: number,
    minute: number,
    otherDetail?: string
  ): VisitRecord => {
    const v = byId.get(visitorId)!;
    const dt = makeDate(daysAgo, hour, minute);
    return {
      id,
      visitorId: v.id,
      visitorName: v.fullName,
      visitorWhatsapp: v.whatsapp,
      visitorCpf: v.cpf,
      visitorCity: v.city,
      visitorEmail: v.email,
      environmentId,
      environmentName,
      otherDetail,
      timestamp: dt.iso,
      dateFormatted: dt.dateFormatted,
      timeFormatted: dt.timeFormatted,
    };
  };

  const visits: VisitRecord[] = [
    buildVisit(
      'demo-vis-1',
      'demo-v5',
      'passarinhando-cafe',
      'Passarinhando Café',
      0,
      11,
      12
    ),
    buildVisit(
      'demo-vis-2',
      'demo-v1',
      'biblioteca-eu-passarinho',
      'Biblioteca Eu Passarinho',
      0,
      10,
      30
    ),
    buildVisit(
      'demo-vis-3',
      'demo-v3',
      'cinema-na-laje',
      'Cinema na Laje',
      1,
      19,
      18
    ),
    buildVisit(
      'demo-vis-4',
      'demo-v2',
      'passarinhando-cafe',
      'Passarinhando Café',
      1,
      15,
      45
    ),
    buildVisit(
      'demo-vis-5',
      'demo-v4',
      'estudio-wilson-moraes',
      'Estúdio Wilson Moraes',
      2,
      14,
      25
    ),
    buildVisit(
      'demo-vis-6',
      'demo-v1',
      'cinema-na-laje',
      'Cinema na Laje',
      3,
      20,
      5
    ),
    buildVisit(
      'demo-vis-7',
      'demo-v2',
      'outros',
      'Outros',
      4,
      16,
      10,
      'Oficina de xilogravura no pátio'
    ),
    buildVisit(
      'demo-vis-8',
      'demo-v3',
      'passarinhando-cafe',
      'Passarinhando Café',
      5,
      18,
      50
    ),
    buildVisit(
      'demo-vis-9',
      'demo-v1',
      'biblioteca-eu-passarinho',
      'Biblioteca Eu Passarinho',
      7,
      11,
      5
    ),
    buildVisit(
      'demo-vis-10',
      'demo-v4',
      'outros',
      'Outros',
      9,
      13,
      40,
      'Feira de publicações independentes'
    ),
  ];

  return {visitors, visits};
}
