`br.com.zoov.digital.cartoes.zoov-checkout-3ds-demo`

# Demo Checkout 3DS

Aplicação de demonstração em **Vue 3** + **TypeScript** para integrar **checkout com cartão e autenticação 3D Secure 2.0** contra a API **Zoov Payment** (documentação oficial: [Autorização 3DS](https://developers.deltapag.io/#3ds-authorize)). No código e no proxy o backend da adquirente é referenciado como **Bempaggo**; o contrato REST segue a API documentada em **developers.deltapag.io**.

O objetivo do repositório é mostrar o fluxo ponta a ponta **sem expor o token Bearer no navegador**: o frontend fala apenas com um **proxy Express** local, que repassa as chamadas autenticadas para a API Zoov.

---

## Índice

- [Visão geral](#visão-geral)
- [Arquitetura](#arquitetura)
- [Pré-requisitos](#pré-requisitos)
- [Como rodar localmente](#como-rodar-localmente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Endpoints](#endpoints)
- [Fluxo 3DS (resumo)](#fluxo-3ds-resumo)

---

## Visão geral

A **Zoov Payment** expõe, entre outros, o endpoint de autorização com 3DS:

`POST /api/v2/sellers/{sellerId}/orders/credit-card/three-d-secure/authorize`

Documentação completa (request, campos `threeDSecure`, sandbox, cartões de teste): **[Zoov Payment API — 3D Secure](https://developers.deltapag.io/#3ds-authorize)**.

Este demo:

1. Monta o payload (cliente, cartão, device/browser, billing) no **frontend**.
2. Envia para **`POST /api/demo/checkout/authorize-3ds`** no proxy.
3. O proxy chama a URL acima na API Zoov com **Bearer token** e devolve corpo + headers relevantes (`Location`, challenge).
4. Em cenário **challenge**, a UI pode abrir o ACS em iframe: o **recomendado** é usar a URL do header HTTP **`Link` com `rel="challenge"`** (o proxy repassa isso como `challengeLink` na resposta). O demo também permite o modo alternativo com POST do `creq` no iframe, para comparação.
5. Opcionalmente consulta a cobrança via **`GET`** na URL do header `Location` (polling) para exibir status.

---

## Arquitetura

```mermaid
flowchart LR
  subgraph browser [Navegador]
    UI[Vue - CheckoutThreeDSForm]
  end
  subgraph vite [Vite dev :5173]
    UI -->|"/api/demo/*"| PXY[Vite proxy]
  end
  PXY -->|HTTP| SRV[Express :8787]
  subgraph server [Proxy Node]
    SRV --> R[routes/checkoutRoutes]
    R --> SVC[BempaggoCheckoutService]
  end
  SVC -->|Bearer + JSON| API[Zoov API deltapag.io]
```

| Camada | Responsabilidade |
|--------|------------------|
| **`src/components`** | UI do checkout, modais de challenge 3DS. |
| **`src/usecases/checkoutThreeDSFacade.ts`** | Orquestração do fluxo (authorize, validate, polling da cobrança). |
| **`src/services/api`** | Cliente HTTP para o proxy (`checkoutProxyClient`). |
| **`src/config/environmentStrategy.ts`** | Base path do proxy (padrão `/api/demo/checkout`; só precisa de `.env` se for sobrescrever). |
| **`server/index.ts`** | App Express, CORS, JSON, montagem das rotas. |
| **`server/routes/checkoutRoutes.ts`** | Rotas `/authorize-3ds`, `/validate-3ds`, `/charges/by-location`. |
| **`server/services/bempaggoCheckoutService.ts`** | Chamadas à API Zoov (authorize 3DS, validate, GET cobrança). |
| **`server/config/environmentStrategy.ts`** | Validação de env do servidor com **Zod**. |
| **`server/http/httpClientFactory.ts`** | Cliente HTTP com timeout configurável. |
| **`vite.config.ts`** | Proxy de desenvolvimento: `/api/demo` → `http://localhost:8787`. |

---

## Pré-requisitos

- **Node.js 20+**
- Conta/credenciais na Zoov Payment: **token Bearer** de API e **seller ID** válidos
- Ambiente **sandbox** (recomendado para testes): base URL conforme [documentação — Ambientes](https://developers.deltapag.io/#ambientes) (ex.: `https://api-sandbox.deltapag.io`)

---

## Como rodar localmente

1. **Instalar dependências**

   ```bash
   npm install
   ```

2. **Configurar variáveis** (veja a seção [Variáveis de ambiente](#variáveis-de-ambiente)).

3. **Subir frontend + proxy** (um único comando):

   ```bash
   npm run dev
   ```

   Isso inicia:

   - **Frontend (Vite):** [http://localhost:5173](http://localhost:5173)
   - **Proxy (Express):** [http://localhost:8787](http://localhost:8787)

4. **Abrir no navegador:** acesse **http://localhost:5173** — o app usa o proxy do Vite para encaminhar `/api/demo` ao servidor na porta **8787**, evitando CORS e mantendo o token só no backend.

**Comandos úteis:**

| Script | Descrição |
|--------|-----------|
| `npm run dev` | Proxy + Vite em paralelo (`concurrently`). |
| `npm run dev:web` | Somente Vite. |
| `npm run dev:server` | Somente proxy (`tsx watch server/index.ts`). |

---

## Variáveis de ambiente

A única configuração necessária é o arquivo **`./.env.proxy`** na raiz (carregado por `server/index.ts` via `dotenv`).

| Variável | Obrigatória | Padrão | Descrição |
|----------|-------------|--------|-----------|
| `PORT` | Não | `8787` | Porta do Express. |
| `BEMPAGGO_BASE_URL` | **Sim** | — | URL base da API (ex.: `https://api-sandbox.deltapag.io`, sem barra final desnecessária). |
| `BEMPAGGO_BEARER_TOKEN` | **Sim** | — | Token Bearer gerado no painel Zoov (nunca commitar). |
| `BEMPAGGO_SELLER_ID` | **Sim** | — | ID do seller na API. |
| `BEMPAGGO_TIMEOUT_MS` | Não | `25000` | Timeout das requisições HTTP do proxy para a API. |

Exemplo:

```env
PORT=8787
BEMPAGGO_BASE_URL=https://api-sandbox.deltapag.io
BEMPAGGO_BEARER_TOKEN=seu_token_aqui
BEMPAGGO_SELLER_ID=12345
BEMPAGGO_TIMEOUT_MS=25000
```

> **Importante:** não versionar tokens. Garanta que arquivos com segredos estejam no `.gitignore` ou use segredos apenas em ambiente local/CI.

---

## Endpoints

### Proxy local (desenvolvimento)

Base URL no browser: prefixo relativo ao site (ex.: `http://localhost:5173`) + caminhos abaixo — o Vite encaminha `/api/demo` para o Express.

| Método | Caminho | Descrição |
|--------|---------|-----------|
| `GET` | `/health` | Health check do proxy (`http://localhost:8787/health` se acessar o servidor direto). |
| `POST` | `/api/demo/checkout/authorize-3ds` | Corpo = payload da API Zoov; resposta inclui corpo JSON + `location` + **`challengeLink`** (URL do **`Link rel="challenge"`** — **modo de challenge recomendado**). |
| `POST` | `/api/demo/checkout/validate-3ds` | Body JSON: `{ "validateUrl", "cres" }` — repassa POST para validação 3DS. |
| `GET` | `/api/demo/checkout/charges/by-location?location=...` | `location` = URL completa do header `Location` retornado no authorize (consulta cobrança). |

### API Zoov (upstream)

Chamadas feitas pelo **`BempaggoCheckoutService`**:

| Operação | Método | URL (padrão) |
|----------|--------|----------------|
| Autorizar com 3DS | `POST` | `{BEMPAGGO_BASE_URL}/api/v2/sellers/{sellerId}/orders/credit-card/three-d-secure/authorize` |
| Validar 3DS | `POST` | URL absoluta em `validateUrl` (retornada no fluxo 3DS), body `{ "cres": "..." }` |
| Consultar cobrança | `GET` | URL do header `Location` (path relativo ou absoluto, conforme retorno da API) |

Referência de contrato e campos: **[documentação Zoov — Autorização 3DS](https://developers.deltapag.io/#3ds-authorize)**.

---

## Fluxo 3DS (resumo)

1. O formulário monta e envia o payload de autorização 3DS (cliente, cartão, `threeDSecure`, etc.) conforme a [documentação Zoov](https://developers.deltapag.io/#3ds-authorize).
2. Se a resposta indicar challenge (`acsUrl`, `creq`, etc.), o demo oferece dois modos no iframe: **recomenda-se abrir o desafio pela URL do `Link rel="challenge"`** (campo `challengeLink` na resposta do proxy). O POST do `creq` no iframe permanece como alternativa de teste.
3. Para acompanhar o status sem depender só do iframe (cross-origin), o demo pode fazer **polling** com `GET` na `Location` da cobrança.

---

## Licença e suporte

Este projeto é um **demo** para integradores. Dúvidas sobre a API, campos obrigatórios e ambientes: **[Zoov Payment — Documentação da API](https://developers.deltapag.io/)**.
