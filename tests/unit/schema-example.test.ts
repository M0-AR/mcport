import { describe, expect, it } from "vitest";
import { buildExampleArgs } from "@/lib/schema-example";

describe("buildExampleArgs", () => {
  it("returns an empty object for non-object schemas", () => {
    expect(buildExampleArgs(null)).toEqual({});
    expect(buildExampleArgs("nope")).toEqual({});
    expect(buildExampleArgs([])).toEqual({});
  });

  it("uses defaults, consts, examples and enums", () => {
    const args = buildExampleArgs({
      type: "object",
      properties: {
        count: { type: "integer", default: 5 },
        mode: { type: "string", const: "fast" },
        name: { type: "string", examples: ["demo"] },
        level: { type: "string", enum: ["low", "high"] },
      },
    });
    expect(args).toEqual({ count: 5, mode: "fast", name: "demo", level: "low" });
  });

  it("resolves combinators and nullable types", () => {
    const args = buildExampleArgs({
      type: "object",
      properties: {
        choice: { oneOf: [{ type: "string" }, { type: "number" }] },
        any: { anyOf: [{ type: "boolean" }, { type: "string" }] },
        nullable: { type: ["null", "number"] },
        merged: {
          allOf: [
            { type: "object", properties: { a: { type: "integer" } } },
            { type: "object", properties: { b: { type: "string" } } },
          ],
        },
      },
    });
    expect(args).toEqual({
      choice: "string",
      any: false,
      nullable: 0,
      merged: { a: 0, b: "string" },
    });
  });

  it("infers objects and arrays and stops at depth six", () => {
    const args = buildExampleArgs({
      properties: {
        nested: {
          type: "object",
          properties: {
            list: { type: "array", items: { type: "string" } },
            bare: { type: "object" },
          },
        },
        loose: { items: { type: "boolean" } },
      },
    });
    expect(args).toEqual({
      nested: { list: ["string"], bare: {} },
      loose: [false],
    });

    let deep: unknown = { type: "string" };
    for (let i = 0; i < 10; i += 1) {
      deep = { type: "object", properties: { next: deep } };
    }
    let cursor: unknown = buildExampleArgs(deep);
    for (let i = 0; i < 7; i += 1) {
      cursor = (cursor as Record<string, unknown>).next;
    }
    expect(cursor).toBeNull();
  });

  it("handles unknown types and missing types", () => {
    expect(
      buildExampleArgs({
        type: "object",
        properties: { weird: { type: "unicorn" }, empty: {} },
      }),
    ).toEqual({ weird: {}, empty: {} });
  });
});
