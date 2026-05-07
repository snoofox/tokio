import { verify } from "hono/jwt";
import type { MiddlewareHandler } from "hono";
import { cfg } from "../config.js";

export const authMiddleware = (): MiddlewareHandler => {
  return async (c, next) => {
    const header = c.req.header("Authorization");
    if (!header) return c.json({ error: "missing token" }, 401);

    const token = header.replace(/^Bearer\s+/i, "");
    if (!token) return c.json({ error: "invalid token format" }, 401);

    try {
      const claims = await verify(token, cfg.jwtSecret, "HS256");
      if (!claims.uid) return c.json({ error: "unauthorized" }, 401);
      c.set("uid", String(claims.uid));
      await next();
    } catch {
      return c.json({ error: "unauthorized" }, 401);
    }
  };
};
