import {
  ForbiddenError,
  InputError,
  NotFoundError,
  UnauthorizedError,
} from "./errors";

export function jsonError(error: unknown): Response {
  if (
    error instanceof InputError ||
    error instanceof ForbiddenError ||
    error instanceof NotFoundError ||
    error instanceof UnauthorizedError
  ) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error("[mcport]", error);
  return Response.json({ error: "Internal server error" }, { status: 500 });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new InputError("Request body must be valid JSON");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new InputError("Request body must be a JSON object");
  }
  return body as Record<string, unknown>;
}
