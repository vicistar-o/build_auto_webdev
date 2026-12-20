import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import reactPlugin from "eslint-plugin-react";
import unusedImportsPlugin from "eslint-plugin-unused-imports";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "supabase",
      "supabase/**"
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: {
        ...globals.browser,
        ...globals.node,
        React: "writable", // React is global in JSX files (React 17+)
        DynamicRecord: "readonly",
        DynamicValue: "readonly",
        __APP_BUILD_ID__: "readonly",
      },
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    settings: {
      react: {
        version: "18.3",
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      react: reactPlugin,
      "unused-imports": unusedImportsPlugin,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",

      // Fast Refresh - disabled globally to avoid false positives on legitimate exports
      "react-refresh/only-export-components": "off",

      // Import & Scope Integrity
      "no-duplicate-imports": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-redeclare": "error",
      "no-undef": ["error", { typeof: true }],
      "no-use-before-define": "off",
      "@typescript-eslint/no-use-before-define": [
        "error",
        {
          functions: false,
          classes: true,
          variables: true,
          allowNamedExports: false,
          enums: true,
          typedefs: true,
          ignoreTypeReferences: true,
        },
      ],

      // Unused Imports & Variables
      "unused-imports/no-unused-imports": "error",
      "unused-imports/no-unused-vars": [
        "error",
        {
          vars: "all",
          varsIgnorePattern: "^_",
          args: "after-used",
          argsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],

      // String & Rebranding Safety
      "no-template-curly-in-string": "error",

      // React DOM & Component Safety
      "react/jsx-key": ["error", { checkFragmentShorthand: true, checkKeyMustBeforeSpread: true }],
      "react/jsx-no-duplicate-props": "error",
      "react/no-danger-with-children": "error",
      "react/void-dom-elements-no-children": "error",
      "react/jsx-no-comment-textnodes": "error",
      "react/no-children-prop": "error",
      "react/no-unknown-property": ["error", { ignore: ["cmdk-input-wrapper"] }],
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",

      // JavaScript Logic & Control Flow Traps
      "eqeqeq": ["error", "always", { null: "ignore" }],
      "no-self-compare": "error",
      "no-fallthrough": "error",
      "no-cond-assign": ["error", "except-parens"],
      "no-unreachable": "error",
      "no-unsafe-optional-chaining": "error",
      "no-async-promise-executor": "error",
      "no-constant-condition": ["error", { checkLoops: false }],
      "use-isnan": "error",
      "valid-typeof": "error",
      "@typescript-eslint/no-non-null-asserted-optional-chain": "error",

      // TypeScript Typing (keep any as warn)
      "@typescript-eslint/no-explicit-any": "warn",

      // Supabase Realtime Channel Safety
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='channel'] > Literal",
          message: "Do not pass a static string literal to .channel(). Realtime channels must use dynamic instance/user IDs or unique suffixes (e.g. `topic:${id}` or `topic_${Math.random().toString(36).slice(2)}`) to prevent Supabase 'cannot add postgres_changes callbacks after subscribe' crashes."
        }
      ],
    },
  },
  {
    files: ["tailwind.config.ts"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  }
);