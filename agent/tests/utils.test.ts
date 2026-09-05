import { describe, it, expect } from "vitest";
import { parseJSON, parseGender, parseQuery } from "../src/utils.js";

describe("parseJSON", () => {
  it("should return non-string inputs as is", () => {
    expect(parseJSON({ a: 1 })).toEqual({ a: 1 });
    expect(parseJSON(123)).toBe(123);
    expect(parseJSON(null)).toBeNull();
  });

  it("should parse valid JSON strings", () => {
    expect(parseJSON('{"name":"tokio"}')).toEqual({ name: "tokio" });
    expect(parseJSON("[1,2,3]")).toEqual([1, 2, 3]);
  });

  it("should return undefined for invalid JSON strings", () => {
    expect(parseJSON("not-json")).toBeUndefined();
  });
});

describe("parseGender", () => {
  it("should parse male gender strings", () => {
    expect(parseGender("male")).toBe("male");
    expect(parseGender("Men")).toBe("male");
  });

  it("should parse female gender strings", () => {
    expect(parseGender("female")).toBe("female");
    expect(parseGender("women")).toBe("female");
  });

  it("should parse kids gender strings", () => {
    expect(parseGender("kids")).toBe("kids");
  });

  it("should default to unisex for unknown or unisex inputs", () => {
    expect(parseGender("unisex")).toBe("unisex");
    expect(parseGender("unknown")).toBe("unisex");
    expect(parseGender(null)).toBe("unisex");
  });
});

describe("parseQuery", () => {
  it("should clean tokens to space-separated terms (FTS ANDs them)", () => {
    expect(parseQuery("black hoodie")).toBe("black hoodie");
    expect(parseQuery("red, blue,  green")).toBe("red blue green");
  });
});
