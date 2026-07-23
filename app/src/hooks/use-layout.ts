import { useWindowDimensions } from "react-native";

export function getCols(w: number): number {
  if (w >= 1600) return 6;
  if (w >= 1280) return 5;
  if (w >= 1024) return 4;
  if (w >= 768) return 3;
  return 2;
}

export function isDesktop(w: number): boolean {
  return w >= 768;
}

export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { cols: getCols(width), isDesktop: isDesktop(width), width, height };
}
