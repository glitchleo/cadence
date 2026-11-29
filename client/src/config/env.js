import { parseClientEnv } from "./env.schema.js";

const parsed = parseClientEnv(import.meta.env);

if (!parsed.ok) {
  console.error(parsed.errorMessage);
  throw new Error(parsed.errorMessage);
}

export const env = parsed.data;
