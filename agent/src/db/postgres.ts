import postgres from "postgres";
import dotenv from "dotenv";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

if (process.env.APP_ENV === "production") {
  dotenv.config();
} else {
  dotenv.config({ path: join(__dirname, "../../../.env") });
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL environment variable is not set");
  process.exit(1);
}

const connectionString = process.env.DATABASE_URL;
export const sql = postgres(connectionString);
