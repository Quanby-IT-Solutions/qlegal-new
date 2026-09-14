import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

/**
 * Who may create the DocOnChain project, assign signers, and plot fields.
 * - Active session: ENP or assigned secretary (existing behavior)
 * - Confirmed (pre-meeting): assigned secretary only — so parties only Sign Document once live
 */
export async function canPrepareMeetingSigning(input: {
	appointmentStatus: string
	actorUserId: string
	enpUserId: string
}): Promise<boolean> {
	if (input.appointmentStatus === "in_session") return true
	if (input.appointmentStatus !== "confirmed") return false
	return secretaryCanActForEnp(input.actorUserId, input.enpUserId)
}
