import React from 'react';
import {cancelRender, continueRender, delayRender} from 'remotion';

/**
 * Texto com *destaque*. Com `tempos` (início de cada palavra na narração), a palavra ainda não dita fica
 * mais suave e o trecho marcado só ganha a cor quando é pronunciado. Sem `tempos`, tudo aparece pronto.
 */
export const Rico: React.FC<{texto: string; estilo: React.CSSProperties; tempos?: number[]; agora?: number}> = ({
  texto,
  estilo,
  tempos,
  agora = 0,
}) => {
  let marcado = false;
  return (
    <>
      {texto.split(/\s+/).map((bruta, i) => {
        const dita = !tempos || agora >= (tempos[i] ?? 0) - 0.05;
        return (
          <span key={i} style={{opacity: dita ? 1 : 0.55}}>
            {i ? ' ' : ''}
            {bruta.split('*').map((parte, j) => {
              if (j) marcado = !marcado;
              return (
                <span key={j} style={marcado && dita ? estilo : undefined}>
                  {parte}
                </span>
              );
            })}
          </span>
        );
      })}
    </>
  );
};

/** Caixa de altura limitada: se o conteúdo não couber, a renderização falha em vez de cortar o texto. */
export const CaixaSegura: React.FC<{nome: string; style: React.CSSProperties; children: React.ReactNode}> = ({
  nome,
  style,
  children,
}) => {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const espera = delayRender(`medir ${nome}`);
    document.fonts.ready.then(() => {
      const el = ref.current;
      if (el && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) {
        cancelRender(
          new Error(
            `Texto não cabe em "${nome}": ${el.scrollWidth}x${el.scrollHeight} em ${el.clientWidth}x${el.clientHeight}`,
          ),
        );
      }
      continueRender(espera);
    });
  }, [nome]);
  return (
    <div ref={ref} style={style}>
      {children}
    </div>
  );
};
