'use client';
import { useEffect, useRef, useState } from 'react';

const AUDIO_EVENT = 'pack3d:audio';
/** Vídeo de prévia: só carrega/toca quando visível, começa mudo e pausa fora da tela. */
export function DemoVideo({ src, poster, title, audioControl = true, priority = false }: { src: string; poster: string; title: string; audioControl?: boolean; priority?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [loaded, setLoaded] = useState(priority);
  const visible = useRef(false);
  useEffect(() => { const v = ref.current; if (!v || !loaded) return; v.load(); if (visible.current) v.play().catch(() => {}); }, [loaded]);
  useEffect(() => {
    const v = ref.current; if (!v) return;
    const io = new IntersectionObserver(([e]) => {
      visible.current = e.isIntersecting && e.intersectionRatio >= 0.6;
      if (visible.current) { setLoaded(true); if (v.currentSrc) v.play().catch(() => {}); }
      else { v.pause(); if (!v.muted) { v.muted = true; setMuted(true); } }
    }, { threshold: [0, 0.6, 1] });
    io.observe(v);
    const onOther = (ev: Event) => { if ((ev as CustomEvent).detail !== v && !v.muted) { v.muted = true; setMuted(true); } };
    window.addEventListener(AUDIO_EVENT, onOther);
    return () => { io.disconnect(); window.removeEventListener(AUDIO_EVENT, onOther); };
  }, []);
  const toggle = () => {
    const v = ref.current; if (!v) return;
    const next = !v.muted; v.muted = next; setMuted(next);
    if (!next) { window.dispatchEvent(new CustomEvent(AUDIO_EVENT, { detail: v })); v.play().catch(() => {}); }
  };
  return (
    <div className="relative h-full w-full">
      <video ref={ref} className="h-full w-full object-cover" poster={poster} muted playsInline loop preload={loaded ? 'auto' : 'none'} aria-label={`Prévia: ${title}`}>
        {loaded && <source src={src} type="video/mp4" />}
      </video>
      {audioControl && (
        <button type="button" onClick={toggle} aria-pressed={!muted} aria-label={muted ? `Ativar som de ${title}` : `Desativar som de ${title}`}
          className="absolute bottom-3 right-3 grid h-11 w-11 place-items-center rounded-full bg-black/60 text-xl backdrop-blur transition hover:bg-black/80">
          <span aria-hidden>{muted ? '🔇' : '🔊'}</span>
        </button>
      )}
    </div>
  );
}
