import { eq, inArray, sql } from "drizzle-orm"

import { appointments, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	preSignedInvitedPartyEmailsFromSigningDetails,
	reviewFileSigningDetailsForAppointmentFile,
} from "./review-file-signing-mode"

type SigningDetailsParty = { partyIndex?: number; signingStatus?: string | null }

/**
 * QSign pre-signed documents: the users who already signed the uploaded PDF.
 *
 * - The booking client (party 0), unless the review marked them Unsigned (`to_sign`).
 * - Invited parties on the review that are not Unsigned.
 *
 * Witnesses and extra principals added later (IEN review, meeting assign) are not on the
 * upload, so they sign live in QSign and need placed fields. The ENP is never included.
 */
export async function loadQsignPreSignedPartyUserIds(
	appointmentId: string,
	documentFileId: string
): Promise<Set<string>> {
	const result = new Set<string>()
	const [apt] = await db
		.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!apt) return result

	const details = await reviewFileSigningDetailsForAppointmentFile(appointmentId, documentFileId)
	const parties = (details as { parties?: SigningDetailsParty[] } | null)?.parties
	const bookingParty = Array.isArray(parties)
		? parties.find((party, index) => (party?.partyIndex ?? index) === 0)
		: undefined
	const clientUserId = apt.clientUserId?.trim()
	if (clientUserId && clientUserId !== apt.enpUserId && bookingParty?.signingStatus !== "to_sign") {
		result.add(clientUserId)
	}

	const invitedEmails = preSignedInvitedPartyEmailsFromSigningDetails(details).map(p => p.email)
	if (invitedEmails.length > 0) {
		const rows = await db
			.select({ id: users.id })
			.from(users)
			.where(inArray(sql`lower(${users.email})`, invitedEmails))
		for (const row of rows) {
			if (row.id !== apt.enpUserId) result.add(row.id)
		}
	}
	return result
}
