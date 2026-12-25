/**
 * Phase 0 Security TDD Suite — Caçambaria Firestore Rules
 *
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 * Designed to run against the Firebase Firestore Emulator via @firebase/rules-unit-testing.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: {
    uid: string | null;
    email?: string;
    email_verified?: boolean;
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read of Visitor PII',
    actor: {uid: null},
    operation: 'get',
    path: 'visitors/visitor-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Read Attempt',
    actor: {uid: 'user-b', email: 'b@example.com', email_verified: true},
    operation: 'get',
    path: 'visitors/visitor-owned-by-a',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Blanket List Scraping on /visitors by Non-Admin',
    actor: {uid: 'user-b', email: 'b@example.com', email_verified: true},
    operation: 'list',
    path: 'visitors',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity Spoofing on Visitor Creation',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: 'visitors/v-spoof',
    payload: {
      ownerId: 'user-b',
      fullName: 'Atacante Teste',
      whatsapp: '(11) 99999-0000',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'a@example.com',
      lgpdAccepted: true,
      createdAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection (isAdmin)',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: 'visitors/v-shadow',
    payload: {
      ownerId: 'user-a',
      fullName: 'Visitante Shadow',
      whatsapp: '(11) 99999-0000',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'a@example.com',
      lgpdAccepted: true,
      isAdmin: true,
      createdAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'LGPD Consent Bypass (lgpdAccepted: false)',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: 'visitors/v-nolgpd',
    payload: {
      ownerId: 'user-a',
      fullName: 'Sem Aceite',
      whatsapp: '(11) 99999-0000',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'a@example.com',
      lgpdAccepted: false,
      createdAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client-Forged Timestamp',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: 'visitors/v-badtime',
    payload: {
      ownerId: 'user-a',
      fullName: 'Data Falsa',
      whatsapp: '(11) 99999-0000',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'a@example.com',
      lgpdAccepted: true,
      createdAt: '2020-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Path Variable ID Poisoning',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: `visitors/${'x'.repeat(140)}!@#`,
    payload: {
      ownerId: 'user-a',
      fullName: 'ID Gigante',
      whatsapp: '(11) 99999-0000',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'a@example.com',
      lgpdAccepted: true,
      createdAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Orphaned Visit Referencing Non-Existent Visitor',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: 'visits/visit-orphan',
    payload: {
      ownerId: 'user-a',
      visitorId: 'does-not-exist',
      visitorName: 'Fantasma',
      visitorWhatsapp: '(11) 99999-0000',
      visitorCpf: '390.533.447-05',
      visitorCity: 'São Paulo',
      visitorEmail: 'a@example.com',
      environmentId: 'passarinhando-cafe',
      environmentName: 'Passarinhando Café',
      dateFormatted: '24/12/2026',
      timeFormatted: '14:30:00',
      createdAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Invalid Environment Enum Injection',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: 'visits/visit-bad-env',
    payload: {
      ownerId: 'user-a',
      visitorId: 'visitor-owned-by-a',
      visitorName: 'Visitante Real',
      visitorWhatsapp: '(11) 99999-0000',
      visitorCpf: '390.533.447-05',
      visitorCity: 'São Paulo',
      visitorEmail: 'a@example.com',
      environmentId: 'ambiente-invalido',
      environmentName: 'Ambiente Inválido',
      dateFormatted: '24/12/2026',
      timeFormatted: '14:30:00',
      createdAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Admin Email Spoofing Without email_verified',
    actor: {
      uid: 'spoof-uid',
      email: 'adeliojr@gmail.com',
      email_verified: false,
    },
    operation: 'list',
    path: 'visitors',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-Assigned Admin Privilege Escalation',
    actor: {uid: 'user-a', email: 'a@example.com', email_verified: true},
    operation: 'create',
    path: 'admins/user-a',
    payload: {
      email: 'a@example.com',
      role: 'admin',
      createdAt: '__SERVER_TIMESTAMP__',
    },
    expected: 'PERMISSION_DENIED',
  },
];
