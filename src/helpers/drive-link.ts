import { Schema } from "effect";

/**
 * The link that opens a Google Drive file or folder in a browser, as the
 * Drive API returns it in `webViewLink`
 */
const DriveLink = Schema.NonEmptyString.pipe(Schema.brand("DriveLink"));

export default DriveLink;
