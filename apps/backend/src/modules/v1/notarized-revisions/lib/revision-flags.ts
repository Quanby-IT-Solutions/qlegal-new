import { env } from "@/config/env.config"

/** QSIGN_DOCUMENT_REVISIONS_ENABLED (default false). Off: every T-015 route answers 404. */
export function isDocumentRevisionsEnabled(): boolean {
	return env.QSIGN_DOCUMENT_REVISIONS_ENABLED === "true"
}

/** QSIGN_STAMP_TEXT_FIELDS (default true): baseline for revision diffs / older snapshots. Live seals always stamp text/date. */
export function isStampTextFieldsEnabled(): boolean {
	return env.QSIGN_STAMP_TEXT_FIELDS !== "false"
}
