import 'server-only';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { env } from './env';

let app: App | undefined;
function getApp(): App {
  if (app) return app;
  if (getApps().length) return (app = getApps()[0]);
  const b64 = env('FIREBASE_SERVICE_ACCOUNT_BASE64');
  const projectId = env('FIREBASE_PROJECT_ID') || env('NEXT_PUBLIC_FIREBASE_PROJECT_ID');
  const storageBucket = env('FIREBASE_STORAGE_BUCKET');
  if (b64) {
    const sa = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
    app = initializeApp({ credential: cert(sa), projectId: sa.project_id || projectId, storageBucket });
  } else if (env('FIRESTORE_EMULATOR_HOST')) {
    app = initializeApp({ projectId: projectId || 'demo-pack3d', storageBucket }); // emulador (testes)
  } else {
    throw new Error('Configure FIREBASE_SERVICE_ACCOUNT_BASE64');
  }
  return app;
}
let fs: Firestore | undefined;
export function db(): Firestore {
  if (!fs) { fs = getFirestore(getApp()); fs.settings({ ignoreUndefinedProperties: true }); }
  return fs;
}
export const adminAuth = () => getAuth(getApp());
export const bucket = () => getStorage(getApp()).bucket();
