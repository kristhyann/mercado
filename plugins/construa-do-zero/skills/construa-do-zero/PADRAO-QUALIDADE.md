# Padrão de qualidade 3D low-poly · @olhaso_3D (jan/2027)

Regras técnicas que valem para TODA cena. Cada item diz o que fazer e qual falha ele evita.
Os ajudantes citados estão em `videos/_kit/kit.js` e `videos/_kit/hq.js`.

## 1. Modelagem

- **Proporção real primeiro.** Antes de modelar, anote as medidas reais do objeto (altura, largura, profundidade) e use 1 unidade = 1 metro. Peças internas ficam em escala com a carcaça. Um botão não pode ter o tamanho de uma porta.
- **Pivô na base.** Use `geometry.translate(0, h/2, 0)` em toda peça que pousa ou cresce. Assim o squash acontece no chão e a peça não afunda nem flutua.
- **Encaixe sem frestas e sem atravessar.** Cada peça encosta na vizinha com folga de 0,005 a 0,01. Duas faces no mesmo plano dão z-fighting, que é a cintilação de superfícies. Quando uma peça fica "dentro" de outra, afaste-a 0,01 ou reduza-a em 1%.
- **Detalhe que conta a história.** Cada peça principal tem pelo menos um detalhe secundário que a torne reconhecível: parafusos, frisos, alça, etiqueta, furos, borda. Nada de um bloco único onde existe um objeto de verdade.
- **Arestas arredondadas.** Use `rbox(w,h,d,r)` no lugar de `BoxGeometry` nas peças principais, para o visual "de brinquedo" sem quinas cortantes. Use `flatShading` nas orgânicas (pedras, copas) e `IcosahedronGeometry` com detalhe 1 ou 2 nas formas redondas.
- **Peça que gira** precisa de pás ou marcas bem contrastadas, para que o giro seja visível.
- **Visual consistente.** Defina as cores, os materiais e a escala no topo da cena, num objeto `PAL`/`MAT`. A mesma peça usa sempre o mesmo material do começo ao fim. Nunca crie material novo dentro de `draw()`.

## 2. Luz, sombras e materiais

- Use `hq(renderer, scene, cam, {...})` em toda cena e `HQ.render()` em todo quadro. Ele já entrega oclusão de ambiente, bloom leve, SMAA, gradação de cor e vinheta.
- O esquema de luz tem três partes:
  - sol (`DirectionalLight`, 2,2 a 2,8) com sombra;
  - `HemisphereLight` (céu/chão, 1 a 1,3);
  - contraluz atrás do objeto (1 a 1,4), que separa o objeto do fundo.
- Use `followSun(sun, alvo, tamanho)` em todo quadro. Com ele, a sombra de 4096 fica sempre nítida onde a câmera olha. O tamanho (cerca de 1,5× o objeto) não deve ser grande demais, senão a sombra fica serrilhada.
- Bias da sombra entre -0,0005 e -0,0002, e `normalBias` de 0,02. Isso evita acne (listras escuras) e "peter-panning" (objeto flutuando).
- Chão, grama, madeira e parede usam `noiseTex(c1, c2, 256, 2600, repetições)`. Nada de cor chapada.
- Materiais: `roughness` de 0,6 a 0,9 no geral, metal com `metalness` de 0,6 e `roughness` de 0,35, vidro com `transparent`, opacidade de 0,25 a 0,35 e `depthWrite:false`.
- Neblina longe: começa depois de 2× a distância da câmera mais aberta, para a vista aérea não ficar lavada.
- Etiquetas 3D e emojis em sprite usam `fog:false` e `depthTest` conforme a necessidade. O `hq.js` coloca os sprites na camada 1, sempre nítidos por cima.

## 3. Animação

- **Tudo é função do tempo.** `draw(t)` calcula o estado inteiro a partir de `t`, sem acumular nada de um quadro para o outro: nada de `x += ...`, `Date.now()` ou `Math.random()` dentro de `draw`. Assim os workers do render não divergem e o quadro 500 sai igual venha de onde vier. Isso evita tremores e peças pulando entre quadros.
- **Peça nova entra no segundo em que a voz diz o nome dela,** via `tempos.json`. Há duas formas:
  - pouso: `landing(t, t0)` mais `applyLanding(obj, L)`, que faz queda, squash/stretch com mola amortecida e `dustRing` no contato;
  - crescimento: `pop(t - t0)`.
- Peças nunca aparecem nem somem de um quadro para o outro. Entram com pop, pouso ou deslize e saem com escala e opacidade de 0,2 a 0,3 s.
- **Sempre ease.** Use `ease`, `easeOut` e `pop` do kit. Nada linear em câmera ou peça principal.
- **Vida no cenário:** `sway()` nas árvores, nuvens deslizando e pássaros ou carros em laço. Tudo em seno ou módulo do tempo, para ser repetível.
- **Mascote:** pose por `mixPose(a, b, ease(k))` em 0,3 a 0,5 s. Nunca troque de pose de uma vez. Ele nunca fica na frente da peça nova.

## 4. Câmera

- Use `camRig(planos)` para todo movimento de câmera e defina `window.CUTS = rig.cuts`.
  - Dentro de cada plano, a câmera vai de `pos` até `pos2` com ease, nunca parada. O rig soma uma respiração leve.
  - `cut:false` faz um plano contínuo, que parte exatamente de onde o anterior terminou.
  - Sem `cut:false`, o plano é um corte seco, e `cutBlur(renderer, rig.cuts, t)` faz o blur de 0,15 s.
- **Ritmo:** troque de plano (corte ou contínuo) a cada 2 a 4 s. Nunca faça dois cortes com menos de 0,9 s entre eles.
- **Velocidade máxima:** cerca de 3 m/s de deslocamento e cerca de 25°/s de giro dentro de um plano. Acima disso, a checagem acusa "tranco" ou "movimento rápido demais". Nesse caso, prefira um corte seco.
- **Enquadramento no celular (9:16):**
  - Faixa livre para a etiqueta: de 0 a 15% da altura.
  - Objeto de foco: centralizado entre 18% e 62%.
  - Legenda: entre 65% e 80%.
  - Botões do app: do lado direito (últimos 12% da largura) e embaixo (últimos 10%). Nada importante ali.
- **Foco:** defina `window.FOCUS = t => [objeto que importa agora]`. A checagem confirma que ele não sai cortado do quadro.
- A câmera nunca entra em objeto. O `near` da câmera fica em 0,1. Para ver por dentro, use corte na carcaça, transparência ou x-ray, nunca a câmera atravessando a parede.

## 5. Textos e legendas

- Fonte Poppins 800 ou 900 com `@font-face` local (`/_kit/node_modules/@fontsource/poppins`). Espere `document.fonts.ready` antes de `window.ready = true`, senão os primeiros quadros saem com a fonte errada.
- Todo elemento de texto HTML tem a classe `o`. A legenda é `#cap`, a marca d'água é `#wm`. A checagem procura por esses nomes.
- A legenda mostra uma palavra por vez, em CAIXA ALTA, branca com contorno preto de 10 a 14 px e sombra. Os nomes das peças ficam em laranja `#FF8A1F`, com pop de 60%→110%→100% em 0,12 s.
- A grafia vem do `roteiro.txt`, nunca da transcrição. A checagem aponta toda palavra da legenda que não está no roteiro. Confira acentos e crase, "por que/porque", "mas/mais" e números (escreva "30 s", "R$ 5,00").
- A etiqueta do topo tem no máximo 4 palavras, com emoji. Os emojis são renderizados pela fonte do sistema: confira no quadro de teste se nenhum virou quadradinho (tofu).
- Texto nunca sai da tela: largura máxima de 90%, e a fonte reduz sozinha se passar disso.
- A marca d'água `@olhaso_3D` fica visível o vídeo inteiro (quiz usa `@mentepega`), discreta, sem cobrir o objeto nem a legenda.

## 6. Render e exportação

- 1080x1920, 30 fps constantes, `deviceScaleFactor` 1 e quadros JPG 97. Isso já está no `render.js`.
- `Math.random` é fixado com semente pelo `render.js`. Mesmo assim, use o `rnd()` do kit para tudo que monta a cena.
- O vídeo final sai em x264 `-preset slow -crf 16 -tune animation -pix_fmt yuv420p -r 30`, com AAC 48 kHz e loudnorm em dois passos (-14 LUFS, TP -1).
- O render completo continua de onde parou. Um quadro é gravado como `.tmp` e só é renomeado quando termina, então nunca fica quadro corrompido. Se faltar quadro, o render sai com erro, e nunca termina como "pronto".

## 7. Checagens obrigatórias, nesta ordem

1. `node videos/_kit/render.js videos/<pasta> check` varre TODOS os quadros sem desenhar (leva segundos). Ele aponta:
   - exceção em `draw()` e câmera com NaN;
   - câmera dentro de objeto e objeto de foco cortado;
   - peça piscando (some ou aparece por 1 a 2 quadros);
   - tranco, tremor ou "chicote" de câmera;
   - corte sem blur e cortes colados;
   - marca d'água ausente;
   - textos sobrepostos ou fora da tela;
   - texto na faixa dos botões;
   - emoji ou estrelas coladas na câmera;
   - legenda com grafia fora do roteiro.

   **Todo ERRO precisa ser zerado.** Cada AVISO precisa ser corrigido ou justificado depois de olhar o quadro daquele segundo. O relatório fica em `<pasta>/checagem.json`.
2. `render.js … test` gera quadros de teste em todos os momentos citados pela checagem, mais um quadro a cada 2 s e um em cada troca de frase. Em seguida, `scripts/grid.py` monta a grade. Olhe todos os quadros. Pela lista do item 8, procure o que a máquina não vê.
3. `render.js … full` faz o render completo.
4. `python3 videos/_kit/scripts/conferir_video.py videos/<pasta>` confere o vídeo final e os arquivos de entrega:
   - resolução 1080x1920, 30 fps constante, h264, yuv420p e áudio AAC;
   - áudio e vídeo com a mesma duração;
   - telas pretas, imagem congelada, piscadas de brilho e quadros repetidos;
   - volume (-14 LUFS, pico até -1);
   - capa 1080x1920 e `titulos.txt` presentes.

   Só entregue com **OK**.
5. A capa sai de `render.js … clean <segundo> <saida.jpg>`: um quadro limpo, sem legenda e sem marca d'água, para não ficar marca d'água dobrada. Depois vem `scripts/capa.py`, que coloca a marca d'água e o título. Olhe a capa: a marca d'água não pode ficar em cima de logo, texto ou objeto.

## 8. Lista visual nos quadros de teste (o que a checagem automática não vê)

- Peça atravessando outra ou flutuando (sem sombra de contato).
- Peça escondida atrás do mascote ou de outra peça no momento em que a voz fala dela.
- Tela escura, estourada ou lavada pela neblina.
- Sombra serrilhada ou acne (listras) → ajuste o tamanho do `followSun` e o bias.
- Cintilação em superfícies coplanares (z-fighting) → afaste as faces 0,01.
- Cores apagadas ou peça com a mesma cor da vizinha → troque por uma cor viva diferente.
- Texto tofu (□), acento faltando ou etiqueta sobre a peça.
- O objeto está claro? Alguém sem som entende o que está vendo em 1 segundo?

## 9. Causas das falhas que já aconteceram (não repetir)

| Falha que já saiu | Causa | Prevenção |
|---|---|---|
| Render quebrou no meio ("Cannot assign to read only property 'rotation' of Sprite") | Atribuiu `sprite.rotation = 0` | A checagem pega a exceção antes do render. Em Sprite, gire `material.rotation` |
| Câmera dentro da carcaça ou da parede | Plano com `pos` dentro do objeto | Erro "câmera DENTRO de objeto" |
| Emoji gigante / quadrado branco na tela | Sprite ou estrelas perto da câmera | Aviso "colado na câmera" |
| Etiqueta 3D lavada | Neblina no sprite | `fog:false` |
| Etiqueta escondida pela tag do topo | Rótulo no topo da tela | Faixa de 0 a 15% livre, aviso de sobreposição |
| Marca d'água dobrada na capa | Capa feita de um quadro que já tinha `#wm` | Modo `clean` |
| Marca d'água sobre o logo ou a URL na capa | Posição fixa (44,70) | Olhar a capa. Se bater, desloque a imagem com faixa de cor escura |
| Peça grande demais, câmera perto demais | Sem medida real | Proporção real, câmera recuada, foco checado |
| Quadros diferentes entre workers | `Math.random` dentro de `draw` | Semente fixa no `render.js` e tudo em função de `t` |
