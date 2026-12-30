import type { Path } from "effect";
import FilePath from "./file-path.js";

/**
 * Joins path segments into one {@link FilePath}
 *
 * @param path - The `Path` service that joins them
 * @param segments - The segments, the first of them a non-empty path
 * @returns The joined path
 */
const joinFilePath = (
  path: Path.Path,
  ...segments: readonly [typeof FilePath.Type, ...string[]]
) => FilePath.make(path.join(...segments));

export default joinFilePath;
