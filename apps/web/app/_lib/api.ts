export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: {
    method?: string;
    csrf?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers = new Headers();
  if (options.csrf) headers.set("X-CSRF-Token", options.csrf);
  if (options.body !== undefined)
    headers.set("Content-Type", "application/json");
  const response = await fetch(`/api/v1${path}`, {
    method: options.method,
    signal: options.signal,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new ApiError(
      response.status,
      error?.message ?? "The request could not be completed. Try again.",
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
