import fs from "node:fs";
import path from "node:path";

export const SHARED_FOLDERS = ["components", "config", "hooks", "lib", "utils"];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function discoverFeatures(
  featuresDir = path.resolve(process.cwd(), "src/features"),
) {
  if (!fs.existsSync(featuresDir)) {
    return [];
  }

  return fs
    .readdirSync(featuresDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();
}

const APP_RESTRICTION_PATTERNS = [
  {
    group: ["@/app", "@/app/**"],
    message:
      "Boundary violation: lower layers cannot import from @/app. Flow must stay unidirectional (shared -> features -> app).",
  },
  {
    regex: "^(?:\\.\\./)+app(?:/|$)",
    message: "Boundary violation: relative imports cannot climb into src/app.",
  },
];

export function createSharedBoundaryConfig() {
  return {
    name: "cadence/boundary-shared-layer",
    files: [`src/{${SHARED_FOLDERS.join(",")}}/**/*.{js,jsx}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...APP_RESTRICTION_PATTERNS,
            {
              group: ["@/features", "@/features/**"],
              message:
                "Boundary violation: shared modules cannot import from @/features. Pass data via props or move reusable logic into shared.",
            },
            {
              regex: "^(?:\\.\\./)+features(?:/|$)",
              message:
                "Boundary violation: shared modules cannot use relative imports to reach src/features.",
            },
          ],
        },
      ],
    },
  };
}

export function createFeaturesFallbackConfig() {
  return {
    name: "cadence/boundary-features-fallback",
    files: ["src/features/**/*.{js,jsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [...APP_RESTRICTION_PATTERNS],
        },
      ],
    },
  };
}

export function createFeatureIsolationConfig(featureName, allFeatures) {
  const escapedFeature = escapeRegex(featureName);
  const otherFeatures = allFeatures.filter((name) => name !== featureName);
  const blockedRelativeTargets = ["features", ...otherFeatures].map(
    escapeRegex,
  );

  return {
    name: `cadence/boundary-feature-${featureName}`,
    files: [`src/features/${featureName}/**/*.{js,jsx}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...APP_RESTRICTION_PATTERNS,
            {
              regex: `^@/features(?:/(?!${escapedFeature}(?:/|$)).+)?$`,
              message: `Boundary violation: feature "${featureName}" cannot import from another feature. Compose features in src/app/ or promote shared code into shared.`,
            },
            {
              regex: `^(?:\\.\\./)+(?:${blockedRelativeTargets.join("|")})(?:/|$)`,
              message: `Boundary violation: feature "${featureName}" cannot use relative imports to escape into another feature.`,
            },
          ],
        },
      ],
    },
  };
}

export function createBoundaryConfigs({
  featuresDir = path.resolve(process.cwd(), "src/features"),
  features = discoverFeatures(featuresDir),
} = {}) {
  return [
    createSharedBoundaryConfig(),
    createFeaturesFallbackConfig(),
    ...features.map((featureName) =>
      createFeatureIsolationConfig(featureName, features),
    ),
  ];
}
