import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      enabled: false,
      provider: "v8",
      thresholds: {
        "100": true,
      },
      reporter: [["text", { skipFull: true }], "html", "clover", "json"],
      include: ["src"],
      exclude: [
        "dist",
        "src/index.ts",
        "src/gmail/gmail-api.ts",
        "src/google/google-api.ts",
        "src/cli/commands/gleneseo-helpers-command.ts",
        "src/cli/commands/gmail-authorize-command.ts",
        "src/cli/commands/gmail-command.ts",
        "src/cli/commands/gmail-label-command.ts",
        "src/cli/commands/job-postings-command.ts",
        "src/cli/commands/parse-job-posting-email-command.ts",
        "src/cli/commands/parse-job-postings-folder-command.ts",
        "src/cli/commands/validate-preferences-command.ts",
        "src/cli/commands/validate-job-postings-command.ts",
        "src/cli/commands/helpers/credentials-flag.ts",
        "src/cli/commands/helpers/quiet-flag.ts",
        "src/cli/commands/helpers/timeout-flag.ts",
        "src/cli/commands/helpers/token-flag.ts",
      ],
      reportsDirectory: ".coverage",
    },
  },
});
