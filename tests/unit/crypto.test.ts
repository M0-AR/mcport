import { describe, expect, it } from "vitest";
import {
  decryptJson,
  encryptJson,
  generateApiKey,
  randomId,
  sha256Hex,
  stableStringify,
} from "@/lib/crypto";

describe("encryptJson / decryptJson", () => {
  it("returns null for nullish values", () => {
    expect(encryptJson(null)).toBeNull();
    expect(encryptJson(undefined)).toBeNull();
  });

  it("round-trips structured values", () => {
    const values = [
      { a: 1, b: "two", nested: { list: [1, 2, 3], flag: true } },
      ["x", "y"],
      "plain string",
      42,
      "",
      { unicode: "héllo 🌍", quote: 'a"b' },
    ];
    for (const value of values) {
      const payload = encryptJson(value);
      expect(payload).toMatch(/^v1:/);
      expect(payload).not.toContain("two");
      expect(decryptJson(payload, null)).toEqual(value);
    }
  });

  it("uses a fresh IV for each encryption", () => {
    const first = encryptJson({ secret: "value" });
    const second = encryptJson({ secret: "value" });
    expect(first).not.toBe(second);
    expect(decryptJson(first, null)).toEqual({ secret: "value" });
    expect(decryptJson(second, null)).toEqual({ secret: "value" });
  });

  it("returns the fallback for empty payloads", () => {
    expect(decryptJson(null, { fallback: true })).toEqual({ fallback: true });
    expect(decryptJson(undefined, "x")).toBe("x");
    expect(decryptJson("", "x")).toBe("x");
  });

  it("rejects tampered ciphertext, tags and malformed payloads", () => {
    const payload = encryptJson({ secret: "value" })!;
    const [version, iv, tag, data] = payload.split(":");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 0xff;
    const tampered = [version, iv, tag, flipped.toString("base64")].join(":");
    expect(() => decryptJson(tampered, null)).toThrow(/Unable to decrypt/);
    expect(() => decryptJson("v2:a:b:c", null)).toThrow(/Unable to decrypt/);
    expect(() => decryptJson("not-a-payload", null)).toThrow(/Unable to decrypt/);
    expect(() => decryptJson("v1:::", null)).toThrow(/Unable to decrypt/);
  });
});

describe("sha256Hex", () => {
  it("matches known SHA-256 vectors", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("generateApiKey", () => {
  it("builds a self-consistent random key", () => {
    const generated = generateApiKey();
    expect(generated.raw.startsWith("mcport_")).toBe(true);
    expect(generated.hash).toBe(sha256Hex(generated.raw));
    expect(generated.prefix).toBe(generated.raw.slice(0, 10));
    expect(generated.last4).toBe(generated.raw.slice(-4));
    expect(generated.raw.length).toBeGreaterThan(30);
    const other = generateApiKey();
    expect(other.raw).not.toBe(generated.raw);
    expect(other.hash).not.toBe(generated.hash);
  });
});

describe("randomId", () => {
  it("returns RFC 4122 v4 UUIDs", () => {
    const id = randomId();
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(randomId()).not.toBe(id);
  });
});

describe("stableStringify", () => {
  it("sorts object keys deterministically and drops undefined", () => {
    const a = stableStringify({ b: 1, a: 2, skipped: undefined });
    const b = stableStringify({ a: 2, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":2,"b":1}');
  });

  it("keeps array order and handles primitives/nulls", () => {
    expect(stableStringify([3, 1, 2])).toBe("[3,1,2]");
    expect(stableStringify(null)).toBe("null");
    expect(stableStringify("x")).toBe('"x"');
    expect(stableStringify({ z: [{ b: 1, a: 2 }], a: undefined })).toBe(
      '{"z":[{"a":2,"b":1}]}',
    );
  });
});
