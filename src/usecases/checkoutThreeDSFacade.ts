import { CheckoutProxyClient } from "../services/api/checkoutProxyClient";
import type {
  ChallengeMode,
  CheckoutFlowResult,
  IframeChallengeLinkPayload,
  IframeChallengePayload,
  ThreeDSecureAuthorizeResponse,
} from "../types/checkout";

export class CheckoutThreeDSFacade {
  private readonly checkoutProxyClient: CheckoutProxyClient;

  constructor(checkoutProxyClient: CheckoutProxyClient) {
    this.checkoutProxyClient = checkoutProxyClient;
  }

  /**
   * Challenge 3DS: modo `iframe-post` (POST `creq` → `acsUrl` no iframe) ou
   * `challenge-link` (GET da URL do header `Link rel="challenge"` no iframe).
   */
  async executeAuthorizeAndChallenge(
    payload: Record<string, unknown>,
    options: { challengeMode: ChallengeMode } = { challengeMode: "iframe-post" },
  ): Promise<CheckoutFlowResult> {
    const authorizeResponse = await this.checkoutProxyClient.authorizeThreeDSecure(payload);

    if (this.hasAcsChallenge(authorizeResponse)) {
      if (options.challengeMode === "challenge-link") {
        const challengeUrl = authorizeResponse.challengeLink?.trim();
        if (!challengeUrl) {
          return {
            status: "failed",
            message:
              "A API não retornou o header Link com rel=challenge. Use o modo POST creq ou verifique o ambiente.",
          };
        }
        const linkPayload: IframeChallengeLinkPayload = {
          flow: "challenge-link",
          challengeUrl,
          location: authorizeResponse.location ?? undefined,
          chargeFromLocation: undefined,
        };
        return {
          status: "pending",
          message: "Challenge 3DS via URL Link (API).",
          payload: linkPayload,
        };
      }

      /** Não aguarda GET na Location aqui: abre o iframe assim que o POST autoriza. O charge é obtido pelo poll no componente. */
      const iframePayload: IframeChallengePayload = {
        flow: "iframe",
        acsUrl: authorizeResponse.acsUrl!,
        creq: authorizeResponse.creq!,
        threeDSSessionData: authorizeResponse.transactionId,
        location: authorizeResponse.location ?? undefined,
        chargeFromLocation: undefined,
      };
      return {
        status: "pending",
        message: "Challenge 3DS no iframe (ACS).",
        payload: iframePayload,
      };
    }

    const chargeFromLocation = await this.fetchChargeByLocationSafe(authorizeResponse.location);
    return {
      status: "pending",
      message: "Pagamento autorizado sem challenge, aguarde conciliacao/confirmacao.",
      payload: { ...authorizeResponse, chargeFromLocation },
    };
  }

  private async fetchChargeByLocationSafe(location: string | null | undefined): Promise<unknown | undefined> {
    if (!location) {
      return undefined;
    }
    try {
      return await this.checkoutProxyClient.getChargeByLocation(location);
    } catch {
      return undefined;
    }
  }

  private hasAcsChallenge(response: ThreeDSecureAuthorizeResponse): boolean {
    return Boolean(response.acsUrl && response.creq);
  }
}
