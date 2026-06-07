import type { MiddlewareHandler } from "hono";
import { sql } from "../db/postgres.js";

export const rateLimitMiddleware = (featureKey: string): MiddlewareHandler => {
  return async (c, next) => {
    const uid = parseInt(c.get("uid") as string, 10);
    if (isNaN(uid)) return c.json({ error: "unauthorized" }, 401);

    try {
      const feature = await getFeatureLimit(uid, featureKey);
      if (!feature)
        return c.json(
          { error: "Feature not available on your current plan" },
          403,
        );

      const status = await checkAndIncrement(
        uid,
        feature.id,
        feature.limit,
        feature.reset_interval,
      );
      if (status < 0)
        return c.json({ error: "Daily chat limit exceeded" }, 429);

      await next();
    } catch (err) {
      console.error("rate limit failed", err);
      return c.json({ error: "internal server error" }, 500);
    }
  };
};

async function getFeatureLimit(uid: number, featureKey: string) {
  const [row] = await sql`
    SELECT f.id, f.reset_interval, pfl."limit"
    FROM features f
    JOIN plan_feature_limits pfl ON pfl.feature_id = f.id
    WHERE f.key = ${featureKey}
      AND f.active = true
      AND pfl.plan_id = COALESCE(
        (SELECT plan_id FROM user_subscriptions
         WHERE user_id = ${uid} AND status = 'active' AND current_period_end > NOW()
         LIMIT 1),
        (SELECT id FROM subscription_plans WHERE is_default = true AND active = true LIMIT 1)
      )
    LIMIT 1
  `;
  return row ?? null;
}

async function checkAndIncrement(
  uid: number,
  featureId: number,
  limit: string | number,
  interval: string,
): Promise<number> {
  const numLimit = Number(limit);

  return sql.begin(async (tx): Promise<number> => {
    const [usage] = await tx`
      SELECT count, reset_at FROM user_feature_usages
      WHERE user_id = ${uid} AND feature_id = ${featureId}
      FOR UPDATE
    `;

    const expired = usage && new Date() > new Date(usage.reset_at);
    const count = !usage || expired ? 0 : Number(usage.count);

    if (count >= numLimit) return -1;

    const newCount = count + 1;
    const resetAt =
      count === 0 || expired ? nextReset(interval) : usage.reset_at;

    if (!usage) {
      await tx`
        INSERT INTO user_feature_usages (user_id, feature_id, count, reset_at)
        VALUES (${uid}, ${featureId}, ${newCount}, ${resetAt})
      `;
    } else {
      await tx`
        UPDATE user_feature_usages
        SET count = ${newCount}, reset_at = ${resetAt}
        WHERE user_id = ${uid} AND feature_id = ${featureId}
      `;
    }

    return numLimit - newCount;
  });
}

function nextReset(interval: string): Date {
  const now = new Date();
  switch (interval) {
    case "weekly":
      return new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + (7 - now.getDay()),
      );
    case "monthly":
      return new Date(now.getFullYear(), now.getMonth() + 1, 1);
    case "never":
      return new Date(9999, 0, 1);
    default: // daily
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  }
}
