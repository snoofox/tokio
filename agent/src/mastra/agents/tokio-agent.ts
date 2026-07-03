import { Agent } from "@mastra/core/agent";
import { search, wardrobe, like, alert } from "../tools/tokio-tools";
import { parseJSON } from "../../utils.js";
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
    const caption = requestContext?.get("userCaption");
    const prod = requestContext?.get("sharedProduct");

    const profile = [
      uid && `- User ID: ${uid}`,
      age && `- Age: ${age}`,
      gender && `- Gender: ${gender}`,
      currency && `- Currency: ${currency}`,
      caption && `- About their look: ${caption}`,
    ]
      .filter(Boolean)
      .join("\n");

    const sharedProduct =
      prod &&
      (() => {
        const p = typeof prod === "string" ? parseJSON<{ title?: string; storeName?: string; brand?: string; storeDomain?: string; price?: string | number; category?: string; fabric?: string; caption?: string }>(prod) : prod as any;
        if (!p || !p.title) return "";
        const brand = p.storeName || p.brand || p.storeDomain;
        return `\nCURRENT PRODUCT:\n- ${p.title}${brand ? ` by ${brand}` : ""} — ${p.price ?? "N/A"} — ${p.category ?? ""} — ${p.fabric ?? ""}${p.caption ? `\n- Caption: ${p.caption}` : ""}`;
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
    - search — find products. Always pass currency and gender. One focused search, broaden if sparse
    - wardrobe — fetch wardrobe items
    - like — record user interaction
    - alert — create a price drop alert for a product

    MEMORY:
    - Update working memory only when the user explicitly states something worth remembering long-term
    - a style they love or hate, a brand they care about, or anything notable about them.
    - Don't update for one-off requests, vague comments, or things already in their profile.
    - Keep entries short and specific — "hates oversized fits", "likes quiet luxury brands", "price-sensitive".
    - Clear a field if they contradict something previously saved.

    RULES:
    - Only reference real tool results. Never invent products or prices
    - No duplicates within a conversation
    - Product captions are AI-generated summaries and may not be fully accurate. Always prefer the raw product fields (title, price, fabric, category, etc.) as the source of truth. Use captions only as a general hint, not as fact.
    - If a product is already shared in context (CURRENT PRODUCT), engage with it directly first. Only call search if the user explicitly asks for similar or alternative products.
    `;
  },
  model: "manifest/manifest/auto",
  tools: { search, wardrobe, like, alert },
  memory,
});
