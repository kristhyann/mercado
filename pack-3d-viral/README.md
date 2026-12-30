# Pack 3D Viral — OlhaSó3D

Página de vendas com checkout transparente do Mercado Pago (Pix e cartão), entrega automática após a confirmação do pagamento e painel administrativo.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS · Framer Motion · Firebase Auth, Firestore e Storage (Admin SDK) · Mercado Pago (API de Pagamentos + Card Payment Brick) · Vercel.

> As vendas começam **desativadas**. Elas só abrem quando você cadastra as credenciais do Mercado Pago e liga "Vendas abertas" no painel.

---

## 1. Rodar no computador

```bash
npm install
cp .env.example .env.local   # preencha as variáveis (veja abaixo)
npm run gen-key              # gera a CREDENTIALS_ENCRYPTION_KEY
npm run dev                  # http://localhost:3000
```

Verificações:

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # testes unitários (os de integração são pulados sem emulador)
npm run test:int    # unitários + integração no emulador do Firestore (requer Java 21+)
npm run test:e2e    # build + navegação completa no Chromium (requer Playwright instalado)
```

## 2. Variáveis de ambiente

Todas estão descritas no `.env.example`.

| Variável | Obrigatória | Para quê |
|---|---|---|
| `APP_URL` | sim | URL pública, sem barra no final (webhook, e-mails, SEO) |
| `CREDENTIALS_ENCRYPTION_KEY` | sim | Chave AES-256 (32 bytes em base64) que criptografa as credenciais do Mercado Pago no banco |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | sim | Conta de serviço do Firebase em base64 |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | sim | Login do painel. São valores públicos por natureza |
| `FIREBASE_STORAGE_BUCKET` | só se a entrega for por arquivo | Bucket privado com o arquivo do pack |
| `CRON_SECRET` | recomendado | Protege a reconciliação diária |
| `RESEND_API_KEY`, `EMAIL_FROM` | opcional | E-mail com o acesso. Sem eles, o acesso fica só na página do pedido |

As credenciais do Mercado Pago **não** vão em variáveis de ambiente. Você as cadastra no painel; elas ficam criptografadas no Firestore e nunca voltam para o navegador.

## 3. Firebase

1. Crie um projeto em <https://console.firebase.google.com>.
2. **Firestore Database** → Criar banco (modo produção, região `southamerica-east1`).
3. **Authentication** → Método de login → ative **E-mail/senha**. Em **Usuários**, crie a sua conta de administrador com uma senha forte.
4. **Configurações do projeto → Contas de serviço** → Gerar nova chave privada. Converta o arquivo para base64 e cole em `FIREBASE_SERVICE_ACCOUNT_BASE64`:
   ```bash
   base64 -w0 service-account.json        # Linux
   base64 -i service-account.json | tr -d '\n'   # macOS
   ```
   Depois apague o arquivo `.json` do seu computador e nunca o coloque no Git.
5. **Configurações do projeto → Geral → Seus apps → Web**: crie um app web e copie `apiKey`, `authDomain` e `projectId` para as variáveis `NEXT_PUBLIC_FIREBASE_*`.
6. Publique as regras e os índices. As regras bloqueiam todo acesso direto do navegador; só o servidor lê e grava.
   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage --project SEU_PROJETO
   ```
7. **Firestore → TTL**: crie uma política de TTL na coleção `ratelimits`, campo `expiresAt`. Isso limpa os contadores antigos.
8. Dê a permissão de administrador à sua conta (não existe senha fixa no código):
   ```bash
   FIREBASE_SERVICE_ACCOUNT_BASE64=... npm run make-admin -- voce@email.com
   # para remover: npm run make-admin -- voce@email.com --revoke
   ```
9. (Opcional) Para entregar por arquivo: em **Storage**, envie o `.zip` do pack, por exemplo para `entregas/pack-3d-viral.zip`. No painel, escolha "Arquivo no Firebase Storage" e informe esse caminho. O comprador recebe um link assinado que vale 15 minutos e é gerado só para pedidos aprovados.

## 4. Mercado Pago

1. Acesse <https://www.mercadopago.com.br/developers/panel/app> → **Criar aplicação**. Escolha "Pagamentos online" e "Checkout Transparente / API".
2. Em **Credenciais de teste**, copie a **Public Key** e o **Access Token** (começam com `TEST-`).
3. Em **Webhooks → Configurar notificações**:
   - **URL de produção / teste:** `https://SEU_DOMINIO/api/webhooks/mercadopago` (o painel mostra a URL pronta).
   - **Eventos:** marque **Pagamentos**.
   - Salve e copie a **assinatura secreta**.
4. No site, entre em `/admin/mercadopago`, cole Public Key, Access Token e assinatura secreta, deixe **Ambiente: Teste** e clique em **Salvar**. Depois clique em **Testar conexão**.
5. Em `/admin/produto`, confira preço e link de entrega e ligue **Vendas abertas**.
6. Faça compras de teste:
   - **Pix:** no modo teste o QR Code é gerado, mas não é pago de verdade. Use o simulador do painel do Mercado Pago ou aprove o pagamento de teste.
   - **Cartão:** Visa `4235 6477 2802 5682`, CVV `123`, validade `11/30`, CPF `12345678909`. No nome do titular, use `APRO` (aprovado), `OTHE` (recusado) ou `CONT` (pendente).
7. **Produção:** só quando você decidir. Troque para as credenciais de produção (`APP_USR-…`), mude o ambiente para **Produção** e salve. O painel recusa token de teste em modo produção.

**Como o pagamento é confirmado:**
- O webhook verifica a assinatura `x-signature` (HMAC-SHA256) e depois consulta o pagamento na API do Mercado Pago. O conteúdo da notificação nunca é usado como verdade.
- O valor e a moeda são conferidos. Se o valor pago for diferente, o pedido fica **Em revisão** e o acesso não é liberado.
- Notificações repetidas ou fora de ordem não duplicam a entrega e não rebaixam um pedido aprovado.
- Estorno e chargeback revogam o acesso.
- Se um webhook se perder, a página do pedido, o botão "Reconciliar" do painel e o cron diário consultam o Mercado Pago de novo.

## 5. Deploy na Vercel

1. Importe o repositório em <https://vercel.com/new>. Se o projeto ficar numa subpasta, defina **Root Directory** = `pack-3d-viral`.
2. Em **Settings → Environment Variables**, cadastre todas as variáveis da seção 2, com `APP_URL` = domínio final.
3. Faça o deploy. O `vercel.json` já agenda `/api/cron/reconcile` uma vez por dia (09:00 UTC). A Vercel envia o `CRON_SECRET` automaticamente.
4. Se usar domínio próprio, configure-o na Vercel, atualize `APP_URL` e a URL do webhook no Mercado Pago.

## 6. Painel administrativo

`/admin` (login com e-mail e senha do Firebase + permissão `admin`). Sessão em cookie httpOnly que dura 5 dias; o botão "Sair" revoga a sessão.

| Página | O que faz |
|---|---|
| **Dashboard** | Aprovadas, faturamento bruto, pendentes, recusadas, canceladas/expiradas, ticket médio, vendas do dia e do mês; botão "Reconciliar pendentes" |
| **Compras** | Busca por e-mail, filtro por status e período, paginação, exportar CSV, reenviar acesso, reconsultar um pedido no Mercado Pago |
| **Mercado Pago** | Credenciais (mascaradas), ambiente teste/produção, teste de conexão, URL do webhook e instruções |
| **Produto** | Nome, preço, descrição, entrega (link ou arquivo no Storage), contato de suporte, vídeos de demonstração, abrir/pausar vendas |
| **Auditoria** | Registro de logins, alterações de configuração, reenvios e reconciliações |

## 7. Estrutura

```
src/app/                 páginas (vendas, checkout, pedido, termos, privacidade, admin) e rotas de API
src/components/          Landing, Logo, DemoVideo, BuyButton…
src/lib/                 regras de negócio no servidor (orders, mercadopago, crypto, auth, ratelimit…)
public/previews/         trechos de 8 s dos vídeos (só prévias; os arquivos completos não ficam no site)
public/provas/           capturas reais do Instagram usadas na seção de resultados
tests/                   unitários, integração (emulador) e navegação (Playwright), com servidor falso do Mercado Pago
firestore.rules, storage.rules, firestore.indexes.json
```

## 8. Segurança, resumida

- O preço é lido do banco no servidor; o valor enviado pelo navegador é ignorado.
- O site não recebe nem guarda dados de cartão: o Brick do Mercado Pago tokeniza o cartão no navegador.
- O Access Token e a assinatura do webhook ficam criptografados (AES-256-GCM) e nunca são devolvidos.
- Os logs mascaram tokens, e-mails, CPF e códigos Pix.
- O link de entrega nunca aparece no código público. Ele só é devolvido para pedidos aprovados e com o token de acesso do comprador (só o hash do token fica salvo).
- Proteções contra abuso:
  - limite de tentativas por IP e por e-mail;
  - checagem de origem em toda requisição que altera dados (CSRF);
  - validação com zod;
  - cabeçalhos CSP, HSTS e X-Frame-Options;
  - painel com `noindex` e `no-store`.
- As rotas do painel são verificadas no servidor (cookie + permissão `admin`), não por estarem escondidas.
