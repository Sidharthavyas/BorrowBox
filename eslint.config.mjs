import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const legacyEffectFiles = [
  "src/features/list/ListItemScreen.tsx",
  "src/features/listing/ListingDetailScreen.tsx",
  "src/features/messages/ThreadScreen.tsx",
  "src/features/people/OwnerScreen.tsx",
  "src/features/profile/SavedScreen.tsx",
  "src/features/request/RequestScreen.tsx",
  "src/features/request/RequestStatusScreen.tsx",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  // These loading-state effects predate Trust & Safety V1.
  // Keep the rule enabled globally and downgrade it only here.
  {
    files: legacyEffectFiles,
    rules: {
      "react-hooks/set-state-in-effect": "warn",
    },
  },

  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "patch/**", "backups/**"]),
]);

export default eslintConfig;
