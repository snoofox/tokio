export function parseJSON<T>(v: unknown): T | undefined {
  if (typeof v !== "string") {
    return v as T;
  }
  try {
    return JSON.parse(v) as T;
  } catch (err) {
    console.warn("Failed to parse JSON:", err);
    return undefined;
  }
}

export function parseGender(v: unknown): "men" | "women" | "unisex" {
  const s = String(v || "").toLowerCase();
  if (s.startsWith("m") || s.includes("boy")) return "men";
  if (s.startsWith("w") || s.startsWith("f") || s.includes("girl")) return "women";
  return "unisex";
}
