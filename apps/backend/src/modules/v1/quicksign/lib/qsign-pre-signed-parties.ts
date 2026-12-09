import { eq, inArray, sql } from "drizzle-orm"

import { isRequesterOnlyParty, isStaleAllUnsignedUnderPreSignedMode } from "@repo/contracts"
import { appointments, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import {
	preSignedInvitedPartyEmailsFromSigningDetails,
	reviewFileSigningDetailsForAppointmentFile,
} from "./review-file-signing-mode"

type SigningDetailsParty = {
	partyIndex?: number
	signingStatus?: string | null
	requesterOnly?: boolean | null
}

/**
 * True when the booking client (party 0) already signed the uploaded PDF for QSign.
 * A requester-only uploader never signs, so they are never included. Null status is
 * not treated as pre-signed unless the whole file is a stale all-unsigned flip.
 * A pre-signed file with no per-party list (legacy or single-signer uploads) has only
 * the booking client to have signed it, so they are included, as before requester-only.
 */
export function shouldIncludeBookingClientAsQsignPreSigned(args: {
	bookingParty: unknown
	details: unknown
}): boolean {
	if (isRequesterOnlyParty(args.bookingParty)) return false
	const parties = (args.details as { parties?: unknown } | null | undefined)?.parties
	if (!Array.isArray(parties) || parties.length === 0) return true
	const status =
		args.bookingParty &&
		typeof args.bookingParty === "object" &&
		"signingStatus" in args.bookingParty
			? (args.bookingParty as { signingStatus?: unknown }).signingStatus
			: undefined
	if (status === "pre_signed") return true
	if (isStaleAllUnsignedUnderPreSignedMode(args.details) && status !== "to_sign") return true
	return false
}

/**
 * QSign pre-signed documents: the users who already signed the uploaded PDF.
 *
 * - The booking client (party 0) when they are pre-signed (not requester-only / not Unsigned).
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
	if (
		clientUserId &&
		clientUserId !== apt.enpUserId &&
		shouldIncludeBookingClientAsQsignPreSigned({ bookingParty, details })
	) {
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
