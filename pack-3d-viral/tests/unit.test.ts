import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { WebhookSignatureValidator } from 'mercadopago';
import { decrypt, encrypt, mask, safeEqual, sha256 } from '@/lib/crypto';
import { checkoutSchema, mpSchema, productSchema, validCpf } from '@/lib/validation';
import { mapStatus, rejectMessage } from '@/lib/mercadopago';
import { scrub } from '@/lib/log';
import { DEFAULT_PRODUCT } from '@/lib/defaults';
import { orderIdFor } from '@/lib/orders';

describe('criptografia das credenciais', () => {
  it('criptografa e descriptografa (AES-256-GCM) sem deixar o texto aberto', () => {
    const box = encrypt('APP_USR-123-segredo');
    expect(box).not.toContain('segredo');
    expect(decrypt(box)).toBe('APP_USR-123-segredo');
    expect(encrypt('x')).not.toBe(encrypt('x')); // IV aleatório
  });
  it('recusa dados adulterados', () => {
    const box = encrypt('abc'); const parts = box.split('.'); parts[3] = Buffer.from('zzz').toString('base64url');
    expect(() => decrypt(parts.join('.'))).toThrow();
  });
  it('mascara e compara em tempo constante', () => {
    expect(mask('APP_USR-abcdef1234')).toBe('••••1234');
    expect(safeEqual('a', 'a')).toBe(true); expect(safeEqual('a', 'b')).toBe(false); expect(safeEqual('a', 'ab')).toBe(false);
  });
});

describe('validação de entradas', () => {
  const base = { idempotencyKey: '3b241101-e2bb-4255-8caf-4136c566a962', name: 'Maria Silva', email: 'Maria@Email.com' };
  it('aceita Pix válido, normaliza e-mail e ignora valor enviado pelo navegador', () => {
    const r = checkoutSchema.parse({ ...base, method: 'pix', transaction_amount: 0.01, amount: 1 });
    expect(r).toEqual({ ...base, email: 'maria@email.com', method: 'pix' });
  });
  it('remove tags e caracteres de controle do nome', () => {
    const r = checkoutSchema.parse({ ...base, method: 'pix', name: '<script>Ana</script> Souza' });
    expect(r.name).not.toMatch(/[<>]/);
  });
  it('recusa e-mail inválido, chave curta e parcelas > 1', () => {
    expect(checkoutSchema.safeParse({ ...base, method: 'pix', email: 'x@' }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, method: 'pix', idempotencyKey: 'curta' }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, method: 'card', token: 'tok-aprovado-1234', paymentMethodId: 'visa', installments: 3 }).success).toBe(false);
  });
  it('valida CPF', () => { expect(validCpf('12345678909')).toBe(true); expect(validCpf('11111111111')).toBe(false); expect(validCpf('12345678900')).toBe(false); });
  it('produto: exige entrega antes de abrir vendas e link https', () => {
    expect(productSchema.safeParse({ ...DEFAULT_PRODUCT, salesEnabled: true, deliveryValue: '' }).success).toBe(false);
    expect(productSchema.safeParse({ ...DEFAULT_PRODUCT, deliveryValue: 'http://inseguro.com' }).success).toBe(false);
    expect(productSchema.safeParse({ ...DEFAULT_PRODUCT, salesEnabled: true, deliveryValue: 'https://drive.google.com/x' }).success).toBe(true);
    expect(productSchema.safeParse({ ...DEFAULT_PRODUCT, priceCents: 50 }).success).toBe(false);
  });
  it('credenciais do MP: formato e campos vazios mantêm o atual', () => {
    expect(mpSchema.safeParse({ environment: 'test', accessToken: 'qualquer' }).success).toBe(false);
    expect(mpSchema.parse({ environment: 'test', accessToken: '', publicKey: '' })).toEqual({ environment: 'test', accessToken: undefined, publicKey: undefined, webhookSecret: undefined });
  });
});

describe('status do Mercado Pago', () => {
  it('mapeia status e detalhes', () => {
    expect(mapStatus('approved')).toBe('approved'); expect(mapStatus('in_process')).toBe('pending'); expect(mapStatus('authorized')).toBe('pending');
    expect(mapStatus('cancelled', 'expired')).toBe('expired'); expect(mapStatus('cancelled', 'by_payer')).toBe('cancelled');
    expect(mapStatus('refunded')).toBe('refunded'); expect(mapStatus('charged_back')).toBe('charged_back'); expect(mapStatus('rejected')).toBe('rejected');
  });
  it('traduz recusas', () => { expect(rejectMessage('cc_rejected_insufficient_amount')).toMatch(/insuficiente/); expect(rejectMessage('xyz')).toMatch(/recusado/); });
});

describe('logs sanitizados', () => {
  it('remove tokens, e-mails, CPF e código Pix', () => {
    const s = scrub({ t: 'APP_USR-1234567890-abcdef', a: 'Bearer abc.def', e: 'joao@x.com', c: '123.456.789-09', p: '00020126580014br.gov.bcb.pix0136abc' });
    expect(s).not.toMatch(/APP_USR-1234|abc\.def|joao@|456\.789|br\.gov/);
  });
});

describe('assinatura do webhook (validador oficial do SDK)', () => {
  const secret = 'segredo-webhook-123456';
  const sign = (id: string, req: string, ts: string) => createHmac('sha256', secret).update(`id:${id};request-id:${req};ts:${ts};`).digest('hex');
  it('aceita assinatura correta e recusa adulterada', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    const v1 = sign('123', 'req-1', ts);
    expect(() => WebhookSignatureValidator.validate({ xSignature: `ts=${ts},v1=${v1}`, xRequestId: 'req-1', dataId: '123', secret })).not.toThrow();
    expect(() => WebhookSignatureValidator.validate({ xSignature: `ts=${ts},v1=${v1}`, xRequestId: 'req-1', dataId: '124', secret })).toThrow();
    expect(() => WebhookSignatureValidator.validate({ xSignature: `ts=${ts},v1=${v1}`, xRequestId: 'req-1', dataId: '123', secret: 'outro' })).toThrow();
  });
});

describe('idempotência', () => {
  it('a mesma chave gera sempre o mesmo pedido', () => {
    expect(orderIdFor('abc')).toBe(orderIdFor('abc')); expect(orderIdFor('abc')).not.toBe(orderIdFor('abd'));
    expect(orderIdFor('abc')).toMatch(/^[a-f0-9]{32}$/); expect(sha256('a')).toHaveLength(64);
  });
});
