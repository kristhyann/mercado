import { z } from 'zod';

const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
export const name = z.string().transform(clean).pipe(z.string().min(3, 'Informe seu nome completo').max(80));
export const email = z.string().trim().toLowerCase().pipe(z.string().email('E-mail inválido').max(120));
export const cpf = z.string().transform((s) => s.replace(/\D/g, '')).pipe(z.string().length(11, 'CPF inválido')).refine(validCpf, 'CPF inválido');
const idem = z.string().regex(/^[A-Za-z0-9-]{20,64}$/);

export const pixSchema = z.object({ method: z.literal('pix'), idempotencyKey: idem, name, email, cpf: cpf.optional() });
export const cardSchema = z.object({
  method: z.literal('card'), idempotencyKey: idem, name, email,
  token: z.string().regex(/^[A-Za-z0-9-]{10,100}$/),
  paymentMethodId: z.string().regex(/^[a-z0-9_]{2,30}$/),
  issuerId: z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^\d{1,12}$/)).optional(),
  installments: z.coerce.number().int().min(1).max(1),
  identification: z.object({ type: z.string().regex(/^[A-Z]{2,5}$/), number: z.string().regex(/^[0-9]{5,20}$/) }).optional(),
});
export const checkoutSchema = z.discriminatedUnion('method', [pixSchema, cardSchema]);

const url = z.string().trim().max(500).refine((s) => /^https:\/\//.test(s) || s.startsWith('/'), 'Use um endereço https:// ou /caminho');
export const productSchema = z.object({
  name: z.string().transform(clean).pipe(z.string().min(3).max(120)),
  priceCents: z.coerce.number().int().min(100, 'Mínimo R$ 1,00').max(100000),
  description: z.string().transform(clean).pipe(z.string().max(500)),
  deliveryType: z.enum(['link', 'storage']),
  deliveryValue: z.string().trim().max(500),
  supportContact: z.string().transform(clean).pipe(z.string().max(160)),
  salesEnabled: z.boolean(),
  demoVideos: z.array(z.object({
    id: z.string().regex(/^[a-z0-9-]{1,60}$/), title: z.string().transform(clean).pipe(z.string().max(80)),
    src: url, poster: url, enabled: z.boolean(),
  })).max(20),
}).superRefine((p, ctx) => {
  if (p.deliveryType === 'link' && p.deliveryValue && !/^https:\/\//.test(p.deliveryValue)) ctx.addIssue({ code: 'custom', path: ['deliveryValue'], message: 'O link de entrega deve começar com https://' });
  if (p.deliveryType === 'storage' && p.deliveryValue && !/^[\w\-./ ]+$/.test(p.deliveryValue)) ctx.addIssue({ code: 'custom', path: ['deliveryValue'], message: 'Caminho de arquivo inválido' });
  if (p.salesEnabled && !p.deliveryValue) ctx.addIssue({ code: 'custom', path: ['salesEnabled'], message: 'Configure a entrega antes de abrir as vendas' });
});
export const mpSchema = z.object({
  publicKey: z.string().trim().regex(/^(APP_USR|TEST)-[\w-]{10,120}$/, 'Public Key inválida').optional().or(z.literal('').transform(() => undefined)),
  accessToken: z.string().trim().regex(/^(APP_USR|TEST)-[\w-]{10,200}$/, 'Access Token inválido').optional().or(z.literal('').transform(() => undefined)),
  webhookSecret: z.string().trim().regex(/^[\w-]{16,200}$/, 'Segredo inválido').optional().or(z.literal('').transform(() => undefined)),
  environment: z.enum(['test', 'production']),
});

export function validCpf(c: string): boolean {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += +c[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +c[9] && dv(10) === +c[10];
}
