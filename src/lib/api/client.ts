"use client";

export class ApiClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public fields?: Record<string, string[] | undefined>,
  ) {
    super(message);
  }
}

interface ErrorEnvelope {
  ok: false;
  error?: {
    code?: string;
    message?: string;
    fields?: Record<string, string[] | undefined>;
  };
}

interface SuccessEnvelope<T> {
  ok: true;
  data: T;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body && !(init.body instanceof FormData) ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (response.status === 204) return undefined as T;

  let payload: SuccessEnvelope<T> | ErrorEnvelope | null = null;
  try {
    payload = (await response.json()) as SuccessEnvelope<T> | ErrorEnvelope;
  } catch {
    // handled below
  }
  if (!response.ok || !payload || payload.ok !== true) {
    const error = payload && payload.ok === false ? payload.error : undefined;
    throw new ApiClientError(
      error?.message || "Something went wrong. Please try again.",
      response.status,
      error?.code || "request_failed",
      error?.fields,
    );
  }
  return payload.data;
}
