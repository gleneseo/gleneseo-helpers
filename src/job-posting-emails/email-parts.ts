/**
 * A Job posting email split into its headers and its body
 */
interface EmailParts {
  /** Each header's value, keyed by its name in lowercase */
  readonly headers: ReadonlyMap<string, string>;
  /** The text the sender's parser reads */
  readonly body: string;
}

export type { EmailParts };
