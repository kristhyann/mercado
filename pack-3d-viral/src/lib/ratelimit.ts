import 'server-only';
import { db } from './firebase-admin';
import { sha256 } from './crypto';

/** Limite por janela fixa, persistido no Firestore (funciona entre instâncias da Vercel). */
export async function rateLimit(scope: string, id: string, max: number, windowSec: number): Promise<boolean> {
  const win = Math.floor(Date.now() / 1000 / windowSec);
  const ref = db().collection('ratelimits').doc(sha256(`${scope}:${id}:${win}`).slice(0, 40));
  return db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const n = (s.exists ? (s.data()!.n as number) : 0) + 1;
    tx.set(ref, { n, expiresAt: new Date((win + 2) * windowSec * 1000) }); // TTL do Firestore pode limpar por expiresAt
    return n <= max;
  });
}
