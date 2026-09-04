import "./env.js";
import { runEvals } from "@mastra/core/evals";
import { RequestContext } from "@mastra/core/request-context";
import { scenarios } from "./scenarios.js";
import { buildEvalAgent } from "./evalAgent.js";
import { searchRetryScorer, responseQualityScorer } from "./scorers.js";

const RETRY_THRESHOLD = 0.6;
const QUALITY_THRESHOLD = 0.55;

const only = process.env.SCENARIO;
const targetScenarios = only
  ? scenarios.filter((s) => s.id === only)
  : scenarios;

function header(s: string) {
  const w = process.stdout.columns ? Math.min(process.stdout.columns, 100) : 100;
  const pad = Math.max(0, Math.floor((w - s.length - 2) / 2));
  console.log(`\n${"=".repeat(pad)} ${s} ${"=".repeat(pad)}`);
}

async function main() {
  if (!process.env.OPENROUTER_API_KEY) {
    console.error(
      "OPENROUTER_API_KEY is not set in the environment or .env — the judge and agent can't reach the model.",
    );
    process.exit(2);
  }

  header("Tokio agent eval — search-retry & grounding");
  let allPassed = true;

  for (const sc of targetScenarios) {
    const agent = buildEvalAgent(sc.script, sc.keywordIndex);
    const ctx = new RequestContext();
    for (const [k, v] of Object.entries(sc.context)) ctx.set(k, v);

    const res = await runEvals({
      target: agent,
      targetOptions: {
        providerOptions: {
          openrouter: {
            provider: { only: ["deepinfra"] },
            reasoning: { effort: "high" },
          },
        },
      },
      data: [
        {
          input: sc.input,
          requestContext: ctx,
          groundTruth: { ...sc.expect, script: sc.script, keywordIndex: sc.keywordIndex },
        },
      ],
      scorers: [
        { scorer: searchRetryScorer, threshold: RETRY_THRESHOLD },
        { scorer: responseQualityScorer, threshold: QUALITY_THRESHOLD },
      ],
      onItemComplete: ({ item, targetResult, scorerResults }) => {
        const out = scorerResults as Record<string, { score: number; reason?: string }>;
        console.log(`\n[${sc.id}] ${sc.name}`);
        console.log(`  input: ${item.input}`);
        const text = (targetResult as { messages?: unknown[]; text?: string });
        const msgs = text?.messages;
        const parts = Array.isArray(msgs)
          ? msgs.flatMap((m) => {
              const c = (m as { content?: { parts?: unknown[] } }).content;
              return (c?.parts ?? [])
                .map((p) => (p as { type?: string; text?: string })?.text ?? "")
                .filter(Boolean);
            })
          : [];
        const s = text?.text;
        const joined = parts.join(" ").slice(0, 220);
        const shown = (s || joined || "(none)").slice(0, 260);
        console.log(`  final: ${shown}`);
        const agg = targetResult as {
          reasoningText?: string;
          usage?: { reasoningTokens?: number };
          totalUsage?: { reasoningTokens?: number };
        };
        const reasoningTokens =
          agg.totalUsage?.reasoningTokens ?? agg.usage?.reasoningTokens ?? 0;
        if (agg.reasoningText) {
          const preview = agg.reasoningText.replace(/\s+/g, " ").trim();
          console.log(
            `  reasoning: ${preview.length} chars, ${reasoningTokens} tokens — ${preview.slice(0, 220)}`,
          );
        } else {
          console.log(`  reasoning: none (${reasoningTokens} reasoning tokens)`);
        }
        for (const [k, v] of Object.entries(out)) {
          const s = typeof v?.score === "number" ? v.score.toFixed(2) : "n/a";
          console.log(`  ${k}: ${s} — ${v?.reason ?? ""}`);
        }
      },
    });

    const failed = res.thresholdResults?.filter((t) => !t.passed) ?? [];
    console.log(
      `  => verdict ${res.verdict}${failed.length ? ` — failed: ${failed.map((f) => f.id).join(", ")}` : ""}`,
    );
    allPassed &&= !failed.length;
  }

  header(allPassed ? "ALL SCENARIOS PASSED" : "SOME SCENARIOS BELOW THRESHOLD");
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
