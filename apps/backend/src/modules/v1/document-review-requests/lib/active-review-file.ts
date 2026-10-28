import { isNull, type SQL } from "drizzle-orm"

import { documentReviewRequestFiles } from "@repo/db/schema"

/** Soft-removed files stay stored but leave quote, list, and register reads. */
export function activeReviewFileSql(): SQL {
	return isNull(documentReviewRequestFiles.removedAt)
}
