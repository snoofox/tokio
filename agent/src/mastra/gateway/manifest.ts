import { MastraModelGateway, type ProviderConfig } from "@mastra/core/llm";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { GatewayLanguageModel } from "@mastra/core/llm";

export class ManifestGateway extends MastraModelGateway {
  readonly id = "manifest";
  readonly name = "Manifest";

  async fetchProviders(): Promise<Record<string, ProviderConfig>> {
    return {
      manifest: {
        name: "Manifest",
        models: ["auto"],
        apiKeyEnvVar: "MANIFEST_API_KEY",
        gateway: this.id,
        url: "https://app.manifest.build/v1",
      },
    };
  }

  buildUrl(_modelId: string): string {
    return "https://app.manifest.build/v1";
  }

  async getApiKey(_modelId: string): Promise<string> {
    const key = process.env.MANIFEST_API_KEY;
    if (!key) throw new Error("MANIFEST_API_KEY is not set");
    return key;
  }

  async resolveLanguageModel({
    modelId,
    providerId,
    apiKey,
  }: {
    modelId: string;
    providerId: string;
    apiKey: string;
  }): Promise<GatewayLanguageModel> {
    return createOpenAICompatible({
      name: providerId,
      apiKey,
      baseURL: this.buildUrl(modelId),
      supportsStructuredOutputs: true,
    }).chatModel(modelId) as unknown as GatewayLanguageModel;
  }
}
