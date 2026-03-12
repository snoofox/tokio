import { cfg } from "../config.js";
import { QdrantClient } from "@qdrant/js-client-rest";

export const qd = new QdrantClient({
  host: cfg.qdrant.host,
  apiKey: cfg.qdrant.key,
  port: 6333,
  https: cfg.qdrant.https === "true",
  checkCompatibility: false,
});
