import { Product } from "@/types/chat";

export function getImageUri(item: Product): string | null {
  if (!item.images) return null;
  try {
    const parsed = typeof item.images === "string" ? JSON.parse(item.images) : item.images;
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof first === "string") return first;
  } catch {
    if (typeof item.images === "string") return item.images;
  }
  return null;
}
