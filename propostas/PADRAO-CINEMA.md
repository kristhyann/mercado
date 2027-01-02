# Padrão cinematográfico 3D · Toy Art / low-poly (Remotion + R3F)

Vale para TODA cena. Cada regra diz o que fazer e qual falha ela evita. Os ajudantes ficam em `videos/_remotion/src/kit/`.

## 1. Arquitetura e resolução

- `Composition`: `width={1080} height={1920} fps={30}` (60 só quando pedido). A duração vem de `tempos.json`: `Math.ceil(duration * fps) + 15`.
- **Determinismo total.** Todo valor animado = função de `frame` (`useCurrentFrame()`). Proibido:
  - `Math.random()`, `Date.now()` e `performance.now()`;
  - `useFrame((_, delta) => x += ...)`;
  - `setState` por quadro.

  Variação usa `random('semente-' + i)` do Remotion.

  Isso evita quadros diferentes entre os processos do render (tremor, peça pulando).
- `<ThreeCanvas>` do `@remotion/three` em todo 3D. Texturas, modelos e HDR são carregados com `delayRender()` / `continueRender()` (ou `useLoader` dentro de `<Suspense>`). Assim nenhum quadro sai antes de a textura chegar, o que evita quadro preto ou rosa.
- Arquivos locais em `public/` via `staticFile()`. Nada baixado da internet na hora do render.

## 2. Direção de arte e materiais (PBR)

- Proibido `MeshBasicMaterial` em objeto do mundo (só em telas e interface).
- Use a paleta `MAT` do kit. O material é criado uma vez com `useMemo` e nunca dentro do corpo que roda a cada quadro.

| Superfície | Material | roughness | metalness | clearcoat |
|---|---|---|---|---|
| Vinil toy art (corpo do personagem) | `MeshPhysicalMaterial` | 0,45 | 0 | 0,6 (clearcoatRoughness 0,25) |
| Plástico fosco | `MeshStandardMaterial` | 0,75 | 0 | — |
| Madeira | `MeshStandardMaterial` + textura de ruído | 0,8 | 0 | — |
| Metal escovado | `MeshStandardMaterial` | 0,35 | 0,85 | — |
| Vidro / acrílico | `MeshPhysicalMaterial` | 0,1 | 0 | `transmission` 0,9, `thickness` 0,3 |
| Telas, olhos, LEDs | `MeshStandardMaterial` | 0,3 | 0 | `emissive` + `emissiveIntensity` 1,5 a 4 (acima do limiar do bloom) |

- **Low-poly facetado:** use `flatShading: true` e geometria de baixa contagem, como `IcosahedronGeometry` com detalhe 1 ou 2, ou `DodecahedronGeometry`. Varie o tom das faces em ±4% de luminosidade com cor por vértice, calculada uma vez com hash fixo. Isso evita plástico "liso de IA" sem textura.
- **Personagens modulares:** monte o personagem com `RoundedBox` (radius 0,06 a 0,15, smoothness 4), esferas e `CapsuleGeometry`. Ele tem:
  - cabeça grande (toy art: cabeça de 1,2 a 1,5× o tronco);
  - olhos emissivos e brilho especular;
  - pivôs de pescoço, ombros e quadril em `group`s, para animar sem deformar.
- Chão e paredes: nunca cor lisa. Use textura de ruído sutil, um degradê de parede ou um piso com rodapé. Sombras de contato com `ContactShadows` (opacity 0,5, blur 2,5) embaixo do personagem evitam que ele pareça flutuar.

## 3. Iluminação cinematográfica de estúdio

- **Key Light:**
  - luz quente (#FFD9B0), `directionalLight` ou `spotLight`, intensidade 2,5 a 3,5, de 45° na frente e acima;
  - `castShadow`, `shadow-mapSize={[2048, 2048]}`, `shadow-bias={-0.0003}`, `shadow-normalBias={0.02}`, `shadow-radius={4}`;
  - frustum da sombra justo, cerca de 1,5× a área do personagem. Ela segue o alvo da câmera.
- **Fill Light:** fria (#B8D4FF), intensidade 0,6 a 1, do lado oposto à key, sem sombra.
- **Rim Light:** forte (3 a 5), atrás e acima do personagem, cor de destaque do vídeo. Ela desenha um contorno que separa o personagem do fundo.
- **Ambiente:** `<Environment resolution={256}>` com `Lightformer`s (caixas de luz de estúdio) ou com um HDR local de `public/hdr/studio.hdr` e `environmentIntensity` de 0,4 a 0,8.
  - Não use `preset="studio"` sem o arquivo local: o preset baixa o HDR da internet e o render falha ou sai sem reflexo.
  - Dá reflexo realista em superfícies curvas sem lavar as cores.
- **Profundidade de cenário:** pelo menos 2 elementos em primeiro plano (perto da câmera, vão desfocar) e 3 no fundo, como quadros, luminária, prateleira, mesa e partículas de poeira com `Points` em posições fixas por hash. Fundo com luzes pequenas emissivas vira bokeh.
- Cada vídeo tem uma paleta de luz diferente. Regra dos quizzes: anote no `CLAUDE.md` e não repita a do vídeo anterior.

## 4. Pós-processamento (ordem fixa)

```tsx
<EffectComposer multisampling={0} disableNormalPass={false}>
  <DepthOfField focusDistance={foco} focalLength={0.035} bokehScale={3} />   {/* foco = distância câmera→personagem */}
  <Bloom intensity={0.6} luminanceThreshold={0.85} luminanceSmoothing={0.2} mipmapBlur />
  <Vignette offset={0.3} darkness={0.45} />
  <SMAA />
</EffectComposer>
```

- **DepthOfField:** o foco acompanha o personagem (ou a peça nova) em todo quadro. Calcule a distância câmera→alvo e converta com a função `focoDe()` do kit. Nunca deixe a legenda ou o rosto fora de foco.
- **Bloom** só pega o que é emissivo (olhos, telas, luzes). Se a parede branca brilhar, o limiar está baixo demais.
- **Vignette** leve: nunca escurece o topo onde fica a etiqueta.
- Proteção contra pixels inválidos (NaN) antes do bloom, como no `hq.js` atual. Sem ela aparecem blocos pretos em quadros isolados.

## 5. Animação e câmera orgânica

- **Entradas:** `spring({ frame: frame - inicio, fps, config: { damping: 12, stiffness: 120, mass: 0.6 } })`. Ao pousar há squash e stretch (escala Y 0,8 → 1,1 → 1) e poeira.
- **Transições:** `interpolate(frame, [a, b], [v0, v1], { easing: Easing.bezier(.45, 0, .2, 1), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })`. Nunca linear em câmera ou personagem.
- **Vida contínua:**
  - respiração com `Math.sin(frame / fps * 2π * 0,25)` em 2% da escala do tronco;
  - flutuação de 1 a 2 cm;
  - piscar a cada 3 a 4 s, durando 4 quadros, com a fase fixa por personagem;
  - inclinação de cabeça de ±4° em seno lento;
  - olhar que segue a peça nova.
- **Câmera** por planos sincronizados com `tempos.json`:
  - dolly in na fala importante, pan para a peça nova, recuo para o conjunto;
  - handheld sutil: dois senos de 0,3 a 0,7 Hz, amplitude de 0,5 a 1 cm e rotação de 0,2°;
  - corte seco com blur de 4 quadros nos cortes.
- Pose nova do personagem em 8 a 15 quadros, com mistura suave, nunca de um quadro para o outro.

## 6. Overlays e legendas de retenção

- **Legenda viral:**
  - palavra por palavra (ou 2 a 3 palavras), Poppins 900 itálico;
  - fundo escuro translúcido `rgba(10,10,20,.55)`, `border-radius: 28px`, padding de 14 a 28 px, `backdrop-filter: blur(6px)`;
  - palavra-chave em amarelo #FFD21F ou laranja #FF8A1F;
  - entrada com spring (escala 0,8 → 1,06 → 1 em 4 quadros);
  - posição de 62% a 72% da altura.
- **Etiqueta do topo:** de 10% a 14% da altura, com a frase-chave da cena para quem assiste sem som.
- **Balões de comentário e notificação:**
  - cartões 2D com avatar, @ e texto; ou 3D com `Html` / `Text` do Drei;
  - entram com spring, flutuam 4 px em seno e saem em 6 quadros;
  - cada entrada tem um `<Sequence from={quadro}><Audio src={staticFile('sfx/pop.wav')} volume={0.35} /></Sequence>`.
- **Marca d'água** `#wm` discreta no canto superior esquerdo, com o @ do perfil indicado no `CLAUDE.md`. Na capa também.
- **CTA final:** pergunta para comentar + "Segue @perfil". Último plano emenda com o primeiro (loop).

## 7. Desempenho e tempo de render

- Meça 30 quadros antes do render completo e avise a estimativa. DOF + Bloom + sombra 2048 custam mais que o kit antigo.
- Use `--concurrency` igual ao número de núcleos e `--gl=angle`.
- Se passar de ~1,5 min por segundo de vídeo, baixe na ordem:
  1. `bokehScale`;
  2. `Environment` `resolution` 128;
  3. sombra 1024.

  Nunca tire a legenda nem a marca para ganhar tempo.

## 8. Lista de falhas para olhar nos quadros de teste

- Personagem fora de foco, cortado ou atrás de objeto do primeiro plano.
- Peça nova escondida ou fora do quadro no momento da fala.
- Sombra serrilhada ou listrada (acne), ou personagem flutuando sem sombra de contato.
- Parede ou tela estourada de branco pelo bloom; cena escura demais.
- Bloco preto, quadro rosa ou preto (textura não carregou), cintilação (z-fighting).
- Legenda sobre o rosto, a peça nova ou a faixa dos botões; etiqueta cortada na borda.
- Pose trocando de repente, peça aparecendo sem animação.

## 9. Checagem automática (`scripts/checar.mjs`)

Ela roda a composição quadro a quadro (em baixa resolução, a cada 5 quadros) e aponta:
- ERRO: `Math.random` ou `Date.now` no código da cena; foco (personagem) fora do quadro ou cortado; `MeshBasicMaterial` em objeto do mundo; legenda ou etiqueta saindo da tela; textura ou HDR faltando.
- AVISO: cena sem `ContactShadows`; `DepthOfField` com foco longe do personagem; menos de 1 troca visual a cada 4 s; balão sem som.
