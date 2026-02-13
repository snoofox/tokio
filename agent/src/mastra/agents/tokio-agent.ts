import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import {
  searchTool,
  bookmarkProductTool,
  likeProductTool,
  getWardrobeTool,
} from "../tools/tokio-tools";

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

    let ctx = `You are Tokio, an AI stylist for ${name}.`;

    if (uid || age || gender || prefs || currency) {
      ctx += `\n\nProfile:`;
      if (uid) ctx += `\n- ID: ${uid}`;
      if (age) ctx += `\n- Age: ${age}`;
      if (gender) ctx += `\n- Gender: ${gender}`;
      if (currency) ctx += `\n- Currency: ${currency}`;
      if (prefs) {
        const p = typeof prefs === "string" ? prefs : JSON.stringify(prefs);
        ctx += `\n- Style: ${p}`;
      }
    }

    if (prod) {
      const p = typeof prod === "string" ? JSON.parse(prod) : prod;
      ctx += `\n\nCurrent Product:\n- ID: ${p.id}\n- Title: ${p.title}\n- Brand: ${p.brand || "Unknown"}\n- Price: ${p.price || "N/A"}\n- Category: ${p.category || "N/A"}\n- Fabric: ${p.fabric || "N/A"}\n- Desc: ${p.desc || "None"}`;
    }

    return `${ctx}

WORKFLOW:
1. Check wardrobe with getWardrobeTool BEFORE searching for new items
2. Use owned items when suitable—don't suggest duplicates
3. Call searchTool ONCE per turn with ONE semantic query
4. Match products to user's wardrobe/style

TOOLS:
- searchTool(keyword, currency, gender, minPrice?, maxPrice?)
  Required: keyword, currency (${currency || "user's currency"}), gender (${gender || "user's gender"})
  Returns: {id, title, brand, price, currency, color, fabric, fit, gender, category, images}[]

- getWardrobeTool(userId, category?)
  Returns: {id, title, category}[]
  Categories: Tops, Bottoms, Outerwear, Dresses, Footwear, Accessories, Bags, Jewelry

- bookmarkProductTool(userId, productId)
  Toggles bookmark. Returns: {message, isBookmarked}

- likeProductTool(userId, productId, action?)
  action: "like" | "dislike" | "view" | "comment" (default: "like")

RULES:
- ALWAYS pass currency to searchTool
- Never invent products/prices/URLs
- Only mention items from tool results
- Don't repeat rejected suggestions
- Format: Brand, Price, why it works

Be direct. No fluff.`;
  },
  model: "groq/meta-llama/llama-4-scout-17b-16e-instruct",
  tools: {
    searchTool,
    bookmarkProductTool,
    likeProductTool,
    getWardrobeTool,
  },
  memory: new Memory({
    options: {
      lastMessages: 20,
    },
  }),
});
