---
name: "construa-do-zero"
description: "Cria do começo ao fim um vídeo vertical 3D low-poly no estilo \"construa do zero\" (objeto montado peça por peça, voz de IA, legenda palavra por palavra). Use quando a pessoa pedir para fazer, gerar ou criar um vídeo do canal, um vídeo 3D, ou disser \"quero fazer um vídeo\"."
---

# Construa do Zero · vídeo 3D completo

Você vai entregar um vídeo pronto para postar (`final.mp4` + `capa.jpg` + `titulos.txt`) para uma pessoa que NÃO sabe programar. Fale sempre em português simples, sem termos técnicos. Resolva sozinho tudo que for técnico. Só pare para perguntar nos dois pontos marcados com PARADA.

**Antes de começar leia `PADRAO-QUALIDADE.md` (nesta pasta).** Ele é obrigatório em toda cena: modelagem, luz, animação, câmera, textos, render e as checagens automáticas. Se o projeto tiver `CLAUDE.md` com regras do canal (marca d'água, retenção, entrega), elas valem por cima desta skill.

## 1. Perguntas (PARADA 1: uma única mensagem, curta)

Se a pessoa já mandou o áudio ou o tema, pule o que já foi respondido. Senão, pergunte tudo de uma vez, com sugestões entre parênteses, e aceite "pode escolher":
1. Qual tema? (sugira 3 da "Referência C")
2. Voz: já tem o mp3 (ElevenLabs/OpenArt) ou quer que eu escreva o roteiro para você gerar? (padrão do canal: a pessoa gera no ElevenLabs e me manda o mp3)
3. Mascote fixo? (robozinho, cachorro, inventor) ou sem mascote.

Crie `videos/<tema-sem-acento>/` e trabalhe sempre nela.

## 2. Roteiro

Siga a "Referência A". Salve `roteiro.txt` (uma frase por linha, grafia correta: é a fonte da legenda) e `roteiro_voz.txt` (números e siglas escritos como se fala; só texto, sem aspas, sem tempos).
Revise como engenheiro exigente (erros técnicos, números duvidosos) e como espectador impaciente (frase em que daria vontade de sair). Corrija antes de mostrar.
Entregue o `roteiro_voz.txt` como arquivo e espere o mp3. Enquanto espera, já monte o cenário e as peças.
Se a pessoa pedir voz grátis: Kokoro (`pip install kokoro-onnx soundfile`, voz `pm_alex`, 0,35 s entre frases).

## 3. Ferramentas (já instaladas no kit; só confira)

- Cena: three.js em `videos/_kit/` (`kit.js`, `hq.js`, `pessoas.js`, `render.js` com Playwright/Chromium). Node e `npm install` em `videos/_kit` se faltar `node_modules`.
- Python: `faster-whisper pillow numpy soundfile fonttools`. FFmpeg no sistema.
- Fonte Poppins: pacote `@fontsource/poppins` no kit.

## 4. Tempos da voz

Converta para `voz.wav` (48 kHz mono). `python3 videos/_kit/scripts/tempos.py videos/<tema>` (faster-whisper small, pt, palavras com tempo) → `whisper.json`. Alinhe com `roteiro.txt` (grafia do roteiro, nunca da transcrição) e salve `tempos.json` (`duration` + frases com palavras). Anote em cada frase qual peça nova ela apresenta e em que segundo.

## 5. Cena 3D (`scene.html`)

Siga o `PADRAO-QUALIDADE.md` e a "Referência B". Estrutura obrigatória da cena:
- importmap com `three` e `three/addons/`; `import { hq } from '/_kit/hq.js'` e ajudantes do `kit.js` (`rbox`, `noiseTex`, `landing`/`applyLanding`, `dustRing`, `camRig`, `cutBlur`, `followSun`, `sway`, `pop`, `ease`).
- `window.DURATION`, `window.EVENTS` (efeitos sonoros: `{t, type}`), `window.CUTS = rig.cuts`, `window.FOCUS = t => [peças que importam agora]`, `window.draw(t)` (estado inteiro a partir de `t`, termina com `HQ.render()`), `window.ready = true` só depois de `document.fonts.ready`.
- Textos HTML com classe `o`; legenda `#cap`; marca d'água `#wm` (`@olhaso_3D`, ou o @ do perfil indicado no CLAUDE.md).
- Cada peça entra no segundo exato em que a voz diz o nome dela. Cada "Mas..." mostra o problema na tela. O objeto é montado na frente do espectador e termina completo.

## 6. Conferir (PARADA 2)

1. `node videos/_kit/render.js videos/<tema> check` → zere todos os ERROS; cada AVISO: corrija ou olhe o quadro e justifique. Repita até sair limpo.
2. `node videos/_kit/render.js videos/<tema> test <segundos>` nos momentos citados pela checagem + 1 quadro a cada 2 s + cada troca de frase; `python3 videos/_kit/scripts/grid.py videos/<tema>/teste grade.jpg 5`. Olhe TODOS com a lista do item 8 do padrão e corrija.
3. Mostre a grade e pergunte: "Quer mudar alguma coisa ou posso renderizar?" (se a pessoa já pediu para seguir sem parar, siga). Aceite pedidos do tipo "aos 20 segundos a peça X está atravessando a Y".

## 7. Render

`node videos/_kit/render.js videos/<tema> full 3` (1080x1920, 30 fps, JPG 97; continua de onde parou; sai com erro se faltar quadro). Diga quanto tempo deve levar e mostre o progresso de vez em quando.

## 8. Som e montagem

- Efeitos curtos gerados por código: `python3 videos/_kit/scripts/sfx.py videos/<tema>` lê `voz.wav`, `tempos.json` e `eventos.json` e grava `mix_bruta.wav`. Tipos: boing, gulp, zap, buzz, pop, clang, puf, ding, buzzx, crack, mosq, whoosh, win (pop em cada peça, buzz no "Mas...", win no final). Nada de ruído contínuo.
- Loudnorm em dois passos (-14 LUFS, TP -1) de `mix_bruta.wav` para `mix.wav`, depois:
  `ffmpeg -framerate 30 -i quadros/f_%05d.jpg -i mix.wav -c:v libx264 -preset slow -crf 16 -tune animation -pix_fmt yuv420p -r 30 -c:a aac -ar 48000 -b:a 192k -shortest -movflags +faststart final.mp4`

## 9. Revisão final (obrigatória)

1. `python3 videos/_kit/scripts/conferir_video.py videos/<tema>` → só siga com **OK** (resolução, 30 fps constante, tela preta, congelamento, piscada, quadro repetido, volume, capa e títulos).
2. Abra quadros do `final.mp4` nas trocas de frase: peça aparece junto com o nome; legenda sem erro; nada importante na faixa de botões (direita e últimos 10% de baixo); áudio sem cortes nem estalos.

## 10. Entrega

- Capa: `node videos/_kit/render.js videos/<tema> clean <segundo> capa_base.jpg` (quadro limpo, sem legenda nem marca) → `python3 videos/_kit/scripts/capa.py capa_base.jpg capa.jpg "LINHA 1" "LINHA 2" [@perfil]`. Olhe a capa: marca d'água sem cobrir logo/texto/objeto, 2 a 4 palavras grandes.
- `titulos.txt`: um título por plataforma (TikTok, Instagram Reels, YouTube Shorts), cada um com 4–6 hashtags (#shorts no YouTube).
- Envie os 3 arquivos juntos. Mensagem final curta e: "Para o próximo, é só me dizer: faz o vídeo de [tema]."

---

# Referência A: fórmula do roteiro "construa do zero"

100 a 140 palavras (35 a 50 s de voz, a ~2,8 palavras por segundo). Temas que pedem mais: no máximo ~60 s, com roteiro mais enxuto. Português do Brasil, segunda pessoa, presente, tom de conversa. Uma frase por linha, 6 a 15 palavras cada. Toda frase precisa dar para mostrar numa animação.

## Estrutura

1. GANCHO (1 ou 2 frases curtas; a primeira cabe em 2 segundos): fato chocante, perigo para o corpo de quem assiste ou situação impossível, com um número. O que mais funcionou: objeto do dia a dia + perigo pra VOCÊ + uma pergunta paradoxal nos 3 primeiros segundos.
2. "Pra entender, vamos construir um [TEMA] do zero." (ou direto a solução tosca)
3. "Se você [solução tosca e caseira]..."
4. 3 a 5 ciclos, cada problema nascendo da solução anterior:
   - "Mas [problema concreto e visual]."
   - "Então você [ação física simples, com material e forma]."
   - "Esse é o / Essa é a [NOME TÉCNICO DA PEÇA]."
5. No meio, 1 ou 2 curiosidades: "Parece estranho, mas..."
6. Pelo menos 2 vezes: "Por isso que [algo que a pessoa já viu em casa]."
7. "Parabéns, você construiu um [TEMA]."
8. CTA direto (sem "por fim", "para finalizar", "concluindo"): uma pergunta que faça comentar + seguir o @ do perfil. Ex.: "Você já sabia disso? Comenta aí e segue o @olhaso_3D."

Regras: pelo menos 3 números reais (escreva por extenso na versão de voz); nada de frase vazia ("é muito interessante", "vamos lá"); nomes técnicos corretos; nada que um especialista criticaria nos comentários.

## Exemplo (trecho, extintor de incêndio)

Esse cilindro vermelho apaga um incêndio em menos de dez segundos.
Mas se você usar do jeito errado, ele espalha o fogo.
Pra entender, vamos construir um extintor do zero.
Se você jogar um balde de água no fogo, funciona, mas só às vezes.
Mas em óleo quente, a água faz o fogo explodir pra cima.
Então você usa um pó que abafa a chama e corta o oxigênio.
Esse é o pó químico.
Mas jogar pó com a mão não alcança o fogo.
Então você guarda o pó num cilindro de aço com gás apertado lá dentro.
Esse é o gás propelente.
Mas a pressão pode vazar aos poucos sem ninguém perceber.
Então você coloca um reloginho que mostra a pressão lá dentro.
Esse é o manômetro.
Por isso que o ponteiro tem que ficar na faixa verde.
...
Parabéns, você construiu um extintor de incêndio.

---

# Referência B: estilo visual do canal

- Vertical 1080x1920, 30 fps. Visual renovado a cada 2–4 s (troca de plano, zoom, peça nova ou texto) com câmera por `camRig`: planos contínuos e cortes secos com blur de 0,15 s.
- 3D low-poly colorido, cores vivas e diferentes para cada peça, arestas arredondadas (`rbox`), sombras suaves com oclusão de ambiente (`hq.js`).
- Cenário: chão com textura de ruído, 3 a 5 árvores balançando, céu em degradê com nuvens se movendo. Sol + céu + contraluz atrás do objeto.
- CORTE: o objeto é mostrado por dentro (carcaça pela metade, paredes abertas, vidro ou x-ray). Ver por dentro é o atrativo principal.
- Nada aparece pronto: cada peça entra quando a voz fala dela (pouso com squash & stretch e poeira, pop de 0,3 s ou deslize).
- Problemas sempre visíveis: X vermelho, fumaça, gotas, rachadura, faíscas, partículas laranja (calor) e azuis (frio), setas de força. Somem quando a solução entra.
- Câmera sempre em movimento suave com ease; começa no gancho, aproxima na peça nova, recua para o conjunto, termina aberta com o objeto completo. Nunca parada, nunca tremida, nunca dentro de objeto.
- Composição 9:16: topo (0–15%) livre para a etiqueta; objeto entre 18% e 62%; legenda entre 65% e 80%; nada importante na faixa de botões.
- Mascote (se houver): ao lado do objeto, nunca na frente da peça nova; reage (aponta, se assusta no "Mas...", joinha no final).
- O primeiro quadro já tem algo acontecendo (o problema do gancho na tela), sem vinheta nem saudação.
- Legenda palavra por palavra (Poppins, branca com contorno, nomes das peças em laranja #FF8A1F) e etiqueta no topo com a peça atual.

---

# Referência C: 30 ideias de tema

Ofereça 3 destas quando a pessoa não souber o tema (varie, escolha as que combinam com o nicho dela). A pessoa pode escolher qualquer outro tema.

## Casa
1. Ferro de passar roupa (resistência, termostato, base, vapor)
2. Liquidificador (motor, lâminas, acoplamento, copo)
3. Torradeira (resistências, mola, trava, timer)
4. Cafeteira elétrica (reservatório, aquecedor, tubo, válvula)
5. Secador de cabelo (ventoinha, resistência, proteção térmica)
6. Ventilador de teto (motor, pás, capacitor, inclinação)
7. Garrafa térmica (parede dupla, vácuo, espelhamento, tampa)
8. Filtro de barro (vela cerâmica, carvão, pote)
9. Fechadura com chave (cilindro, pinos, molas, lingueta)
10. Campainha e interfone (botão, bobina, fio, alto-falante)
11. Extintor de incêndio (pó, gás, manômetro, gatilho, mangueira)
12. Fone de ouvido (ímã, bobina, membrana, almofada)

## Rua e cidade
13. Semáforo (luzes, controlador, sensor no asfalto)
14. Escada rolante (degraus, corrente, corrimão, pente)
15. Catraca de ônibus (braços, trava, validador)
16. Caixa eletrônico (cofre, contador de notas, câmera)
17. Bomba de gasolina (tanque subterrâneo, bomba, medidor, bico que desliga sozinho)
18. Ponte pênsil (torres, cabos, pendurais, tabuleiro)
19. Hidrante de bombeiro (rede, válvula, engate)

## Transporte e aventura
20. Bicicleta com marchas (corrente, coroa, catraca, câmbio traseiro)
21. Pneu (borracha, lonas, aro de aço, válvula)
22. Paraquedas (velame, extrator, cordas, abertura)
23. Submarino (casco, tanques de lastro, hélice, periscópio)
24. Farol de navegação (lâmpada, lente, rotação, torre)
25. Usina hidrelétrica (represa, comporta, turbina, gerador)

## Objetos do bolso
26. Isqueiro (gás, válvula, pedra, roda)
27. Zíper (dentes, cursor, trava)
28. Guarda-chuva (varetas, mola, haste, trava)
29. Relógio de ponteiro (corda, engrenagens, pêndulo/escape, ponteiros)
30. Termômetro digital (sensor, chip, visor, bateria)