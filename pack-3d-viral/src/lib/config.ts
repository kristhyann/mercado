import 'server-only';
import { db } from './firebase-admin';
import { decrypt, encrypt, mask } from './crypto';
import { DEFAULT_PRODUCT } from './defaults';
import type { MpConfigStored, ProductConfig } from './types';

const PRODUCT = 'settings/product';
const MPDOC = 'settings/mercadopago';

export async function getProduct(): Promise<ProductConfig> {
  const s = await db().doc(PRODUCT).get();
  return { ...DEFAULT_PRODUCT, ...(s.exists ? (s.data() as Partial<ProductConfig>) : {}) };
}
export async function saveProduct(p: ProductConfig) {
  await db().doc(PRODUCT).set({ ...p, updatedAt: Date.now() });
}

export interface MpRuntime { publicKey: string; accessToken: string; webhookSecret: string; environment: 'test' | 'production' }

async function getMpStored(): Promise<MpConfigStored> {
  const s = await db().doc(MPDOC).get();
  return { environment: 'test', ...(s.exists ? (s.data() as MpConfigStored) : {}) };
}
/** Credenciais descriptografadas — uso exclusivo no servidor. */
export async function getMpRuntime(): Promise<MpRuntime | null> {
  const c = await getMpStored();
  if (!c.publicKey || !c.accessTokenEnc) return null;
  return {
    publicKey: c.publicKey,
    accessToken: decrypt(c.accessTokenEnc),
    webhookSecret: c.webhookSecretEnc ? decrypt(c.webhookSecretEnc) : '',
    environment: c.environment,
  };
}
/** Versão segura para o painel: nunca devolve os segredos. */
export async function getMpMasked() {
  const c = await getMpStored();
  let tokenTail = '', secretTail = '';
  try { if (c.accessTokenEnc) tokenTail = mask(decrypt(c.accessTokenEnc)); } catch { tokenTail = 'erro ao ler'; }
  try { if (c.webhookSecretEnc) secretTail = mask(decrypt(c.webhookSecretEnc)); } catch { secretTail = 'erro ao ler'; }
  return {
    publicKey: c.publicKey || '',
    hasAccessToken: !!c.accessTokenEnc, accessTokenHint: tokenTail,
    hasWebhookSecret: !!c.webhookSecretEnc, webhookSecretHint: secretTail,
    environment: c.environment, lastTest: c.lastTest || null, updatedAt: c.updatedAt || null,
  };
}
/** Campos vazios mantêm o valor atual (o painel não precisa reenviar segredos). */
export async function saveMp(input: { publicKey?: string; accessToken?: string; webhookSecret?: string; environment: 'test' | 'production' }) {
  const cur = await getMpStored();
  const next: MpConfigStored = {
    ...cur,
    environment: input.environment,
    publicKey: input.publicKey ?? cur.publicKey,
    accessTokenEnc: input.accessToken ? encrypt(input.accessToken) : cur.accessTokenEnc,
    webhookSecretEnc: input.webhookSecret ? encrypt(input.webhookSecret) : cur.webhookSecretEnc,
    updatedAt: Date.now(),
  };
  if (input.accessToken || input.publicKey) delete next.lastTest;
  await db().doc(MPDOC).set(next);
}
export async function setMpTest(result: { ok: boolean; message: string }) {
  await db().doc(MPDOC).set({ lastTest: { ...result, at: Date.now() } }, { merge: true });
}
