---
name: "construa-do-zero"
description: "Cria do começo ao fim um vídeo vertical 3D cinematográfico (Toy Art / low-poly estilizado com luz de estúdio realista), feito com Remotion + React Three Fiber + Drei + Postprocessing: personagem vivo, voz de IA, legenda viral palavra por palavra. Use quando a pessoa pedir para fazer, gerar ou criar um vídeo do canal, um vídeo 3D, ou disser \"quero fazer um vídeo\"."
---

# Construa do Zero · vídeo 3D cinematográfico (Remotion + R3F)

Você entrega um vídeo pronto para postar (`final.mp4` + `capa.jpg` + `titulos.txt`) para uma pessoa que NÃO sabe programar. Fale em português simples, resolva sozinho o que for técnico e só pare nas duas PARADAS.

Leia antes de montar qualquer cena:
- `PADRAO-CINEMA.md` (nesta pasta): materiais, luz, pós-processamento, câmera e checagens. É obrigatório.
- `CLAUDE.md` do projeto: marca d'água, retenção, quiz, entrega. Vale por cima desta skill.

## 0. Pilha técnica (projeto `videos/_remotion/`)

| Pacote | Para quê |
|---|---|
| `remotion`, `@remotion/cli`, `@remotion/renderer` | Linha do tempo, quadros, render MP4 |
| `@remotion/three` | `<ThreeCanvas>`: liga o relógio do Remotion ao React Three Fiber |
| `react`, `react-dom` | Base |
| `three`, `@react-three/fiber` | Cena 3D em React |
| `@react-three/drei` | `RoundedBox`, `Environment`, `Lightformer`, `Text`, `ContactShadows` |
| `@react-three/postprocessing`, `postprocessing` | `EffectComposer`, `Bloom`, `DepthOfField`, `Vignette`, `SMAA` |
| `@fontsource/poppins` | Fonte da legenda e da capa |

Mantenha as versões iguais às do `package.json` do projeto; nunca atualize sozinho no meio de um vídeo. Cada vídeo é uma `Composition` em `src/videos/<tema>/` com `width={1080} height={1920} fps={30}` (ou 60 quando a pessoa pedir movimento extra fluido; dobra o tempo de render).

Reaproveite `src/kit/` (personagens, materiais, luzes, câmera, legenda, balões, efeitos). Um vídeo novo só escreve a cena do tema.

## 1. Perguntas (PARADA 1: uma única mensagem, curta)

Pule o que a pessoa já respondeu (áudio mandado, tema dito). Senão pergunte de uma vez, com sugestões:
1. Tema? (3 ideias da Referência C)
2. Voz: já tem o mp3 (ElevenLabs) ou quer o roteiro para gerar?
3. Personagem fixo? (robô toy art, cachorro de vinil, inventor) ou sem personagem.

Crie `videos/<tema-sem-acento>/` para roteiro, voz e entregas. A cena fica em `videos/_remotion/src/videos/<tema>/`.

## 2. Roteiro

Siga a Referência A. Salve `roteiro.txt` (grafia correta, fonte da legenda) e `roteiro_voz.txt` (números e siglas por extenso; só texto, sem aspas). Revise como especialista exigente e como espectador impaciente. Entregue o `roteiro_voz.txt` como arquivo e espere o mp3; enquanto isso monte cenário e personagem.

## 3. Tempos da voz

`voz.wav` 48 kHz mono → `python3 videos/_kit/scripts/tempos.py videos/<tema>` → `align_ext.py` → `tempos.json` (frases e palavras com início e fim). Copie `tempos.json` e `voz.wav` para `videos/_remotion/public/<tema>/`. Na cena, converta segundos em quadros com `Math.round(seg * fps)`; nunca escreva número de quadro "no olho".

## 4. Cena (regras obrigatórias)

1. **Determinística.** Todo movimento vem de `useCurrentFrame()` (e `useVideoConfig()`). Proibido `Math.random()`, `Date.now()`, `performance.now()`, `useFrame` com `delta` acumulado ou estado que muda entre quadros. Variação "aleatória" usa o `random(seed)` do Remotion ou um hash fixo do índice.
2. **Canvas.** Use `<ThreeCanvas>` do `@remotion/three` (nunca o `<Canvas>` do R3F sozinho), com `shadows`, `gl={{ antialias: false, preserveDrawingBuffer: true }}`, `dpr={1}` e `camera` controlada pelo kit.
3. **Materiais PBR** (detalhes no padrão): `MeshStandardMaterial` / `MeshPhysicalMaterial` com `roughness`, `metalness` e `clearcoat`. `MeshBasicMaterial` só para telas de celular com textura e elementos de interface.
4. **Luz de estúdio de 3 pontos + ambiente.** Key quente com sombra 2048, Fill fria, Rim forte atrás do personagem, `Environment` para reflexos.
5. **Profundidade.** Primeiro plano e fundo com elementos que o foco vai desfocar (quadros, luminária, mesa, partículas).
6. **Pós-processamento.** `EffectComposer` com `Bloom` sutil, `DepthOfField` no personagem, `Vignette` leve e `SMAA`.
7. **Animação orgânica.** `spring()` e `interpolate()` com `Easing`; micro-movimentos contínuos; câmera com dolly, pan e handheld sutil nas batidas do roteiro.
8. **Cada peça, ação ou personagem entra no quadro exato em que a voz fala dela.** Cada "Mas..." mostra o problema na tela. Visual renovado a cada 2 a 4 s.
9. **Overlays 2D** (React/HTML por cima do canvas): legenda viral, etiqueta do topo, balões de comentário e notificação, marca d'água `#wm`. Cada balão tem um efeito sonoro no mesmo quadro (`<Audio>` com `startFrom`/`<Sequence>`).

## 5. Conferir (PARADA 2)

1. `npx tsc --noEmit` e `npx remotion compositions` sem erro.
2. `node scripts/checar.mjs <tema>` (checagem automática do padrão, item 9 do `PADRAO-CINEMA.md`): zere todos os ERROS e justifique cada AVISO.
3. Quadros de teste: `npx remotion still <Composicao> teste/f_<quadro>.jpg --frame=<quadro> --scale=0.5` em cada troca de frase, a cada 2 s e nos momentos apontados pela checagem; junte com `python3 videos/_kit/scripts/grid.py`. Olhe todos com a lista de falhas do padrão e corrija.
4. Mostre a grade: "Quer mudar alguma coisa ou posso renderizar?" (se a pessoa já pediu para seguir direto, siga).

## 6. Render

`npx remotion render <Composicao> out/<tema>.mp4 --gl=angle --concurrency=<núcleos> --image-format=jpeg --jpeg-quality=97 --codec=h264 --crf=16 --x264-preset=slow`.
Avise o tempo estimado (meça 30 quadros primeiro) e mostre o progresso de vez em quando. Se o render cair, use `--frames=<início>-<fim>` para refazer só o trecho.

## 7. Som e montagem

- O `<Audio>` da voz e os efeitos curtos (pop, whoosh, ding, buzz, win...) ficam na própria composição; os efeitos saem de `public/sfx/`, gerados por `videos/_kit/scripts/sfx.py`. Nada de ruído contínuo; efeitos ~15 dB abaixo da voz.
- Depois do render: loudnorm em dois passos (-14 LUFS, TP -1) só no áudio, sem recodificar o vídeo (`-c:v copy`), gerando `videos/<tema>/final.mp4`.

## 8. Revisão final (obrigatória)

1. `python3 videos/_kit/scripts/conferir_video.py videos/<tema>`: só siga com **OK**.
2. Abra quadros do `final.mp4` nas trocas de frase: ação junto com a fala, legenda sem erro, nada importante na faixa dos botões (direita e últimos 10% de baixo), foco no personagem certo, áudio sem cortes.

## 9. Entrega

- Capa: `npx remotion still <Composicao> capa_base.jpg --frame=<quadro> --props='{"limpo":true}'` (sem legenda nem marca) → `python3 videos/_kit/scripts/capa.py capa_base.jpg capa.jpg "LINHA 1" "LINHA 2" [@perfil]`.
- `titulos.txt`: um título por plataforma (TikTok, Instagram Reels, YouTube Shorts), 4 a 6 hashtags cada (#shorts no YouTube).
- Envie os 3 arquivos juntos, com passo a passo curto de como postar.

---

# Referência A: fórmula do roteiro

(sem mudança: gancho em 0 a 3 s, 35 a 50 s, ciclos "Mas... / Então você... / Esse é o...", "Por isso que...", CTA com pergunta + seguir o @, nunca "por fim")

# Referência B: estilo visual (Toy Art cinematográfico)

- Parece um brinquedo de vinil fotografado num estúdio: formas macias e arredondadas, faces low-poly nas peças orgânicas, cores vivas mas com material (plástico fosco, vinil com verniz, madeira, metal escovado), nunca cor chapada.
- Personagem sempre legível: recorte de luz atrás, olhos e telas com brilho, fundo desfocado.
- Cenário com camadas: primeiro plano desfocado, personagem nítido, fundo desfocado com luzes de bokeh.
- Câmera nunca parada: respira, aproxima na ação nova, recua para o conjunto.
- Topo (até 15% da altura) livre para a etiqueta; faixa de 62% a 80% da altura livre para a legenda.

# Referência C: ideias de tema

(sem mudança: as 30 ideias atuais)
