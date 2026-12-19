import { SchemaIssue } from "effect";

const formatter = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * One way in which a value fails a schema, located by the keys and indexes
 * leading from the root of the value to the part it concerns
 */
interface SchemaIssueEntry {
  /** The keys and indexes leading to the part; empty for the root itself */
  readonly path: readonly PropertyKey[];
  /** What is wrong with the part */
  readonly message: string;
}

/**
 * Lists every leaf of a schema issue tree with its path and message
 *
 * @param issue - The issue a failed decode reported
 * @returns One entry per leaf, in the order the schema reports them
 */
const listSchemaIssues = (
  issue: SchemaIssue.Issue,
): readonly SchemaIssueEntry[] =>
  // The formatter is typed with Standard Schema's issue, whose path is
  // optional and may hold segment objects, but it always builds the path from
  // the issue tree's property keys, so every issue has one made of keys only
  formatter(issue).issues as readonly SchemaIssueEntry[];

export type { SchemaIssueEntry };
export default listSchemaIssues;
