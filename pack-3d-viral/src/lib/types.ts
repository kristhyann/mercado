export type OrderStatus = 'created' | 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired' | 'refunded' | 'charged_back' | 'flagged';
export type Method = 'pix' | 'card';

export interface DemoVideo { id: string; title: string; src: string; poster: string; enabled: boolean }
export interface ProductConfig {
  name: string;
  priceCents: number;
  description: string;
  deliveryType: 'link' | 'storage';
  /** link externo OU caminho no bucket privado (nunca enviado ao navegador antes do pagamento) */
  deliveryValue: string;
  supportContact: string;
  salesEnabled: boolean;
  demoVideos: DemoVideo[];
  updatedAt?: number;
}
export interface MpConfigStored {
  publicKey?: string;
  accessTokenEnc?: string;
  webhookSecretEnc?: string;
  environment: 'test' | 'production';
  lastTest?: { ok: boolean; at: number; message: string };
  updatedAt?: number;
}
export interface Order {
  id: string;
  idempotencyKey: string;
  status: OrderStatus;
  method: Method;
  amountCents: number;
  currency: 'BRL';
  productName: string;
  payerName: string;
  payerEmail: string;
  paymentId?: string;
  statusDetail?: string;
  environment: 'test' | 'production';
  pix?: { qrCode: string; qrCodeBase64: string; ticketUrl?: string; expiresAt: number };
  challenge?: { url: string; creq: string };
  tokenHashes: string[];
  createdAt: number;
  updatedAt: number;
  approvedAt?: number;
  deliveredAt?: number;
  emailSentAt?: number;
  accessCount?: number;
  flagReason?: string;
}
