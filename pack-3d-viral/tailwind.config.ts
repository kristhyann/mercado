import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#07060f', night: '#100c24', grape: '#6d28d9', lilac: '#a78bfa',
        sun: '#ffd23f', lime: '#4ade80', ember: '#ff7a1a',
      },
      fontFamily: { display: ['var(--font-display)'], body: ['var(--font-body)'] },
      boxShadow: { glow: '0 0 40px rgba(255,210,63,.35)', pop: '0 10px 0 #a16207' },
    },
  },
  plugins: [],
} satisfies Config;
