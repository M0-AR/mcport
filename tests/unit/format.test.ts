import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatDateTime,
  formatDuration,
  relativeTime,
  truncateText,
} from "@/lib/format";

const NOW = new Date("2026-06-15T12:00:00.000Z").getTime();

describe("relativeTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("prints Never for missing timestamps", () => {
    expect(relativeTime(null)).toBe("Never");
    expect(relativeTime(undefined)).toBe("Never");
    expect(relativeTime(0)).toBe("Never");
  });

  it("formats recent timestamps", () => {
    expect(relativeTime(NOW - 10_000)).toBe("just now");
    expect(relativeTime(NOW - 44_000)).toBe("just now");
    expect(relativeTime(NOW - 60_000)).toBe("1m ago");
    expect(relativeTime(NOW - 59 * 60_000)).toBe("59m ago");
    expect(relativeTime(NOW - 60 * 60_000)).toBe("1h ago");
    expect(relativeTime(NOW - 23 * 60 * 60_000)).toBe("23h ago");
    expect(relativeTime(NOW - 24 * 60 * 60_000)).toBe("1d ago");
    expect(relativeTime(NOW - 29 * 24 * 60 * 60_000)).toBe("29d ago");
  });

  it("falls back to a date for older timestamps", () => {
    const old = NOW - 60 * 24 * 60 * 60_000;
    expect(relativeTime(old)).toBe(new Date(old).toLocaleDateString("en"));
  });
});

describe("formatDuration", () => {
  it("handles empty values", () => {
    expect(formatDuration(null)).toBe("");
    expect(formatDuration(undefined)).toBe("");
  });

  it("formats milliseconds and seconds", () => {
    expect(formatDuration(0)).toBe("0ms");
    expect(formatDuration(999)).toBe("999ms");
    expect(formatDuration(1000)).toBe("1.00s");
    expect(formatDuration(1234)).toBe("1.23s");
  });
});

describe("truncateText", () => {
  it("only shortens when longer than max", () => {
    expect(truncateText("short", 10)).toBe("short");
    expect(truncateText("exactly10!", 10)).toBe("exactly10!");
    expect(truncateText("this is too long", 4)).toBe("this…");
  });
});

describe("formatDateTime", () => {
  it("returns a human readable date", () => {
    const formatted = formatDateTime(NOW);
    expect(formatted).toContain("Jun");
    expect(formatted).toContain("15");
    expect(formatted.length).toBeGreaterThan(6);
  });
});
