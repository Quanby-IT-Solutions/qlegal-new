import { env } from "@/env"

/** T-015: Admin → Notarized Documents. Off hides the nav item and 404s the pages. */
export function documentRevisionsEnabled(): boolean {
	return env.NEXT_PUBLIC_QSIGN_DOCUMENT_REVISIONS_ENABLED === "true"
}
