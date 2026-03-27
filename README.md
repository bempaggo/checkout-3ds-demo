# Demo Checkout 3DS (Vue + Bempaggo)

Projeto demo para integradores realizarem checkout de cartao de credito com 3DS usando o endpoint:

- `POST /api/v2/sellers/{sellerId}/orders/credit-card/three-d-secure/authorize`

O projeto foi estruturado para manter o frontend limpo e sem exposicao de token de API no navegador.

## Arquitetura

- `src/components`: UI do checkout.
- `src/usecases/checkoutThreeDSFacade.ts`: orquestracao do fluxo.
- `src/services/api`: cliente do proxy.
- `server/routes`: endpoints do proxy.
- `server/services/bempaggoCheckoutService.ts`: chamadas para API Bempaggo.
- `server/config/environmentStrategy.ts`: Strategy de ambiente.
- `server/http/httpClientFactory.ts`: Factory para cliente HTTP com timeout.

## Fluxo 3DS

1. Frontend envia payload para `POST /api/demo/checkout/authorize-3ds`.
2. Proxy chama `authorizeWithThreeDSecure` na API Bempaggo.
3. Se houver challenge (`acsUrl`, `creq`), o demo envia o `creq` por **POST** para o ACS em **iframe** (fluxo embedded, sem Songbird/Cardinal).
4. Opcional: `GET /api/demo/checkout/charges/by-location` via proxy para exibir status da cobrança após o authorize.

## Alternativas ao polling (como saber que o desafio terminou, sem GET repetido)

O demo usa **polling** na cobrança (`GET` na `Location`) porque o iframe do ACS é **cross-origin**: o navegador não expõe URL nem DOM do iframe para a página pai. Para produção, estas são opções comuns (sozinhas ou combinadas):

### 1. URL de retorno na mesma origem da sua loja

Se o fluxo 3DS permitir configurar **`termUrl` / `successUrl` / `failureUrl`** (ou equivalente) para uma **rota do seu domínio** (ex.: `https://minhaloja.com/checkout/3ds-return`), o iframe pode **redirecionar** para essa página após o desafio.

- **Mesma origem** que o checkout: a página pai pode, em alguns casos, ler a URL do iframe ou receber dados via **fragmento/query** (depende do protocolo do ACS).
- **Página dedicada** no iframe: essa página faz `postMessage` para `window.parent` com o resultado (ex.: `cres`, status) e você **fecha o modal** e chama **uma única vez** o backend (`validate` ou consulta de cobrança).

Sem polling no navegador para “adivinhar” o estado; o evento é explícito quando o retorno carrega.

### 2. `postMessage` a partir do iframe

Se a página de retorno (ou o próprio ACS, em integrações que suportam) enviar **`window.parent.postMessage(...)`**, o checkout escuta `message` e reage **uma vez** (validar, atualizar UI, fechar modal).

Exige que o conteúdo do iframe coopere (documentação do adquirente / ACS).

### 3. Uma chamada única ao `validate` (quando a API devolve `validateUrl` + `cres`)

Em fluxos **não** iframe-only, após o challenge o browser obtém o **`cres`** (ou JWT) e o cliente envia **um** `POST` para o `validateUrl` (no demo, via `POST /api/demo/checkout/validate-3ds`). Isso **não é polling**; é um evento disparado quando o SDK ou o retorno entrega o token.

No fluxo **somente iframe** com `creq` para o ACS, o `cres` pode chegar no **HTML da página de retorno** dentro do iframe; aí você precisa extrair e enviar ao validate (ou usar `postMessage` da página de retorno para a pai).

### 4. Webhook no servidor + atualização em tempo real para o cliente

O **adquirente** ou a **Bempaggo** notifica o seu **backend** (webhook) quando a transação muda. O browser **não** fica em polling na API de cobrança: você usa **WebSocket**, **SSE** ou **long-polling** só a partir do **seu** servidor, ou o usuário atualiza a página.

O “polling” some do cliente; a complexidade vai para o **servidor** e o canal de push.

### 5. Redirecionamento full-page (sem modal)

Em vez de iframe embutido, o fluxo redireciona o **browser inteiro** para o ACS e retorna para a sua URL. O **callback** na sua rota é o evento único (sem iframe cross-origin). Perde-se o “embedded” do modal.

### Resumo

| Abordagem | Evita polling no cliente? | Observação |
|-----------|---------------------------|------------|
| Retorno same-origin + `postMessage` | Sim | Depende de URLs e contrato do ACS. |
| `validate` uma vez com `cres` | Sim | Precisa obter `cres` (retorno ou mensagem). |
| Webhook + WS/SSE | Sim | Infra no backend. |
| Full redirect | Sim | UX diferente do iframe embutido. |
| Polling GET cobrança | Não (é o que o demo faz) | Simples, mas repetitivo. |

## Pre-requisitos

- Node.js 20+
- Token Bearer de API Bempaggo
- `sellerId` valido

## Configuracao de ambiente

### Frontend

1. Copie um arquivo de exemplo:
   - HML: `cp .env.hml.example .env`
   - PRD: `cp .env.prd.example .env`
2. Ajuste as variaveis se necessario:
   - `VITE_APP_PROXY_BASE_PATH=/api/demo/checkout`
   - O payload do authorize envia sempre `mode: "CREDIT"`.

### Proxy (backend local)

1. Copie um arquivo de exemplo:
   - HML: `cp .env.proxy.hml.example .env.proxy`
   - PRD: `cp .env.proxy.prd.example .env.proxy`
2. Preencha:
   - `BEMPAGGO_BASE_URL`
   - `BEMPAGGO_BEARER_TOKEN`
   - `BEMPAGGO_SELLER_ID`

## Execucao local

```bash
npm install
npm run dev
```

O comando sobe:

- frontend Vite em `http://localhost:5173`
- proxy em `http://localhost:8787`

## Endpoints do proxy

- `POST /api/demo/checkout/authorize-3ds`
- `POST /api/demo/checkout/validate-3ds`
- `GET /api/demo/checkout/charges/by-location?location=...`
- `GET /health`

## Observacoes para integradores

- Nunca coloque `BEMPAGGO_BEARER_TOKEN` no frontend.
- Em caso de retorno sem challenge, a autorizacao pode seguir sem etapa CCA.
- A UI exibe um resumo da cobranca (status, transacao, returnCode/returnMessage) quando o GET na Location retorna dados.
# checkout-3ds-demo
