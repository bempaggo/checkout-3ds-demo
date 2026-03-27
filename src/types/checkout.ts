export interface ThreeDSecureAuthorizeResponse {
  creq?: string;
  authenticationTransactionId?: string;
  jwt?: string;
  transactionId?: string;
  acsUrl?: string;
  validateUrl?: string;
  location?: string | null;
  /** URL absoluta do header HTTP `Link: <...>; rel="challenge"`. */
  challengeLink?: string | null;
}

/** POST `creq` para `acsUrl` no iframe (form HTML do modal). */
export type ChallengeMode = "iframe-post" | "challenge-link";

export interface ValidateThreeDSecureResponse {
  status?: string;
  [key: string]: unknown;
}

export interface CheckoutFlowResult {
  status: "approved" | "failed" | "pending";
  message: string;
  payload?: unknown;
}

export interface IframeChallengePayload {
  flow: "iframe";
  acsUrl: string;
  creq: string;
  threeDSSessionData?: string;
  /** URL absoluta do header Location (GET cobrança). */
  location?: string | null;
  /** Corpo do GET na Location (proxy). */
  chargeFromLocation?: unknown;
}

/** Iframe navega por GET para a URL do header `Link rel="challenge"`. */
export interface IframeChallengeLinkPayload {
  flow: "challenge-link";
  challengeUrl: string;
  location?: string | null;
  chargeFromLocation?: unknown;
}

export type ActiveChallengePayload = IframeChallengePayload | IframeChallengeLinkPayload;

export type CheckoutStage = "idle" | "authorizing" | "challenge" | "approved" | "failed";
