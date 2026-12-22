import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'stats', 'community'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function formatReadableFirestoreError(error: unknown): string {
  if (!(error instanceof Error)) return 'Something went wrong. Please try again.';
  const raw = error.message;
  if (raw.includes('Quota exceeded')) {
    return 'Daily database quota has been reached. Quota resets at midnight Pacific time.';
  }
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed.error.toLowerCase().includes('permission')) {
      const p = parsed.path || '';
      if (p.includes('private/info')) {
        return 'Unable to save your private matching preferences. Please sign out, sign back in, and try again.';
      }
      if (p.includes('matchQueue')) {
        return 'Unable to join the matching queue. Please refresh the page and verify your account is signed in.';
      }
      if (p.includes('conversations')) {
        return 'Unable to access this conversation. Please verify you are a participant and signed in.';
      }
      if (p.includes('rooms')) {
        return 'Action blocked by safety rules. Please verify you are signed in and permitted for this room.';
      }
      return 'Action blocked by safety rules. Please refresh the page and verify you are signed in.';
    }
    return parsed.error;
  } catch {
    return raw;
  }
}

testConnection();
