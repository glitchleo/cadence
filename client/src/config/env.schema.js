import { z } from "zod";

export const clientEnvSchema = z.object({
  MODE: z.enum(["development", "production", "test"]).default("development"),

  VITE_APP_NAME: z
    .string()
    .trim()
    .min(1, "VITE_APP_NAME cannot be empty")
    .default("Cadence"),

  VITE_API_URL: z
    .url(
      "VITE_API_URL must be a valid URL (e.g., http://localhost:3000/api/v1)",
    )
    .refine(
      (val) => val.startsWith("http://") || val.startsWith("https://"),
      "VITE_API_URL must start with http:// or https://",
    )
    .transform((val) => val.replace(/\/+$/, "")),
});

export function parseClientEnv(rawEnv = {}) {
  const result = clientEnvSchema.safeParse(rawEnv);

  if (!result.success) {
    const formattedErrors = result.error.issues.map(
      (issue) => `  - ${issue.path.join(".") || "ENV"}: ${issue.message}`,
    );

    return {
      ok: false,
      errorMessage: `Invalid client environment configuration:\n${formattedErrors.join("\n")}`,
    };
  }

  return {
    ok: true,
    data: Object.freeze(result.data),
  };
}
