import { eq } from "drizzle-orm"

import { documentReviewRequestFiles } from "@repo/db/schema"

import type { db } from "@/common/database/database.client"

/**
 * RON-216: a Certified True Copy's own pages are the unchanged ENB copy (its original seal,
 * header logos and page labels included). The ENP signs and seals only the generated
 * Certification of True Copy page, whose signature field the system places, so no field may be
 * plotted on the copy's pages and the frame must not be stamped on them again.
 */
export const CTC_COPY_PAGES_LOCKED_MESSAGE =
	"A Certified True Copy takes no plotted fields. Your signature and seal go on the Certification of True Copy page automatically."

/** True when any field sits on the copy's own pages (1..contentPageCount). */
export function fieldsTouchCtcCopyPages(
	fields: ReadonlyArray<{ page: number }>,
	contentPageCount: number
): boolean {
	return fields.some(field => field.page <= contentPageCount)
}

/** True when this QuickSign project certifies a Certified True Copy. */
export async function isCtcQuicksignProject(
	x: Pick<typeof db, "select">,
	quicksignProjectId: string
): Promise<boolean> {
	const [file] = await x
		.select({ notarizationType: documentReviewRequestFiles.notarizationType })
		.from(documentReviewRequestFiles)
		.where(eq(documentReviewRequestFiles.quicksignProjectId, quicksignProjectId))
		.limit(1)
	return file?.notarizationType === "copy_certification"
}
