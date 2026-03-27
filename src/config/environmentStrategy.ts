export class EnvironmentStrategy {
  readonly proxyBasePath: string;

  constructor() {
    this.proxyBasePath = import.meta.env.VITE_APP_PROXY_BASE_PATH || "/api/demo/checkout";
  }
}
