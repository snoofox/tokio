import { PostgresStore } from "@mastra/pg";
import { Memory } from "@mastra/memory";
import { cfg } from "../config.js";

export const store = new PostgresStore({
  id: "tokio-agent-store",
  connectionString: cfg.db.url,
});

export const memory = new Memory({
  storage: store,
  options: {
    lastMessages: 20,
    workingMemory: {
      enabled: true,
      scope: "resource",
      template: `# Style Memory
- Likes:
- Dislikes:
- Fit (tops/bottoms, slim/regular/oversized, sizes if known):
- Colors (love / avoid, undertone notes):
- Fabrics (love / avoid, sensitivities like sweat, wool itch):
- Budget & Brands:
- Occasions & Lifestyle (gym, office, wedding...):
- Notes:
`,
    },
  },
});
