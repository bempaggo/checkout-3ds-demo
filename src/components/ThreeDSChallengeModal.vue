<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";

const LOG = "[demo-checkout-3ds][3ds-challenge]";

const props = defineProps<{
  acsUrl: string;
  creq: string;
  threeDSSessionData?: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

function requestClose() {
  emit("close");
}

const formRef = ref<HTMLFormElement | null>(null);
const iframeRef = ref<HTMLIFrameElement | null>(null);

let challengeStartedAt = 0;
let iframeLoadCount = 0;

function readIframeLocation(iframe: HTMLIFrameElement | null): { href?: string; blocked: boolean } {
  if (!iframe?.contentWindow) {
    return { blocked: true };
  }
  try {
    return { href: iframe.contentWindow.location.href, blocked: false };
  } catch {
    return { blocked: true };
  }
}

function onIframeLoad() {
  iframeLoadCount += 1;
  const elapsedMs = Date.now() - challengeStartedAt;
  const { href, blocked } = readIframeLocation(iframeRef.value);
  const phase =
    iframeLoadCount === 1 ? "primeira_carga_acs" : "navegacao_pos_desafio_ou_redirect";
  console.log(LOG, "iframe load", {
    endpointDesafioInicial: props.acsUrl,
    phase,
    loadNumber: iframeLoadCount,
    elapsedMs,
    urlVisivelPeloParent: blocked ? null : href,
    crossOriginBloqueado: blocked,
  });
}

function onWindowMessage(event: MessageEvent) {
  const iframe = iframeRef.value;
  if (!iframe?.contentWindow || event.source !== iframe.contentWindow) {
    return;
  }
  let dataPreview: unknown = event.data;
  if (typeof event.data === "string" && event.data.length > 400) {
    dataPreview = `${event.data.slice(0, 400)}…`;
  }
  console.log(LOG, "postMessage do iframe do desafio", {
    origin: event.origin,
    data: dataPreview,
  });
}

onMounted(async () => {
  document.body.style.overflow = "hidden";
  window.addEventListener("message", onWindowMessage);
  console.log(LOG, "endpoint do desafio (ACS) renderizado no iframe", {
    endpoint: props.acsUrl,
  });
  console.log(LOG, "enviando POST com creq para o endpoint acima");
  challengeStartedAt = Date.now();
  await nextTick();
  formRef.value?.submit();
});

onBeforeUnmount(() => {
  document.body.style.overflow = "";
  window.removeEventListener("message", onWindowMessage);
  console.log(LOG, "modal fechado", {
    totalLoadsIframe: iframeLoadCount,
    duracaoMs: Date.now() - challengeStartedAt,
  });
});
</script>

<template>
  <Teleport to="body">
    <div class="challenge-overlay" role="dialog" aria-modal="true" aria-labelledby="challenge-modal-title">
      <div class="challenge-backdrop" aria-hidden="true" />
      <div class="challenge-panel">
        <header class="challenge-header">
          <h2 id="challenge-modal-title">Autenticação do cartão (3DS)</h2>
          <p class="challenge-sub">Complete a verificação com o seu banco no quadro abaixo.</p>
        </header>
        <div class="challenge-frame-wrap">
          <iframe
            ref="iframeRef"
            name="threeDSChallengeFrame"
            class="challenge-iframe"
            title="Desafio 3DS — ACS"
            @load="onIframeLoad"
          />
        </div>
        <form
          ref="formRef"
          method="POST"
          target="threeDSChallengeFrame"
          class="challenge-hidden-form"
          :action="props.acsUrl"
        >
          <input type="hidden" name="creq" :value="props.creq" />
          <input
            v-if="props.threeDSSessionData"
            type="hidden"
            name="threeDSSessionData"
            :value="props.threeDSSessionData"
          />
        </form>
        <footer class="challenge-footer">
          <p class="challenge-footer-hint">
            O iframe é outro domínio: o app detecta conclusão comparando a cobrança (GET Location) no painel ao lado.
          </p>
          <button type="button" class="challenge-close-btn" @click="requestClose">Fechar desafio</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.challenge-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
    max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
}

.challenge-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(2px);
}

.challenge-panel {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(520px, 100%);
  height: min(92vh, 900px);
  max-height: min(92vh, 900px);
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
  overflow: hidden;
  min-height: 0;
}

.challenge-header {
  flex-shrink: 0;
  padding: 16px 18px 12px;
  border-bottom: 1px solid #e2e8f0;
}

.challenge-header h2 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  color: #0f172a;
}

.challenge-sub {
  margin: 6px 0 0;
  font-size: 0.85rem;
  color: #64748b;
  line-height: 1.4;
}

.challenge-frame-wrap {
  flex: 1 1 0;
  min-height: 0;
  margin: 8px 16px 16px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
}

.challenge-iframe {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  border: 0;
  background: #fff;
}

.challenge-hidden-form {
  display: none;
}

.challenge-footer {
  flex-shrink: 0;
  padding: 10px 16px 14px;
  border-top: 1px solid #e2e8f0;
  background: #fafafa;
}

.challenge-footer-hint {
  margin: 0 0 10px;
  font-size: 0.78rem;
  line-height: 1.35;
  color: #64748b;
}

.challenge-close-btn {
  width: 100%;
  padding: 10px;
  background: #334155;
  font-size: 0.9rem;
}

.challenge-close-btn:hover {
  background: #1e293b;
}

@media (max-width: 540px) {
  .challenge-overlay {
    padding: 0;
    align-items: stretch;
  }

  .challenge-panel {
    width: 100%;
    height: 100%;
    max-height: none;
    min-height: 100dvh;
    border-radius: 0;
  }

  .challenge-frame-wrap {
    margin: 0 12px 12px;
  }
}
</style>
