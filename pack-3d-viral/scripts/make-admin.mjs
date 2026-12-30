// Concede (ou revoga) a permissão de administrador a uma conta do Firebase Authentication.
// Uso: FIREBASE_SERVICE_ACCOUNT_BASE64=... node scripts/make-admin.mjs email@dominio.com [--revoke]
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const email = process.argv[2]; const revoke = process.argv.includes('--revoke');
if (!email) { console.error('Informe o e-mail: node scripts/make-admin.mjs voce@email.com'); process.exit(1); }
const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
if (b64) initializeApp({ credential: cert(JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))) });
else if (process.env.FIREBASE_AUTH_EMULATOR_HOST) initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || 'demo-pack3d' });
else { console.error('Defina FIREBASE_SERVICE_ACCOUNT_BASE64'); process.exit(1); }
const auth = getAuth();
const u = await auth.getUserByEmail(email);
await auth.setCustomUserClaims(u.uid, { ...(u.customClaims || {}), admin: !revoke });
await auth.revokeRefreshTokens(u.uid);
console.log(`${revoke ? 'Permissão removida de' : 'Administrador definido:'} ${email} (uid ${u.uid}). Faça login de novo no painel.`);
