import type FileTimestamp from "../helpers/file-timestamp.js";
import JobPostingsFileName from "../helpers/job-postings-file-name.js";
import type ParsedPosting from "../job-posting-emails/parsed-posting.js";

/** The Flags that each get a Flag file, in the order the files are written */
const FLAGS = [
  "lowSalary",
  "hybrid",
  "remote",
  "inOffice",
  "outOfState",
  "inStateTooFar",
  "ignoredTitle",
  "blacklisted",
] as const;

/** One Job postings file to write */
interface PlannedJobPostingsFile {
  /** The file's name, without its folder */
  readonly fileName: typeof JobPostingsFileName.Type;
  /** The Parsed postings it holds, in their combined order */
  readonly postings: readonly ParsedPosting[];
}

/**
 * Tells whether a Parsed posting is Eligible, as job-tracking's `is_eligible`
 * does: never when it is Blacklisted, has an ignored title or a low salary;
 * otherwise always when it is remote, and else only when it is neither out of
 * state nor in state too far
 *
 * @param posting - The Parsed posting
 * @returns Whether it is Eligible
 */
const isEligible = (posting: ParsedPosting) =>
  !posting.blacklisted &&
  !posting.ignoredTitle &&
  !posting.lowSalary &&
  (posting.remote || (!posting.outOfState && !posting.inStateTooFar));

/**
 * Lists the Job postings files of an Output directory, in the order
 * job-tracking writes them: the file with every Parsed posting, one Flag file
 * per Flag, then the Eligible file. Every file is listed, even when it holds
 * no Parsed postings.
 *
 * @param postings - Every Parsed posting, combined in email order
 * @param timestamp - The timestamp shared by the files' names
 * @returns The files, each with its name and Parsed postings
 */
const planJobPostingsFiles = (
  postings: readonly ParsedPosting[],
  timestamp: typeof FileTimestamp.Type,
): readonly PlannedJobPostingsFile[] => [
  {
    fileName: JobPostingsFileName.make(`job-postings-${timestamp}.json`),
    postings,
  },
  ...FLAGS.map((flag) => ({
    fileName: JobPostingsFileName.make(
      `job-postings-${flag}-${timestamp}.json`,
    ),
    postings: postings.filter((posting) => posting[flag]),
  })),
  {
    fileName: JobPostingsFileName.make(
      `job-postings-eligible-${timestamp}.json`,
    ),
    postings: postings.filter(isEligible),
  },
];

export default planJobPostingsFiles;
