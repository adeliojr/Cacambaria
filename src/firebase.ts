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
import {AdminEmailEntry, EnvironmentId, VisitRecord, Visitor} from './types';
import {
  captureCurrentDateTime,
  formatCPF,
  formatWhatsApp,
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

export function subscribeVisitors(
  user: User,
  isAdmin: boolean,
  onData: (visitors: Visitor[]) => void,
  onError: (error: Error) => void
) {
  const path = 'visitors';
  const q = isAdmin
    ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(250))
    : query(collection(db, path), where('ownerId', '==', user.uid), limit(50));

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

export function subscribeVisits(
  user: User,
  isAdmin: boolean,
  onData: (visits: VisitRecord[]) => void,
  onError: (error: Error) => void
) {
  const path = 'visits';
  const q = isAdmin
    ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(500))
    : query(collection(db, path), where('ownerId', '==', user.uid), limit(100));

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

export async function createVisitorInFirestore(
  user: User,
  data: Omit<Visitor, 'id' | 'createdAt' | 'lgpdAcceptedAt'>
): Promise<Visitor> {
  const visitorId = makeSafeId('vis');
  const path = `visitors/${visitorId}`;

  const fullName = data.fullName.trim().slice(0, 120);
  const whatsapp = formatWhatsApp(onlyDigits(data.whatsapp)).slice(0, 20);
  const cpf = formatCPF(onlyDigits(data.cpf)).slice(0, 14);
  const city = data.city.trim().slice(0, 80);
  const email = data.email.trim().toLowerCase().slice(0, 120);

  const payload = {
    ownerId: user.uid,
    fullName,
    whatsapp,
    cpf,
    city,
    email,
    lgpdAccepted: true,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'visitors', visitorId), payload);
    const nowIso = new Date().toISOString();
    return {
      id: visitorId,
      fullName,
      whatsapp,
      cpf,
      city,
      email,
      lgpdAccepted: true,
      lgpdAcceptedAt: nowIso,
      createdAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createVisitInFirestore(
  user: User,
  visitor: Visitor,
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
    ownerId: user.uid,
    visitorId: visitor.id,
    visitorName: visitor.fullName.trim().slice(0, 120),
    visitorWhatsapp: visitor.whatsapp.trim().slice(0, 20),
    visitorCpf: visitor.cpf.trim().slice(0, 14),
    visitorCity: visitor.city.trim().slice(0, 80),
    visitorEmail: visitor.email.trim().toLowerCase().slice(0, 120),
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

export async function deleteVisitorAndVisitsInFirestore(
  visitorId: string,
  relatedVisitIds: string[]
): Promise<void> {
  const path = `visitors/${visitorId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'visitors', visitorId));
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

export async function seedDemoDataInFirestore(user: User): Promise<void> {
  const dt = captureCurrentDateTime();
  const sampleVisitors: {
    id: string;
    fullName: string;
    whatsapp: string;
    cpf: string;
    city: string;
    email: string;
    visits: {envId: EnvironmentId; envName: string; otherDetail?: string}[];
  }[] = [
    {
      id: makeSafeId('demo-v1'),
      fullName: 'Marina Alves Ribeiro',
      whatsapp: '(11) 98412-3301',
      cpf: '390.533.447-05',
      city: 'São Paulo',
      email: 'marina.ribeiro@exemplo.com.br',
      visits: [
        {envId: 'biblioteca-eu-passarinho' as EnvironmentId, envName: 'Biblioteca Eu Passarinho'},
        {envId: 'passarinhando-cafe' as EnvironmentId, envName: 'Passarinhando Café'},
        {envId: 'cinema-na-laje' as EnvironmentId, envName: 'Cinema na Laje'},
      ],
    },
    {
      id: makeSafeId('demo-v2'),
      fullName: 'João Pedro Nascimento',
      whatsapp: '(19) 99120-8844',
      cpf: '529.982.247-25',
      city: 'Campinas',
      email: 'joaopedro.n@exemplo.com.br',
      visits: [
        {envId: 'estudio-wilson-moraes' as EnvironmentId, envName: 'Estúdio Wilson Moraes'},
        {envId: 'estudio-wilson-moraes' as EnvironmentId, envName: 'Estúdio Wilson Moraes'},
      ],
    },
    {
      id: makeSafeId('demo-v3'),
      fullName: 'Clara Mendes Ferreira',
      whatsapp: '(11) 97231-6509',
      cpf: '111.444.777-35',
      city: 'São Paulo',
      email: 'clara.mendes@exemplo.com.br',
      visits: [
        {envId: 'cinema-na-laje' as EnvironmentId, envName: 'Cinema na Laje'},
        {envId: 'passarinhando-cafe' as EnvironmentId, envName: 'Passarinhando Café'},
      ],
    },
    {
      id: makeSafeId('demo-v4'),
      fullName: 'Beatriz Duarte Lima',
      whatsapp: '(11) 96340-7782',
      cpf: '619.284.530-91',
      city: 'Guarulhos',
      email: 'bia.duarte@exemplo.com.br',
      visits: [
        {
          envId: 'outros' as EnvironmentId,
          envName: 'Outros',
          otherDetail: 'Oficina de xilogravura no pátio',
        },
      ],
    },
  ];

  for (const item of sampleVisitors) {
    const vPath = `visitors/${item.id}`;
    try {
      await setDoc(doc(db, 'visitors', item.id), {
        ownerId: user.uid,
        fullName: item.fullName,
        whatsapp: item.whatsapp,
        cpf: item.cpf,
        city: item.city,
        email: item.email,
        lgpdAccepted: true,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, vPath);
    }

    for (const v of item.visits) {
      const visitId = makeSafeId('demo-ent');
      const visPath = `visits/${visitId}`;
      const visitPayload: Record<string, unknown> = {
        ownerId: user.uid,
        visitorId: item.id,
        visitorName: item.fullName,
        visitorWhatsapp: item.whatsapp,
        visitorCpf: item.cpf,
        visitorCity: item.city,
        visitorEmail: item.email,
        environmentId: v.envId,
        environmentName: v.envName,
        dateFormatted: dt.dateFormatted,
        timeFormatted: dt.timeFormatted,
        createdAt: serverTimestamp(),
      };
      if (v.otherDetail) {
        visitPayload.otherDetail = v.otherDetail;
      }
      try {
        await setDoc(doc(db, 'visits', visitId), visitPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, visPath);
      }
    }
  }
}
