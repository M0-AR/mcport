import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const COPY_FILES = [
  "LICENSE",
  "README.md",
  "CONTRIBUTING.md",
  "package.json",
  "preview.html",
  "src/app/pricing/page.tsx",
  "src/app/terms/page.tsx",
  "src/app/contact/page.tsx",
  "src/app/commercial-disclosure/page.tsx",
];

function read(file: string): string {
  return readFileSync(resolve(ROOT, file), "utf8");
}

describe("commercial licensing", () => {
  it("keeps MIT out of project licensing copy", () => {
    for (const file of COPY_FILES) {
      expect(read(file), file).not.toMatch(/\bMIT\b/);
    }
  });

  it("declares the MCPort Commercial License", () => {
    const license = read("LICENSE");
    expect(license).toContain("MCPort Commercial License 1.0");
    expect(license).toContain("requires a separate paid");
    const pkg = JSON.parse(read("package.json")) as { license: string };
    expect(pkg.license).toBe("SEE LICENSE IN LICENSE");
    const lock = JSON.parse(read("package-lock.json")) as {
      packages: Record<string, { license?: string }>;
    };
    expect(lock.packages[""].license).toBe("SEE LICENSE IN LICENSE");
  });
});
