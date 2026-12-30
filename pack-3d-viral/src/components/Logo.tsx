'use client';
import { motion } from 'framer-motion';

/** Logotipo OlhaSó3D com o selo "3D" girando de tempos em tempos. */
export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const fs = size === 'lg' ? 'text-4xl' : 'text-2xl';
  return (
    <span className={`inline-flex items-center font-display font-extrabold tracking-tight ${fs}`} aria-label="OlhaSó3D">
      <span className="text-white">Olha</span>
      <motion.span className="inline-block text-sun" animate={{ y: [0, -3, 0] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 2.4 }}>Só</motion.span>
      <motion.span aria-hidden className="ml-1.5 inline-flex items-center justify-center rounded-lg bg-gradient-to-br from-grape to-lilac px-1.5 py-0.5 text-[0.7em] leading-none text-white shadow-[0_4px_0_#3b0f87]"
        animate={{ rotateY: [0, 0, 360, 360] }} transition={{ duration: 6, times: [0, .7, .9, 1], repeat: Infinity }} style={{ transformPerspective: 400 }}>
        3D
      </motion.span>
    </span>
  );
}
