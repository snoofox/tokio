import { logoutEmitter } from "@/utils/logout";

describe("logoutEmitter", () => {
  it("calls a subscribed listener on emit", () => {
    const listener = jest.fn();
    logoutEmitter.subscribe(listener);
    logoutEmitter.emit();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("calls multiple listeners on emit", () => {
    const a = jest.fn();
    const b = jest.fn();
    logoutEmitter.subscribe(a);
    logoutEmitter.subscribe(b);
    logoutEmitter.emit();
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });

  it("unsubscribes correctly — removed listener is not called", () => {
    const listener = jest.fn();
    const unsub = logoutEmitter.subscribe(listener);
    unsub();
    logoutEmitter.emit();
    expect(listener).not.toHaveBeenCalled();
  });
});
