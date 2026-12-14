import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';
import { getFirestore, Firestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage, FirebaseStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// ===============================================================
// 1. Client App Configuration (studirad-platform-new)
// Synchronized with live web application
// ===============================================================
export const clientFirebaseConfig = {
  apiKey: "AIzaSyD1ohcDmEayFGq1kH6GuuNczvJt8oY27WM",
  authDomain: "studirad-platform-new.firebaseapp.com",
  projectId: "studirad-platform-new",
  storageBucket: "studirad-platform-new.firebasestorage.app",
  messagingSenderId: "245412794093",
  appId: "1:245412794093:web:5986d5b30e4976701786e4"
};

// ===============================================================
// 2. Admin App Configuration (studirad-admin-portal)
// Synchronized with live admin portal
// ===============================================================
export const adminFirebaseConfig = {
  apiKey: "AIzaSyBY1KiDfPSAHrxJfRQgcCpf1OkPZOrbNb0",
  authDomain: "studirad-admin-portal.firebaseapp.com",
  projectId: "studirad-admin-portal",
  storageBucket: "studirad-admin-portal.firebasestorage.app",
  messagingSenderId: "287772443459",
  appId: "1:287772443459:web:a91211f5621deb6bd965f6"
};

import appletConfig from '../firebase-applet-config.json';

// Initialize Client App safely (studirad-platform-new)
const existingApp = getApps().find((a) => a.name === '[DEFAULT]');
export const app: FirebaseApp = existingApp || initializeApp(clientFirebaseConfig);

export const db: Firestore = getFirestore(app);
export const auth: Auth = getAuth(app);
export const storage: FirebaseStorage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Initialize Admin App separately with unique name "adminApp" (studirad-admin-portal)
const existingAdminApp = getApps().find((a) => a.name === 'adminApp');
export const adminApp: FirebaseApp = existingAdminApp || initializeApp(adminFirebaseConfig, 'adminApp');

export const adminDb: Firestore = getFirestore(adminApp);
export const adminAuth: Auth = getAuth(adminApp);
export const adminStorage: FirebaseStorage = getStorage(adminApp);

// Initialize Dedicated AI Studio Applet Database & Auth (graphical-silicon-1s6r9 / ai-studio-studiradmobileap-6f5d2912-b23e-4c44-828e-081071b478b2)
const existingAppletApp = getApps().find((a) => a.name === 'appletApp');
export const appletApp: FirebaseApp = existingAppletApp || initializeApp(appletConfig, 'appletApp');
const appletDatabaseId =
  (appletConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-studiradmobileap-6f5d2912-b23e-4c44-828e-081071b478b2';
export const appletDb: Firestore = getFirestore(appletApp, appletDatabaseId);
export const appletAuth: Auth = getAuth(appletApp);
export const appletGoogleProvider = new GoogleAuthProvider();
appletGoogleProvider.setCustomParameters({ prompt: 'select_account' });

import { uploadFileToCloudinary } from './services/cloudinaryService';

/**
 * Upload a file directly to Cloudinary storage
 * and return the persistent public URL for Firestore records.
 */
export async function uploadFileToFirebaseStorage(
  file: File,
  folder: string = 'materials'
): Promise<string> {
  return await uploadFileToCloudinary(file, folder);
}


// Connection test against primary appletDb
async function testConnection() {
  try {
    await getDocFromServer(doc(appletDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase connection: offline or checking network.');
    }
  }
}
testConnection();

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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): void {
  const activeUser = appletAuth.currentUser || auth.currentUser || adminAuth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: activeUser?.uid,
      email: activeUser?.email,
      emailVerified: activeUser?.emailVerified,
      isAnonymous: activeUser?.isAnonymous,
      tenantId: activeUser?.tenantId,
      providerInfo: activeUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Operation notice: ', JSON.stringify(errInfo));
}
