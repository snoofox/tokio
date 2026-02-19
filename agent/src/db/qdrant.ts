import { cfg } from "../config.js";
import { QdrantClient } from "@qdrant/js-client-rest";

export const qd = new QdrantClient({
  host: cfg.qdrant.host,
  apiKey: cfg.qdrant.key,
  port: parseInt(cfg.qdrant.port),
  https: cfg.qdrant.https === "true",
  checkCompatibility: false,
});
