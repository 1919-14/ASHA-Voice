/**
 * Typed wrapper around the API.
 *
 * Every call is same-origin and relative: nginx serves the build and proxies
 * /api, so there is no base URL to configure and no key to supply.
 */

export interface Health {
  status: "ok";
  version: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });

  if (!response.ok) {
    throw new ApiError(`Request to ${path} failed with ${response.status}`, response.status);
  }

  return (await response.json()) as T;
}

export function fetchHealth(): Promise<Health> {
  return requestJson<Health>("/api/health");
}
