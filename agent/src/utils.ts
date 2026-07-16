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

export function parseGender(v: unknown): "male" | "female" | "unisex" | "kids" {
  if (typeof v !== "string" || v === "unknown") return "unisex";
  const s = v.toLowerCase();
  if (s.startsWith("m")) return "male";
  if (s.startsWith("f") || s.includes("wom") || s === "women") return "female";
  if (s.startsWith("u") || s.includes("neutral")) return "unisex";
  if (s.startsWith("k") || s === "kids") return "kids";
  return "unisex";
}

export function parseQuery(q: string): string {
  return q.trim().replace(/,/g, " ").split(/\s+/).filter(Boolean).join(" OR ");
}
