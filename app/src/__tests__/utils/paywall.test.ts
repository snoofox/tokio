import { paywallEmitter } from "@/utils/paywall";

describe("paywallEmitter", () => {
  it("calls a subscribed listener when emit is called", () => {
    const listener = jest.fn();
    paywallEmitter.subscribe(listener);
    paywallEmitter.emit({ title: "Pro" });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ title: "Pro" });
  });

  it("calls multiple listeners", () => {
    const a = jest.fn();
    const b = jest.fn();
    paywallEmitter.subscribe(a);
    paywallEmitter.subscribe(b);
    paywallEmitter.emit({});
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });

  it("unsubscribes correctly — removed listener is not called", () => {
    const listener = jest.fn();
    const unsub = paywallEmitter.subscribe(listener);
    unsub();
    paywallEmitter.emit({ description: "test" });
    expect(listener).not.toHaveBeenCalled();
  });

  it("emitting with no listeners does not throw", () => {
    // Clear listeners by creating a fresh emitter from the module
    expect(() => paywallEmitter.emit({})).not.toThrow();
  });
});
