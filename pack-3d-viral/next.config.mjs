// Cabeçalhos de segurança aplicados a todas as rotas.
const MP = 'https://*.mercadopago.com https://*.mercadopago.com.br https://*.mercadolibre.com https://*.mercadolivre.com https://*.mlstatic.com';
const FB = 'https://*.googleapis.com https://*.firebaseapp.com https://apis.google.com https://*.gstatic.com';
const dev = process.env.NODE_ENV !== 'production';
const authEmu = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL || ''; // só em testes locais
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${dev ? "'unsafe-eval'" : ''} https://sdk.mercadopago.com ${MP} https://apis.google.com https://www.gstatic.com`,
  `style-src 'self' 'unsafe-inline' ${MP}`,
  `img-src 'self' data: blob: ${MP} https://storage.googleapis.com https://firebasestorage.googleapis.com`,
  `media-src 'self' blob: https://storage.googleapis.com https://firebasestorage.googleapis.com`,
  `font-src 'self' data: ${MP}`,
  `connect-src 'self' ${MP} https://api.mercadopago.com ${FB} ${dev ? 'http://127.0.0.1:* http://localhost:* ws://localhost:*' : ''} ${authEmu}`,
  `frame-src ${MP} https://*.firebaseapp.com https://*.mercadopago.com.ar https://*.mercadolibre.com.br *.acs.mastercard.com *.visa.com https:`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https:",
  "object-src 'none'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self)' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        ],
      },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }] },
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      { source: '/previews/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, immutable' }] },
    ];
  },
};
export default nextConfig;
