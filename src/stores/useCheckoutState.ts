import { ref } from "vue";
import type { CheckoutStage } from "../types/checkout";
import type { PaymentSummaryDisplay } from "../utils/chargeSummary";

const stage = ref<CheckoutStage>("idle");
const errorMessage = ref("");
const paymentSummary = ref<PaymentSummaryDisplay | null>(null);

export function useCheckoutState() {
  const setStage = (nextStage: CheckoutStage) => {
    stage.value = nextStage;
  };

  const setError = (message: string) => {
    errorMessage.value = message;
  };

  const setPaymentSummary = (summary: PaymentSummaryDisplay | null) => {
    paymentSummary.value = summary;
  };

  const reset = () => {
    stage.value = "idle";
    errorMessage.value = "";
    paymentSummary.value = null;
  };

  return {
    stage,
    errorMessage,
    paymentSummary,
    setStage,
    setError,
    setPaymentSummary,
    reset,
  };
}
