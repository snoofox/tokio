import dotenv from "dotenv";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const dir = dirname(fileURLToPath(import.meta.url));
if (process.env.APP_ENV === "dev") {
  dotenv.config({ path: join(dir, "../../.env") });
  dotenv.config();
} else {
  console.log("Non-dev mode: skipping .env loading");
}

function require(key: string): string {
  const v = process.env[key];
  if (!v) {
    console.error(`${key} environment variable is not set`);
    process.exit(1);
  }
  return v;
}

const jwtSecret = require("JWT_SECRET");
if (jwtSecret.length < 32) {
  console.error("JWT_SECRET must be at least 32 characters long");
  process.exit(1);
}

export const cfg = {
  db: { url: require("DATABASE_URL") },
  jwtSecret,
  port: parseInt(process.env.PORT || "5003"),
  isDebug: process.env.DEBUG === "true",
};
