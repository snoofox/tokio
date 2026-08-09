import dotenv from "dotenv";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

process.env.APP_ENV = "dev";
const dir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(dir, "../../.env") });
dotenv.config();
