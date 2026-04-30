import { Mastra } from "@mastra/core/mastra";
import { PinoLogger } from "@mastra/loggers";
import {
  Observability,
  DefaultExporter,
  CloudExporter,
  SensitiveDataFilter,
} from "@mastra/observability";
import { tokioAgent } from "./agents/tokio-agent";
import { shoppingWorkflow } from "./workflows/shopping-workflow";
import { ManifestGateway } from "./gateway/manifest";
import { store } from "./memory";

export const mastra = new Mastra({
  agents: { tokioAgent },
  workflows: { shoppingWorkflow },
  storage: store,
  gateways: {
    manifest: new ManifestGateway(),
  },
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
