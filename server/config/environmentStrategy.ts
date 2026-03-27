import { z } from "zod";

const serverEnvSchema = z.object({
  PORT: z.string().default("8787"),
  BEMPAGGO_BASE_URL: z.string().url(),
  BEMPAGGO_BEARER_TOKEN: z.string().min(1),
  BEMPAGGO_SELLER_ID: z.string().min(1),
  BEMPAGGO_TIMEOUT_MS: z.string().default("25000"),
});

export type ServerEnvironment = z.infer<typeof serverEnvSchema>;

export class EnvironmentStrategy {
  private readonly parsed: ServerEnvironment;

  constructor(rawEnv: NodeJS.ProcessEnv) {
    this.parsed = serverEnvSchema.parse(rawEnv);
  }

  get port(): number {
    return Number(this.parsed.PORT);
  }

  get bempaggoBaseUrl(): string {
    return this.parsed.BEMPAGGO_BASE_URL.replace(/\/+$/, "");
  }

  get bearerToken(): string {
    return this.parsed.BEMPAGGO_BEARER_TOKEN;
  }

  get sellerId(): string {
    return this.parsed.BEMPAGGO_SELLER_ID;
  }

  get timeoutMs(): number {
    return Number(this.parsed.BEMPAGGO_TIMEOUT_MS);
  }
}
