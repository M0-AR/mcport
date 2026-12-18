import { describe, expect, it, vi } from "vitest";
import {
  ForbiddenError,
  InputError,
  NotFoundError,
  UnauthorizedError,
} from "@/lib/errors";
import { jsonError, readJson } from "@/lib/http";

describe("jsonError", () => {
  it("maps domain errors to their HTTP statuses", async () => {
    const cases: Array<[Error, number]> = [
      [new InputError("bad input"), 400],
      [new UnauthorizedError(), 401],
      [new UnauthorizedError("custom"), 401],
      [new ForbiddenError(), 403],
      [new NotFoundError(), 404],
    ];
    for (const [error, status] of cases) {
      const response = jsonError(error);
      expect(response.status).toBe(status);
      const body = await response.json();
      expect(body).toEqual({ error: error.message });
    }
  });

  it("hides internal errors behind a generic 500", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = jsonError(new Error("secret database detail"));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Internal server error" });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("readJson", () => {
  it("parses JSON objects", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      body: JSON.stringify({ name: "demo" }),
    });
    expect(await readJson(request)).toEqual({ name: "demo" });
  });

  it("rejects malformed and non-object bodies", async () => {
    for (const body of ["not json", "[]", '"text"', "null", "42"]) {
      const request = new Request("http://localhost/api", {
        method: "POST",
        body,
      });
      await expect(readJson(request)).rejects.toBeInstanceOf(InputError);
    }
    const empty = new Request("http://localhost/api", { method: "POST" });
    await expect(readJson(empty)).rejects.toBeInstanceOf(InputError);
  });
});
