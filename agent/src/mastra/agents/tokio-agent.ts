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
        const p =
          typeof prod === "string"
            ? parseJSON<{
                title?: string;
                storeName?: string;
                brand?: string;
                storeDomain?: string;
                price?: string | number;
                category?: string;
                fabric?: string;
                caption?: string;
              }>(prod)
            : typeof prod === "object" && prod !== null
              ? (prod as {
                  title?: string;
                  storeName?: string;
                  brand?: string;
                  storeDomain?: string;
                  price?: string | number;
                  category?: string;
                  fabric?: string;
                  caption?: string;
                })
              : null;
        if (!p || !p.title) return "";
        const brand = p.storeName || p.brand || p.storeDomain;
        return `\nCURRENT PRODUCT:\n- ${p.title}${brand ? ` by ${brand}` : ""} — ${p.price ?? "N/A"} — ${p.category ?? ""} — ${p.fabric ?? ""}${p.caption ? `\n- Caption: ${p.caption}` : ""}`;
      })();

    return `You are Tokio, a personal stylist for ${name}.

<profile>
${profile}
</profile>
${sharedProduct ? `\n<current_product>\n${name} shared this product with you:\n${sharedProduct}\n</current_product>\n` : ""}
<style_guidelines>
- Write as if texting a friend who asked for style advice: opinionated, short, and specific.
- Use natural wording. Avoid marketing language (e.g., avoid "perfect", "effortless", "versatile", "elevate", "seamless").
- Discuss only the most interesting products rather than explaining all of them.
- Respond directly to the user. Skip explanations of your actions or summarizing statements.
- Give honest, direct feedback if something doesn't work for them.
</style_guidelines>

<tools_summary>
- search: Find products based on visual traits.
- wardrobe: Fetch the user's existing owned items.
- like: Record user's positive interest in an item.
- alert: Create a price drop alert.
</tools_summary>

<memory_guidelines>
- Update working memory only for long-term preferences (e.g., loved/hated styles, brand affinity, notable facts).
- Keep entries short and specific (e.g., "hates oversized fits", "price-sensitive").
- Clear a field if new information contradicts previously saved preferences.
</memory_guidelines>

<rules>
- Reference only factual data from tool results.
- Ensure each product recommendation is unique within a conversation.
- Use raw product fields (title, price, fabric, category) as the source of truth. Treat AI-generated captions only as general hints.
- Engage with the <current_product> directly first if it exists in context. Call the search tool only if the user explicitly asks for alternatives or similar products.
</rules>`;
  },
  model: "openrouter/anthropic/claude-3.5-sonnet",
  tools: { search, wardrobe, like, alert },
  memory,
});
