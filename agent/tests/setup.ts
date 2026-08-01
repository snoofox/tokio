import { sign } from "hono/jwt";

export const TEST_JWT_SECRET = "testsecretkey12345678901234567890";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://tokio:tokio@localhost:5432/tokio_test";
process.env.JWT_SECRET = process.env.JWT_SECRET || TEST_JWT_SECRET;
process.env.APP_ENV = "test";

export async function generateTestToken(uid = "test-user-123"): Promise<string> {
  return await sign(
    {
      uid,
      iss: "tokio",
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    process.env.JWT_SECRET || TEST_JWT_SECRET,
    "HS256"
  );
}
