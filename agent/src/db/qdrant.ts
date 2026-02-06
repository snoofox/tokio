import { QdrantClient } from "@qdrant/js-client-rest";
import "dotenv/config";

const qdrantHost = process.env.QDRANT_URL;
const qdrantApiKey = process.env.QDRANT_API_KEY;
const qdrantPort = process.env.QDRANT_PORT;

if (!qdrantHost || !qdrantApiKey || !qdrantPort) {
  console.error("QDRANT environment variable is not set");
  process.exit(1);
}

export const qd = new QdrantClient({
  host: qdrantHost,
  apiKey: qdrantApiKey,
  port: parseInt(qdrantPort),
  https: true,
});
