import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { ESLint } from "eslint";
import { defineConfig } from "eslint/config";
import { createBoundaryConfigs } from "../eslint.boundaries.js";

const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: true,
  overrideConfig: defineConfig([
    {
      files: ["src/**/*.{js,jsx}"],
      languageOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
    },
    ...createBoundaryConfigs({ features: ["auth", "goals"] }),
  ]),
});

async function getBoundaryErrors(relativeFilePath, code) {
  const filePath = path.resolve(process.cwd(), relativeFilePath);
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter(
    (msg) => msg.ruleId === "no-restricted-imports",
  );
}

describe("ESLint 10 Unidirectional Architectural Boundaries", () => {
  it("1. allows shared modules to import from other shared modules", async () => {
    const errors = await getBoundaryErrors(
      "src/lib/api-client.js",
      `import { env } from '@/config/env';\nexport const base = env.VITE_API_URL;`,
    );
    assert.equal(errors.length, 0);
  });

  it("2. blocks shared modules from importing @/features or @/app", async () => {
    const errors = await getBoundaryErrors(
      "src/components/StatusBadge.jsx",
      [
        `import { App } from '@/app/App';`,
        `import { LoginForm } from '@/features/auth/components/LoginForm';`,
      ].join("\n"),
    );
    assert.equal(errors.length, 2);
    assert.match(errors[0].message, /cannot import from @\/app/i);
    assert.match(errors[1].message, /cannot import from @\/features/i);
  });

  it("3. blocks shared modules from sneaking upward via relative imports", async () => {
    const errors = await getBoundaryErrors(
      "src/components/StatusBadge.jsx",
      [
        `import { App } from '../app/App';`,
        `import { GoalCard } from '../features/goals/components/GoalCard';`,
      ].join("\n"),
    );
    assert.equal(errors.length, 2);
  });

  it("4. allows a feature to import from shared and from inside itself", async () => {
    const errors = await getBoundaryErrors(
      "src/features/auth/components/LoginForm.jsx",
      [
        `import { StatusBadge } from '@/components/StatusBadge';`,
        `import { useAuth } from '@/features/auth/hooks/useAuth';`,
        `import { validateEmail } from '../utils/validateEmail';`,
      ].join("\n"),
    );
    assert.equal(errors.length, 0);
  });

  it("5. blocks a feature from importing @/app (even with per-feature isolation active)", async () => {
    const errors = await getBoundaryErrors(
      "src/features/auth/components/LoginForm.jsx",
      `import { App } from '@/app/App';`,
    );
    assert.equal(errors.length, 1);
    assert.match(errors[0].message, /cannot import from @\/app/i);
  });

  it("6. blocks cross-feature imports via @/ alias (including prefix collisions)", async () => {
    const errors = await getBoundaryErrors(
      "src/features/auth/components/LoginForm.jsx",
      [
        `import { GoalCard } from '@/features/goals/components/GoalCard';`,
        `import { AdminPanel } from '@/features/auth-admin/AdminPanel';`,
      ].join("\n"),
    );
    assert.equal(errors.length, 2);
    assert.match(
      errors[0].message,
      /feature "auth" cannot import from another feature/i,
    );
    assert.match(
      errors[1].message,
      /feature "auth" cannot import from another feature/i,
    );
  });

  it("7. blocks cross-feature imports via sneaky relative paths", async () => {
    const errors = await getBoundaryErrors(
      "src/features/auth/components/LoginForm.jsx",
      `import { GoalCard } from '../../goals/components/GoalCard';`,
    );
    assert.equal(errors.length, 1);
    assert.match(errors[0].message, /relative imports/i);
  });

  it("8. allows the app layer to import from shared, any feature, and app", async () => {
    const errors = await getBoundaryErrors(
      "src/app/App.jsx",
      [
        `import { env } from '@/config/env';`,
        `import { StatusBadge } from '@/components/StatusBadge';`,
        `import { LoginForm } from '@/features/auth/components/LoginForm';`,
        `import { GoalList } from '@/features/goals/components/GoalList';`,
        `import { AppProvider } from '@/app/provider';`,
      ].join("\n"),
    );
    assert.equal(errors.length, 0);
  });
});
