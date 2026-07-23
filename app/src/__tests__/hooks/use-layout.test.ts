import { getCols, isDesktop } from "@/hooks/use-layout";

describe("getCols", () => {
  it("returns 2 below 768", () => expect(getCols(375)).toBe(2));
  it("returns 2 at 767", () => expect(getCols(767)).toBe(2));
  it("returns 3 at 768", () => expect(getCols(768)).toBe(3));
  it("returns 4 at 1024", () => expect(getCols(1024)).toBe(4));
  it("returns 5 at 1280", () => expect(getCols(1280)).toBe(5));
  it("returns 6 at 1600", () => expect(getCols(1600)).toBe(6));
  it("returns 6 above 1600", () => expect(getCols(2560)).toBe(6));
});

describe("isDesktop", () => {
  it("is false at 767", () => expect(isDesktop(767)).toBe(false));
  it("is true at 768", () => expect(isDesktop(768)).toBe(true));
  it("is true above 768", () => expect(isDesktop(1440)).toBe(true));
});
