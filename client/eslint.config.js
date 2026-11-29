import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";
import { createBoundaryConfigs } from "./eslint.boundaries.js";

const reactHooksRecommended =
  reactHooks.configs.flat?.recommended ??
  reactHooks.configs["recommended-latest"];

export default defineConfig([
  globalIgnores(["dist", "coverage"]),

  {
    name: "cadence/client-source",
    files: ["src/**/*.{js,jsx}"],
    extends: [
      js.configs.recommended,
      reactHooksRecommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: "latest",
        ecmaFeatures: { jsx: true },
        sourceType: "module",
      },
    },
    rules: {
      "no-unused-vars": ["error", { varsIgnorePattern: "^[A-Z_]" }],
    },
  },

  {
    name: "cadence/node-tooling-and-tests",
    files: ["*.config.js", "eslint.*.js", "tests/**/*.js"],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
      sourceType: "module",
    },
  },

  ...createBoundaryConfigs(),
]);
