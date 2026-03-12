import { PostgresStore } from "@mastra/pg";
import { Memory } from "@mastra/memory";
import { cfg } from "../config.js";

export const store = new PostgresStore({
  id: "tokio-agent-store",
  connectionString: cfg.db.url,
});

export const memory = new Memory({
  storage: store,
  options: { lastMessages: 20 },
});
