import type { UserProfile } from "@repo/contracts"

import { isConsultationOnlyPurpose } from "@/features/profile/lib/account-role-badge"
import { isNotarialCredentialsComplete } from "@/features/profile/lib/notarial-credentials-complete"

/**
 * True when Send Quote must stop and ask the ENP to finish notarial credentials
 * (MCLE, ULAS, and the rest of the certificate fields) before opening the quote dialog.
 *
 * Consultation quotes never print a notarial certificate, so they skip this gate —
 * matching `assertEnpCommissionAllowsNotarialActs` on the server.
 */
export function needsNotarialCredentialsForQuote(
	profile: UserProfile | undefined,
	appointmentPurpose: string | null | undefined
): boolean {
	if (!profile || profile.role !== "enp") return false
	if (isConsultationOnlyPurpose(appointmentPurpose)) return false
	return !isNotarialCredentialsComplete(profile)
}
