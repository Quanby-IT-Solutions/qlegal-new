import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { buildDirectoryKindSelect } from "./directory-search-filters"

export const ENP_CANNOT_NOTARIZE_MESSAGE =
	"This professional offers consultations only and can't be booked for notarization. Choose an ENP, or book a consultation instead."

/**
 * Only a certified ENP can be booked for notarization.
 *
 * Two conditions, both required:
 * - `certificateStatus === "certified"`, the rule `appointments.create` has always applied; and
 * - the profile is an ENP by the app's one definition, `buildDirectoryKindSelect` (an approved
 *   commission certificate, a Roll No. and NPN, an unexpired commission, and a commission status
 *   that is not blocked). The same predicate drives the directory's lawyer listing, the public
 *   page's lawyer-only offers and, in TypeScript, `resolveAccountRoleBadge`.
 *
 * `certificate_status` alone is not enough: the certification course sets it for lawyers too. ENPs
 * who predate the commission certificate flow were backfilled to `approved` by migration
 * `20261116230000_backfill_legacy_enp_commission_certificate_approved`, and `promoteUserToEnp`
 * now sets it, so they keep working.
 *
 * An unknown id is refused the same way: a notarization booking needs a real ENP row.
 */
export async function assertEnpCanNotarize(enpUserId: string): Promise<void> {
	const [row] = await db
		.select({
			certificateStatus: enpProfiles.certificateStatus,
			kind: buildDirectoryKindSelect(),
		})
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	if (row?.certificateStatus !== "certified" || row.kind !== "enp") {
		throw new ORPCError("BAD_REQUEST", { message: ENP_CANNOT_NOTARIZE_MESSAGE })
	}
}
