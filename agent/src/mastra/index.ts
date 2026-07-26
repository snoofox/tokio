import { Mastra } from "@mastra/core/mastra";
import { PinoLogger } from "@mastra/loggers";
import {
  Observability,
  MastraStorageExporter,
  SensitiveDataFilter,
} from "@mastra/observability";
import { tokioAgent } from "./agents/tokio-agent";
import { dsWorkflow, queryExtractorAgent } from "./workflows/ds-workflow";
import { store } from "./memory";

export const mastra = new Mastra({
  agents: { tokioAgent, "query-extractor": queryExtractorAgent },
  workflows: { dsWorkflow },
  storage: store,
  logger: new PinoLogger({
    name: "Mastra",
    level: "info",
  }),
  observability: new Observability({
    configs: {
      default: {
        serviceName: "mastra",
        exporters: [new MastraStorageExporter()],
        spanOutputProcessors: [new SensitiveDataFilter()],
      },
    },
  }),
});
