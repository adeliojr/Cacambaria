import {SearchMatch, VisitRecord, Visitor} from '../types';

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatWhatsApp(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function formatCPF(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function isValidCPF(cpf: string): boolean {
  const digits = onlyDigits(cpf);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  return remainder === Number(digits[10]);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function maskWhatsApp(phone: string): string {
  const digits = onlyDigits(phone);
  if (digits.length < 8) return phone;
  const ddd = digits.slice(0, 2);
  const last4 = digits.slice(-4);
  return `(${ddd}) *****-${last4}`;
}

export function maskCPF(cpf: string): string {
  const digits = onlyDigits(cpf);
  if (digits.length !== 11) return cpf;
  return `***.${digits.slice(3, 6)}.***-${digits.slice(9)}`;
}

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const [user, domain] = trimmed.split('@');
  if (!user || !domain) return trimmed;
  if (user.length <= 2) return `${user[0]}*@${domain}`;
  return `${user.slice(0, 2)}***@${domain}`;
}

export function getFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return 'visitante';
  return trimmed.split(/\s+/)[0];
}

export function captureCurrentDateTime(): {
  timestamp: string;
  dateFormatted: string;
  timeFormatted: string;
} {
  const now = new Date();
  const dateFormatted = now.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeFormatted = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return {
    timestamp: now.toISOString(),
    dateFormatted,
    timeFormatted,
  };
}

export function formatIsoDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Broad multi-field search across fullName, whatsapp, cpf, city, and email.
 * Supports partial terms, accent-insensitive matching, digit-only phone/CPF lookup,
 * and multi-word queries across different fields (e.g. "maria campinas").
 */
export function searchVisitors(
  query: string,
  visitors: Visitor[],
  visits: VisitRecord[]
): SearchMatch[] {
  const rawQuery = query.trim();
  if (!rawQuery) return [];

  const normalizedQuery = normalizeText(rawQuery);
  const queryDigits = onlyDigits(rawQuery);
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  const visitCountByVisitor = new Map<string, number>();
  for (const visit of visits) {
    visitCountByVisitor.set(
      visit.visitorId,
      (visitCountByVisitor.get(visit.visitorId) ?? 0) + 1
    );
  }

  const results: SearchMatch[] = [];

  for (const visitor of visitors) {
    const normName = normalizeText(visitor.fullName);
    const normEmail = normalizeText(visitor.email);
    const normCity = normalizeText(visitor.city);
    const phoneDigits = onlyDigits(visitor.whatsapp);
    const cpfDigits = onlyDigits(visitor.cpf);

    const matchedFields = new Set<string>();
    let score = 0;

    // Exact or strong full-string checks
    if (normName === normalizedQuery) {
      score += 120;
      matchedFields.add('Nome');
    } else if (normName.startsWith(normalizedQuery)) {
      score += 95;
      matchedFields.add('Nome');
    } else if (normName.includes(normalizedQuery)) {
      score += 75;
      matchedFields.add('Nome');
    }

    if (queryDigits.length >= 3) {
      if (phoneDigits === queryDigits) {
        score += 130;
        matchedFields.add('WhatsApp');
      } else if (phoneDigits.endsWith(queryDigits)) {
        score += 100;
        matchedFields.add('WhatsApp');
      } else if (phoneDigits.includes(queryDigits)) {
        score += 80;
        matchedFields.add('WhatsApp');
      }

      if (cpfDigits === queryDigits) {
        score += 130;
        matchedFields.add('CPF');
      } else if (cpfDigits.includes(queryDigits)) {
        score += 85;
        matchedFields.add('CPF');
      }
    }

    if (normEmail === normalizedQuery) {
      score += 120;
      matchedFields.add('E-mail');
    } else if (normEmail.includes(normalizedQuery)) {
      score += 75;
      matchedFields.add('E-mail');
    }

    if (normCity === normalizedQuery) {
      score += 70;
      matchedFields.add('Cidade');
    } else if (normCity.includes(normalizedQuery)) {
      score += 45;
      matchedFields.add('Cidade');
    }

    // Multi-token broad matching: every token must match at least one field
    if (score === 0 && tokens.length > 1) {
      let allMatched = true;
      const tokenFields = new Set<string>();

      for (const token of tokens) {
        const tokenDigits = onlyDigits(token);
        let tokenHit = false;

        if (normName.includes(token)) {
          tokenHit = true;
          tokenFields.add('Nome');
        }
        if (tokenDigits.length >= 2 && phoneDigits.includes(tokenDigits)) {
          tokenHit = true;
          tokenFields.add('WhatsApp');
        }
        if (tokenDigits.length >= 2 && cpfDigits.includes(tokenDigits)) {
          tokenHit = true;
          tokenFields.add('CPF');
        }
        if (normEmail.includes(token)) {
          tokenHit = true;
          tokenFields.add('E-mail');
        }
        if (normCity.includes(token)) {
          tokenHit = true;
          tokenFields.add('Cidade');
        }

        if (!tokenHit) {
          allMatched = false;
          break;
        }
      }

      if (allMatched) {
        score = 65;
        tokenFields.forEach((f) => matchedFields.add(f));
      }
    }

    if (score > 0) {
      results.push({
        visitor,
        score,
        matchedFields: Array.from(matchedFields),
        visitCount: visitCountByVisitor.get(visitor.id) ?? 0,
      });
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.visitCount - a.visitCount;
  });
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '');
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildVisitorsCsv(visitors: Visitor[], visits: VisitRecord[]): string {
  const countMap = new Map<string, number>();
  for (const v of visits) {
    countMap.set(v.visitorId, (countMap.get(v.visitorId) ?? 0) + 1);
  }

  const headers = [
    'Nome Completo',
    'WhatsApp',
    'CPF',
    'Cidade',
    'E-mail',
    'Aceite LGPD',
    'Data do Cadastro',
    'Total de Visitas',
  ];

  const rows = visitors.map((v) => [
    v.fullName,
    v.whatsapp,
    v.cpf,
    v.city,
    v.email,
    v.lgpdAccepted ? 'Sim' : 'Não',
    formatIsoDateShort(v.createdAt),
    String(countMap.get(v.id) ?? 0),
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
}

export function buildVisitsCsv(visits: VisitRecord[]): string {
  const headers = [
    'Data',
    'Hora',
    'Nome Completo',
    'WhatsApp',
    'CPF',
    'Cidade',
    'E-mail',
    'Ambiente',
    'Detalhe (Outros)',
  ];

  const rows = visits.map((v) => [
    v.dateFormatted,
    v.timeFormatted,
    v.visitorName,
    v.visitorWhatsapp,
    v.visitorCpf,
    v.visitorCity,
    v.visitorEmail,
    v.environmentName,
    v.otherDetail ?? '',
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
}

export function buildVisitsTsv(visits: VisitRecord[]): string {
  const headers = [
    'Data',
    'Hora',
    'Nome Completo',
    'WhatsApp',
    'CPF',
    'Cidade',
    'E-mail',
    'Ambiente',
    'Detalhe (Outros)',
  ];

  const sanitizeTab = (val: string) =>
    String(val ?? '')
      .replace(/\t/g, ' ')
      .replace(/[\r\n]+/g, ' ');

  const rows = visits.map((v) => [
    v.dateFormatted,
    v.timeFormatted,
    v.visitorName,
    v.visitorWhatsapp,
    v.visitorCpf,
    v.visitorCity,
    v.visitorEmail,
    v.environmentName,
    v.otherDetail ?? '',
  ]);

  return [headers, ...rows]
    .map((row) => row.map(sanitizeTab).join('\t'))
    .join('\n');
}

export function buildVisitorsTsv(visitors: Visitor[], visits: VisitRecord[]): string {
  const countMap = new Map<string, number>();
  for (const v of visits) {
    countMap.set(v.visitorId, (countMap.get(v.visitorId) ?? 0) + 1);
  }

  const headers = [
    'Nome Completo',
    'WhatsApp',
    'CPF',
    'Cidade',
    'E-mail',
    'Aceite LGPD',
    'Data do Cadastro',
    'Total de Visitas',
  ];

  const sanitizeTab = (val: string) =>
    String(val ?? '')
      .replace(/\t/g, ' ')
      .replace(/[\r\n]+/g, ' ');

  const rows = visitors.map((v) => [
    v.fullName,
    v.whatsapp,
    v.cpf,
    v.city,
    v.email,
    v.lgpdAccepted ? 'Sim' : 'Não',
    formatIsoDateShort(v.createdAt),
    String(countMap.get(v.id) ?? 0),
  ]);

  return [headers, ...rows]
    .map((row) => row.map(sanitizeTab).join('\t'))
    .join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  // Add UTF-8 BOM so Portuguese accents open cleanly in Excel & Google Sheets
  const blob = new Blob(['\uFEFF' + content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var payload = JSON.parse(e.postData.contents);

  if (payload.type === 'cadastro') {
    var sheetCad = ss.getSheetByName('Cadastros') || ss.insertSheet('Cadastros');
    if (sheetCad.getLastRow() === 0) {
      sheetCad.appendRow(['Data Cadastro', 'Nome Completo', 'WhatsApp', 'CPF', 'Cidade', 'E-mail', 'Aceite LGPD']);
    }
    sheetCad.appendRow([
      payload.createdAt,
      payload.fullName,
      payload.whatsapp,
      payload.cpf,
      payload.city,
      payload.email,
      payload.lgpdAccepted ? 'Sim' : 'Não'
    ]);
  }

  if (payload.type === 'visita') {
    var sheetVis = ss.getSheetByName('Visitas') || ss.insertSheet('Visitas');
    if (sheetVis.getLastRow() === 0) {
      sheetVis.appendRow(['Data', 'Hora', 'Nome Completo', 'WhatsApp', 'CPF', 'Cidade', 'E-mail', 'Ambiente', 'Detalhe (Outros)']);
    }
    sheetVis.appendRow([
      payload.dateFormatted,
      payload.timeFormatted,
      payload.visitorName,
      payload.visitorWhatsapp,
      payload.visitorCpf,
      payload.visitorCity,
      payload.visitorEmail,
      payload.environmentName,
      payload.otherDetail || ''
    ]);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export async function postToWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  const trimmed = webhookUrl.trim();
  if (!trimmed) return false;
  try {
    await fetch(trimmed, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    return true;
  } catch {
    return false;
  }
}
