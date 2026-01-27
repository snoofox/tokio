import { createClient } from "@libsql/client";
import "dotenv/config";

export const turso = createClient({
  url: process.env.TURSO_DB || "",
  authToken: process.env.TURSO_TOKEN,
});
