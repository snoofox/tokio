import { cfg } from "../config.js";
import postgres from "postgres";

const connectionString = cfg.db.url;
export const sql = postgres(connectionString);
