import type { MiddlewareHandler } from "hono";
import { sql } from "../db/postgres.js";
import { cfg } from "../config.js";

export const rateLimitMiddleware = (
  featureKey: string,
  options?: { mode?: "fixed" | "tokens" },
): MiddlewareHandler => {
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
      const mode = options?.mode || (featureKey === "chat" ? "tokens" : "fixed");
      const allowed =
        mode === "fixed"
          ? await spendCredits(uid, featureKey)
          : await checkBalance(uid, featureKey);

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

export async function checkBalance(
  uid: number,
  featureKey: string,
): Promise<boolean> {
  const [feat] = await sql`
    SELECT id
    FROM features
    WHERE key = ${featureKey} AND active = true AND deleted_at IS NULL
    LIMIT 1
  `;
  if (!feat) return false;

  const [wallet] = await sql`
    SELECT balance
    FROM wallets
    WHERE user_id = ${uid} AND deleted_at IS NULL
    LIMIT 1
  `;
  if (!wallet || Number(wallet.balance) <= 0) {
    return false;
  }
  return true;
}

export async function getTokensPerCredit(modelName?: string): Promise<number> {
  try {
    const [setting] = await sql`
      SELECT value FROM settings WHERE key = 'model_rates' AND deleted_at IS NULL LIMIT 1
    `;
    if (setting && setting.value) {
      try {
        const rates = JSON.parse(setting.value);
        if (
          modelName &&
          typeof rates[modelName] === "number" &&
          rates[modelName] > 0
        ) {
          return rates[modelName];
        }
        if (typeof rates["default"] === "number" && rates["default"] > 0) {
          return rates["default"];
        }
      } catch (e) {
        // Fallback to simple number parsing below
      }
    }

    const [simpleSetting] = await sql`
      SELECT value FROM settings WHERE key = 'tokens_per_credit' AND deleted_at IS NULL LIMIT 1
    `;
    if (simpleSetting && simpleSetting.value) {
      const val = Number(simpleSetting.value);
      if (val > 0) return val;
    }
  } catch (err) {
    console.error(
      "[limiter] error fetching tokens_per_credit from settings:",
      err,
    );
  }

  throw new Error(
    "Billing rate for model not configured in admin settings panel (model_rates or tokens_per_credit)",
  );
}

export async function spendTokens(
  uid: number,
  tokens: number,
  featureKey: string,
  modelName?: string,
): Promise<boolean> {
  if (!tokens || tokens <= 0) return true;

  const rate = await getTokensPerCredit(modelName);
  const rawCost = tokens / rate;
  let creditCost = Number(rawCost.toFixed(4));
  if (creditCost <= 0 && tokens > 0) {
    creditCost = 0.0001;
  }

  const metadata = JSON.stringify({
    tokens,
    model: modelName || "unknown",
  });

  return sql.begin(async (tx): Promise<boolean> => {
    const [wallet] = await tx`
      SELECT id, balance
      FROM wallets
      WHERE user_id = ${uid} AND deleted_at IS NULL
      FOR UPDATE
    `;

    if (!wallet) return false;

    await tx`
      UPDATE wallets
      SET balance = balance - ${creditCost}
      WHERE id = ${wallet.id}
    `;

    await tx`
      INSERT INTO transactions (user_id, delta, kind, ref, metadata, created_at, updated_at)
      VALUES (${uid}, ${-creditCost}, 'spend_tokens', ${featureKey}, ${metadata}::jsonb, NOW(), NOW())
    `;

    return true;
  });
}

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



