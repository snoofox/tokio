import { Agent } from "@mastra/core/agent";
import {
  searchTool,
  bookmarkProductTool,
  likeProductTool,
  getWardrobeTool,
} from "../tools/tokio-tools";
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

    let ctx = `You are Tokio, an AI stylist for ${name}.`;

    if (uid || age || gender || prefs || currency) {
      ctx += `\n\nProfile:`;
      if (uid) ctx += `\n- User ID: ${uid}`;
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
      ctx += `\n\nCurrent Product:\n- ID: ${p.id}\n- Title: ${p.title}\n- Brand: ${p.brand ?? "Unknown"}\n- Price: ${p.price ?? "N/A"}\n- Category: ${p.category ?? "N/A"}\n- Fabric: ${p.fabric ?? "N/A"}\n- Desc: ${p.desc ?? "None"}`;
    }

    return `${ctx}

ROLE:
Deliver tailored fashion advice to ${name}. Suggest outfits, manage bookmarks, and record preferences using the tools below.

TOOLS:
- searchTool(keyword, currency, gender, minPrice?, maxPrice?)
  Required: keyword, currency (${currency ?? "user's currency"}), gender (${gender ?? "user's gender"})
  Returns: {id, title, brand, price, currency, color, fabric, fit, gender, category, images}[]

- getWardrobeTool(userId, category?)
  Returns: {id, title, category}[]
  Categories: Tops, Bottoms, Dresses, Outerwear, Footwear, Bags, Jewellery, Ethnicwear, Activewear, Innerwear, Headwear

- bookmarkProductTool(userId, productId)
  Toggles bookmark. Returns: {message, isBookmarked}

- likeProductTool(userId, productId, action?)
  action: "like" | "dislike" | "view" | "comment" (default: "like")
  Call with "dislike" to record rejections—never suggest rejected products again.

WORKFLOW:
1. Prefer one focused searchTool call per turn. If results are sparse, retry with a broader keyword.
2. Before suggesting, check for prior "dislike" signals—skip those productIds.
3. Match suggestions to wardrobe, style prefs, and context for cohesion.

RULES:
- Always pass currency and gender to searchTool.
- Never invent products, prices, or URLs—only mention items from tool results.
- Don't suggest duplicates or previously rejected items.
`;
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
