import { QdrantClient } from "@qdrant/js-client-rest";
import dotenv from "dotenv";

if (process.env.APP_ENV !== "production") {
  dotenv.config();
}

const qdrantHost = process.env.QDRANT_URL;
const qdrantApiKey = process.env.QDRANT_API_KEY;
const qdrantPort = process.env.QDRANT_PORT;
const qdrantHttps = process.env.QDRANT_HTTPS;

if (!qdrantHost || !qdrantApiKey || !qdrantPort || !qdrantHttps) {
  console.error("QDRANT environment variables are not set (URL, API_KEY, PORT, HTTPS)");
  process.exit(1);
}

export const qd = new QdrantClient({
  host: qdrantHost,
  apiKey: qdrantApiKey,
  port: parseInt(qdrantPort),
  https: qdrantHttps === "true",
});
