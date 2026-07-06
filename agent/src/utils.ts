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

export function parseGender(v: unknown): "male" | "female" | "other" {
  const s = String(v || "").toLowerCase();
  if (s.startsWith("m") || s.includes("boy")) return "male";
  if (s.startsWith("w") || s.startsWith("f") || s.includes("girl"))
    return "female";
  return "other";
}

export function parseQuery(q: string): string {
  return q.trim().replace(/,/g, " ").split(/\s+/).filter(Boolean).join(" OR ");
}
