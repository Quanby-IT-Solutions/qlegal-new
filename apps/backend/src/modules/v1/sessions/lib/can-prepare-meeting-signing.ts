import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

/**
 * Booking statuses in which the appointment's own ENP may prepare a meeting document
 * before the session: create the signing project, assign signers and place fields.
 * Matches the qsign placement rule, so the ENP can fully prep without a secretary.
 */
export const ENP_PRE_SESSION_PREP_STATUSES: readonly string[] = ["pending", "confirmed"]

/**
 * Who may create the signing project, assign signers, and plot fields.
 * - In session: the ENP or an assigned secretary (callers check who manages signing).
 * - Confirmed (pre-session): an assigned secretary.
 * - Pending or confirmed (pre-session): the appointment's ENP, only where the caller
 *   opts in with `enpPreSession` (signing project and signer assignment). DocOnChain
 *   plotting keeps the old rule, because completing a DocOnChain plot emails signing links.
 * - Never once the appointment has ended, been declined or cancelled.
 * Preparing never changes the appointment status, so it never starts the session.
 */
export async function canPrepareMeetingSigning(
	input: {
		appointmentStatus: string
		actorUserId: string
		enpUserId: string
	},
	options?: { enpPreSession?: boolean }
): Promise<boolean> {
	if (input.appointmentStatus === "in_session") return true
	if (input.actorUserId === input.enpUserId) {
		return (
			options?.enpPreSession === true &&
			ENP_PRE_SESSION_PREP_STATUSES.includes(input.appointmentStatus)
		)
	}
	if (input.appointmentStatus !== "confirmed") return false
	return secretaryCanActForEnp(input.actorUserId, input.enpUserId)
}

/** Shown when signing prep is refused for the appointment's status. */
export const MEETING_SIGNING_PREP_WINDOW_MESSAGE =
	"Signing can be prepared by the ENP while the booking is pending or confirmed, by an assigned secretary once it is confirmed, and by either during the session. Not after it is completed, declined or cancelled."
