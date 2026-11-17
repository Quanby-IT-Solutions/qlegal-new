import { ORPCError } from "@orpc/server"
import { eq } from "drizzle-orm"

import { enpProfiles } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

/**
 * What a frozen notarization says, to the ENP, the client and guests alike. It never mentions a
 * revocation or its reason: the client and guests are not told why.
 */
export const NOTARIZATION_UNAVAILABLE_MESSAGE =
	"Notarization is unavailable for this appointment right now. Contact support."

type AppointmentLike = {
	enpUserId: string | null
	appointmentPurpose?: string | null
	kind?: string | null
}

/**
 * Consultations are never frozen, and neither are legacy commission-hearing rooms (the ENA sits
 * in the client slot). Everything else is notarial work.
 */
export function isNotarialAppointment(apt: Pick<AppointmentLike, "appointmentPurpose" | "kind">) {
	return (
		(apt.appointmentPurpose ?? "notarization") !== "consultation" &&
		apt.kind !== "commission_hearing"
	)
}

/**
 * Fresh read of the assigned ENP's commission certificate: approved, right now. Not the session
 * role, not a cached badge. `revoked`, `pending` (a revoked certificate's replacement under
 * review), `rejected` and `none` all freeze notarial work.
 */
export async function isEnpCommissionCertificateApproved(
	enpUserId: string | null | undefined
): Promise<boolean> {
	if (!enpUserId) return false
	const [row] = await db
		.select({ status: enpProfiles.commissionCertificateStatus })
		.from(enpProfiles)
		.where(eq(enpProfiles.userId, enpUserId))
		.limit(1)
	return row?.status === "approved"
}

/** `true` when this appointment's notarial work is frozen (T-007, Ken D4). */
export async function isAppointmentNotarizationFrozen(apt: AppointmentLike): Promise<boolean> {
	if (!isNotarialAppointment(apt)) return false
	return !(await isEnpCommissionCertificateApproved(apt.enpUserId))
}

/**
 * The freeze, checked against the **assigned** ENP whoever calls: the client accepting a quote or
 * paying, a guest signing, the ENP sealing. Room admission uses `isAppointmentNotarizationFrozen`
 * so the lobby can answer with its own state instead of an error.
 *
 * It only ever blocks notarization. A consultation passes untouched, so a lawyer whose
 * certificate was revoked keeps every consultation.
 */
export async function assertAppointmentNotarizationNotFrozen(apt: AppointmentLike): Promise<void> {
	if (await isAppointmentNotarizationFrozen(apt)) {
		throw new ORPCError("FORBIDDEN", { message: NOTARIZATION_UNAVAILABLE_MESSAGE })
	}
}
