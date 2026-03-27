import { EnvironmentStrategy } from "../config/environmentStrategy";
import { AuthorizeResponse, UnknownObject } from "../types/checkout";

const LOG_PREFIX = "[bempaggo-proxy]";

function redactPayloadForLog(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") {
    return payload;
  }
  const clone = structuredClone(payload) as Record<string, unknown>;
  const card = clone.card;
  if (card && typeof card === "object") {
    const c = card as Record<string, unknown>;
    if (typeof c.cardNumber === "string") {
      const digits = c.cardNumber.replace(/\D/g, "");
      c.cardNumber = digits.length <= 4 ? "****" : `${"*".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
    }
    if (typeof c.cvv === "string") {
      c.cvv = "***";
    }
    clone.card = c;
  }
  return clone;
}

export class BempaggoCheckoutService {
  constructor(
    private readonly env: EnvironmentStrategy,
    private readonly httpClient: typeof fetch,
  ) {}

  async authorizeWithThreeDSecure(payload: UnknownObject): Promise<AuthorizeResponse> {
    const url = `${this.env.bempaggoBaseUrl}/api/v2/sellers/${this.env.sellerId}/orders/credit-card/three-d-secure/authorize`;
    console.log(`${LOG_PREFIX} POST ${url}`);
    console.log(`${LOG_PREFIX} request body:`, JSON.stringify(redactPayloadForLog(payload), null, 2));

    const response = await this.httpClient(url, {
      method: "POST",
      headers: this.buildDefaultHeaders(),
      body: JSON.stringify(payload),
    });

    console.log(`${LOG_PREFIX} POST ${url} -> status ${response.status}`);

    return {
      status: response.status,
      body: await this.readBody(response),
      location: response.headers.get("location"),
      challengeLink: this.extractChallengeLink(response.headers.get("link")),
    };
  }

  async validateThreeDSecure(validateUrl: string, cres: string): Promise<{ status: number; body: unknown | null }> {
    console.log(`${LOG_PREFIX} POST ${validateUrl}`);
    console.log(`${LOG_PREFIX} request body: { "cres": "<${cres.length} chars>" }`);

    const response = await this.httpClient(validateUrl, {
      method: "POST",
      headers: this.buildDefaultHeaders(),
      body: JSON.stringify({ cres }),
    });

    console.log(`${LOG_PREFIX} POST ${validateUrl} -> status ${response.status}`);

    return {
      status: response.status,
      body: await this.readBody(response),
    };
  }

  async getChargeByLocation(location: string): Promise<{ status: number; body: unknown | null }> {
    console.log(`${LOG_PREFIX} GET ${location}`);

    const response = await this.httpClient(location, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.env.bearerToken}`,
      },
    });

    console.log(`${LOG_PREFIX} GET ${location} -> status ${response.status}`);

    return {
      status: response.status,
      body: await this.readBody(response),
    };
  }

  private buildDefaultHeaders(): HeadersInit {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.env.bearerToken}`,
    };
  }

  private extractChallengeLink(linkHeader: string | null): string | null {
    if (!linkHeader) {
      return null;
    }
    const challengeMatch = linkHeader
      .split(",")
      .map((linkPart) => linkPart.trim())
      .find((linkPart) => /rel="?challenge"?/i.test(linkPart));
    if (!challengeMatch) {
      return null;
    }
    const uriMatch = challengeMatch.match(/<([^>]+)>/);
    return uriMatch?.[1] ?? null;
  }

  private async readBody(response: Response): Promise<unknown | null> {
    const textBody = await response.text();
    if (!textBody) {
      return null;
    }
    try {
      return JSON.parse(textBody) as unknown;
    } catch {
      return { raw: textBody };
    }
  }
}
