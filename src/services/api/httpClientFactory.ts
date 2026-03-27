export class HttpClientFactory {
  static createJsonClient(baseUrl = "") {
    return {
      post: async <TResponse>(path: string, payload: unknown): Promise<TResponse> => {
        const response = await fetch(`${baseUrl}${path}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });
        const content = (await response.json()) as TResponse;
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${JSON.stringify(content)}`);
        }
        return content;
      },
      get: async <TResponse>(path: string): Promise<TResponse> => {
        const response = await fetch(`${baseUrl}${path}`);
        const content = (await response.json()) as TResponse;
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${JSON.stringify(content)}`);
        }
        return content;
      },
    };
  }
}
