<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";

const LOG = "[demo-checkout-3ds][3ds-challenge-link]";

const props = defineProps<{
  /** URL absoluta do header HTTP `Link: <...>; rel="challenge"`. */
  challengeUrl: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

function requestClose() {
  emit("close");
}

let challengeStartedAt = 0;
let iframeLoadCount = 0;

function onIframeLoad() {
  iframeLoadCount += 1;
  const elapsedMs = Date.now() - challengeStartedAt;
  console.log(LOG, "iframe load (GET challenge URL)", {
    challengeUrl: props.challengeUrl,
    loadNumber: iframeLoadCount,
    elapsedMs,
  });
}

onMounted(() => {
  document.body.style.overflow = "hidden";
  challengeStartedAt = Date.now();
  console.log(LOG, "abrindo iframe com URL do header Link rel=challenge", {
    challengeUrl: props.challengeUrl,
  });
});

onBeforeUnmount(() => {
  document.body.style.overflow = "";
  console.log(LOG, "modal fechado", {
    totalLoadsIframe: iframeLoadCount,
    duracaoMs: Date.now() - challengeStartedAt,
  });
});
</script>

<template>
  <Teleport to="body">
    <div class="challenge-overlay" role="dialog" aria-modal="true" aria-labelledby="challenge-link-modal-title">
      <div class="challenge-backdrop" aria-hidden="true" />
      <div class="challenge-panel">
        <header class="challenge-header">
          <h2 id="challenge-link-modal-title">Autenticação do cartão (3DS)</h2>
          <p class="challenge-sub">
            O iframe carrega a página de desafio da API (URL do header <code>Link</code> com
            <code>rel="challenge"</code>), sem formulário HTML customizado no checkout.
          </p>
        </header>
        <div class="challenge-frame-wrap">
          <iframe
            class="challenge-iframe"
            title="Desafio 3DS — URL Bempaggo"
            :src="challengeUrl"
            @load="onIframeLoad"
          />
        </div>
        <footer class="challenge-footer">
          <p class="challenge-footer-hint">
            A detecção de conclusão continua igual: o painel ao lado acompanha a cobrança (GET Location).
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
  line-height: 1.45;
}

.challenge-sub code {
  font-size: 0.8em;
  padding: 3px 6px;
  border-radius: 4px;
  background: #f1f5f9;
  color: #0f172a;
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
