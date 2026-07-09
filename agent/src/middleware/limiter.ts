import type { MiddlewareHandler } from "hono";
import { sql } from "../db/postgres.js";
import { cfg } from "../config.js";

export const rateLimitMiddleware = (featureKey: string): MiddlewareHandler => {
  return async (c, next) => {
    const uid = parseInt(c.get("uid") as string, 10);
    if (isNaN(uid)) {
      if (cfg.isDebug)
        console.log(`[limiter] uid is NaN, returning 401. uid=${c.get("uid")}`);
      return c.json({ error: "unauthorized" }, 401);
    }

    const getMessage = (reason: "gated" | "quota_exceeded") => {
      switch (featureKey) {
        case "deep_search":
          return reason === "gated"
            ? {
                title: "Premium Feature",
                description:
                  "Deep search is exclusively available on premium plans. Upgrade to get access.",
              }
            : {
                title: "Search Limit Reached",
                description:
                  "You've reached your limit for deep searches. Wait until tomorrow or upgrade your plan.",
              };
        case "chat":
          return reason === "gated"
            ? {
                title: "Premium Feature",
                description:
                  "AI styling chat is exclusively available on premium plans. Upgrade to get access.",
              }
            : {
                title: "Chat Limit Reached",
                description:
                  "You've reached your limit for chat messages. Wait until tomorrow or upgrade your plan.",
              };
        default:
          return reason === "gated"
            ? {
                title: "Premium Feature",
                description:
                  "This feature is exclusively available on premium plans. Upgrade to get access.",
              }
            : {
                title: "Limit Reached",
                description:
                  "You've reached the usage limit for this feature. Wait until tomorrow or upgrade your plan.",
              };
      }
    };

    try {
      const feature = await getFeatureLimit(uid, featureKey);
      if (!feature || !feature.is_enabled) {
        if (cfg.isDebug)
          console.log(
            `[limiter] feature gated or missing, returning 402. uid=${uid}, featureKey=${featureKey}, is_enabled=${feature?.is_enabled}`,
          );
        return c.json(getMessage("gated"), 402);
      }

      const allowed = await consume(
        uid,
        feature.id,
        feature.limit,
        feature.reset_interval,
      );
      if (!allowed) {
        if (cfg.isDebug)
          console.log(
            `[limiter] quota exceeded, returning 402. uid=${uid}, featureKey=${featureKey}, limit=${feature.limit}, interval=${feature.reset_interval}`,
          );
        return c.json(getMessage("quota_exceeded"), 402);
      }

      await next();
    } catch (err) {
      if (cfg.isDebug)
        console.error("[limiter] rate limit internal error", err);
      return c.json({ error: "internal server error" }, 500);
    }
  };
};

async function getFeatureLimit(uid: number, featureKey: string) {
  const [row] = await sql`
    SELECT f.id, f.reset_interval, pl."limit", pl.is_enabled
    FROM features f
    JOIN plan_limits pl ON pl.feature_id = f.id
    WHERE f.key = ${featureKey}
      AND f.active = true
      AND f.deleted_at IS NULL
      AND pl.deleted_at IS NULL
      AND pl.plan_id = COALESCE(
        (SELECT plan_id FROM user_plans
         WHERE user_id = ${uid} AND status = 'active' AND current_period_end > NOW()
         AND deleted_at IS NULL
         ORDER BY current_period_end DESC
         LIMIT 1),
        (SELECT id FROM plans WHERE is_default = true AND active = true AND deleted_at IS NULL LIMIT 1)
      )
    LIMIT 1
  `;
  return row ?? null;
}

async function consume(
  uid: number,
  featureId: number,
  limit: string | number,
  interval: string,
): Promise<boolean> {
  const numLimit = Number(limit);

  return sql.begin(async (tx): Promise<boolean> => {
    const [usage] = await tx`
      INSERT INTO user_usages (user_id, feature_id, count, reset_at)
      VALUES (${uid}, ${featureId}, 0, NOW() - INTERVAL '1 day')
      ON CONFLICT (user_id, feature_id) DO UPDATE
      SET user_id = EXCLUDED.user_id
      RETURNING count, reset_at
    `;

    const expired = new Date() > new Date(usage.reset_at);
    const count = expired ? 0 : Number(usage.count);

    if (count >= numLimit) return false;

    const newCount = count + 1;
    const resetAt =
      count === 0 || expired ? nextReset(interval) : usage.reset_at;

    await tx`
      UPDATE user_usages
      SET count = ${newCount}, reset_at = ${resetAt}
      WHERE user_id = ${uid} AND feature_id = ${featureId}
    `;

    return true;
  });
}

function nextReset(interval: string): Date {
  const now = new Date();
  switch (interval) {
    case "never":
      return new Date(9999, 0, 1);
    default: // daily
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  }
}
