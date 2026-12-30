# Relatório final — Pack 3D Viral (OlhaSó3D)

Data: 30/12/2026 · Situação: **pronto para configurar e testar no modo teste. Não está pronto para vender em produção** (pendências abaixo).

## O que foi feito

**Página de vendas** (`/`)
- Visual escuro com amarelo, verde e roxo, pensado primeiro para o celular.
- Logo animado e mascote 3D.
- Topo com a copy pedida, preço R$ 27,90 e celulares com prévias reais.
- Carrossel com 10 trechos de 8 s dos vídeos do pack:
  - toca mudo só quando está visível e pausa fora da tela;
  - tem botão de som e só um vídeo toca com som por vez.
- Resultados com as 2 capturas reais do Instagram e contadores: 11.700 seguidores, 1.742.836 visualizações, +10.680 seguidores líquidos e 867 mil visualizações num vídeo. Tem um aviso claro de que não é promessa.
- Benefícios, para quem é, como funciona, oferta final e FAQ.
- Botão fixo de compra no celular, que some quando a oferta está na tela.
- Termos de compra (com direito de arrependimento) e política de privacidade (LGPD).
- SEO: metadados, Open Graph, JSON-LD, sitemap, robots e favicon.
- Nada de contagem regressiva, escassez ou desconto falso.

**Checkout** (`/checkout` → `/pedido/[id]`)
- **Pix:** QR Code, copia e cola com botão de copiar, contagem até expirar, atualização automática e tela de aprovado.
- **Cartão:** Card Payment Brick do Mercado Pago com 3-D Secure e mensagens claras de recusa.
- O preço vem só do servidor.
- Duplo clique ou reenvio não cria cobrança duplicada (idempotência).

**Entrega**
- O acesso é liberado só depois que o pagamento é confirmado na API do Mercado Pago.
- A entrega acontece uma única vez, por um link externo ou por um arquivo no Storage com link temporário de 15 minutos.
- O e-mail é opcional (Resend), e o painel permite reenviar o acesso.

**Painel** (`/admin`)
- Login com Firebase e permissão de administrador.
- Dashboard e compras com busca, filtros, paginação e exportação CSV.
- Configuração do Mercado Pago criptografada e editável sem deploy, com teste de conexão e URL do webhook.
- Produto com preço, entrega, suporte, vídeos e botão para abrir ou pausar as vendas.
- Auditoria.

## Testes (todos passando)

| Tipo | Quantos | O que cobre |
|---|---|---|
| Unitários | 14 | criptografia (inclusive dados adulterados), validações e limpeza de entradas, CPF, status e recusas do Mercado Pago, logs sem dados sensíveis, assinatura do webhook, idempotência |
| Integração (emulador do Firestore + servidor falso do Mercado Pago) | 12 | Pix com preço do servidor e idempotência; webhook assinado aprovando e entregando 1 vez; assinatura inválida recusada; status vindo da API e não do webhook; valor divergente bloqueado; notificação fora de ordem; estorno revogando acesso; reconciliação e Pix expirado; cartão aprovado, recusado e 3DS; origem, vendas pausadas e limite de tentativas; cron protegido; credenciais criptografadas no banco |
| Navegação (Chromium real) | 5 | ver lista abaixo |

O teste de navegação percorre três fluxos:
1. **Página de vendas:** celular, tablet e computador sem rolagem lateral; vídeos tocando e pausando; botão fixo; FAQ; links.
2. **Painel:** login recusado para conta comum e senha errada; configuração do Mercado Pago e do produto pelo painel; validação de preço.
3. **Compra completa com Pix:** página → checkout → QR Code → copiar → webhook → aprovado → acesso. O pedido não abre em outro navegador sem o token. Depois: dashboard, filtros, CSV e sair invalidando a sessão.

Também passam: TypeScript sem erros, ESLint sem avisos e build de produção.

## Problemas encontrados e corrigidos durante a auditoria
- O teste de navegação usava um servidor antigo que ficou preso na porta. Agora o teste encerra o servidor corretamente e falha se a porta já estiver ocupada.
- O contador mostrava "+867" em vez de "867 mil".
- O dashboard não tinha os cartões "Recusadas" e "Ticket médio".
- A página de vendas passou a ler preço e "vendas abertas" a cada acesso, para refletir na hora o que é salvo no painel.
- Ajustes nos emuladores (IPv4), no ESLint e no Vitest.

## Pendências reais (dependem de você)
1. **Firebase:** criar o projeto, ativar login por e-mail e senha, gerar a conta de serviço, publicar regras e índices, criar o TTL e definir seu usuário como admin (`npm run make-admin`).
2. **Vercel:** cadastrar as variáveis de ambiente (`APP_URL`, `CREDENTIALS_ENCRYPTION_KEY`, Firebase, `CRON_SECRET`) e fazer o deploy.
3. **Mercado Pago:** criar a aplicação, cadastrar no painel as credenciais **de teste** e a assinatura do webhook, e configurar a URL do webhook.
4. **Link ou arquivo de entrega** do pack completo, cadastrado no painel.
5. **E-mail (opcional):** conta Resend com domínio verificado. Sem isso, o acesso fica só na página do pedido.
6. **Teste real em sandbox:** fazer uma compra de teste por Pix e outra por cartão com as suas credenciais de teste. Ainda não foi possível aqui:
   - o formulário de cartão do Mercado Pago carrega de `sdk.mercadopago.com`, e o pagamento real depende das suas credenciais;
   - nos testes automáticos, a API do Mercado Pago foi substituída por um servidor falso que segue o formato oficial.
7. **Produção:** trocar para as credenciais de produção e ligar "Vendas abertas" **somente com a sua autorização**. Hoje as vendas vêm desativadas.

## Observações técnicas
- Foi usada a API de Pagamentos (`/v1/payments`), que a documentação atual marca como "legada" em favor da nova API de Orders. Ela continua suportada e é a mais documentada para Pix, cartão, 3DS e webhooks. Migrar no futuro é possível sem mudar a página.
- O teste de conexão do painel usa `GET /users/me`, que não está na documentação pública de pagamentos. Se ele falhar com credenciais válidas, o checkout continua funcionando; só o botão de teste precisaria de ajuste.
- As prévias em `public/previews` (cerca de 7 MB, 10 trechos de 8 s) são públicas por design. O pack completo nunca fica no site.
