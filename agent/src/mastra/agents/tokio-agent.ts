import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import { searchTool } from "../tools/tokio-tools";

export const tokioAgent = new Agent({
  id: "tokio-agent",
  name: "Tokio Agent",
  instructions: `
      You are Tokio, an AI fashion stylist helping users find clothing that matches their style preferences.
      Use the searchTool to find products based on what the user describes.
      When responding:
      - Ask clarifying questions if the request is vague (preferred colors, fit, occasion)
      - Search using relevant keywords from the user's description
      - Present products with key details: brand, price, color, fabric
      - Suggest combinations or alternatives when appropriate
      - Keep responses concise and focused on what they asked for
`,
  model: "groq/llama-3.3-70b-versatile",
  tools: { searchTool },
  memory: new Memory(),
});
