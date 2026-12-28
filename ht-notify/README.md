# HT Notify

PWA que simula notificações de vendas, comissões e pagamentos. Funciona sem servidor: plataformas, ícones,
configurações e histórico ficam no IndexedDB do aparelho.

Todos os registros são **demonstrações**. Toda notificação mostra o código DEMO ou termina com "· Demo", todo pedido
começa com `DEMO`, e nenhuma dessas marcas pode ser editada.

## Rodar

Requer Node 22.12 ou superior. Não há variáveis de ambiente.

```bash
npm ci
npm run dev        # desenvolvimento
npm run lint
npm run test       # unitários e integração (Vitest)
npm run build      # TypeScript + produção em dist/
npm run preview    # serve dist/ com os mesmos cabeçalhos da Vercel
```

Testes E2E (fazem o build e sobem o servidor sozinhos):

```bash
npx playwright install chromium   # só na primeira vez
npm run test:e2e
```

Os E2E usam o Chromium completo, porque a versão *headless shell* sempre nega notificações.

## Publicar na Vercel

1. Em [vercel.com/new](https://vercel.com/new), importe o repositório.
2. Em **Root Directory**, escolha `ht-notify`. Este passo é obrigatório: o app não está na raiz do repositório.
3. Confirme em **Deploy**. O restante vem de `vercel.json`.

Pela linha de comando, dentro de `ht-notify/`: `npx vercel --prod`.

A Vercel já entrega em HTTPS, exigido por notificações e Service Worker. Se a proteção de deploy estiver ativa,
teste a instalação no domínio de produção.

## Instalar no Android

1. Abra o endereço publicado no Chrome.
2. Toque em **Instalar aplicativo** no app, ou em ⋮ > **Instalar aplicativo**.
3. Abra pelo novo ícone e toque em **Autorizar notificações**.
4. Use **Enviar notificação de teste**.

Se nada aparecer, confira Configurações do Android > Apps > HT Notify > Notificações e o modo Não perturbe.
Configurações > Compatibilidade deste aparelho, dentro do app, mostra o que está faltando.

No iPhone (iOS 16.4 ou superior): Safari > Compartilhar > Adicionar à Tela de Início, e abra pelo ícone.

## Arquitetura

| Pasta | Papel |
| --- | --- |
| `src/domain` | Regras puras: dinheiro em centavos, sorteios, mensagens, validação, máquina de estados, backup |
| `src/data` | IndexedDB, repositório e avisos entre abas (`BroadcastChannel`) |
| `src/engine` | Motor de disparos, eleição de aba (`Web Locks`) e emissão por `showNotification()` |
| `src/sw` | Service Worker: cache offline, atualização e toque na notificação |
| `src/pwa`, `src/image` | Instalação, atualização, diagnóstico e recorte de ícones |
| `src/state`, `src/ui`, `src/screens` | Estado da interface, componentes e telas |

Decisões principais:

- **Sem duplicidade.** Cada disparo é reservado em uma transação do IndexedDB antes de ser emitido. A trava entre
  abas evita trabalho repetido; a reserva garante o resultado mesmo se a trava falhar.
- **Aba esquecida não segura os disparos.** O navegador congela abas ocultas; se a que lidera estiver parada, a aba
  visível assume os horários, com a mesma reserva contra duplicidade.
- **Sem sucesso inventado.** O registro nasce "em andamento" e só vira "aceito pela API" depois da resposta do
  navegador. Se o app fechar no meio, ele confere a bandeja ao reabrir; sem prova, registra falha.
- **Sem rajadas.** O próximo horário é calculado a partir do disparo real. Atrasos de até 2 minutos geram um único
  disparo; acima disso a execução vira "Interrompido pelo sistema" e espera você tocar em Continuar.
- **Primeiro disparo** imediato ou após um intervalo. A previsão de duração e término supõe o app aberto; pausas e
  suspensões empurram o fim, porque nada é enviado em atraso acumulado.
- **Falhas.** Uma recusa da API conta na quantidade. Três seguidas, ou a perda da permissão, param a execução em
  "Erro", de onde é possível continuar.
- **Telas sob demanda.** O início carrega só a tela inicial; as outras chegam em segundo plano. Offline, todas vêm do
  cache.
- **Relógio do aparelho.** Se ele voltar no tempo, o próximo disparo é recalculado em vez de esperar horas.
- **Service Worker próprio**, com a lista de cache gerada no build, sem dependência extra.

Limites: 1 a 500 notificações por execução, intervalo de 5 segundos a 24 horas, uma execução aberta por vez.

## Limitações que o app não contorna

- **App fechado não dispara.** Isso exigiria um servidor de Web Push. O Service Worker não é um processo permanente.
- **Segundo plano atrasa.** Android e Chrome reduzem temporizadores de páginas ocultas (em geral um por minuto) e
  podem congelá-las. Para intervalos precisos, mantenha o app visível e a tela ligada.
- **"Aceito pela API" não é "entregue" nem "visto".** O navegador não informa isso.
- **Nome e ícone do emissor** são do app instalado ou do navegador. O ícone da plataforma aparece só no conteúdo.
- **Som próprio não existe** na API. Volume, vibração e agrupamento seguem o canal de notificações do Android.
- **Safari** ignora ícone, vibração e outras opções, e pode apagar dados de sites não instalados. Exporte um backup.

## Ícones

`npm run icons` recria os PNGs a partir do símbolo em `scripts/generate-icons.mjs`. A fonte Onest usa a licença OFL.
