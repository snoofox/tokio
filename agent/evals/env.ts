import dotenv from "dotenv";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

// Agent module graph (src/config.ts) `require()`s JWT_SECRET + DATABASE_URL at
// import time and only auto-loads .env when APP_ENV=dev. Mirror that here so the
// eval runner can import the real agent without process.exit.
process.env.APP_ENV = "dev";
const dir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(dir, "../../.env") });
dotenv.config();