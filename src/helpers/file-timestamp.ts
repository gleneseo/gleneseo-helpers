import { Schema } from "effect";

/**
 * The timestamp in the names of the Job postings files of one run, as
 * job-tracking writes it: `YYYY-MM-DD-HH-MM-SS`
 */
const FileTimestamp = Schema.String.check(
  Schema.isPattern(/^\d{4}(?:-\d{2}){5}$/u),
).pipe(Schema.brand("FileTimestamp"));

export default FileTimestamp;
