import 'server-only';
import { db } from './firebase-admin';

/** Registro de alterações administrativas (nunca guarda segredos). */
export async function audit(actor: { uid: string; email?: string }, action: string, details: Record<string, unknown> = {}) {
  await db().collection('audit').add({ at: Date.now(), uid: actor.uid, email: actor.email || '', action, details });
}
