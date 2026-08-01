import { verify } from "hono/jwt";
import type { MiddlewareHandler } from "hono";
import { cfg } from "../config.js";

const WWW_AUTH = `Bearer error="invalid_token"`;

export const authMiddleware = (): MiddlewareHandler => {
  return async (c, next) => {
    const header = c.req.header("Authorization");
    if (!header) {
      if (cfg.isDebug) console.log("[auth] missing Authorization header, returning 401");
      c.header("WWW-Authenticate", WWW_AUTH);
      return c.json({ error: "missing token" }, 401);
    }
    const token = header.replace(/^Bearer\s+/i, "");
    if (!token) {
      if (cfg.isDebug) console.log("[auth] empty token after stripping Bearer, returning 401");
      c.header("WWW-Authenticate", WWW_AUTH);
      return c.json({ error: "invalid token format" }, 401);
    }
    try {
      const claims = await verify(token, cfg.jwtSecret, {
        alg: "HS256",
        iss: "tokio",
      });
      if (!claims.uid) {
        if (cfg.isDebug) console.log("[auth] token verified but missing uid, returning 401");
        c.header("WWW-Authenticate", WWW_AUTH);
        return c.json({ error: "unauthorized" }, 401);
      }
      c.set("uid", String(claims.uid));
      await next();
    } catch (err) {
      if (cfg.isDebug) console.log("[auth] token verification failed, returning 401", err);
      c.header("WWW-Authenticate", WWW_AUTH);
      return c.json({ error: "unauthorized" }, 401);
    }
  };
};
