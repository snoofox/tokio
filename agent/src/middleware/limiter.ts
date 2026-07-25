import type { MiddlewareHandler } from "hono";
import { sql } from "../db/postgres.js";
import { cfg } from "../config.js";

export const rateLimitMiddleware = (featureKey: string): MiddlewareHandler => {
  return async (c, next) => {
    const uid = Number(c.get("uid"));
    if (!Number.isInteger(uid) || uid <= 0) {
      if (cfg.isDebug)
        console.log(
          `[limiter] uid is invalid, returning 401. uid=${c.get("uid")}`,
        );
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
      console.error("[limiter] rate limit internal error", err);
      return c.json({ error: "internal server error" }, 500);
    }
  };
};

export async function spendCreditsTx(
  tx: any,
  uid: number,
  featureKey: string,
): Promise<boolean> {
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

  if (!wallet || Number(wallet.balance) < Number(feat.cost_per_use)) {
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
}

export async function spendCredits(
  uid: number,
  featureKey: string,
): Promise<boolean> {
  return sql.begin((tx) => spendCreditsTx(tx, uid, featureKey));
}

export async function refundCredits(
  uid: number,
  featureKey: string,
): Promise<boolean> {
  return sql.begin(async (tx): Promise<boolean> => {
    const [feat] = await tx`
      SELECT id, cost_per_use
      FROM features
      WHERE key = ${featureKey} AND deleted_at IS NULL
      LIMIT 1
    `;

    if (!feat) return false;

    const [wallet] = await tx`
      SELECT id, balance
      FROM wallets
      WHERE user_id = ${uid} AND deleted_at IS NULL
      FOR UPDATE
    `;

    if (!wallet) return false;

    await tx`
      UPDATE wallets
      SET balance = balance + ${feat.cost_per_use}
      WHERE id = ${wallet.id}
    `;

    await tx`
      INSERT INTO transactions (user_id, delta, kind, ref, created_at, updated_at)
      VALUES (${uid}, ${feat.cost_per_use}, 'refund', ${featureKey}, NOW(), NOW())
    `;

    return true;
  });
}



