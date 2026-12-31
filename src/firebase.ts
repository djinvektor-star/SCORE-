import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  disableNetwork,
  enableNetwork,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const FIRESTORE_DATABASE_ID =
  ((firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '').trim() ||
  'ai-studio-livefeed1x-a0be2da8-850d-410f-899d-8c2b6f44fb53';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    typeof window !== 'undefined'
      ? {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: {
            timeoutSeconds: 20,
          },
          ignoreUndefinedProperties: true,
        }
      : {
          ignoreUndefinedProperties: true,
        },
    FIRESTORE_DATABASE_ID
  );
} catch {
  dbInstance = getFirestore(app, FIRESTORE_DATABASE_ID);
}

if (typeof window !== 'undefined') {
  let lastOnline = navigator.onLine !== false;
  const syncNetwork = () => {
    const online = navigator.onLine !== false;
    if (online === lastOnline) return;
    lastOnline = online;
    if (!online) {
      void disableNetwork(dbInstance).catch(() => {});
    } else {
      void enableNetwork(dbInstance).catch(() => {});
    }
  };
  window.addEventListener('online', syncNetwork);
  window.addEventListener('offline', syncNetwork);
  if (!lastOnline) {
    void disableNetwork(dbInstance).catch(() => {});
  }
}

let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: [
      browserLocalPersistence,
      indexedDBLocalPersistence,
      browserSessionPersistence,
    ],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
}

// Guard against the upstream @firebase/auth 13.4.0 PopupOperation.onAuthEvent race
// where closing a mobile/iframe popup during token exchange rejects an already-cleared promise.
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason ?? '');
    const stack = reason instanceof Error ? reason.stack || '' : '';
    if (
      msg.includes('Pending promise was never set') &&
      (stack.includes('PopupOperation') || stack.includes('firebase_auth') || msg.includes('INTERNAL ASSERTION FAILED'))
    ) {
      event.preventDefault();
    }
  });
}

export const db = dbInstance;
export const auth = authInstance;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function isTransientFirestoreOfflineError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  const code = String((error as { code?: unknown }).code ?? '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    msg.includes('offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes("backend didn't respond") ||
    msg.includes('within 10 seconds') ||
    msg.includes('failed to get document') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('fetch')
  );
}

function hasValidFirebaseConfig(): boolean {
  const cfg = firebaseConfig as Record<string, unknown>;
  const projectId = typeof cfg.projectId === 'string' ? cfg.projectId.trim() : '';
  const apiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '';
  const appId = typeof cfg.appId === 'string' ? cfg.appId.trim() : '';
  return Boolean(
    projectId &&
      projectId !== 'remixed-project-id' &&
      apiKey &&
      appId &&
      FIRESTORE_DATABASE_ID
  );
}

async function probeFirestoreRestReachability(): Promise<'ok' | 'network_unreachable' | 'bad_config'> {
  try {
    const projectId = encodeURIComponent(firebaseConfig.projectId);
    const dbId = encodeURIComponent(FIRESTORE_DATABASE_ID);
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/test/connection`;
    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) return 'ok';
    const text = await res.text().catch(() => '');
    if (res.status === 404 && !/database .* does not exist/i.test(text)) {
      return 'ok';
    }
    if (res.status === 400 || res.status === 403 || res.status === 404) {
      return 'bad_config';
    }
    return 'network_unreachable';
  } catch {
    return 'network_unreachable';
  }
}

export async function testConnection(): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  if (!hasValidFirebaseConfig()) {
    console.error('Please check your Firebase configuration.');
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  const probe = await probeFirestoreRestReachability();
  if (probe === 'bad_config') {
    console.error('Please check your Firebase configuration.');
    return false;
  }
  return probe === 'ok';
}

let cachedAuthorizedDomains: string[] | null = null;
let pendingGoogleSignIn: Promise<User | null> | null = null;

function isHostAuthorized(hostname: string, domains: string[]): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return true;
  return domains.some((entry) => {
    const raw = entry.trim().toLowerCase();
    if (!raw) return false;
    if (raw === host) return true;
    if (raw.startsWith('*.') && host.endsWith(raw.slice(1))) return true;
    return false;
  });
}

function createFirebaseAuthError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

if (typeof window !== 'undefined' && hasValidFirebaseConfig()) {
  const apiKey = encodeURIComponent(firebaseConfig.apiKey);
  void fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${apiKey}`, {
    method: 'GET',
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((json: { authorizedDomains?: string[] } | null) => {
      if (Array.isArray(json?.authorizedDomains)) {
        cachedAuthorizedDomains = json.authorizedDomains;
      }
    })
    .catch(() => {
      // Non-blocking warm check
    });
}

export function isStandaloneHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const isAiStudio =
    host.includes('run.app') ||
    host.includes('aistudio') ||
    host === 'localhost' ||
    host === '127.0.0.1';
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  return !inIframe && !isAiStudio;
}

export function shouldUseGoogleRedirect(): boolean {
  // Always prefer signInWithPopup first (even on Android/iOS Vercel) because Chrome/Safari
  // third-party storage partitioning drops cross-domain signInWithRedirect state between
  // *.vercel.app and *.firebaseapp.com, looping back to the login screen.
  return false;
}

export async function signInWithGoogleRedirect(): Promise<void> {
  if (
    typeof window !== 'undefined' &&
    cachedAuthorizedDomains &&
    cachedAuthorizedDomains.length > 0 &&
    !isHostAuthorized(window.location.hostname, cachedAuthorizedDomains)
  ) {
    throw createFirebaseAuthError(
      'auth/unauthorized-domain',
      'Firebase: Error (auth/unauthorized-domain).'
    );
  }
  await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  if (typeof window === 'undefined' || !isStandaloneHost()) return null;
  try {
    const result = await getRedirectResult(auth, browserPopupRedirectResolver);
    return result?.user ?? null;
  } catch (err) {
    console.warn('Google redirect result warning:', err);
    return null;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (pendingGoogleSignIn) {
    return pendingGoogleSignIn;
  }

  if (
    typeof window !== 'undefined' &&
    cachedAuthorizedDomains &&
    cachedAuthorizedDomains.length > 0 &&
    !isHostAuthorized(window.location.hostname, cachedAuthorizedDomains)
  ) {
    throw createFirebaseAuthError(
      'auth/unauthorized-domain',
      'Firebase: Error (auth/unauthorized-domain).'
    );
  }

  pendingGoogleSignIn = (async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      return result.user;
    } catch (err) {
      const code = String((err as { code?: unknown })?.code ?? '');
      // On standalone hosts (e.g. Vercel), only fall back to redirect if popup is blocked.
      if (code === 'auth/popup-blocked' && isStandaloneHost()) {
        await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
        return null;
      }
      // Wait briefly in case the popup completed auth state sync just before closing.
      const msg = err instanceof Error ? err.message : String(err ?? '');
      if (
        msg.includes('Pending promise was never set') ||
        msg.includes('cancelled-popup-request')
      ) {
        await new Promise((resolve) => window.setTimeout(resolve, 250));
        if (auth.currentUser && auth.currentUser.email) {
          return auth.currentUser;
        }
        throw createFirebaseAuthError(
          'auth/cancelled-popup-request',
          'Connexion Google interrompue. Veuillez réessayer.'
        );
      }
      if (auth.currentUser && auth.currentUser.email) {
        return auth.currentUser;
      }
      throw err;
    } finally {
      pendingGoogleSignIn = null;
    }
  })();

  return pendingGoogleSignIn;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return lower === 'djinphassa7@gmail.com' || lower === 'djinvektor@gmail.com';
}
