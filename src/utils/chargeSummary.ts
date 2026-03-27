export interface PaymentSummaryDisplay {
  chargeId?: number;
  chargeStatus?: string;
  /** Valor formatado em BRL (centavos da API). */
  valueFormatted?: string;
  /** Há linha de transação (exibir returnCode/Message mesmo quando nulos). */
  hasTransactionLine?: boolean;
  transactionStatus?: string | null;
  returnCode?: string | null;
  returnMsg?: string | null;
  orderReference?: string | null;
  /** Ex.: "VISA •••• 1111" */
  cardLabel?: string;
}

function formatBrlCents(cents: unknown): string | undefined {
  if (typeof cents !== "number" || Number.isNaN(cents)) {
    return undefined;
  }
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function pickLastTransaction(charge: Record<string, unknown>): Record<string, unknown> | null {
  const txs = charge.transactions;
  if (!Array.isArray(txs) || txs.length === 0) {
    return null;
  }
  return txs[txs.length - 1] as Record<string, unknown>;
}

/** Monta resumo amigável a partir do GET na Location (`ChargeV2Response`). */
export function buildPaymentSummaryFromCharge(charge: unknown): PaymentSummaryDisplay | null {
  if (!charge || typeof charge !== "object") {
    return null;
  }
  const body = charge as Record<string, unknown>;
  const chargeId = typeof body.id === "number" ? body.id : undefined;
  const chargeStatus = typeof body.status === "string" ? body.status : undefined;
  const valueFormatted = formatBrlCents(body.value);

  const last = pickLastTransaction(body);
  let hasTransactionLine = false;
  let transactionStatus: string | null | undefined;
  let returnCode: string | null | undefined;
  let returnMsg: string | null | undefined;
  let cardLabel: string | undefined;

  if (last) {
    hasTransactionLine = true;
    transactionStatus = typeof last.status === "string" ? last.status : null;
    const rc = last.returnCode;
    const rm = last.returnMessage ?? last.returnMsg;
    returnCode = rc === null || rc === undefined ? null : String(rc);
    returnMsg = rm === null || rm === undefined ? null : String(rm);

    const card = last.card;
    if (card && typeof card === "object") {
      const c = card as Record<string, unknown>;
      const brand = typeof c.brand === "string" ? c.brand : "";
      const lastFour = typeof c.lastFour === "string" ? c.lastFour : "";
      if (brand || lastFour) {
        cardLabel = [brand, lastFour ? `•••• ${lastFour}` : ""].filter(Boolean).join(" ");
      }
    }
  }

  let orderReference: string | null | undefined;
  const order = body.order;
  if (order && typeof order === "object") {
    const o = order as Record<string, unknown>;
    orderReference = typeof o.orderReference === "string" ? o.orderReference : null;
  }

  const hasCore =
    chargeId != null ||
    chargeStatus != null ||
    valueFormatted != null ||
    transactionStatus != null ||
    orderReference != null ||
    cardLabel != null ||
    (returnCode != null && returnCode !== "") ||
    (returnMsg != null && returnMsg !== "");

  if (!hasCore) {
    return null;
  }

  return {
    chargeId,
    chargeStatus,
    valueFormatted,
    hasTransactionLine,
    transactionStatus: transactionStatus ?? null,
    returnCode: returnCode ?? null,
    returnMsg: returnMsg ?? null,
    orderReference: orderReference ?? null,
    cardLabel,
  };
}

/** Extrai `chargeFromLocation` do payload do facade. */
export function pickPaymentSummaryFromFlowPayload(payload: unknown): PaymentSummaryDisplay | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const p = payload as Record<string, unknown>;
  return buildPaymentSummaryFromCharge(p.chargeFromLocation);
}

/**
 * Assinatura compacta da cobrança para comparar polls após o desafio 3DS.
 * Inclui returnCode/mensagem da última transação: o status pode permanecer igual enquanto o gateway atualiza só o retorno.
 */
export function chargeFingerprint(charge: unknown): string {
  if (!charge || typeof charge !== "object") {
    return "";
  }
  const c = charge as Record<string, unknown>;
  const status = String(c.status ?? "");
  const txs = c.transactions;
  const last = Array.isArray(txs) && txs.length > 0 ? txs[txs.length - 1] : null;
  const lastObj = last && typeof last === "object" ? (last as Record<string, unknown>) : null;
  const txStatus = lastObj ? String(lastObj.status ?? "") : "";
  let rc = "";
  let rm = "";
  if (lastObj) {
    const rcRaw = lastObj.returnCode;
    rc = rcRaw === null || rcRaw === undefined ? "" : String(rcRaw);
    const rmRaw = lastObj.returnMessage ?? lastObj.returnMsg;
    rm = rmRaw === null || rmRaw === undefined ? "" : String(rmRaw);
  }
  return `${status}|${txStatus}|${rc}|${rm}`;
}

/** Última transação ainda no fluxo de desafio / processamento — continuar o poll. */
const TX_KEEP_POLLING = new Set(["AWAITING_PAYMENT", "IN_PROGRESS"]);

/**
 * `true` quando a última transação já não está aguardando pagamento/desafio — encerra o polling.
 */
export function chargePollShouldStop(charge: unknown): boolean {
  if (!charge || typeof charge !== "object") {
    return false;
  }
  const body = charge as Record<string, unknown>;
  const last = pickLastTransaction(body);
  if (!last) {
    return false;
  }
  const txStatus = String(last.status ?? "").toUpperCase();
  if (!txStatus) {
    return false;
  }
  return !TX_KEEP_POLLING.has(txStatus);
}
