# Mapa da Aprovação — produção de vídeos

| Pasta | Conteúdo |
|---|---|
| `conhecimento/` | Matérias estudadas (com auditoria) e editais |
| `FONTES.md` | Fontes consultadas |
| `banco/questoes.json` | Questões: `disponivel` ou `publicada` |
| `banco/disciplinas.json` | Disciplinas, assuntos e o que falta estudar |
| `banco/aprovacoes.json` | Roteiros aprovados pelo usuário |
| `banco/historico.json` | Vídeos: `{id, data, arquivo, gancho, fundo}` |
| `src/` | Modelo de vídeo e componentes · regras em `IDENTIDADE.md` |
| `roteiros/`, `public/audio/` | Roteiros, textos de narração e áudios importados |
| `entregas/<ID>/` | MP4, capa, legenda, quadros e auditoria |
| `verificacoes/` | Registro das verificações do projeto |

## Produzir um vídeo
Segue o fluxo obrigatório do `CLAUDE.md`. Antes, em cada sessão: `npm ci`.

**1. Roteiro**
```bash
npm run validar
npm run roteiro -- DP-TGC-001    # roteiros/<ID>.md e roteiros/<ID>-narracao.txt
```
Preencher `cenas` na questão (lista de frases: o que aparece e se move em cada etapa, com elemento visual próprio do assunto). Apresentar o roteiro e, à parte, o texto da narração. **Parar.**

**2. Depois da aprovação expressa:** `npm run aprovar -- DP-TGC-001`. Mudou qualquer texto, a aprovação perde a validade. Aguardar o áudio.

**3. Áudio recebido**
```bash
npm run importar-audio -- DP-TGC-001 caminho/audio.mp3
```
Transcreve, aponta diferenças em relação ao roteiro, corta no meio das pausas e grava o tempo de cada palavra. Ler as diferenças: se a fala mudou o sentido, avisar o usuário.

**4 e 5. Montagem, renderização e auditoria**
```bash
npm run produzir -- DP-TGC-001
```
- Montar antes os elementos visuais previstos em `cenas`. O modelo é a base, não o vídeo pronto.
- **Abrir e olhar** os quadros de `entregas/<ID>/quadros/` e a capa; registrar em `auditoria.md` no lugar de "pendente".
- Reler gabarito, explicação e fundamento contra a fonte.
- Escrever `entregas/<ID>/legenda.txt` (legenda + 5 hashtags); atualizar `historico.json` e o `status`.
- Corrigiu algo? Renderizar e auditar de novo.

`npm run testar` confere o modelo com todo o banco (texto que não cabe, vazamento do gabarito, contagem de 10 s). Rodar sempre que mudar `src/` ou incluir questões.

## Regras embutidas
- Os tempos vêm só de `src/linhaDoTempo.ts`. A contagem é fixa em 300 quadros.
- `Alternativa` não recebe o gabarito.
- Texto que não cabe ou fonte ausente interrompe a renderização.
- `*asteriscos*` destacam no gancho, no enunciado e na explicação (a cor entra quando a palavra é dita); nas alternativas são proibidos.
- MP4 e áudio de narração não entram no git. Entregar o arquivo ao usuário antes de a sessão acabar.

## Transcrição do áudio
`pip install faster-whisper "tokenizers<1"` (se travar, repetir com `--timeout 10`) e o modelo `Systran/faster-whisper-small` (Hugging Face) em `~/.cache/mapa-whisper/`: `config.json`, `tokenizer.json`, `vocabulary.txt`, `model.bin`. Roda localmente; o áudio não sai da máquina. A instalação pode levar alguns minutos.

## Licenças
Remotion: gratuito para pessoa física e empresa de até 3 funcionários; acima disso, exige licença. Fontes: OFL.
