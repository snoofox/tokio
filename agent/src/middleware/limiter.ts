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

    try {
      const allowed = await spendCredits(uid, featureKey);
      if (!allowed) {
        if (cfg.isDebug)
          console.log(
            `[limiter] not enough credits, returning 402. uid=${uid}, featureKey=${featureKey}`,
          );

        return c.json(
          {
            title: "Not Enough Credits",
            description:
              "You don't have enough credits for this action. Please top up your balance.",
          },
          402,
        );
      }

      await next();
    } catch (err) {
      if (cfg.isDebug)
        console.error("[limiter] rate limit internal error", err);
      return c.json({ error: "internal server error" }, 500);
    }
  };
};

async function spendCredits(uid: number, featureKey: string): Promise<boolean> {
  return sql.begin(async (tx): Promise<boolean> => {
    const [feat] = await tx`
      SELECT id, cost_per_use
      FROM features
      WHERE key = ${featureKey} AND active = true AND deleted_at IS NULL
      LIMIT 1
    `;

    if (!feat) return false;

    const [wallet] = await tx`
      SELECT id, balance
      FROM wallets
      WHERE user_id = ${uid} AND deleted_at IS NULL
      FOR UPDATE
    `;

    if (!wallet || wallet.balance < feat.cost_per_use) {
      return false;
    }

    await tx`
      UPDATE wallets
      SET balance = balance - ${feat.cost_per_use}
      WHERE id = ${wallet.id}
    `;

    await tx`
      INSERT INTO transactions (user_id, delta, kind, ref, created_at, updated_at)
      VALUES (${uid}, ${-feat.cost_per_use}, 'spend', ${featureKey}, NOW(), NOW())
    `;

    return true;
  });
}
