import { Mastra } from "@mastra/core/mastra";
import { PinoLogger } from "@mastra/loggers";
import { PostgresStore } from "@mastra/pg";
import {
  Observability,
  DefaultExporter,
  CloudExporter,
  SensitiveDataFilter,
} from "@mastra/observability";
import { tokioAgent } from "./agents/tokio-agent";
import { shoppingWorkflow } from "./workflows/shopping-workflow";
import { cfg } from "../config";

export const mastra = new Mastra({
  agents: { tokioAgent },
  workflows: { shoppingWorkflow },
  storage: new PostgresStore({
    id: "tokio-agent-store",
    connectionString: cfg.db.url,
  }),
  logger: new PinoLogger({
    name: "Mastra",
    level: "info",
  }),
  observability: new Observability({
    configs: {
      default: {
        serviceName: "mastra",
        exporters: [new DefaultExporter(), new CloudExporter()],
        spanOutputProcessors: [new SensitiveDataFilter()],
      },
    },
  }),
});
