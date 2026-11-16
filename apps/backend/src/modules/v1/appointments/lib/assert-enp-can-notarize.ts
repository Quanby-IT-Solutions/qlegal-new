import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { buildDirectoryKindSelect } from "./directory-search-filters"

export const ENP_CANNOT_NOTARIZE_MESSAGE =
	"This professional offers consultations only and can't be booked for notarization. Choose an ENP, or book a consultation instead."

/**
 * Only a commissioned ENP can be booked for notarization.
 *
 * "ENP" is the directory's own definition (`buildDirectoryKindSelect`: an approved commission
 * certificate, a Roll No. and NPN, an unexpired commission, and a commission status that is not
 * blocked), not the course certificate: a lawyer has the course certificate and still cannot
 * notarize. The public page `/u/{userId}` hides the Notarization tab for a lawyer, but a client can
 * build the URL by hand, so the server refuses it too.
 *
 * An unknown id is refused the same way: a notarization booking needs a real ENP row.
 */
export async function assertEnpCanNotarize(enpUserId: string): Promise<void> {
	const [row] = await db
		.select({ kind: buildDirectoryKindSelect() })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	if (row?.kind !== "enp") {
		throw new ORPCError("BAD_REQUEST", { message: ENP_CANNOT_NOTARIZE_MESSAGE })
	}
}
