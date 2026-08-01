import { isAxiosError } from "axios";

const NETWORK = "Network error. Please check your connection and try again.";

export function toMsg(err: unknown, fallback = "Something went wrong."): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as { error?: unknown } | undefined;
    if (typeof data?.error === "string" && data.error) return data.error;
    if (!err.response) return NETWORK;
    return fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
