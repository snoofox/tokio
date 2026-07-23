import { renderHook, act } from "@testing-library/react-native";
import { useDisclosure } from "@/hooks/use-disclosure";

describe("useDisclosure", () => {
  it("starts closed by default", async () => {
    const { result } = await renderHook(() => useDisclosure());
    expect(result.current.isOpen).toBe(false);
  });

  it("respects a custom initial value", async () => {
    const { result } = await renderHook(() => useDisclosure(true));
    expect(result.current.isOpen).toBe(true);
  });

  it("open() sets isOpen to true", async () => {
    const { result } = await renderHook(() => useDisclosure());
    await act(async () => result.current.open());
    expect(result.current.isOpen).toBe(true);
  });

  it("close() sets isOpen to false", async () => {
    const { result } = await renderHook(() => useDisclosure(true));
    await act(async () => result.current.close());
    expect(result.current.isOpen).toBe(false);
  });

  it("toggle() flips the state", async () => {
    const { result } = await renderHook(() => useDisclosure());
    await act(async () => result.current.toggle());
    expect(result.current.isOpen).toBe(true);
    await act(async () => result.current.toggle());
    expect(result.current.isOpen).toBe(false);
  });

  it("open/close/toggle are stable references across renders", async () => {
    const { result, rerender } = await renderHook(() => useDisclosure());
    const { open, close, toggle } = result.current;
    await rerender({});
    expect(result.current.open).toBe(open);
    expect(result.current.close).toBe(close);
    expect(result.current.toggle).toBe(toggle);
  });
});
