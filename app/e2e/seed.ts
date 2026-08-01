import { execSync } from "node:child_process";

export const E2E_API = process.env.E2E_API ?? "http://localhost:5002";
export const E2E_EMAIL = process.env.E2E_EMAIL ?? "e2e@tokio.test";
export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "e2epassword123";
export const E2E_NAME = process.env.E2E_NAME ?? "E2E Actor";

async function ensureUser(): Promise<void> {
  try {
    await fetch(`${E2E_API}/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: E2E_NAME,
        email: E2E_EMAIL,
        password: E2E_PASSWORD,
        age: 25,
        gender: "female",
        currency: "USD",
      }),
    });
  } catch {
    // backend not reachable yet; real login tests will surface it
  }
}

function pgContainer(): string {
  if (process.env.E2E_PG_CONTAINER) return process.env.E2E_PG_CONTAINER;
  try {
    const out = execSync("podman ps --format '{{.Names}} {{.Image}}'").toString();
    for (const line of out.split("\n")) {
      if (line.includes("pgvector")) return line.split(" ")[0];
    }
  } catch {
    // fall through to default
  }
  return "tokio_postgres_1";
}

function verifyUser(): void {
  const dbUser = process.env.E2E_PG_USER ?? "tokio";
  const dbName = process.env.E2E_PG_DB ?? "tokio";
  const container = pgContainer();
  const sql = `update users set verified=true where email='${E2E_EMAIL}'`;
  try {
    execSync(`podman exec ${container} psql -U ${dbUser} -d ${dbName} -c "${sql}"`, {
      stdio: "ignore",
    });
  } catch (err) {
    console.warn("[e2e] could not mark user verified:", err);
  }
}

export default async function globalSetup(): Promise<void> {
  await ensureUser();
  verifyUser();
}
