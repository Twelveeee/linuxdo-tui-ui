import js from "@eslint/js";

export default [
  {
    ignores: ["linuxdo-tui.user.js", "node_modules/**", "test-results/**", "playwright-report/**"]
  },
  js.configs.recommended,
  {
    files: ["src/**/*.js", "tests/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        document: "readonly",
        window: "readonly",
        MutationObserver: "readonly",
        Node: "readonly",
        HTMLElement: "readonly",
        HTMLInputElement: "readonly",
        InputEvent: "readonly",
        CustomEvent: "readonly",
        getComputedStyle: "readonly",
        AbortController: "readonly",
        URL: "readonly",
        console: "readonly",
        __TUI_CSS__: "readonly"
      }
    },
    rules: {
      "no-console": ["error", { "allow": ["warn", "error"] }]
    }
  },
  {
    files: ["scripts/**/*.mjs", "*.config.js"],
    languageOptions: {
      globals: { process: "readonly", Buffer: "readonly", console: "readonly", document: "readonly" }
    }
  },
  {
    files: ["tests/**/*.js"],
    languageOptions: {
      globals: {
        describe: "readonly", it: "readonly", expect: "readonly", beforeEach: "readonly",
        afterEach: "readonly", vi: "readonly", history: "readonly", localStorage: "readonly",
        sessionStorage: "readonly", KeyboardEvent: "readonly"
      }
    }
  }
];
