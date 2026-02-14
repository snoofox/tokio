import { QdrantClient } from "@qdrant/js-client-rest";
import dotenv from "dotenv";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

if (process.env.APP_ENV === "dev") {
  dotenv.config({ path: join(__dirname, "../../../.env") });
  dotenv.config();
}

const qdrantHost = process.env.QDRANT_URL;
const qdrantApiKey = process.env.QDRANT_API_KEY;
const qdrantPort = process.env.QDRANT_PORT;
const qdrantHttps = process.env.QDRANT_HTTPS;

if (!qdrantHost || !qdrantApiKey || !qdrantPort || !qdrantHttps) {
  console.error(
    "QDRANT environment variables are not set (URL, API_KEY, PORT, HTTPS)",
  );
  process.exit(1);
}

export const qd = new QdrantClient({
  host: qdrantHost,
  apiKey: qdrantApiKey,
  port: parseInt(qdrantPort),
  https: qdrantHttps === "true",
  checkCompatibility: false,
});
