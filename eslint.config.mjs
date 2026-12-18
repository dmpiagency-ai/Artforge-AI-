import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/dist-web/**",
      "**/.expo/**",
      "**/.expo-verify-dist/**",
      "**/coverage/**",
      "**/*.d.ts",
      ".emulator-data/**"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { "prefer": "type-imports", "fixStyle": "inline-type-imports" }
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }
      ]
    }
  },
  {
    files: ["apps/mobile/*.config.js"],
    languageOptions: {
      globals: {
        module: "readonly",
        require: "readonly",
        __dirname: "readonly"
      }
    },
    rules: {
      "@typescript-eslint/no-require-imports": "off"
    }
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly"
      }
    }
  },
  {
    files: ["packages/shared/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": ["@artforge/backend*", "@artforge/web*", "*/apps/*"],
              "message": "packages/shared must remain pure and cannot depend on apps/*."
            },
            {
              "group": ["@google/genai*", "firebase-admin*", "firebase*"],
              "message": "packages/shared must contain only pure TypeScript and Zod contracts."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["apps/web/**/*.ts", "apps/web/**/*.tsx", "apps/mobile/**/*.ts", "apps/mobile/**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": ["@artforge/backend*", "*/apps/backend/*"],
              "message": "Client apps cannot import backend modules directly; use @artforge/shared contracts."
            },
            {
              "group": ["@google/genai*", "@google-cloud/*", "firebase-admin*"],
              "message": "Zero client-side AI SDK or server admin SDK imports are permitted in web/mobile clients."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["apps/backend/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": ["@artforge/web*", "*/apps/web/*"],
              "message": "apps/backend cannot import frontend modules from apps/web."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["apps/backend/src/engines/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": ["@google/genai*", "**/providers/google/**", "**/providers/deterministic/**", "**/providers/anthropic/**"],
              "message": "Engines must depend exclusively on hexagonal provider interfaces, never concrete AI SDKs or adapters."
            }
          ]
        }
      ]
    }
  }
);
