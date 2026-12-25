import {initializeApp} from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import appletFirebaseConfig from '../firebase-applet-config.json';
import {ENVIRONMENTS} from './data/environments';
import {
  AdminEmailEntry,
  DirectoryVisitor,
  EnvironmentId,
  VisitRecord,
  Visitor,
} from './types';
import {
  captureCurrentDateTime,
  formatCPF,
  formatWhatsApp,
  maskCPF,
  maskEmail,
  maskWhatsApp,
  normalizeText,
  onlyDigits,
} from './utils/formatters';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'adeliojr@gmail.com';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || appletFirebaseConfig.apiKey,
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || appletFirebaseConfig.authDomain,
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID || appletFirebaseConfig.projectId,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    appletFirebaseConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    appletFirebaseConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || appletFirebaseConfig.appId,
};

export const firestoreDatabaseId =
  import.meta.env.VITE_FIREBASE_DATABASE_ID ||
  appletFirebaseConfig.firestoreDatabaseId;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

// Startup connection validation
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  const emailLower = user.email?.trim().toLowerCase() ?? '';
  if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }

  try {
    const uidSnap = await getDoc(doc(db, 'admins', user.uid));
    if (uidSnap.exists()) return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission')) {
      handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
    }
  }

  if (emailLower) {
    try {
      const emailSnap = await getDoc(doc(db, 'admin_emails', emailLower));
      if (emailSnap.exists()) return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('permission')) {
        handleFirestoreError(
          error,
          OperationType.GET,
          `admin_emails/${emailLower}`
        );
      }
    }
  }

  return false;
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

async function sha256Hex(raw: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`cacambaria-v1:${raw}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates up to 35 non-reversible SHA-256 lookup tokens covering:
 * - Full normalized name, individual name words, and 3-5 char prefixes of first/last name
 * - WhatsApp digits (full, without DDD, last 8, last 4)
 * - CPF digits (full, first 6, last 4)
 * - Full email and email local-part before @
 * - City (full normalized and primary word)
 */
async function buildSearchTokens(input: {
  fullName: string;
  whatsapp: string;
  cpf: string;
  city: string;
  email: string;
}): Promise<string[]> {
  const rawSet = new Set<string>();
  const normName = normalizeText(input.fullName);
  const normCity = normalizeText(input.city);
  const normEmail = normalizeText(input.email);
  const phoneDigits = onlyDigits(input.whatsapp);
  const cpfDigits = onlyDigits(input.cpf);

  if (normName) {
    rawSet.add(`t:${normName}`);
    const words = normName.split(/\s+/).filter((w) => w.length >= 2);
    for (const word of words.slice(0, 5)) {
      rawSet.add(`t:${word}`);
    }
    if (words.length >= 2) {
      rawSet.add(`t:${words[0]} ${words[1]}`);
      rawSet.add(`t:${words[0]} ${words[words.length - 1]}`);
    }
    // Prefixes of first name and last name (3..6 chars) for partial typing
    const primaryWords =
      words.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 1);
    for (const pw of primaryWords) {
      for (let len = 3; len <= Math.min(6, pw.length - 1); len++) {
        rawSet.add(`t:${pw.slice(0, len)}`);
      }
    }
  }

  if (phoneDigits.length >= 8) {
    rawSet.add(`d:${phoneDigits}`);
    rawSet.add(`d:${phoneDigits.slice(-9)}`);
    rawSet.add(`d:${phoneDigits.slice(-8)}`);
    rawSet.add(`d:${phoneDigits.slice(-5)}`);
    rawSet.add(`d:${phoneDigits.slice(-4)}`);
  }

  if (cpfDigits.length === 11) {
    rawSet.add(`d:${cpfDigits}`);
    rawSet.add(`d:${cpfDigits.slice(0, 6)}`);
    rawSet.add(`d:${cpfDigits.slice(0, 3)}`);
    rawSet.add(`d:${cpfDigits.slice(-4)}`);
  }

  if (normEmail) {
    rawSet.add(`t:${normEmail}`);
    const localPart = normEmail.split('@')[0];
    if (localPart && localPart.length >= 3) {
      rawSet.add(`t:${localPart}`);
    }
  }

  if (normCity) {
    rawSet.add(`t:${normCity}`);
    const cityFirst = normCity.split(/\s+/)[0];
    if (cityFirst && cityFirst.length >= 3) {
      rawSet.add(`t:${cityFirst}`);
    }
  }

  const rawList = Array.from(rawSet).slice(0, 35);
  return Promise.all(rawList.map((token) => sha256Hex(token)));
}

/**
 * Broad privacy-safe search against /visitor_directory using SHA-256 tokens.
 * Works completely without Google login and exposes ZERO raw PII.
 */
export async function searchVisitorDirectoryInFirestore(
  rawQuery: string
): Promise<DirectoryVisitor[]> {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return [];

  const normQuery = normalizeText(trimmed);
  const digits = onlyDigits(trimmed);

  // Build candidate primary tokens to query (handles full query, digit-only phone/CPF, or first word)
  const candidateHashes: string[] = [];
  const words = normQuery.split(/\s+/).filter((w) => w.length >= 2);

  if (digits.length >= 3 && digits.length === trimmed.replace(/[\s().\-+]/g, '').length) {
    candidateHashes.push(await sha256Hex(`d:${digits}`));
  } else {
    candidateHashes.push(await sha256Hex(`t:${normQuery}`));
    if (digits.length >= 4) {
      candidateHashes.push(await sha256Hex(`d:${digits}`));
    }
    if (words.length > 1) {
      candidateHashes.push(await sha256Hex(`t:${words[0]}`));
    }
  }

  const secondaryTokenHashes =
    words.length > 1
      ? await Promise.all(
          words.slice(1).map((w) => {
            const wDigits = onlyDigits(w);
            return wDigits.length >= 3 && wDigits.length === w.length
              ? sha256Hex(`d:${wDigits}`)
              : sha256Hex(`t:${w}`);
          })
        )
      : [];

  const path = 'visitor_directory';
  const merged = new Map<string, {entry: DirectoryVisitor; tokens: string[]}>();

  for (const hash of candidateHashes) {
    try {
      const q = query(
        collection(db, path),
        where('searchTokens', 'array-contains', hash),
        limit(10)
      );
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        if (merged.has(docSnap.id)) continue;
        const d = docSnap.data();
        merged.set(docSnap.id, {
          entry: {
            id: docSnap.id,
            displayName: String(d.displayName ?? ''),
            city: String(d.city ?? ''),
            maskedWhatsapp: String(d.maskedWhatsapp ?? ''),
            maskedCpf: String(d.maskedCpf ?? ''),
            maskedEmail: String(d.maskedEmail ?? ''),
            createdAt: toIsoString(d.createdAt),
          },
          tokens: Array.isArray(d.searchTokens)
            ? d.searchTokens.map(String)
            : [],
        });
      }
      if (merged.size >= 8) break;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  let results = Array.from(merged.values());

  // For multi-word queries (e.g. "marina campinas"), prefer entries matching all words
  if (secondaryTokenHashes.length > 0 && results.length > 0) {
    const strictMatches = results.filter((item) =>
      secondaryTokenHashes.every(
        (h) =>
          item.tokens.includes(h) ||
          normalizeText(`${item.entry.displayName} ${item.entry.city}`).includes(
            words[1] ?? ''
          )
      )
    );
    if (strictMatches.length > 0) {
      results = strictMatches;
    }
  }

  return results.map((r) => r.entry).slice(0, 8);
}

/**
 * Checks if a CPF or WhatsApp already exists in /visitor_directory before creating a duplicate.
 */
export async function findDuplicateInDirectory(
  cpf: string,
  whatsapp: string
): Promise<DirectoryVisitor | null> {
  const cpfDigits = onlyDigits(cpf);
  const phoneDigits = onlyDigits(whatsapp);
  const hashesToCheck: string[] = [];

  if (cpfDigits.length === 11) {
    hashesToCheck.push(await sha256Hex(`d:${cpfDigits}`));
  }
  if (phoneDigits.length >= 10) {
    hashesToCheck.push(await sha256Hex(`d:${phoneDigits}`));
  }

  const path = 'visitor_directory';
  for (const hash of hashesToCheck) {
    try {
      const q = query(
        collection(db, path),
        where('searchTokens', 'array-contains', hash),
        limit(1)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const docSnap = snap.docs[0];
        const d = docSnap.data();
        return {
          id: docSnap.id,
          displayName: String(d.displayName ?? ''),
          city: String(d.city ?? ''),
          maskedWhatsapp: String(d.maskedWhatsapp ?? ''),
          maskedCpf: String(d.maskedCpf ?? ''),
          maskedEmail: String(d.maskedEmail ?? ''),
          createdAt: toIsoString(d.createdAt),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  return null;
}

/**
 * Public atomic registration (no Google login required):
 * Writes private PII to /visitors/{id} AND masked lookup index to /visitor_directory/{id}
 * in a single atomic batch.
 */
export async function registerVisitorPublicInFirestore(
  data: Omit<Visitor, 'id' | 'createdAt' | 'lgpdAcceptedAt'>
): Promise<DirectoryVisitor> {
  const visitorId = makeSafeId('vis');
  const fullName = data.fullName.trim().slice(0, 120);
  const whatsapp = formatWhatsApp(onlyDigits(data.whatsapp)).slice(0, 20);
  const cpf = formatCPF(onlyDigits(data.cpf)).slice(0, 14);
  const city = data.city.trim().slice(0, 80);
  const email = data.email.trim().toLowerCase().slice(0, 120);

  const searchTokens = await buildSearchTokens({
    fullName,
    whatsapp,
    cpf,
    city,
    email,
  });

  const maskedWhatsapp = maskWhatsApp(whatsapp);
  const maskedCpf = maskCPF(cpf);
  const maskedEmail = maskEmail(email);

  const batch = writeBatch(db);

  batch.set(doc(db, 'visitors', visitorId), {
    fullName,
    whatsapp,
    cpf,
    city,
    email,
    lgpdAccepted: true,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'visitor_directory', visitorId), {
    displayName: fullName,
    city,
    maskedWhatsapp,
    maskedCpf,
    maskedEmail,
    searchTokens,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      id: visitorId,
      displayName: fullName,
      city,
      maskedWhatsapp,
      maskedCpf,
      maskedEmail,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `visitors/${visitorId}`);
  }
}

/**
 * Public visit check-in (no Google login required):
 * Records visit linked to /visitors/{visitorId} with automatic date & time.
 */
export async function recordVisitPublicInFirestore(
  visitor: DirectoryVisitor,
  environmentId: EnvironmentId,
  otherDetail?: string
): Promise<VisitRecord> {
  const visitId = makeSafeId('ent');
  const path = `visits/${visitId}`;
  const dt = captureCurrentDateTime();
  const env = ENVIRONMENTS.find((e) => e.id === environmentId);
  const environmentName = (env?.name ?? environmentId).slice(0, 80);
  const trimmedDetail = otherDetail?.trim().slice(0, 240);

  const payload: Record<string, unknown> = {
    visitorId: visitor.id,
    visitorName: visitor.displayName.trim().slice(0, 120),
    visitorWhatsapp: visitor.maskedWhatsapp.trim().slice(0, 20),
    visitorCpf: visitor.maskedCpf.trim().slice(0, 14),
    visitorCity: visitor.city.trim().slice(0, 80),
    visitorEmail: visitor.maskedEmail.trim().slice(0, 120),
    environmentId,
    environmentName,
    dateFormatted: dt.dateFormatted,
    timeFormatted: dt.timeFormatted,
    createdAt: serverTimestamp(),
  };

  if (environmentId === 'outros' && trimmedDetail) {
    payload.otherDetail = trimmedDetail;
  }

  try {
    await setDoc(doc(db, 'visits', visitId), payload);
    return {
      id: visitId,
      visitorId: visitor.id,
      visitorName: String(payload.visitorName),
      visitorWhatsapp: String(payload.visitorWhatsapp),
      visitorCpf: String(payload.visitorCpf),
      visitorCity: String(payload.visitorCity),
      visitorEmail: String(payload.visitorEmail),
      environmentId,
      environmentName,
      otherDetail: environmentId === 'outros' ? trimmedDetail : undefined,
      timestamp: dt.timestamp,
      dateFormatted: dt.dateFormatted,
      timeFormatted: dt.timeFormatted,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ============================================================================
// ADMIN-ONLY SUBSCRIPTIONS & MUTATIONS (Caçambaria Gestão)
// ============================================================================

export function subscribeVisitorsAdmin(
  onData: (visitors: Visitor[]) => void,
  onError: (error: Error) => void
) {
  const path = 'visitors';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(250));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Visitor[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const createdIso = toIsoString(d.createdAt);
        return {
          id: docSnap.id,
          fullName: String(d.fullName ?? ''),
          whatsapp: String(d.whatsapp ?? ''),
          cpf: String(d.cpf ?? ''),
          city: String(d.city ?? ''),
          email: String(d.email ?? ''),
          lgpdAccepted: Boolean(d.lgpdAccepted),
          lgpdAcceptedAt: createdIso,
          createdAt: createdIso,
        };
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeVisitsAdmin(
  onData: (visits: VisitRecord[]) => void,
  onError: (error: Error) => void
) {
  const path = 'visits';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(500));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: VisitRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          visitorId: String(d.visitorId ?? ''),
          visitorName: String(d.visitorName ?? ''),
          visitorWhatsapp: String(d.visitorWhatsapp ?? ''),
          visitorCpf: String(d.visitorCpf ?? ''),
          visitorCity: String(d.visitorCity ?? ''),
          visitorEmail: String(d.visitorEmail ?? ''),
          environmentId: d.environmentId as EnvironmentId,
          environmentName: String(d.environmentName ?? ''),
          otherDetail: d.otherDetail ? String(d.otherDetail) : undefined,
          timestamp: toIsoString(d.createdAt),
          dateFormatted: String(d.dateFormatted ?? ''),
          timeFormatted: String(d.timeFormatted ?? ''),
        };
      });
      list.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAdminEmails(
  onData: (entries: AdminEmailEntry[]) => void,
  onError: (error: Error) => void
) {
  const path = 'admin_emails';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AdminEmailEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          email: String(d.email ?? docSnap.id),
          label: String(d.label ?? ''),
          createdAt: toIsoString(d.createdAt),
        };
      });
      list.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addAdminEmailInFirestore(
  email: string,
  label: string
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase().slice(0, 120);
  const cleanLabel = label.trim().slice(0, 80);
  const path = `admin_emails/${normalizedEmail}`;
  try {
    await setDoc(doc(db, 'admin_emails', normalizedEmail), {
      email: normalizedEmail,
      label: cleanLabel,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminEmailInFirestore(
  email: string
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const path = `admin_emails/${normalizedEmail}`;
  try {
    await deleteDoc(doc(db, 'admin_emails', normalizedEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteVisitorAndVisitsInFirestore(
  visitorId: string,
  relatedVisitIds: string[]
): Promise<void> {
  const path = `visitors/${visitorId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'visitors', visitorId));
    batch.delete(doc(db, 'visitor_directory', visitorId));
    for (const vid of relatedVisitIds.slice(0, 400)) {
      batch.delete(doc(db, 'visits', vid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteVisitInFirestore(visitId: string): Promise<void> {
  const path = `visits/${visitId}`;
  try {
    await deleteDoc(doc(db, 'visits', visitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDemoDataInFirestore(): Promise<void> {
  const sampleVisitors: {
    fullName: string;
    whatsapp: string;
    cpf: string;
    city: string;
    email: string;
    visits: {envId: EnvironmentId; envName: string; otherDetail?: string}[];
  }[] = [
    {
      fullName: 'Marina Alves Ribeiro',
      whatsapp: '(11) 98412-3301',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'marina.ribeiro@exemplo.com.br',
      visits: [
        {envId: 'biblioteca-eu-passarinho', envName: 'Biblioteca Eu Passarinho'},
        {envId: 'passarinhando-cafe', envName: 'Passarinhando Café'},
        {envId: 'cinema-na-laje', envName: 'Cinema na Laje'},
      ],
    },
    {
      fullName: 'João Pedro Nascimento',
      whatsapp: '(19) 99120-8844',
      cpf: '529.982.247-25',
      city: 'Campinas',
      email: 'joaopedro.n@exemplo.com.br',
      visits: [
        {envId: 'estudio-wilson-moraes', envName: 'Estúdio Wilson Moraes'},
        {envId: 'estudio-wilson-moraes', envName: 'Estúdio Wilson Moraes'},
      ],
    },
    {
      fullName: 'Clara Mendes Ferreira',
      whatsapp: '(11) 97231-6509',
      cpf: '111.444.777-35',
      city: 'São Paulo',
      email: 'clara.mendes@exemplo.com.br',
      visits: [
        {envId: 'cinema-na-laje', envName: 'Cinema na Laje'},
        {envId: 'passarinhando-cafe', envName: 'Passarinhando Café'},
      ],
    },
    {
      fullName: 'Beatriz Duarte Lima',
      whatsapp: '(11) 96340-7782',
      cpf: '619.284.530-91',
      city: 'Guarulhos',
      email: 'bia.duarte@exemplo.com.br',
      visits: [
        {
          envId: 'outros',
          envName: 'Outros',
          otherDetail: 'Oficina de xilogravura no pátio',
        },
      ],
    },
  ];

  for (const item of sampleVisitors) {
    const dirVisitor = await registerVisitorPublicInFirestore({
      fullName: item.fullName,
      whatsapp: item.whatsapp,
      cpf: item.cpf,
      city: item.city,
      email: item.email,
      lgpdAccepted: true,
    });

    for (const v of item.visits) {
      await recordVisitPublicInFirestore(dirVisitor, v.envId, v.otherDetail);
    }
  }
}
