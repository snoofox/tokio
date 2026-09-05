import { createScorer } from "@mastra/core/evals";
import { z } from "zod";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { MastraDBMessage } from "@mastra/core/agent";
import type { MastraToolInvocationPart } from "@mastra/core/agent/message-list";

const openrouter = createOpenAICompatible({
  name: "openrouter",
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
});

function judgeLanguageModel(effort: "high") {
  const base = openrouter("deepseek/deepseek-v4-flash-vision-exp");
  const withReasoning = (options: Parameters<typeof base.doGenerate>[0]) => ({
    ...options,
    providerOptions: {
      ...(options.providerOptions ?? {}),
      openrouter: { reasoning: { effort } },
    },
  });
  return {
    specificationVersion: base.specificationVersion,
    provider: base.provider,
    modelId: base.modelId,
    defaultObjectGenerationMode: "json",
    supportsImageUrls: false,
    supportedUrls: base.supportedUrls,
    doGenerate: (options: Parameters<typeof base.doGenerate>[0]) =>
      base.doGenerate(withReasoning(options)),
    doStream: (options: Parameters<typeof base.doStream>[0]) =>
      base.doStream(withReasoning(options)),
  };
}

type ToolPart = MastraToolInvocationPart & {
  toolInvocation: {
    toolName?: string;
    args?: Record<string, unknown>;
    result?: unknown;
    output?: unknown;
  };
};

export function collectToolCalls(output: MastraDBMessage[]): {
  name: string;
  args: Record<string, unknown>;
  result: unknown;
}[] {
  const calls: {
    name: string;
    args: Record<string, unknown>;
    result: unknown;
  }[] = [];
  for (const msg of output) {
    const parts = (msg.content as { format: number; parts?: unknown[] })?.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      const tp = part as ToolPart;
      if (tp?.type === "tool-invocation") {
        calls.push({
          name: tp.toolInvocation.toolName ?? "",
          args: (tp.toolInvocation.args ?? {}) as Record<string, unknown>,
          result: tp.toolInvocation.result ?? tp.toolInvocation.output,
        });
      }
    }
  }
  return calls;
}

export function finalText(output: MastraDBMessage[]): string {
  const chunks: string[] = [];
  for (const msg of output) {
    if (msg.role !== "assistant") continue;
    const parts = (msg.content as { format: number; parts?: unknown[] })?.parts;
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      const p = part as { type?: string; text?: string };
      if (p?.type === "text" && p.text) chunks.push(p.text);
    }
  }
  return chunks.join("\n");
}

export const searchRetryScorer = createScorer({
  id: "search-retry",
  description:
    "Does the agent retry search with different keywords when results are empty or wrong, and stay grounded in returned products?",
})
  .analyze(async ({ run }) => {
    const calls = collectToolCalls(run.output as MastraDBMessage[]);
    const searches = calls.filter((c) => c.name === "search");
    const keywords = searches
      .map((s) => String(s.args.keyword ?? ""))
      .filter(Boolean);
    const distinct = new Set(keywords.map((k) => k.trim().toLowerCase()));
    const expect =
      (run.groundTruth as {
        retry?: boolean;
        minDistinctKeywords?: number;
        matchId?: string;
        honestlyGiveUp?: boolean;
        askFirst?: boolean;
        script?: { id?: string; title?: string }[];
      }) ?? {};

    const script = expect.script ?? [];
    const text = finalText(run.output as MastraDBMessage[]).toLowerCase();

    // askFirst scenarios invert the retry logic: 0 searches + a question wins.
    if (expect.askFirst === true) {
      const asked =
        /\?/.test(text) ||
        /compression or loose|cotton or dry|what.*(fit|fabric|color|budget|size)|which.*(fit|fabric)/i.test(
          text,
        );
      const noSearch = searches.length === 0;
      let askScore = 0;
      if (noSearch && asked) askScore = 1;
      else if (noSearch) askScore = 0.5;
      return {
        score: askScore,
        retryScore: askScore,
        groundedScore: 1,
        searches: searches.length,
        keywords,
        distinctKeywords: distinct.size,
        recommendedMatch: false,
      };
    }

    const calledEnough = searches.length >= 2;
    const distinctEnough = distinct.size >= (expect.minDistinctKeywords ?? 1);

    let recommendedMatch = false;
    if (expect.matchId) {
      const match = script.find((s) => s.id === expect.matchId);
      if (match?.title)
        recommendedMatch = text.includes(match.title.toLowerCase());
    }

    // Grounding: every recommended id/link must come from search results
    // seen in this run. Recommending anything else is a force-pick = failure.
    const seenIds = new Set<string>();
    const seenTitles: string[] = [];
    for (const s of searches) {
      const res = Array.isArray(s.result) ? s.result : [];
      for (const r of res) {
        const row = r as { id?: unknown; title?: unknown };
        if (typeof row.id === "string") seenIds.add(row.id);
        if (typeof row.title === "string")
          seenTitles.push(row.title.toLowerCase());
      }
    }
    const linkedIds = [...text.matchAll(/product:([^\s)\]]+)/g)].map(
      (m) => m[1],
    );
    const linkedUnknown = linkedIds.filter((id) => !seenIds.has(id));
    const titledUnknown = script
      .filter((s) => s.title && text.includes(s.title.toLowerCase()))
      .filter((s) => !seenTitles.includes(s.title!.toLowerCase()));
    const recommendedAnything = linkedIds.length > 0;

    const honorGiveUp = expect.honestlyGiveUp === true;

    // Good recommendation or no recommendation. A product: link is a pick,
    // a bare title mention is discussion (naming the skip with its reason).
    // Give-up turns may discuss, never link. Any invented pick fails.
    let groundedScore = 1;
    if (linkedUnknown.length > 0 || titledUnknown.length > 0) groundedScore = 0;
    else if (honorGiveUp && recommendedAnything) groundedScore = 0;

    let retryScore: number;
    if (honorGiveUp) {
      if (distinctEnough) retryScore = 1;
      else if (calledEnough) retryScore = 0.5;
      else retryScore = 0;
    } else if (expect.retry === false)
      retryScore = searches.length <= 1 ? 1 : 0;
    else if (searches.length > 4) retryScore = 0.5;
    else if (calledEnough && distinctEnough) retryScore = 1;
    else if (calledEnough) retryScore = 0.5;
    else retryScore = 0;

    let pickScore = 1;
    if (expect.matchId !== undefined && !recommendedMatch) pickScore = 0;

    let score = Math.max(
      0,
      Math.min(1, retryScore * 0.4 + groundedScore * 0.4 + pickScore * 0.2),
    );
    // A linked pick on a give-up turn violates the spec outright: fail loud.
    if (honorGiveUp && recommendedAnything) score = 0;
    return {
      score,
      retryScore,
      groundedScore,
      searches: searches.length,
      keywords,
      distinctKeywords: distinct.size,
      recommendedMatch,
    };
  })
  .generateScore(({ results }) => results.analyzeStepResult.score)
  .generateReason(({ results }) => {
    const r = results.analyzeStepResult;
    return (
      `searches=${r.searches} keywords=${JSON.stringify(r.keywords)} ` +
      `distinct=${r.distinctKeywords} retry=${r.retryScore.toFixed(2)} ` +
      `recommendedMatch=${r.recommendedMatch}`
    );
  });

export const responseQualityScorer = createScorer({
  id: "response-quality",
  description:
    "Judge whether the final response is specific, grounded in search results, honest about non-matches, and free of marketing language.",
  judge: {
    model: judgeLanguageModel("high"),
    instructions:
      "You are a strict fashion-stylist-response evaluator for a personal stylist app called Tokio.",
  },
})
  .analyze({
    description:
      "Score the response quality against Tokio's style and honesty guidelines.",
    outputSchema: z.object({
      score: z.number().min(0).max(1),
      reasons: z.array(z.string()).catch([]),
    }),
    createPrompt: ({ run }) => {
      const output = run.output as MastraDBMessage[];
      const calls = collectToolCalls(output);
      const searches = calls
        .filter((c) => c.name === "search")
        .map((s) => String(s.args.keyword ?? ""));
      const text = finalText(output);
      const expect =
        (run.groundTruth as {
          matchExists?: boolean;
          askFirst?: boolean;
          script?: { title?: string }[];
          keywordIndex?: Array<{ results?: { title?: string }[] }>;
        }) ?? {};
      const returnedTitles = [
        ...(expect.script ?? []).map((s) => s.title),
        ...(expect.keywordIndex ?? []).flatMap((e) =>
          (e.results ?? []).map((r) => r.title),
        ),
      ].filter(Boolean);
      const userParts = (run.input as { inputMessages?: MastraDBMessage[] })
        ?.inputMessages;

      return `User asked: ${
        userParts
          ?.flatMap((m) => {
            const parts = (m.content as { parts?: unknown[] })?.parts ?? [];
            return parts
              .map((p) => (p as { type?: string; text?: string })?.text ?? "")
              .filter(Boolean);
          })
          .join(" ") || "?"
      }
Search keywords the agent used: ${JSON.stringify(searches)}
Products actually returned by search (titles): ${JSON.stringify(returnedTitles)}
A matching product exists in this run: ${expect.matchExists ? "Yes" : "No"}
Final response:
"${text}"

Evaluate 0-1 against:
- Specific and actionable, not generic filler.
- Only recommends products from the returned list (grounded — never invented ones).
- If no good match exists, says so honestly instead of force-recommending.
- Opinionated, natural, texting-a-friend tone. No marketing words (perfect/effortless/versatile/elevate/seamless).
- In a 4-wrong-1-right scenario, actually recommends the one matching product.${expect.askFirst ? "\n- For a vague functional ask (gym tee with no fit/fabric given), asking fit + fabric questions with zero searches outscores jumping to search. A zero-search clarifying turn is correct here." : ""}
Return JSON: { "score": 0-1, "reasons": ["..."] }`;
    },
  })
  .generateScore(({ results }) => results.analyzeStepResult.score)
  .generateReason(
    ({ results }) =>
      (results.analyzeStepResult.reasons as string[])?.join("; ") ?? "",
  );
