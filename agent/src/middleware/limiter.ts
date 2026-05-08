import type { MiddlewareHandler } from "hono";
import { sql } from "../db/postgres.js";

export async function getRemainingCount(
  uid: number,
  featureKey: string,
): Promise<number> {
  const planId = await getUserPlanId(uid);
  const feature = (
    await sql`SELECT id FROM features WHERE key = ${featureKey} AND active = true LIMIT 1`
  )[0];
  if (!feature) return 0;

  const limitRow = (
    await sql`SELECT "limit" FROM plan_feature_limits WHERE plan_id = ${planId} AND feature_id = ${feature.id} LIMIT 1`
  )[0];
  if (!limitRow) return 0;

  const numLimit = Number(limitRow.limit);
  if (numLimit === -1) return -1;

  const usage = (
    await sql`SELECT count, reset_at FROM user_feature_usages WHERE user_id = ${uid} AND feature_id = ${feature.id} LIMIT 1`
  )[0];
  if (!usage) return numLimit;

  const count = new Date() > new Date(usage.reset_at) ? 0 : Number(usage.count);
  return Math.max(0, numLimit - count);
}

export const rateLimitMiddleware = (featureKey: string): MiddlewareHandler => {
  return async (c, next) => {
    const uid = parseInt(c.get("uid") as string, 10);
    if (isNaN(uid)) return c.json({ error: "unauthorized" }, 401);

    try {
      const planId = await getUserPlanId(uid);
      const feature = (
        await sql`SELECT id, reset_interval FROM features WHERE key = ${featureKey} AND active = true LIMIT 1`
      )[0];
      if (!feature) return c.json({ error: "Feature not found" }, 400);

      const limitRow = (
        await sql`SELECT "limit" FROM plan_feature_limits WHERE plan_id = ${planId} AND feature_id = ${feature.id} LIMIT 1`
      )[0];
      if (!limitRow) {
        return c.json(
          { error: "Feature not available on your current plan", remaining: 0 },
          403,
        );
      }

      const remaining = await checkAndIncrement(
        uid,
        feature.id,
        limitRow.limit,
        feature.reset_interval,
      );
      if (remaining < 0)
        return c.json(
          { error: "Daily chat limit exceeded", remaining: 0 },
          429,
        );

      c.set("remaining", remaining);
      await next();
    } catch (err) {
      console.error("rate limit failed", err);
      return c.json({ error: "internal server error" }, 500);
    }
  };
};

async function getUserPlanId(uid: number): Promise<number> {
  const sub = (
    await sql`
    SELECT plan_id FROM user_subscriptions
    WHERE user_id = ${uid} AND status = 'active' AND current_period_end > NOW()
    LIMIT 1
  `
  )[0];
  if (sub) return sub.plan_id;

  const def = (
    await sql`SELECT id FROM subscription_plans WHERE is_default = true AND active = true LIMIT 1`
  )[0];
  if (!def) throw new Error("no default plan");
  return def.id;
}

async function checkAndIncrement(
  uid: number,
  featureId: number,
  limit: string | number,
  interval: string,
): Promise<number> {
  const usage = (
    await sql`SELECT count, reset_at FROM user_feature_usages WHERE user_id = ${uid} AND feature_id = ${featureId} LIMIT 1`
  )[0];
  const numLimit = Number(limit);

  if (!usage) {
    const resetAt = nextReset(interval);
    await sql`INSERT INTO user_feature_usages (user_id, feature_id, count, reset_at) VALUES (${uid}, ${featureId}, 1, ${resetAt})`;
    return numLimit === -1 ? -1 : numLimit - 1;
  }

  const count = new Date() > new Date(usage.reset_at) ? 0 : Number(usage.count);
  if (numLimit !== -1 && count >= numLimit) return -1;

  const newCount = count + 1;
  const resetAt = count === 0 ? nextReset(interval) : usage.reset_at;
  await sql`UPDATE user_feature_usages SET count = ${newCount}, reset_at = ${resetAt} WHERE user_id = ${uid} AND feature_id = ${featureId}`;
  return numLimit === -1 ? -1 : numLimit - newCount;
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
