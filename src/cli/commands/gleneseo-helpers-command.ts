import { Effect } from "effect";
import { type CliError, Command } from "effect/cli";
import handleGleneseoHelpersCommand from "../command-handlers/handle-gleneseo-helpers-command.js";
import handleGmailAuthorizeCommand from "../command-handlers/handle-gmail-authorize-command.js";
import handleGmailCommand from "../command-handlers/handle-gmail-command.js";
import handleGmailLabelCommand from "../command-handlers/handle-gmail-label-command.js";
import handleJobPostingsCommand from "../command-handlers/handle-job-postings-command.js";
import handleParseJobPostingEmailCommand from "../command-handlers/handle-parse-job-posting-email-command.js";
import handleParseJobPostingsFolderCommand from "../command-handlers/handle-parse-job-postings-folder-command.js";
import handleValidateJobPostingsCommand from "../command-handlers/handle-validate-job-postings-command.js";
import handleValidatePreferencesCommand from "../command-handlers/handle-validate-preferences-command.js";
import printAnimatedBanner from "../print-animated-banner.js";
import gmailAuthorizeCommand from "./gmail-authorize-command.js";
import gmailCommand from "./gmail-command.js";
import gmailLabelCommand from "./gmail-label-command.js";
import jobPostingsCommand from "./job-postings-command.js";
import parseJobPostingEmailCommand from "./parse-job-posting-email-command.js";
import parseJobPostingsFolderCommand from "./parse-job-postings-folder-command.js";
import validateJobPostingsCommand from "./validate-job-postings-command.js";
import validatePreferencesCommand from "./validate-preferences-command.js";
import packageJson from "../../../package.json" with { type: "json" };

// Every subcommand handler's Effect, so `help` can declare what running any of
// them may fail with or need
type HandlerEffect =
  | ReturnType<typeof handleJobPostingsCommand>
  | ReturnType<typeof handleGmailCommand>
  | ReturnType<typeof handleGmailAuthorizeCommand>
  | ReturnType<typeof handleGmailLabelCommand>
  | ReturnType<typeof handleParseJobPostingEmailCommand>
  | ReturnType<typeof handleParseJobPostingsFolderCommand>
  | ReturnType<typeof handleValidatePreferencesCommand>
  | ReturnType<typeof handleValidateJobPostingsCommand>;

const helpCommand = Command.make(
  "help",
  {},
  // The return type annotation breaks the type-inference cycle with
  // `gleneseoHelpersCommand`, which is declared below and referenced in the
  // body.
  (): Effect.Effect<
    void,
    Effect.Error<HandlerEffect> | CliError.CliError,
    Effect.Services<HandlerEffect> | Command.Environment
  > =>
    printAnimatedBanner.pipe(
      Effect.andThen(
        Command.runWith(gleneseoHelpersCommand, {
          version: packageJson.version,
        })(["--help"]),
      ),
    ),
).pipe(Command.withDescription("Show the application help"));

const gleneseoHelpersCommand = Command.make("gleneseo-helpers", {}, () =>
  handleGleneseoHelpersCommand(),
).pipe(
  Command.withDescription("A collection of Gleneseo helper commands"),
  Command.withSubcommands([
    gmailCommand,
    gmailAuthorizeCommand,
    gmailLabelCommand,
    jobPostingsCommand,
    parseJobPostingEmailCommand,
    parseJobPostingsFolderCommand,
    validatePreferencesCommand,
    validateJobPostingsCommand,
    helpCommand,
  ]),
);

export default gleneseoHelpersCommand;
