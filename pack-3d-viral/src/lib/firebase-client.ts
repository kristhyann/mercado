'use client';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';

let auth: Auth | undefined;
/** Firebase Auth no navegador (apenas para o login do painel). */
export function clientAuth(): Auth {
  if (auth) return auth;
  const app = getApps()[0] || initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  });
  auth = getAuth(app);
  const emu = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL;
  if (emu) connectAuthEmulator(auth, emu, { disableWarnings: true });
  return auth;
}
