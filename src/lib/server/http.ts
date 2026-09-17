import "server-only";
import { ZodError } from "zod";
import { logger } from "./logger";
import { ensureIndexes } from "./indexes";
import { env } from "./env";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "request_error",
  ) {
    super(message);
  }
}

export function json(data: unknown, init?: ResponseInit): Response {
  return Response.json(data, init);
}

export function ok<T>(data: T, init?: ResponseInit): Response {
  return json({ ok: true, data }, init);
}

export function created<T>(data: T): Response {
  return ok(data, { status: 201 });
}

export function noContent(): Response {
  return new Response(null, { status: 204 });
}

export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new HttpError(415, "Use application/json for this request.", "unsupported_media_type");
  }
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "The request body is not valid JSON.", "invalid_json");
  }
}

export function requestId(request: Request): string {
  return request.headers.get("x-request-id")?.slice(0, 128) || crypto.randomUUID();
}


function assertRequestOrigin(request: Request) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase())) return;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") throw new HttpError(403, "Cross-site request blocked.", "invalid_origin");

  const origin = request.headers.get("origin");
  if (!origin) return; // non-browser/server clients may omit Origin; auth + SameSite cookies still apply.
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    throw new HttpError(403, "Invalid request origin.", "invalid_origin");
  }
  const allowed = new Set([new URL(env.siteUrl).origin, new URL(env.authUrl).origin, requestOrigin]);
  if (origin === "null" || !allowed.has(origin)) {
    throw new HttpError(403, "Cross-site request blocked.", "invalid_origin");
  }
}

export function api(handler: (request: Request, context?: unknown) => Promise<Response>) {
  return async (request: Request, context?: unknown): Promise<Response> => {
    const rid = requestId(request);
    const startedAt = performance.now();
    const path = new URL(request.url).pathname;
    const finish = (response: Response) => {
      response.headers.set("x-request-id", rid);
      response.headers.set("cache-control", response.headers.get("cache-control") ?? "no-store");
      logger.info("api_request", {
        requestId: rid,
        method: request.method,
        path,
        status: response.status,
        durationMs: Math.round((performance.now() - startedAt) * 10) / 10,
      });
      return response;
    };

    try {
      assertRequestOrigin(request);
      await ensureIndexes();
      return finish(await handler(request, context));
    } catch (error) {
      if (error instanceof HttpError) {
        return finish(
          json(
            { ok: false, error: { code: error.code, message: error.message } },
            { status: error.status, headers: { "cache-control": "no-store" } },
          ),
        );
      }
      if (error instanceof ZodError) {
        return finish(
          json(
            {
              ok: false,
              error: {
                code: "validation_error",
                message: "Check the information you entered.",
                fields: error.flatten().fieldErrors,
              },
            },
            { status: 400, headers: { "cache-control": "no-store" } },
          ),
        );
      }
      logger.error("api_unhandled_error", {
        requestId: rid,
        method: request.method,
        path,
        error: error instanceof Error ? error.message : "unknown",
      });
      return finish(
        json(
          { ok: false, error: { code: "internal_error", message: "Something went wrong. Please try again." } },
          { status: 500, headers: { "cache-control": "no-store" } },
        ),
      );
    }
  };
}
