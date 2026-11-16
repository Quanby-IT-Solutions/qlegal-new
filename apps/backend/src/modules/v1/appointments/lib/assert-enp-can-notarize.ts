import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export const ENP_CANNOT_NOTARIZE_MESSAGE =
	"This professional offers consultations only and can't be booked for notarization. Choose an ENP, or book a consultation instead."

/**
 * Only a certified ENP can be booked for notarization: `certificateStatus === "certified"`, the
 * same rule `appointments.create` has always applied. There is deliberately no commission
 * certificate, Roll No./NPN or commission-expiry check here, so ENPs who joined through an invite
 * link and legacy ENPs keep working. A profile that is not certified (a lawyer who only finished
 * the course, a revoked ENP) is refused, and so is an unknown id: a notarization booking needs a
 * real, certified ENP row.
 *
 * The public page `/u/{userId}` hides the Notarization tab for a lawyer, but a client can build
 * the URL by hand, so the server refuses it too.
 */
export async function assertEnpCanNotarize(enpUserId: string): Promise<void> {
	const [row] = await db
		.select({ certificateStatus: enpProfiles.certificateStatus })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	if (row?.certificateStatus !== "certified") {
		throw new ORPCError("BAD_REQUEST", { message: ENP_CANNOT_NOTARIZE_MESSAGE })
	}
}
