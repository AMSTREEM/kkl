import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const googleCalendarReconnectProvider = new GoogleAuthProvider();
googleCalendarReconnectProvider.addScope(GOOGLE_CALENDAR_SCOPE);
googleCalendarReconnectProvider.setCustomParameters({
  prompt: 'consent',
  include_granted_scopes: 'true',
});

// Memory-only OAuth access token storage (never persisted in localStorage/sessionStorage).
let memoryGoogleAccessToken: string | null = null;
const tokenListeners = new Set<() => void>();

function notifyTokenListeners(): void {
  for (const listener of tokenListeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function setMemoryGoogleAccessToken(token: string | null): void {
  memoryGoogleAccessToken = token && token.trim() ? token.trim() : null;
  notifyTokenListeners();
}

export function getGoogleCalendarAccessToken(): string | null {
  return memoryGoogleAccessToken;
}

export function clearGoogleCalendarAccessToken(): void {
  if (memoryGoogleAccessToken !== null) {
    memoryGoogleAccessToken = null;
    notifyTokenListeners();
  }
}

export function subscribeGoogleCalendarToken(cb: () => void): () => void {
  tokenListeners.add(cb);
  return () => {
    tokenListeners.delete(cb);
  };
}

export function subscribeAuthState(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      clearGoogleCalendarAccessToken();
    }
    cb(user);
  });
}

export async function signInWithGooglePopup() {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    setMemoryGoogleAccessToken(credential.accessToken);
  }
  return result;
}

export async function connectGoogleCalendarAccess(): Promise<string> {
  const result = await signInWithPopup(auth, googleCalendarReconnectProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken?.trim();
  if (!accessToken) {
    throw new Error('Google Calendar permission did not return an active access token. Please try again.');
  }
  setMemoryGoogleAccessToken(accessToken);
  return accessToken;
}

export async function signOutFirebase() {
  clearGoogleCalendarAccessToken();
  return signOut(auth);
}

export function getCurrentAuthUser(): User | null {
  return auth.currentUser;
}
