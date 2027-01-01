# Canal olhaso_3D — regras dos vídeos

- **Marca d'água obrigatória:** todo vídeo (e capa) leva `@olhaso_3D` visível, discreto, sem cobrir o objeto nem a legenda.
- **Exceção — vídeos de QUIZ:** vão para o perfil **Mente Pega**, então a marca d'água (vídeo, capa e CTA) é `@mentepega`, não `@olhaso_3D`. Foto de perfil/mascote em `perfil/mente-pega/`.

## Regras de retenção (TODOS os vídeos, a partir de 21/11/2026)
1. **Gancho imediato (0–3 s):** quebrar expectativa ou lançar desafio direto já no primeiro quadro ("não faça isso", desafio com o corpo, curiosidade do dia a dia). Sem vinheta, sem saudação, sem introdução: o áudio começa direto no ponto central.
2. **Duração ideal 35–50 s.** Temas perto de 60 s: roteiro mais enxuto e entrega mais rápida para não cair a retenção no meio.
3. **Ritmo:** cortar pausas e silêncios; renovar o visual a cada 2–4 s (troca de ângulo/zoom 3D, novo objeto ou texto na tela).
4. **Final rápido:** nunca usar "para finalizar", "concluindo", "por fim" etc. — ir direto ao CTA.
5. **CTA interativo:** pergunta que faça pausar/comentar ("Você já sabia disso?", "Conseguiu fazer? Deixa nos comentários") + seguir o @ do perfil.
6. **Texto na tela:** frases curtas e chamativas destacando a pergunta/desafio central, para quem assiste sem som.

## Quiz (perfil Mente Pega) — princípios fixos
Quiz prende porque o espectador participa: pensa na resposta, quer saber se acertou e comenta a pontuação → retenção, replays e comentários. O visual 3D (cenário, cronômetro animado, cartas girando) diferencia dos quizzes de slide.
- **Formato fixo e reconhecível:** mesma estrutura, mesmo cronômetro, mesmas cores de resposta (acerto verde, erro vermelho), mesmo layout (contador "Pergunta X/10", cartão da pergunta, A–D). Base: `videos/quiz-adulto-01/scene.html`.
- **Fundo/cenário DIFERENTE a cada quiz:** trocar a paleta do palco, das luzes neon e do fundo em todo vídeo novo, para nenhum ficar igual ao anterior. Usar cores vibrantes e atraentes (alto contraste, saturadas, degradês), sem usar verde puro nem vermelho puro no fundo para não confundir com acerto/erro. Registrar a paleta usada abaixo e não repetir a do vídeo anterior.
  - Paletas sugeridas: 1) roxo + rosa neon · 2) azul elétrico + ciano · 3) laranja pôr do sol + magenta · 4) turquesa + coral · 5) azul-marinho + dourado · 6) lilás + azul-bebê (pastel vibrante) · 7) índigo + amarelo limão · 8) pink + laranja (candy).
  - Usadas: `quiz-adulto-01` = 1 (roxo + rosa neon) · `quiz-escola-01` = 1 (roxo + rosa neon) · `quiz-parnaiba-01` = 3 (laranja pôr do sol + magenta; página Nostalgia Parnaíba, marca "Nostalgia Parnaíba") · `quiz-astronomia-01` = 5 (azul-marinho + dourado, espaço sideral) · `quiz-pobre-01` = 8 (pink + laranja candy; sem narração, só música + texto) · `quiz-bandeiras-01` = 2 (azul elétrico + ciano, globo low-poly; áudio do vídeo de referência) · `quiz-logica-01` = 4 (turquesa + coral, lâmpada gigante; áudio do vídeo de referência) · `quiz-geral-01` = 7 (índigo + amarelo limão; cenário diferente por pergunta, contagem de 4 s pedida pela pessoa) · `quiz-geografia-01` = 6 (lilás + azul-bebê; áudio do vídeo de referência, contagem 3-2-1, sem personagem) · `quiz-armadilha-01` = 3 (laranja pôr do sol + magenta; áudio do vídeo de referência, cachorro falante apresentador).
- **Pausa para pensar:** toda pergunta tem **5 s de cronômetro** (contagem 5-4-3-2-1 com tique-taque), sem narração durante a pausa. No roteiro de voz a regra é "Você tem cinco segundos pra cada pergunta".
- **Dificuldade crescente:** começa fácil e termina difícil; a última pode ser pegadinha que gere discussão.
- **Chamada final:** "Quantas você acertou? Comenta aí!" + Segue @mentepega + corte que emenda no começo (loop).
- **Séries:** tema que performar vira Parte 2, Parte 3… (manter numeração no título e na pasta, ex.: `quiz-adulto-02`).
- Conferir todas as respostas antes de produzir e mostrar o roteiro com tempos.
- Em cenário com estrelas (Points), manter todas atrás da câmera: ponto perto da câmera vira um quadrado branco gigante.
- **CTA obrigatório em TODO vídeo:** pedir para **seguir** (com o @ do perfil) **e comentar** (com uma pergunta que puxe resposta), no mínimo no cartão final.
- A pessoa gera a voz em outra plataforma (ElevenLabs). Entregar só o roteiro em texto (`roteiro_voz.txt`) e esperar o mp3; depois montar o vídeo em cima do áudio dela.
- Formato padrão: vertical 1080x1920, 3D low-poly colorido, legenda palavra por palavra (Poppins), estilo "construa do zero" (skill `construa-do-zero`).
- Kit reutilizável em `videos/_kit/` (render.js, kit.js, pessoas.js, scripts/).
- Estratégia de conteúdo e séries: ver `estrategia/README.md` (pilares, séries de 3 partes, formato de entrega).
- Antes de renderizar o vídeo completo, SEMPRE gerar quadros de teste de todas as cenas e conferir falhas de imagem (objetos cortados, câmera dentro de objetos, textos sobrepostos, peças sumindo, telas escuras). Só renderizar depois de corrigir.

## Qualidade gráfica (padrão a partir de 28/12/2026 — todos os vídeos)
- **Pós-processamento obrigatório:** `import { hq } from '/_kit/hq.js'` (importmap com `"three/addons/": "/_kit/node_modules/three/examples/jsm/"`) e trocar `renderer.render(scene, cam)` por `HQ.render()`. Dá oclusão de ambiente (GTAO), bloom leve, SMAA, gradação de cor e vinheta; sprites/etiquetas vão para a camada 1 e ficam nítidos por cima.
- **Materiais:** chão e gramados com textura de ruído (nada de cor chapada); sombras 4096 com o sol seguindo o alvo da câmera.
- **Animação:** squash & stretch quando cada construção "pousa", poeira ao pousar, árvores balançando, pássaros/nuvens/carros em movimento, câmera com respiração leve e blur rápido (~0,15 s) nos cortes.
- **Neblina** longe o bastante para a vista aérea não ficar lavada.
- **Exportação:** quadros JPG 97 e vídeo x264 `-preset slow -crf 16 -tune animation` (já no render.js e no finalizar.sh).

## Padrão de qualidade e checagens automáticas (a partir de 01/01/2027, todos os vídeos 3D)
- Regras completas: `plugins/construa-do-zero/skills/construa-do-zero/PADRAO-QUALIDADE.md` (fonte da skill construa-do-zero). Ler antes de montar qualquer cena.
- Cena: usar os ajudantes do `videos/_kit/kit.js` (`camRig` + `window.CUTS`, `cutBlur`, `landing`/`applyLanding`, `dustRing`, `followSun`, `noiseTex`, `rbox`, `sway`); definir `window.FOCUS`; legenda `#cap`, marca d'água `#wm`, textos com classe `o`; `draw(t)` sem estado acumulado nem `Math.random`.
- Ordem obrigatória: `render.js <pasta> check` (zerar ERROS, revisar AVISOS) → `render.js <pasta> test …` + grade → `render.js <pasta> full` → `scripts/conferir_video.py <pasta>` (só entregar com OK).
- Capa: `render.js <pasta> clean <segundo> capa_base.jpg` + `scripts/capa.py` (nunca de um quadro com marca d'água).

## Títulos (todo vídeo)
- Entregar `titulos.txt` com **um título por plataforma** (TikTok, Instagram Reels, YouTube Shorts), cada um já com suas hashtags.
- Tamanho médio: título curto e chamativo (até ~60 caracteres no YouTube), legenda de 1–2 linhas, **4–6 hashtags** relevantes (no YouTube incluir #shorts). Nada longo demais.
- **Sempre enviar como arquivo .txt** (`titulos.txt` via envio de arquivo), não só no texto da resposta.
- **Entrega final sempre com 3 arquivos:** `final.mp4` + `capa.jpg` (capa do vídeo) + `titulos.txt`. Nunca entregar o vídeo sem a capa.
