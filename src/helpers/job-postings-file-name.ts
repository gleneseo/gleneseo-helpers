import { Schema } from "effect";

/**
 * The name of a Job postings file, without its folder
 */
const JobPostingsFileName = Schema.NonEmptyString.pipe(
  Schema.brand("JobPostingsFileName"),
);

export default JobPostingsFileName;
