import type { ThreeDSecureAuthorizeResponse, ValidateThreeDSecureResponse } from "../../types/checkout";
import { HttpClientFactory } from "./httpClientFactory";

export class CheckoutProxyClient {
  private readonly httpClient;

  constructor(proxyBasePath: string) {
    this.httpClient = HttpClientFactory.createJsonClient(proxyBasePath);
  }

  authorizeThreeDSecure(payload: Record<string, unknown>): Promise<ThreeDSecureAuthorizeResponse> {
    return this.httpClient.post<ThreeDSecureAuthorizeResponse>("/authorize-3ds", payload);
  }

  validateThreeDSecure(validateUrl: string, cres: string): Promise<ValidateThreeDSecureResponse> {
    return this.httpClient.post<ValidateThreeDSecureResponse>("/validate-3ds", { validateUrl, cres });
  }

  getChargeByLocation(location: string): Promise<unknown> {
    const encodedLocation = encodeURIComponent(location);
    return this.httpClient.get<unknown>(`/charges/by-location?location=${encodedLocation}`);
  }
}
