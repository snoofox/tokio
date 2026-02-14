import { serve } from "@hono/node-server";
import { Hono } from "hono";
import {
  type HonoBindings,
  type HonoVariables,
  MastraServer,
} from "@mastra/hono";
import { mastra } from "./mastra/index.js";
import dotenv from "dotenv";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

if (process.env.APP_ENV !== "production") {
  dotenv.config({ path: join(__dirname, "../../../.env") });
  dotenv.config();
} else {
  console.log("Running in production mode, skipping .env loading");
}

import { cors } from "hono/cors";

const app = new Hono<{ Bindings: HonoBindings; Variables: HonoVariables }>();
app.use(
  "*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["POST", "GET", "OPTIONS"],
  }),
);

const server = new MastraServer({ app, mastra });
await server.init();

app.get("/", (c) => {
  return c.text("Hello Hono!");
});

if (!process.env.PORT) {
  console.error("PORT environment variable is not set");
  process.exit(1);
}

const port = parseInt(process.env.PORT);

serve(
  {
    fetch: app.fetch,
    port: port,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`);
  },
);
