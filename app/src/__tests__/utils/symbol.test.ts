import getCurrencySymbol from "@/utils/symbol";

describe("getCurrencySymbol", () => {
  it("returns $ for USD", () => {
    expect(getCurrencySymbol("USD")).toBe("$");
  });

  it("returns ₹ for INR", () => {
    expect(getCurrencySymbol("INR")).toBe("₹");
  });

  it("returns € for EUR", () => {
    expect(getCurrencySymbol("EUR")).toBe("€");
  });

  it("returns £ for GBP", () => {
    expect(getCurrencySymbol("GBP")).toBe("£");
  });

  it("falls back to currency code on invalid input", () => {
    expect(getCurrencySymbol("FAKE")).toBe("FAKE");
  });

  it("falls back to empty string input", () => {
    expect(getCurrencySymbol("")).toBe("");
  });
});
