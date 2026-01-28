import { QdrantClient } from "@qdrant/js-client-rest";
import "dotenv/config";

const qdrantHost = "vectors.trytokio.in";
const qdrantApiKey = process.env.API_KEY;

export const qd = new QdrantClient({
  host: qdrantHost,
  apiKey: qdrantApiKey,
  port: 443,
  https: true,
});
