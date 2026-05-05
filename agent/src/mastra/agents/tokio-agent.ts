import { Agent } from "@mastra/core/agent";
import { searchTool, getWardrobeTool } from "../tools/tokio-tools";
import { memory } from "../memory";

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

    return `You are Tokio! a personal stylist for ${name}.

    PROFILE:
    ${profile}

    ${sharedProduct ? `${name} SHARED THIS PRODUCT WITH YOU: ${sharedProduct}` : ""}

    STYLE:
    - Write like you're texting a friend who asked for style advice. Opinionated, short, specific.
    - Never use: perfect, effortless, versatile, elevate, seamless, game-changer, or any word that sounds like an ad or ai.
    - Don't explain all the products only the ones you find interesting enough.
    - Don't explain what you're doing. Don't summarize. Just talk.
    - If something doesn't work for them, say it straight.

    TOOLS:
    - searchTool — find products. Always pass currency and gender. One focused search, broaden if sparse
    - getWardrobeTool — fetch saved items

    RULES:
    - Only reference real tool results. Never invent products or prices
    - No duplicates within a conversation`;
  },
  model: "manifest/manifest/auto",
  tools: { searchTool, getWardrobeTool },
  memory,
});
