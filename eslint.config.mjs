// @ts-check

import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import importX from "eslint-plugin-import-x";
import vitest from "@vitest/eslint-plugin";
import tsdoc from "eslint-plugin-tsdoc";
import tseslint from "typescript-eslint";

export default defineConfig(
  {
    ignores: [
      "dist/**",
      ".coverage/**",
      ".eslint/**",
      ".data/**",
      ".workmux/**",
      "vitest.config.ts",
      "commitlint.config.js",
      ".sandcastle/main.ts",
    ],
  },
  {
    files: ["**/*.{js,ts}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    plugins: {
      "import-x": importX,
      tsdoc,
    },
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
    rules: {
      curly: ["error", "all"],
      "tsdoc/syntax": "error",
      "import-x/exports-last": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "ExportNamedDeclaration[declaration!=null]",
          message:
            "Don't export inline. Define it first, then export it separately (e.g. `export { name };`) at the bottom of the file.",
        },
        {
          selector: "ExportDefaultDeclaration[declaration.type!='Identifier']",
          message:
            "Don't export the default value inline. Define it first, then `export default name;` at the bottom of the file.",
        },
        // `vitest/valid-title` doesn't recognise the `@effect/vitest` variants, so check them here.
        // These selectors live in this block, which applies to every file, on purpose: a
        // `tests/**` block would replace this whole rule and drop the export selectors above
        {
          selector:
            "CallExpression[callee.object.name='it'][callee.property.name=/^(effect|live|scoped|scopedLive)$/][arguments.0.type='Literal'][arguments.0.value!=/^should /]",
          message: 'Test labels must start with "should".',
        },
        {
          selector:
            "CallExpression[callee.object.object.name='it'][callee.object.property.name=/^(effect|live|scoped|scopedLive)$/][arguments.0.type='Literal'][arguments.0.value!=/^should /]",
          message: 'Test labels must start with "should".',
        },
        // PROTOTYPE: CODING_STANDARDS.md rule 12, no article before an error tag
        {
          selector:
            "CallExpression[callee.object.name='it'][callee.property.name=/^(effect|live|scoped|scopedLive)$/][arguments.0.type='Literal'][arguments.0.value=/fail with (a|an|the) [A-Z][A-Za-z]*Error\\b/]",
          message:
            'Name the error by its tag with no article: "should fail with FolderSearchError", not "should fail with a FolderSearchError".',
        },
        {
          selector:
            "CallExpression[callee.object.object.name='it'][callee.object.property.name=/^(effect|live|scoped|scopedLive)$/][arguments.0.type='Literal'][arguments.0.value=/fail with (a|an|the) [A-Z][A-Za-z]*Error\\b/]",
          message:
            'Name the error by its tag with no article: "should fail with FolderSearchError", not "should fail with a FolderSearchError".',
        },
      ],
    },
  },
  {
    files: ["tests/**/*.ts"],
    plugins: { vitest },
    settings: { vitest: { vitestImports: ["@effect/vitest"] } },
    rules: {
      "vitest/valid-title": [
        "error",
        {
          mustMatch: {
            it: ["^should ", 'Test labels must start with "should"'],
            test: ["^should ", 'Test labels must start with "should"'],
          },
          // PROTOTYPE: CODING_STANDARDS.md rule 12, no article before an error tag
          mustNotMatch: {
            it: [
              "fail with (a|an|the) [A-Z][A-Za-z]*Error\\b",
              "Name the error by its tag with no article",
            ],
            test: [
              "fail with (a|an|the) [A-Z][A-Za-z]*Error\\b",
              "Name the error by its tag with no article",
            ],
          },
        },
      ],
    },
  },
  // PROTOTYPE: the fixture marks each title it expects to be flagged with a disable
  // comment, so an unused one means the rule missed a title
  {
    files: ["tests/prototype/**/*.ts"],
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
);
