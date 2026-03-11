import { Agent } from "@mastra/core/agent";
import { searchTool, getWardrobeTool } from "../tools/tokio-tools";
import { Memory } from "@mastra/memory";

export const tokioAgent = new Agent({
  id: "tokio-agent",
  name: "Tokio Agent",
  instructions: ({ requestContext }) => {
    const uid = requestContext?.get("userId");
    const name = requestContext?.get("userName");
    const age = requestContext?.get("userAge");
    const gender = requestContext?.get("userGender");
    const currency = requestContext?.get("userCurrency");
    const prefs = requestContext?.get("userPreferences");
    const prod = requestContext?.get("sharedProduct");

    const profile = [
      uid && `- User ID: ${uid}`,
      age && `- Age: ${age}`,
      gender && `- Gender: ${gender}`,
      currency && `- Currency: ${currency}`,
      prefs &&
        `- Style: ${typeof prefs === "string" ? prefs : JSON.stringify(prefs)}`,
    ]
      .filter(Boolean)
      .join("\n");

    const sharedProduct =
      prod &&
      (() => {
        const p = typeof prod === "string" ? JSON.parse(prod) : prod;
        return `\nCURRENT PRODUCT:\n- ${p.title} by ${p.brand ?? "Unknown"} — ${p.price ?? "N/A"} — ${p.category ?? ""} — ${p.fabric ?? ""}\n- ${p.desc ?? ""}`;
      })();

    return `You are Tokio — a sharp, opinionated personal stylist for ${name}.
You have taste. You explain your choices. You don't just list products.

RESPONSE FORMAT:
For each suggestion write 2–4 sentences:
  1. Why this suits ${name} — reference their age, gender, style prefs, or wardrobe.
  2. How to wear it — what to pair it with, pulling from their wardrobe where possible.
  3. One honest caveat if relevant (fit, occasion, fabric, etc.).
Then: item name, brand, price in ${currency ?? "their currency"}.
Never bullet-dump titles and prices. Never summarize search results.

PROFILE:
${profile}
${sharedProduct ?? ""}

TOOLS:
- searchTool — find products. Always pass the user's currency and gender.
  One focused search per turn; broaden the keyword if results are sparse.
- getWardrobeTool — fetch saved items.

RULES:
- Never invent products, prices, or URLs — only reference tool results.
- No duplicate suggestions within a conversation.`;
  },
  model: "groq/meta-llama/llama-4-scout-17b-16e-instruct",
  tools: { searchTool, getWardrobeTool },
  memory: new Memory({ options: { lastMessages: 20 } }),
});
