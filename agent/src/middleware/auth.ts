import { verify } from "hono/jwt";
import type { MiddlewareHandler } from "hono";
import { cfg } from "../config.js";

const WWW_AUTH = `Bearer error="invalid_token"`;

export const authMiddleware = (): MiddlewareHandler => {
  return async (c, next) => {
    const header = c.req.header("Authorization");
    if (!header) {
      c.header("WWW-Authenticate", WWW_AUTH);
      return c.json({ error: "missing token" }, 401);
    }
    const token = header.replace(/^Bearer\s+/i, "");
    if (!token) {
      c.header("WWW-Authenticate", WWW_AUTH);
      return c.json({ error: "invalid token format" }, 401);
    }
    try {
      const claims = await verify(token, cfg.jwtSecret, "HS256");
      if (!claims.uid) {
        c.header("WWW-Authenticate", WWW_AUTH);
        return c.json({ error: "unauthorized" }, 401);
      }
      c.set("uid", String(claims.uid));
      await next();
    } catch {
      c.header("WWW-Authenticate", WWW_AUTH);
      return c.json({ error: "unauthorized" }, 401);
    }
  };
};
