# Identidade visual

**Ideia central:** a preparação é uma rota. A marca usa a linguagem de mapa e de sinalização viária, próxima do trabalho da GCM.

- **Símbolo:** placa de advertência (losango dourado) com pino de mapa e sinal de certo.
- **Letras das alternativas:** o mesmo losango. Todas iguais até a revelação.
- **Cronômetro:** percurso de 10 paradas; o pino anda uma por segundo; vermelho nos 3 segundos finais.
- **Explicação:** paradas ligadas por uma linha. No fim, a tela inteira vira resumo para salvar.
- **Fundos (campo `fundo`):** `contorno` (curvas de nível), `ruas` (malha urbana), `bussola`. Alternar entre vídeos seguidos.

| Uso | Cor |
|---|---|
| Fundo | `#0A1730` → `#060E20` |
| Cartão / borda | `#132447` / `#2A4276` |
| Destaque | `#FFC629` |
| Texto | `#FFFFFF` |
| Certo | `#1FB866` / `#0E5A38` |
| Erro e pegadinha | `#E05A4E` |

**Tipografia:** Barlow Condensed (títulos, números, letras) e Barlow (leitura), licença OFL, em `public/fontes`. A família é inspirada na sinalização da Califórnia. Texto de leitura nunca abaixo de 42 px.

**Área segura (1080×1920):** conteúdo entre y 210 e 1540, x 100 a 980. A capa cabe no corte 3:4 da grade.

**Som:** efeitos sintetizados por `scripts/gerar-sons.py`, sem amostras de terceiros. Sem música por padrão.

Tudo está em `src/tema.ts`; mudar lá e atualizar este arquivo.
