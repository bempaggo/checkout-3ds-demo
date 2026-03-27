<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { EnvironmentStrategy } from "../config/environmentStrategy";
import { CheckoutProxyClient } from "../services/api/checkoutProxyClient";
import { useCheckoutState } from "../stores/useCheckoutState";
import { CheckoutThreeDSFacade } from "../usecases/checkoutThreeDSFacade";
import type {
  ActiveChallengePayload,
  ChallengeMode,
  IframeChallengeLinkPayload,
  IframeChallengePayload,
} from "../types/checkout";
import { chargeFingerprint, chargePollShouldStop, pickPaymentSummaryFromFlowPayload } from "../utils/chargeSummary";
import ThreeDSChallengeLinkModal from "./ThreeDSChallengeLinkModal.vue";
import ThreeDSChallengeModal from "./ThreeDSChallengeModal.vue";

const env = new EnvironmentStrategy();
const proxy = new CheckoutProxyClient(env.proxyBasePath);
const facade = new CheckoutThreeDSFacade(proxy);
const store = useCheckoutState();
const openChallenge = ref<ActiveChallengePayload | null>(null);
const challengeMode = ref<ChallengeMode>("iframe-post");

const CHALLENGE_LOG = "[demo-checkout-3ds][3ds-challenge]";
let challengePollTimer: ReturnType<typeof setTimeout> | null = null;
/** Incrementado ao fechar o modal ou ao trocar o desafio — invalida callbacks agendados (evita poll após conclusão). */
let challengePollGeneration = 0;

function stopChallengePolling() {
  challengePollGeneration += 1;
  if (challengePollTimer !== null) {
    clearTimeout(challengePollTimer);
    challengePollTimer = null;
  }
}

function closeChallengeModal() {
  stopChallengePolling();
  openChallenge.value = null;
  store.setStage("idle");
}

watch(
  openChallenge,
  (challenge) => {
    stopChallengePolling();
    if (!challenge?.location) {
      return;
    }
    const location = challenge.location;
    const myGen = challengePollGeneration;
    let baseline = "";

    const scheduleNext = () => {
      if (myGen !== challengePollGeneration) {
        return;
      }
      challengePollTimer = setTimeout(() => {
        void runPoll();
      }, 3000);
    };

    const runPoll = async () => {
      if (myGen !== challengePollGeneration) {
        return;
      }
      if (!openChallenge.value) {
        return;
      }
      try {
        const charge = await proxy.getChargeByLocation(location);
        if (myGen !== challengePollGeneration) {
          return;
        }
        if (!openChallenge.value) {
          return;
        }

        store.setPaymentSummary(pickPaymentSummaryFromFlowPayload({ chargeFromLocation: charge }));

        if (chargePollShouldStop(charge)) {
          console.log(CHALLENGE_LOG, "última transação saiu de AWAITING/IN_PROGRESS — encerrando poll e modal");
          closeChallengeModal();
          return;
        }

        const snap = chargeFingerprint(charge);
        if (baseline === "") {
          baseline = snap;
          console.log(CHALLENGE_LOG, "baseline da cobrança (GET Location); próximos polls comparam fingerprint", {
            fingerprint: snap,
          });
          scheduleNext();
          return;
        }
        if (snap !== baseline) {
          console.log(CHALLENGE_LOG, "fingerprint da cobrança mudou — desafio processado ou estado atualizado", {
            fingerprintAnterior: baseline,
            fingerprintAtual: snap,
          });
          closeChallengeModal();
          return;
        }
        scheduleNext();
      } catch {
        if (myGen !== challengePollGeneration) {
          return;
        }
        scheduleNext();
      }
    };

    void runPoll();
  },
  { deep: false },
);

onBeforeUnmount(() => {
  stopChallengePolling();
});

const form = reactive({
  customerName: "",
  customerEmail: "",
  customerDocument: "",
  customerPhone: "",
  cardNumber: "",
  cardHolder: "",
  cardExpirationMonth: "",
  cardExpirationYear: "",
  cardCvv: "",
  amountInCents: "1000",
  installments: "1",
  orderReference: `ORDER-${Date.now()}`,
  notificationUrl: "https://webhook.site/your-endpoint",
  ipAddress: "10.0.0.1",
  successUrl: "https://example.com/success",
  failureUrl: "https://example.com/failure",
  userAgent: navigator.userAgent,
  onFailure: "DECLINE",
  billingStreet: "Rua Demo",
  billingStreetNumber: "123",
  billingLineTwo: "",
  billingNeighborhood: "Centro",
  billingCity: "Sao Paulo",
  billingState: "SP",
  billingZipCode: "01000-000",
});

const defaultCheckoutConfig = {
  amountInCents: 1000,
  installments: 1,
  notificationUrl: "https://webhook.site/your-endpoint",
  ipAddress: "10.0.0.1",
  successUrl: "https://example.com/success",
  failureUrl: "https://example.com/failure",
  userAgent: navigator.userAgent,
  onFailure: "DECLINE",
};

function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function formatCpfCnpj(value: string): string {
  const digits = onlyDigits(value).slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function formatPhone(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{1,4})$/, "$1-$2");
}

function formatCardNumber(value: string): string {
  const digits = onlyDigits(value).slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function formatMonth(value: string): string {
  const digits = onlyDigits(value).slice(0, 2);
  if (digits.length < 2) {
    return digits;
  }
  const month = Math.min(Math.max(Number(digits), 1), 12);
  return String(month).padStart(2, "0");
}

function formatYear(value: string): string {
  return onlyDigits(value).slice(0, 4);
}

function formatCvv(value: string): string {
  return onlyDigits(value).slice(0, 4);
}

function formatCep(value: string): string {
  const d = onlyDigits(value).slice(0, 8);
  if (d.length <= 5) {
    return d;
  }
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

function formatStateUf(value: string): string {
  return value.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();
}

function applyMask(
  field:
    | "customerDocument"
    | "customerPhone"
    | "cardNumber"
    | "cardExpirationMonth"
    | "cardExpirationYear"
    | "cardCvv"
    | "billingZipCode",
) {
  if (field === "customerDocument") {
    form.customerDocument = formatCpfCnpj(form.customerDocument);
    return;
  }
  if (field === "customerPhone") {
    form.customerPhone = formatPhone(form.customerPhone);
    return;
  }
  if (field === "cardNumber") {
    form.cardNumber = formatCardNumber(form.cardNumber);
    return;
  }
  if (field === "cardExpirationMonth") {
    form.cardExpirationMonth = formatMonth(form.cardExpirationMonth);
    return;
  }
  if (field === "cardExpirationYear") {
    form.cardExpirationYear = formatYear(form.cardExpirationYear);
    return;
  }
  if (field === "billingZipCode") {
    form.billingZipCode = formatCep(form.billingZipCode);
    return;
  }
  form.cardCvv = formatCvv(form.cardCvv);
}

/** Cartões de teste sandbox (validade 12/34 → 12/2034). */
const MOCK_SCENARIOS = {
  /** Autorização com desafio 3DS (iframe ACS). */
  challenge: {
    cardNumber: "4918019199883839",
    cardExpirationMonth: "12",
    cardExpirationYear: "2034",
    cardCvv: "123",
  },
  /** Autorização sem desafio. */
  noChallenge: {
    cardNumber: "4918019160034602",
    cardExpirationMonth: "12",
    cardExpirationYear: "2034",
    cardCvv: "123",
  },
  /** Negada. */
  denied: {
    cardNumber: "1111111111111117",
    cardExpirationMonth: "12",
    cardExpirationYear: "2034",
    cardCvv: "123",
  },
} as const;

/** Endereço de billing 3DS preenchido pelos mocks (valores alinhados ao demo anterior). */
const MOCK_BILLING_ADDRESS = {
  billingStreet: "Rua das Flores",
  billingStreetNumber: "500",
  billingLineTwo: "Sala 12",
  billingNeighborhood: "Jardins",
  billingCity: "Sao Paulo",
  billingState: "SP",
  billingZipCode: "01415-000",
} as const;

type MockScenario = keyof typeof MOCK_SCENARIOS;

/** Cenário de mock aplicado por último (feedback visual nos botões). */
const selectedMockScenario = ref<MockScenario | null>(null);

const MOCK_SCENARIO_META: Record<
  MockScenario,
  { title: string; subtitle: string; variant: "challenge" | "ok" | "deny" }
> = {
  challenge: {
    title: "Com desafio 3DS",
    subtitle: "Cartão que exige iframe ACS",
    variant: "challenge",
  },
  noChallenge: {
    title: "Sem desafio",
    subtitle: "Fluxo direto, sem iframe",
    variant: "ok",
  },
  denied: {
    title: "Negada",
    subtitle: "Cartão que retorna recusa",
    variant: "deny",
  },
};

type OutcomeVariant = "success" | "danger" | "warning" | "neutral";

function outcomeVariantFromTransactionStatus(status: string | null | undefined): OutcomeVariant {
  const raw = (status ?? "").toUpperCase();
  if (/(APPROVED|AUTHORIZED|CAPTURED|SUCCESS|APPROVE)/.test(raw)) {
    return "success";
  }
  if (/(DECLIN|DENIED|FAIL|ERROR|REFUSED|CANCEL)/.test(raw)) {
    return "danger";
  }
  if (/(PEND|CHALLENGE|PROCESS|WAIT|OPEN)/.test(raw)) {
    return "warning";
  }
  return "neutral";
}

const transactionOutcomeVisual = computed(() => {
  const s = store.paymentSummary.value;
  if (!s?.hasTransactionLine) {
    return null;
  }
  const variant = outcomeVariantFromTransactionStatus(s.transactionStatus);
  return {
    variant,
    statusText: s.transactionStatus ?? "—",
    returnCode: s.returnCode ?? "—",
    returnMsg: s.returnMsg ?? "—",
  };
});

function fillMockScenario(scenario: MockScenario) {
  selectedMockScenario.value = scenario;
  form.customerName = "Cliente Demo";
  form.customerEmail = "cliente.demo@bempaggo.com";
  form.customerDocument = "12345678909";
  form.customerPhone = "11987654321";
  form.cardHolder = "CLIENTE DEMO";

  form.billingStreet = MOCK_BILLING_ADDRESS.billingStreet;
  form.billingStreetNumber = MOCK_BILLING_ADDRESS.billingStreetNumber;
  form.billingLineTwo = MOCK_BILLING_ADDRESS.billingLineTwo;
  form.billingNeighborhood = MOCK_BILLING_ADDRESS.billingNeighborhood;
  form.billingCity = MOCK_BILLING_ADDRESS.billingCity;
  form.billingState = MOCK_BILLING_ADDRESS.billingState;
  form.billingZipCode = MOCK_BILLING_ADDRESS.billingZipCode;

  const card = MOCK_SCENARIOS[scenario];
  form.cardNumber = card.cardNumber;
  form.cardExpirationMonth = card.cardExpirationMonth;
  form.cardExpirationYear = card.cardExpirationYear;
  form.cardCvv = card.cardCvv;

  applyMask("customerDocument");
  applyMask("customerPhone");
  applyMask("cardNumber");
  applyMask("cardExpirationMonth");
  applyMask("cardExpirationYear");
  applyMask("cardCvv");
  applyMask("billingZipCode");
}

const stageLabel = computed(() => {
  const stageLabels: Record<string, string> = {
    idle: "Pronto para iniciar",
    authorizing: "Autorizando pagamento",
    challenge: "Executando challenge 3DS",
    approved: "Pagamento aprovado",
    failed: "Pagamento nao aprovado",
  };
  return stageLabels[store.stage.value] ?? store.stage.value;
});

const isAuthorizing = computed(() => store.stage.value === "authorizing");

/** Alinhado ao contrato da API (ex.: CreditCardChargeThreeDSecureBinIntegrationTest). */
function buildThreeDSDevice(): Record<string, unknown> {
  if (typeof window !== "undefined" && window.screen) {
    return {
      colorDepth: window.screen.colorDepth || 24,
      deviceType3ds: "BROWSER",
      javaEnabled: false,
      javascriptEnabled: true,
      language: navigator.language || "pt-BR",
      screenHeight: window.screen.height,
      screenWidth: window.screen.width,
      timeZoneOffset: -new Date().getTimezoneOffset(),
      deviceFingerprint: "",
    };
  }
  return {
    colorDepth: 24,
    deviceType3ds: "BROWSER",
    javaEnabled: false,
    javascriptEnabled: true,
    language: "pt-BR",
    screenHeight: 1080,
    screenWidth: 1920,
    timeZoneOffset: 180,
    deviceFingerprint: "",
  };
}

/**
 * Telefone do cliente conforme `PhoneV2Request` (área + número sem DDD, inteiros).
 * @see CustomerChargeV2Request#phone
 */
function buildCustomerPhone(): { countryCode: number; areaCode: number; number: number } | undefined {
  const phoneDigits = onlyDigits(form.customerPhone);
  if (phoneDigits.length < 10) {
    return undefined;
  }
  const areaCode = Number(phoneDigits.slice(0, 2));
  const subscriber = Number(phoneDigits.slice(2));
  if (
    !Number.isFinite(areaCode) ||
    !Number.isFinite(subscriber) ||
    areaCode < 11 ||
    areaCode > 99 ||
    subscriber < 10_000_000 ||
    subscriber > 999_999_999
  ) {
    return undefined;
  }
  return { countryCode: 55, areaCode, number: subscriber };
}

function buildThreeDSBilling(): Record<string, unknown> {
  const phoneDigits = onlyDigits(form.customerPhone);
  let areaCode = "11";
  let number = "999999999";
  if (phoneDigits.length >= 10) {
    areaCode = phoneDigits.slice(0, 2);
    number = phoneDigits.slice(2);
  }
  return {
    email: form.customerEmail,
    phone: {
      country: "BRAZIL",
      areaCode,
      number,
    },
    address: {
      street: form.billingStreet.trim(),
      streetNumber: form.billingStreetNumber.trim(),
      lineTwo: form.billingLineTwo.trim(),
      neighborhood: form.billingNeighborhood.trim(),
      city: form.billingCity.trim(),
      state: form.billingState.trim(),
      zipCode: onlyDigits(form.billingZipCode),
    },
  };
}

function buildPayload(): Record<string, unknown> {
  const customerPhone = buildCustomerPhone();
  return {
    customer: {
      name: form.customerName,
      email: form.customerEmail,
      document: onlyDigits(form.customerDocument),
      ...(customerPhone ? { phone: customerPhone } : {}),
    },
    card: {
      cardNumber: onlyDigits(form.cardNumber),
      cvv: onlyDigits(form.cardCvv),
      holder: { name: form.cardHolder },
      expiration: {
        month: Number(form.cardExpirationMonth),
        year: Number(form.cardExpirationYear),
      },
    },
    value: defaultCheckoutConfig.amountInCents,
    installments: defaultCheckoutConfig.installments,
    orderReference: form.orderReference,
    notificationUrl: defaultCheckoutConfig.notificationUrl,
    mode: "CREDIT",
    threeDSecure: {
      device: buildThreeDSDevice(),
      onFailure: defaultCheckoutConfig.onFailure,
      ipAddress: defaultCheckoutConfig.ipAddress,
      billing: buildThreeDSBilling(),
      successUrl: defaultCheckoutConfig.successUrl,
      failureUrl: defaultCheckoutConfig.failureUrl,
      userAgent: defaultCheckoutConfig.userAgent,
      embedded: true,
    },
  };
}

async function submitCheckout() {
  store.reset();
  openChallenge.value = null;
  form.orderReference = `ORDER-${Date.now()}`;
  try {
    store.setStage("authorizing");
    const payload = buildPayload();
    const result = await facade.executeAuthorizeAndChallenge(payload, { challengeMode: challengeMode.value });
    if (result.status === "failed") {
      store.setStage("failed");
      store.setError(result.message);
      return;
    }
    store.setPaymentSummary(pickPaymentSummaryFromFlowPayload(result.payload));
    if (isChallengeLinkPayload(result.payload)) {
      openChallenge.value = result.payload;
      store.setStage("challenge");
      return;
    }
    if (isIframeChallengePayload(result.payload)) {
      openChallenge.value = result.payload;
      store.setStage("challenge");
      return;
    }
    store.setStage(result.status === "approved" ? "approved" : "idle");
  } catch (error) {
    store.setStage("failed");
    store.setError(error instanceof Error ? error.message : String(error));
  }
}

function isIframeChallengePayload(payload: unknown): payload is IframeChallengePayload {
  if (!payload || typeof payload !== "object") {
    return false;
  }
  const challenge = payload as Record<string, unknown>;
  return challenge.flow === "iframe" && typeof challenge.acsUrl === "string" && typeof challenge.creq === "string";
}

function isChallengeLinkPayload(payload: unknown): payload is IframeChallengeLinkPayload {
  if (!payload || typeof payload !== "object") {
    return false;
  }
  const o = payload as Record<string, unknown>;
  return o.flow === "challenge-link" && typeof o.challengeUrl === "string" && o.challengeUrl.length > 0;
}
</script>

<template>
  <section class="checkout">
    <h1>Demo Checkout 3DS - Bempaggo</h1>
    <form class="checkout-form" :aria-busy="isAuthorizing" @submit.prevent="submitCheckout">
      <div v-if="isAuthorizing" class="authorizing-bar" role="progressbar" aria-label="Autorizando pagamento" />
      <fieldset class="checkout-fieldset" :disabled="isAuthorizing">
      <div class="challenge-mode-toolbar" role="radiogroup" aria-label="Como exibir o desafio 3DS">
        <label class="challenge-mode-option" :class="{ 'challenge-mode-option--active': challengeMode === 'iframe-post' }">
          <input v-model="challengeMode" type="radio" value="iframe-post" class="challenge-mode-input" />
          <span class="challenge-mode-title">POST creq no iframe</span>
          <span class="challenge-mode-desc">Form HTML no modal → ACS (padrão)</span>
        </label>
        <label class="challenge-mode-option" :class="{ 'challenge-mode-option--active': challengeMode === 'challenge-link' }">
          <input v-model="challengeMode" type="radio" value="challenge-link" class="challenge-mode-input" />
          <span class="challenge-mode-title">URL Link rel=challenge</span>
          <span class="challenge-mode-desc">Iframe abre a URL do header do authorize</span>
        </label>
      </div>
      <div class="mock-toolbar" role="group" aria-label="Cenários de cartão de teste">
        <button
          v-for="key in (['challenge', 'noChallenge', 'denied'] as const)"
          :key="key"
          type="button"
          class="mock-option"
          :class="[
            `mock-option--${MOCK_SCENARIO_META[key].variant}`,
            { 'mock-option--active': selectedMockScenario === key },
          ]"
          :aria-pressed="selectedMockScenario === key"
          :title="MOCK_SCENARIO_META[key].subtitle"
          @click="fillMockScenario(key)"
        >
          <span class="mock-option-icon" aria-hidden="true">
            <!-- challenge: shield -->
            <svg v-if="MOCK_SCENARIO_META[key].variant === 'challenge'" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M12 3l7 4v5c0 5-3.5 9.5-7 11-3.5-1.5-7-6-7-11V7l7-4z"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linejoin="round"
              />
            </svg>
            <!-- ok: check circle -->
            <svg v-else-if="MOCK_SCENARIO_META[key].variant === 'ok'" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <!-- deny: x circle -->
            <svg v-else viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M15 9l-6 6M9 9l6 6m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
          <span class="mock-option-text">
            <span class="mock-option-title">{{ MOCK_SCENARIO_META[key].title }}</span>
            <span class="mock-option-sub">{{ MOCK_SCENARIO_META[key].subtitle }}</span>
          </span>
        </button>
      </div>
      <h2>Cliente</h2>
      <input v-model="form.customerName" placeholder="Nome completo" required />
      <input v-model="form.customerEmail" placeholder="Email" type="email" required />
      <input
        v-model="form.customerDocument"
        placeholder="Documento (CPF/CNPJ)"
        inputmode="numeric"
        maxlength="18"
        required
        @input="applyMask('customerDocument')"
      />
      <input
        v-model="form.customerPhone"
        placeholder="Telefone"
        inputmode="tel"
        maxlength="15"
        required
        @input="applyMask('customerPhone')"
      />

      <h2>Endereco (billing 3DS)</h2>
      <input v-model="form.billingStreet" placeholder="Logradouro" required />
      <div class="row row--two">
        <input v-model="form.billingStreetNumber" placeholder="Numero" required />
        <input v-model="form.billingLineTwo" placeholder="Complemento" />
      </div>
      <input v-model="form.billingNeighborhood" placeholder="Bairro" required />
      <div class="row row--address-city">
        <input v-model="form.billingCity" placeholder="Cidade" required />
        <input
          v-model="form.billingState"
          placeholder="UF"
          maxlength="2"
          required
          autocapitalize="characters"
          @input="form.billingState = formatStateUf(form.billingState)"
        />
        <input
          v-model="form.billingZipCode"
          placeholder="CEP"
          inputmode="numeric"
          maxlength="9"
          required
          @input="applyMask('billingZipCode')"
        />
      </div>

      <h2>Cartao</h2>
      <input
        id="card-number"
        v-model="form.cardNumber"
        placeholder="Numero do cartao"
        inputmode="numeric"
        maxlength="23"
        required
        @input="applyMask('cardNumber')"
      />
      <input v-model="form.cardHolder" placeholder="Nome impresso" required />
      <div class="row">
        <input
          v-model="form.cardExpirationMonth"
          placeholder="MM"
          inputmode="numeric"
          maxlength="2"
          required
          @input="applyMask('cardExpirationMonth')"
        />
        <input
          v-model="form.cardExpirationYear"
          placeholder="AAAA"
          inputmode="numeric"
          maxlength="4"
          required
          @input="applyMask('cardExpirationYear')"
        />
        <input
          v-model="form.cardCvv"
          placeholder="CVV"
          inputmode="numeric"
          maxlength="4"
          required
          @input="applyMask('cardCvv')"
        />
      </div>

      <button type="submit" class="submit-pay">
        <span v-if="isAuthorizing" class="btn-spinner" aria-hidden="true" />
        <span>{{ isAuthorizing ? "Autorizando…" : "Pagar com 3DS" }}</span>
      </button>
      </fieldset>
    </form>

    <aside class="result">
      <h2>Status</h2>
      <div class="status-block" :class="{ 'status-block--busy': isAuthorizing }">
        <div class="status-row">
          <span v-if="isAuthorizing" class="inline-spinner" aria-hidden="true" />
          <p class="status-main">{{ stageLabel }}</p>
        </div>
        <p v-if="isAuthorizing" class="status-hint">Contatando o emissor do cartão. O desafio 3DS abre em seguida.</p>
      </div>
      <p v-if="store.errorMessage.value" class="error">{{ store.errorMessage.value }}</p>
      <div v-if="store.paymentSummary.value" class="payment-summary">
        <h3>Resultado do pagamento</h3>

        <table v-if="transactionOutcomeVisual" class="outcome-table" aria-describedby="outcome-caption">
          <caption id="outcome-caption" class="outcome-caption">
            Transação (gateway)
          </caption>
          <thead>
            <tr>
              <th class="outcome-col-icon" scope="col"><span class="visually-hidden">Tipo</span></th>
              <th scope="col">Campo</th>
              <th scope="col">Valor</th>
            </tr>
          </thead>
          <tbody>
            <tr :class="`outcome-row outcome-row--${transactionOutcomeVisual.variant}`">
              <td class="outcome-icon-cell">
                <span class="outcome-icon" :class="`outcome-icon--${transactionOutcomeVisual.variant}`" aria-hidden="true">
                  <svg v-if="transactionOutcomeVisual.variant === 'success'" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                  <svg v-else-if="transactionOutcomeVisual.variant === 'danger'" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                    />
                  </svg>
                  <svg v-else-if="transactionOutcomeVisual.variant === 'warning'" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M12 8v4m0 4h.01M12 2a10 10 0 100 20 10 10 0 000-20z"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                    />
                  </svg>
                  <svg v-else viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                  </svg>
                </span>
              </td>
              <td class="outcome-label">Status da transação</td>
              <td>
                <span class="outcome-pill" :class="`outcome-pill--${transactionOutcomeVisual.variant}`">
                  {{ transactionOutcomeVisual.statusText }}
                </span>
              </td>
            </tr>
            <tr class="outcome-row outcome-row--code">
              <td class="outcome-icon-cell">
                <span class="outcome-icon outcome-icon--code" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M8 9l3 3-3 3M16 15l-3-3 3-3M14 5l-4 14"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </span>
              </td>
              <td class="outcome-label">Código de retorno</td>
              <td>
                <code class="outcome-code">{{ transactionOutcomeVisual.returnCode }}</code>
              </td>
            </tr>
            <tr class="outcome-row outcome-row--msg">
              <td class="outcome-icon-cell">
                <span class="outcome-icon outcome-icon--msg" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M8 10h8M8 14h5M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-4l-4 3v-3H5a2 2 0 01-2-2V7a2 2 0 012-2z"
                      stroke="currentColor"
                      stroke-width="1.75"
                      stroke-linejoin="round"
                    />
                  </svg>
                </span>
              </td>
              <td class="outcome-label">Mensagem</td>
              <td class="outcome-message-cell">{{ transactionOutcomeVisual.returnMsg }}</td>
            </tr>
          </tbody>
        </table>

        <table class="meta-table" aria-label="Dados da cobrança">
          <tbody>
            <tr v-if="store.paymentSummary.value.chargeId != null">
              <th scope="row">
                <span class="meta-label">
                  <span class="meta-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M7 7h10v12H7V7zM9 3h6v4H9V3z" stroke="currentColor" stroke-width="1.75" />
                    </svg>
                  </span>
                  ID da cobrança
                </span>
              </th>
              <td>{{ store.paymentSummary.value.chargeId }}</td>
            </tr>
            <tr v-if="store.paymentSummary.value.orderReference">
              <th scope="row">
                <span class="meta-label">
                  <span class="meta-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M7 7h10M7 12h6M7 17h8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
                    </svg>
                  </span>
                  Pedido
                </span>
              </th>
              <td>{{ store.paymentSummary.value.orderReference }}</td>
            </tr>
            <tr v-if="store.paymentSummary.value.valueFormatted">
              <th scope="row">
                <span class="meta-label">
                  <span class="meta-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M12 3v18M17 8l-5-5-5 5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
                    </svg>
                  </span>
                  Valor
                </span>
              </th>
              <td>{{ store.paymentSummary.value.valueFormatted }}</td>
            </tr>
            <tr v-if="store.paymentSummary.value.cardLabel">
              <th scope="row">
                <span class="meta-label">
                  <span class="meta-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.75" />
                      <path d="M3 10h18" stroke="currentColor" stroke-width="1.75" />
                    </svg>
                  </span>
                  Cartão
                </span>
              </th>
              <td>{{ store.paymentSummary.value.cardLabel }}</td>
            </tr>
            <tr v-if="store.paymentSummary.value.chargeStatus">
              <th scope="row">
                <span class="meta-label">
                  <span class="meta-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M4 6h16v12H4V6z M8 10h8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
                    </svg>
                  </span>
                  Status da cobrança
                </span>
              </th>
              <td>{{ store.paymentSummary.value.chargeStatus }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </aside>

    <ThreeDSChallengeModal
      v-if="openChallenge && isIframeChallengePayload(openChallenge)"
      :acs-url="openChallenge.acsUrl"
      :creq="openChallenge.creq"
      :threeDSSessionData="openChallenge.threeDSSessionData"
      @close="closeChallengeModal"
    />
    <ThreeDSChallengeLinkModal
      v-else-if="openChallenge && isChallengeLinkPayload(openChallenge)"
      :challenge-url="openChallenge.challengeUrl"
      @close="closeChallengeModal"
    />
  </section>
</template>
