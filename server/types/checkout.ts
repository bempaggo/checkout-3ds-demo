export type UnknownObject = Record<string, unknown>;

export interface AuthorizeResponse {
  status: number;
  body: unknown | null;
  location: string | null;
  challengeLink: string | null;
}
