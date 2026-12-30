'use client';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useInView, useMotionValue, useSpring, useScroll, useTransform } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Logo } from './Logo';
import { BuyButton } from './BuyButton';
import { DemoVideo } from './DemoVideo';
import { brlParts } from '@/lib/format';

export interface LandingVideo { id: string; title: string; src: string; poster: string }
interface Props { priceCents: number; salesEnabled: boolean; videos: LandingVideo[]; supportContact: string }

const reveal = { initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-60px' }, transition: { duration: .6, ease: [.2, .8, .2, 1] } } as const;

export default function Landing({ priceCents, salesEnabled, videos, supportContact }: Props) {
  const price = brlParts(priceCents);
  return (
    <div className="grain relative">
      <Glows />
      <Header salesEnabled={salesEnabled} />
      <main id="conteudo" className="relative z-10">
        <Hero price={price} salesEnabled={salesEnabled} videos={videos} />
        <Carousel videos={videos} />
        <Results />
        <Benefits />
        <Audience />
        <Steps />
        <Offer price={price} salesEnabled={salesEnabled} />
        <Faq priceLabel={`R$ ${price.int},${price.dec}`} supportContact={supportContact} />
      </main>
      <Footer supportContact={supportContact} />
      <StickyBuy price={price} salesEnabled={salesEnabled} />
    </div>
  );
}

function Glows() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-grape/40 blur-[120px]" />
      <div className="absolute -right-40 top-1/3 h-[30rem] w-[30rem] rounded-full bg-sun/15 blur-[120px]" />
      <div className="absolute -bottom-40 left-1/4 h-[30rem] w-[30rem] rounded-full bg-lime/15 blur-[120px]" />
    </div>
  );
}

function Header({ salesEnabled }: { salesEnabled: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-ink/70 backdrop-blur-md">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-sun focus:px-3 focus:py-2 focus:text-ink">Pular para o conteúdo</a>
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" aria-label="OlhaSó3D — início"><Logo /></Link>
        <nav className="hidden items-center gap-6 text-sm text-white/70 md:flex" aria-label="Seções">
          <a href="#videos" className="hover:text-white">Vídeos</a><a href="#resultados" className="hover:text-white">Resultados</a>
          <a href="#oferta" className="hover:text-white">Oferta</a><a href="#faq" className="hover:text-white">Dúvidas</a>
        </nav>
        {salesEnabled && <Link href="/checkout" className="rounded-full bg-sun px-4 py-2 text-sm font-extrabold text-ink shadow-[0_4px_0_#a16207] transition active:translate-y-1 active:shadow-none">Comprar</Link>}
      </div>
    </header>
  );
}

function Price({ price, big }: { price: { int: string; dec: string }; big?: boolean }) {
  return (
    <span className={`inline-flex items-start font-display font-extrabold leading-none ${big ? 'text-7xl sm:text-8xl' : 'text-5xl'}`}>
      <span className={`${big ? 'mt-3 text-3xl' : 'mt-1.5 text-xl'} mr-1 text-white/90`}>R$</span>
      <span className="txt-3d">{price.int}</span>
      <span className={`${big ? 'mt-2 text-4xl' : 'mt-1 text-2xl'} txt-3d`}>,{price.dec}</span>
    </span>
  );
}

function Hero({ price, salesEnabled, videos }: { price: { int: string; dec: string }; salesEnabled: boolean; videos: LandingVideo[] }) {
  const trio = videos.slice(0, 3);
  return (
    <section className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-10 md:grid-cols-2 md:pt-16">
      <div className="relative z-10 text-center md:text-left">
        <motion.p {...reveal} className="mb-4 inline-flex items-center gap-2 rounded-full border border-lime/40 bg-lime/10 px-3 py-1 text-xs font-semibold text-lime">
          <span className="h-2 w-2 animate-pulse rounded-full bg-lime" /> Pack 3D Viral — pagamento único
        </motion.p>
        <motion.h1 {...reveal} className="font-display text-[2.1rem] font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
          Comece a postar vídeos 3D <span className="txt-3d">sem precisar criar</span> ou editar <span className="relative whitespace-nowrap">absolutamente nada!
            <svg aria-hidden viewBox="0 0 300 20" className="absolute -bottom-2 left-0 w-full text-lime"><path d="M2 14 Q 150 0 298 12" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg></span>
        </motion.h1>
        <motion.p {...reveal} transition={{ ...reveal.transition, delay: .1 }} className="mx-auto mt-6 max-w-md text-lg text-white/80 md:mx-0">
          Tenha acesso a <b className="text-white">mais de 90 vídeos 3D</b> prontos para publicar nas suas redes sociais.
        </motion.p>
        <motion.div {...reveal} transition={{ ...reveal.transition, delay: .2 }} className="mt-6 flex flex-col items-center gap-1 md:items-start">
          <span className="text-sm uppercase tracking-widest text-white/60">Tudo isso por apenas</span>
          <Price price={price} big />
        </motion.div>
        <motion.div {...reveal} transition={{ ...reveal.transition, delay: .3 }} className="mt-8">
          <BuyButton disabled={!salesEnabled} className="w-full px-8 py-5 text-lg sm:w-auto sm:text-xl">QUERO MEU PACK 3D AGORA <span aria-hidden>→</span></BuyButton>
          <p className="mt-3 text-xs text-white/55">🔒 Pagamento seguro via Mercado Pago · Pix ou cartão · Sem mensalidade</p>
        </motion.div>
      </div>
      <PhoneStack videos={trio} />
    </section>
  );
}

/** Três celulares flutuando com prévias reais do pack. */
function PhoneStack({ videos }: { videos: LandingVideo[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y1 = useTransform(scrollYProgress, [0, 1], [40, -40]);
  const y2 = useTransform(scrollYProgress, [0, 1], [-20, 30]);
  const pos = [
    { cls: 'left-0 top-10 w-[42%] -rotate-[9deg] z-10', y: y2, d: 0 },
    { cls: 'left-1/2 top-0 w-[50%] -translate-x-1/2 z-20', y: y1, d: .4 },
    { cls: 'right-0 top-12 w-[42%] rotate-[9deg] z-10', y: y2, d: .8 },
  ];
  return (
    <div ref={ref} className="relative mx-auto aspect-[4/5] w-full max-w-md [perspective:1200px]">
      <Image src="/img/mascote-acenando.webp" alt="Mascote OlhaSó3D acenando" width={348} height={865} priority className="absolute -bottom-6 -left-4 z-30 w-[22%] drop-shadow-[0_20px_30px_rgba(0,0,0,.6)]" />
      {videos.map((v, i) => (
        <motion.div key={v.id} style={{ y: pos[i].y }} className={`absolute ${pos[i].cls}`}>
          <motion.div animate={{ y: [0, -10, 0] }} transition={{ duration: 4, delay: pos[i].d, repeat: Infinity, ease: 'easeInOut' }} className="phone-frame">
            <div className="screen aspect-[9/16]"><DemoVideo src={v.src} poster={v.poster} title={v.title} audioControl={i === 1} priority={i === 1} /></div>
          </motion.div>
        </motion.div>
      ))}
      <div aria-hidden className="absolute -bottom-4 left-1/2 h-10 w-3/4 -translate-x-1/2 rounded-full bg-black/60 blur-2xl" />
    </div>
  );
}

function SectionTitle({ kicker, title, sub }: { kicker: string; title: React.ReactNode; sub?: string }) {
  return (
    <motion.div {...reveal} className="mx-auto mb-10 max-w-2xl text-center">
      <p className="mb-2 text-xs font-bold uppercase tracking-[.25em] text-lilac">{kicker}</p>
      <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">{title}</h2>
      {sub && <p className="mt-3 text-white/70">{sub}</p>}
    </motion.div>
  );
}

function Carousel({ videos }: { videos: LandingVideo[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const go = (d: number) => { const t = track.current; if (!t) return; const w = (t.firstElementChild as HTMLElement)?.offsetWidth || 260; t.scrollBy({ left: d * (w + 16), behavior: 'smooth' }); };
  const onScroll = () => { const t = track.current; if (!t) return; const w = (t.firstElementChild as HTMLElement)?.offsetWidth || 260; setIdx(Math.round(t.scrollLeft / (w + 16))); };
  return (
    <section id="videos" className="relative py-16" aria-roledescription="carrossel" aria-label="Prévias dos vídeos do pack">
      <SectionTitle kicker="Prévias reais" title={<>Veja alguns dos vídeos que <span className="txt-3d">vêm no pack</span></>} sub="Trechos de vídeos reais do pack. Toque no 🔇 para ouvir." />
      <div className="relative mx-auto max-w-6xl">
        <div ref={track} onScroll={onScroll} className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-[12%] pb-6 sm:px-4" tabIndex={0} aria-label="Lista de vídeos, role para o lado">
          {videos.map((v, i) => (
            <figure key={v.id} className="w-[76%] shrink-0 snap-center sm:w-[260px]" aria-label={`${i + 1} de ${videos.length}: ${v.title}`}>
              <div className="phone-frame"><div className="screen aspect-[9/16]"><DemoVideo src={v.src} poster={v.poster} title={v.title} /></div></div>
              <figcaption className="mt-3 text-center text-sm font-semibold text-white/80">{v.title}</figcaption>
            </figure>
          ))}
        </div>
        <button type="button" onClick={() => go(-1)} aria-label="Vídeo anterior" className="absolute left-2 top-[40%] hidden h-12 w-12 place-items-center rounded-full bg-white/10 text-2xl backdrop-blur hover:bg-white/20 sm:grid">‹</button>
        <button type="button" onClick={() => go(1)} aria-label="Próximo vídeo" className="absolute right-2 top-[40%] hidden h-12 w-12 place-items-center rounded-full bg-white/10 text-2xl backdrop-blur hover:bg-white/20 sm:grid">›</button>
        <div className="mt-2 flex justify-center gap-1.5 sm:hidden" aria-hidden>
          {videos.map((v, i) => <span key={v.id} className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-sun' : 'w-1.5 bg-white/30'}`} />)}
        </div>
      </div>
      <p className="mx-auto mt-6 max-w-xl px-4 text-center text-xs text-white/50">As prévias mostram alguns segundos de cada vídeo. Os arquivos completos são liberados somente após a confirmação do pagamento.</p>
    </section>
  );
}

function Counter({ to, prefix = '', suffix = '' }: { to: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const mv = useMotionValue(0);
  const sp = useSpring(mv, { duration: 2000, bounce: 0 });
  const [txt, setTxt] = useState('0');
  useEffect(() => { if (inView) mv.set(to); }, [inView, mv, to]);
  useEffect(() => sp.on('change', (v) => setTxt(Math.round(v).toLocaleString('pt-BR'))), [sp]);
  return <span ref={ref} className="tabular-nums">{prefix}{txt}{suffix}</span>;
}

function Results() {
  const stats = [
    { n: 11700, label: 'seguidores no Instagram', pre: '', suf: '' },
    { n: 1742836, label: 'visualizações em 30 dias', pre: '', suf: '' },
    { n: 10680, label: 'novos seguidores líquidos em 30 dias', pre: '+', suf: '' },
    { n: 867, label: 'visualizações em um único vídeo', pre: '', suf: ' mil' },
  ];
  return (
    <section id="resultados" className="relative mx-auto max-w-6xl px-4 py-16">
      <SectionTitle kicker="Resultados reais do perfil @olhaso_3d" title={<>Esse formato de vídeo <span className="txt-3d">já funciona</span> no nosso perfil</>} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div key={s.label} {...reveal} transition={{ ...reveal.transition, delay: i * .08 }} className="card-glass rounded-3xl p-5 text-center">
            <div className="font-display text-3xl font-extrabold text-sun sm:text-4xl"><Counter to={s.n} prefix={s.pre} suffix={s.suf} /></div>
            <div className="mt-1 text-xs text-white/70 sm:text-sm">{s.label}</div>
          </motion.div>
        ))}
      </div>
      <div className="mt-10 grid items-start gap-8 md:grid-cols-2">
        {[
          { src: '/provas/painel-30-dias.webp', alt: 'Captura do painel do Instagram do @olhaso_3d: 1.742.836 visualizações e 11.700 seguidores nos últimos 30 dias', cap: 'Painel do Instagram — últimos 30 dias' },
          { src: '/provas/perfil-olhaso3d.webp', alt: 'Captura do perfil @olhaso_3d com 11,7 mil seguidores e vídeo com 867 mil visualizações', cap: 'Perfil @olhaso_3d — vídeo com 867 mil visualizações' },
        ].map((p, i) => (
          <motion.figure key={p.src} {...reveal} transition={{ ...reveal.transition, delay: i * .1 }} className="mx-auto w-full max-w-[300px]">
            <div className={`phone-frame ${i ? 'rotate-2' : '-rotate-2'}`}><div className="screen"><Image src={p.src} alt={p.alt} width={720} height={1600} className="h-auto w-full" sizes="300px" /></div></div>
            <figcaption className="mt-4 text-center text-sm text-white/70">{p.cap}</figcaption>
          </motion.figure>
        ))}
      </div>
      <p className="mx-auto mt-10 max-w-2xl rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-sm text-white/70">
        ⚠️ Esses números são <b className="text-white">resultados reais do perfil OlhaSó3D</b> (capturas de tela do painel do Instagram, dezembro de 2026) e servem para mostrar o potencial do formato.
        <b className="text-white"> Não são promessa nem garantia</b> de resultado: o desempenho de cada perfil depende de vários fatores, como frequência, nicho e algoritmo das plataformas.
      </p>
    </section>
  );
}

function Benefits() {
  const items = [
    ['🎬', 'Mais de 90 vídeos 3D prontos', 'Animações 3D narradas, em formato vertical, prontas para publicar.'],
    ['✂️', 'Não precisa saber editar', 'Nada de programa de edição: baixe e poste.'],
    ['🙈', 'Não precisa aparecer', 'Ideal para quem quer um perfil sem mostrar o rosto.'],
    ['⏱️', 'Economize tempo', 'Pare de gastar horas criando conteúdo do zero.'],
    ['🧠', 'Temas variados', 'Curiosidades, animais, desafios, construções, histórias e mais.'],
    ['📱', 'Reels, TikTok e Shorts', 'Formato 9:16 que funciona nas três plataformas.'],
    ['⚡', 'Comece hoje', 'Receba o acesso logo após a confirmação do pagamento.'],
    ['💳', 'Pagamento único', 'Sem mensalidade e sem assinatura.'],
  ];
  return (
    <section className="relative mx-auto max-w-6xl px-4 py-16">
      <SectionTitle kicker="Benefícios" title={<>Tudo que você precisa para <span className="txt-3d">postar com frequência</span></>}
        sub="Os vídeos foram feitos com formatos pensados para engajar (gancho nos primeiros segundos, ritmo rápido, legenda na tela). Engajamento e viralização não são garantidos." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([ic, t, d], i) => (
          <motion.div key={t} {...reveal} transition={{ ...reveal.transition, delay: (i % 4) * .07 }} whileHover={{ y: -6, rotateX: 4 }} className="card-glass group rounded-3xl p-6 [transform-style:preserve-3d]">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-grape to-lilac text-3xl shadow-[0_6px_0_#3b0f87] transition group-hover:scale-110" aria-hidden>{ic}</div>
            <h3 className="font-display text-lg font-extrabold">{t}</h3>
            <p className="mt-1 text-sm text-white/70">{d}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function Audience() {
  const list = ['Criadores de conteúdo', 'Quem quer começar um perfil do zero', 'Donos de canais sem aparecer', 'Administradores de páginas de entretenimento', 'Quem não sabe editar vídeos', 'Quem quer postar com mais frequência'];
  return (
    <section className="relative mx-auto max-w-6xl px-4 py-16">
      <div className="card-glass relative overflow-hidden rounded-[2rem] p-6 sm:p-10">
        <div className="grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[.25em] text-lilac">Para quem é</p>
            <h2 className="font-display text-3xl font-extrabold sm:text-4xl">O Pack 3D Viral é para você que é…</h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {list.map((l, i) => (
                <motion.li key={l} {...reveal} transition={{ ...reveal.transition, delay: i * .06 }} className="flex items-start gap-3 rounded-2xl bg-white/5 p-3">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lime text-sm font-extrabold text-ink" aria-hidden>✓</span><span>{l}</span>
                </motion.li>
              ))}
            </ul>
          </div>
          <Image src="/img/mascote-apontando.webp" alt="" width={274} height={857} className="mx-auto hidden w-40 drop-shadow-[0_20px_30px_rgba(0,0,0,.6)] md:block" />
        </div>
      </div>
    </section>
  );
}

function Steps() {
  const s = [['1', 'Garanta o pack', 'Pague com Pix ou cartão aqui mesmo, sem sair da página.'], ['2', 'Receba o acesso', 'Assim que o pagamento é confirmado, o acesso é liberado na tela e no seu e-mail.'], ['3', 'Escolha e poste', 'Escolha os vídeos e publique com frequência.']];
  return (
    <section className="relative mx-auto max-w-5xl px-4 py-16">
      <SectionTitle kicker="Como funciona" title={<>Simples assim, em <span className="txt-3d">3 passos</span></>} />
      <ol className="grid gap-4 md:grid-cols-3">
        {s.map(([n, t, d], i) => (
          <motion.li key={n} {...reveal} transition={{ ...reveal.transition, delay: i * .1 }} className="card-glass relative rounded-3xl p-6 pt-10">
            <span className="txt-3d absolute -top-6 left-6 font-display text-6xl font-extrabold">{n}</span>
            <h3 className="font-display text-xl font-extrabold">{t}</h3><p className="mt-1 text-sm text-white/70">{d}</p>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

function Offer({ price, salesEnabled }: { price: { int: string; dec: string }; salesEnabled: boolean }) {
  return (
    <section id="oferta" className="relative mx-auto max-w-3xl px-4 py-16">
      <motion.div {...reveal} className="relative overflow-hidden rounded-[2.2rem] bg-gradient-to-b from-[#2a1260] to-[#120b2a] p-[2px] shadow-glow">
        <div className="relative rounded-[2.1rem] bg-gradient-to-b from-[#1c0f40] to-[#0d0920] px-6 py-10 text-center sm:px-12">
          <div aria-hidden className="absolute inset-x-0 -top-24 mx-auto h-48 w-48 rounded-full bg-sun/30 blur-3xl" />
          <p className="relative text-sm font-bold uppercase tracking-[.3em] text-lilac">Oferta</p>
          <h2 className="relative mt-2 font-display text-3xl font-extrabold sm:text-4xl">PACK 3D VIRAL — <span className="text-sun">OLHASÓ3D</span></h2>
          <p className="relative mt-3 text-white/80">Mais de 90 vídeos 3D prontos para postar.</p>
          <ul className="relative mx-auto mt-6 grid max-w-md gap-2 text-left text-sm">
            {['+90 vídeos 3D verticais (9:16)', 'Para Reels, TikTok e YouTube Shorts', 'Sem editar e sem aparecer', 'Acesso liberado após a confirmação do pagamento'].map((b) => (
              <li key={b} className="flex gap-2"><span className="text-lime" aria-hidden>✔</span>{b}</li>
            ))}
          </ul>
          <div className="relative mt-8"><Price price={price} big /></div>
          <p className="relative mt-2 text-sm font-semibold text-lime">Pagamento único, sem mensalidade.</p>
          <BuyButton disabled={!salesEnabled} className="relative mt-8 w-full px-8 py-5 text-lg sm:text-xl">GARANTIR MEU PACK AGORA</BuyButton>
          <div className="relative mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-white/60">
            <span>🔒 Ambiente seguro</span><span>⚡ Pix com confirmação automática</span><span>💳 Cartão de crédito</span>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

function Faq({ priceLabel, supportContact }: { priceLabel: string; supportContact: string }) {
  const qa = [
    ['Como recebo os vídeos?', 'Assim que o pagamento é confirmado, a página do pedido libera o botão de acesso ao material. Se o e-mail estiver configurado, você também recebe o link no e-mail informado.'],
    ['Quanto tempo demora para liberar?', 'No Pix a confirmação costuma levar poucos segundos. No cartão, a resposta é imediata na maioria dos casos; alguns pagamentos passam por análise do Mercado Pago.'],
    ['É assinatura ou mensalidade?', `Não. É um pagamento único de ${priceLabel}.`],
    ['Preciso saber editar?', 'Não. Os vídeos já vêm prontos, com narração, legenda e formato vertical.'],
    ['Os vídeos têm marca d’água?', 'Os vídeos do pack são os mesmos publicados pelo perfil @olhaso_3d, incluindo a identificação do perfil, exatamente como aparecem nas prévias.'],
    ['Vou viralizar com certeza?', 'Não existe garantia de viralização. Os vídeos seguem formatos pensados para engajamento, mas o resultado depende do seu perfil, da frequência e das plataformas.'],
    ['Quais formas de pagamento?', 'Pix e cartão de crédito, processados pelo Mercado Pago. Não guardamos dados do seu cartão.'],
    ['E se eu tiver algum problema?', `Fale com o suporte: ${supportContact}.`],
  ];
  return (
    <section id="faq" className="relative mx-auto max-w-3xl px-4 py-16">
      <SectionTitle kicker="Dúvidas" title="Perguntas frequentes" />
      <div className="grid gap-3">
        {qa.map(([q, a]) => (
          <details key={q} className="card-glass group rounded-2xl p-5 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {q}<span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 transition group-open:rotate-45" aria-hidden>+</span>
            </summary>
            <p className="mt-3 text-sm text-white/75">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Footer({ supportContact }: { supportContact: string }) {
  return (
    <footer className="relative z-10 border-t border-white/10 px-4 pb-32 pt-10 text-center text-sm text-white/60 md:pb-10">
      <Logo />
      <p className="mt-3">Instagram: <a className="text-white underline-offset-4 hover:underline" href="https://www.instagram.com/olhaso_3d/" target="_blank" rel="noopener noreferrer">@olhaso_3d</a> · Suporte: {supportContact}</p>
      <p className="mt-2"><Link className="hover:text-white" href="/termos">Termos de compra</Link> · <Link className="hover:text-white" href="/privacidade">Política de privacidade</Link></p>
      <p className="mt-4 text-xs text-white/40">Pagamentos processados pelo Mercado Pago. Resultados de terceiros não são garantidos. © {new Date().getFullYear()} OlhaSó3D.</p>
    </footer>
  );
}

/** Botão fixo no celular: aparece depois da abertura e some quando a oferta está na tela. */
function StickyBuy({ price, salesEnabled }: { price: { int: string; dec: string }; salesEnabled: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const offer = document.getElementById('oferta');
    let offerVisible = false;
    const io = new IntersectionObserver(([e]) => { offerVisible = e.isIntersecting; onScroll(); });
    if (offer) io.observe(offer);
    const onScroll = () => setShow(window.scrollY > 650 && !offerVisible);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    return () => { window.removeEventListener('scroll', onScroll); io.disconnect(); };
  }, []);
  if (!salesEnabled) return null;
  return (
    <motion.div initial={false} animate={{ y: show ? 0 : 140 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} aria-hidden={!show}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-ink/90 px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md md:hidden">
      <div className="flex items-center gap-3">
        <div className="leading-tight"><div className="text-[10px] uppercase tracking-widest text-white/60">Pack 3D Viral</div><div className="font-display text-xl font-extrabold text-sun">R$ {price.int},{price.dec}</div></div>
        <Link href="/checkout" tabIndex={show ? 0 : -1} className="btn-buy flex-1 px-4 py-3.5 text-base">GARANTIR MEU PACK</Link>
      </div>
    </motion.div>
  );
}
