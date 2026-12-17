import { and, eq, inArray } from "drizzle-orm"

import { isStaleAllUnsignedUnderPreSignedMode, type SigningMode } from "@repo/contracts"
import {
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	fileObjects,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { activeReviewFileSql } from "@/modules/v1/document-review-requests/lib/active-review-file"

import { allSigningDetailsRequesterOnly } from "./requester-only-uploader"
import { replacePartyEmailInSigningDetails } from "./signing-details-party-email"

/**
 * Signing mode for one meeting file. A review can mix pre-signed and unsigned
 * instruments, so the review-level mode is not used when those files disagree.
 */
export async function reviewFileSigningModeForAppointmentFile(
	appointmentId: string,
	fileObjectId: string
): Promise<{ mode: SigningMode | null; mixed: boolean }> {
	const files = await db
		.select({
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			signingMode: documentReviewRequestFiles.signingMode,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(eq(documentReviewRequests.approvedAppointmentId, appointmentId), activeReviewFileSql())
		)

	if (files.length === 0) return { mode: null, mixed: false }

	const unique = new Set(files.map(file => file.signingMode))
	const mixed = unique.size > 1
	const [target] = await db
		.select({ sha256: fileObjects.sha256 })
		.from(fileObjects)
		.where(eq(fileObjects.id, fileObjectId))
		.limit(1)

	if (target?.sha256) {
		const sources = await db
			.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
			.from(fileObjects)
			.where(
				inArray(
					fileObjects.id,
					files.map(file => file.fileObjectId)
				)
			)
		const match = files.find(file => {
			const source = sources.find(row => row.id === file.fileObjectId)
			return source?.sha256 && source.sha256 === target.sha256
		})
		if (match?.signingMode === "pre_signed" || match?.signingMode === "live") {
			return { mode: match.signingMode, mixed }
		}
	}

	if (!mixed) {
		const only = files[0]?.signingMode
		return { mode: only === "pre_signed" || only === "live" ? only : null, mixed: false }
	}

	return { mode: null, mixed: true }
}

type ReviewSigningParty = {
	partyIndex?: number
	email?: string | null
	signingStatus?: string | null
}

/**
 * QUA-297: signers still marked Unsigned (`to_sign`) on a pre-signed meeting file.
 * A pre-signed file can mix statuses (QUA-266 replace dialog, FEAT-033 upload). Those parties
 * must still sign on DocOnChain. Party 0 is the booking client; others match by email.
 */
export function toSignUserIdsFromSigningDetails(
	details: unknown,
	args: { clientUserId: string | null; emailByUserId: Map<string, string> }
): Set<string> {
	const result = new Set<string>()
	const parties = (details as { parties?: ReviewSigningParty[] } | null)?.parties
	if (!Array.isArray(parties)) return result
	// Stale unsigned→pre_signed flip: mode is pre_signed but every party is still to_sign.
	// Treat as all Viewers so plot does not enroll them as DocOnChain Signers.
	if (isStaleAllUnsignedUnderPreSignedMode(details)) return result
	const userIdByEmail = new Map<string, string>()
	for (const [userId, email] of args.emailByUserId) {
		userIdByEmail.set(email.trim().toLowerCase(), userId)
	}
	parties.forEach((party, index) => {
		if (party?.signingStatus !== "to_sign") return
		const partyIndex = typeof party.partyIndex === "number" ? party.partyIndex : index
		if (partyIndex === 0 && args.clientUserId) {
			result.add(args.clientUserId)
			return
		}
		const email = party.email?.trim().toLowerCase()
		const userId = email ? userIdByEmail.get(email) : undefined
		if (userId) result.add(userId)
	})
	return result
}

type ReviewSigningPartyWithRole = ReviewSigningParty & { role?: string | null }

/**
 * Additional parties on a pre-signed file (not the booking client, not Unsigned/to_sign).
 * Used so invited people appear as DocOnChain Viewers on plot even before MSR assignment.
 */
export function preSignedInvitedPartyEmailsFromSigningDetails(details: unknown): Array<{
	email: string
	role: "principal" | "witness"
}> {
	const parties = (details as { parties?: ReviewSigningPartyWithRole[] } | null)?.parties
	if (!Array.isArray(parties)) return []
	const out: Array<{ email: string; role: "principal" | "witness" }> = []
	const seen = new Set<string>()
	parties.forEach((party, index) => {
		const partyIndex = typeof party?.partyIndex === "number" ? party.partyIndex : index
		if (partyIndex === 0) return
		if (party?.signingStatus === "to_sign") return
		const email = party?.email?.trim().toLowerCase()
		if (!email || seen.has(email)) return
		seen.add(email)
		const role = party?.role === "witness" ? "witness" : "principal"
		out.push({ email, role })
	})
	return out
}

/**
 * Mixed pre_signed file: parties still tagged Unsigned (`to_sign`), excluding the booking
 * client (party 0 — resolved via clientUserId). These must sign on DocOnChain in order.
 */
export function toSignInvitedPartyEmailsFromSigningDetails(details: unknown): Array<{
	email: string
	role: "principal" | "witness"
}> {
	if (isStaleAllUnsignedUnderPreSignedMode(details)) return []
	const parties = (details as { parties?: ReviewSigningPartyWithRole[] } | null)?.parties
	if (!Array.isArray(parties)) return []
	const out: Array<{ email: string; role: "principal" | "witness" }> = []
	const seen = new Set<string>()
	parties.forEach((party, index) => {
		const partyIndex = typeof party?.partyIndex === "number" ? party.partyIndex : index
		if (partyIndex === 0) return
		if (party?.signingStatus !== "to_sign") return
		const email = party?.email?.trim().toLowerCase()
		if (!email || seen.has(email)) return
		seen.add(email)
		const role = party?.role === "witness" ? "witness" : "principal"
		out.push({ email, role })
	})
	return out
}

/**
 * Split REN child meetings carry `parent_appointment_id`, but the review request's
 * `approved_appointment_id` is the parent booking. A child id therefore also matches the
 * review approved on its parent, so per-file and requester-only lookups work in child meetings.
 */
async function reviewApprovedAppointmentIdsForMeeting(appointmentId: string): Promise<string[]> {
	const [row] = await db
		.select({ parentAppointmentId: appointments.parentAppointmentId })
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	const parent = row?.parentAppointmentId?.trim()
	return parent && parent !== appointmentId ? [appointmentId, parent] : [appointmentId]
}

/** The active review file's signing details for one meeting file (matched by id, then sha256). */
export async function reviewFileSigningDetailsForAppointmentFile(
	appointmentId: string,
	fileObjectId: string
): Promise<unknown> {
	const files = await db
		.select({
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				inArray(
					documentReviewRequests.approvedAppointmentId,
					await reviewApprovedAppointmentIdsForMeeting(appointmentId)
				),
				activeReviewFileSql()
			)
		)
	if (files.length === 0) return null
	const direct = files.find(f => f.fileObjectId === fileObjectId)
	if (direct) return direct.clientSigningDetails ?? null
	const [target] = await db
		.select({ sha256: fileObjects.sha256 })
		.from(fileObjects)
		.where(eq(fileObjects.id, fileObjectId))
		.limit(1)
	if (target?.sha256) {
		const sources = await db
			.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
			.from(fileObjects)
			.where(
				inArray(
					fileObjects.id,
					files.map(f => f.fileObjectId)
				)
			)
		const match = files.find(
			f => sources.find(s => s.id === f.fileObjectId)?.sha256 === target.sha256
		)
		if (match) return match.clientSigningDetails ?? null
	}
	return files.length === 1 ? (files[0]!.clientSigningDetails ?? null) : null
}

/** True when the uploader ticked "I'm not a signer" on every active document of the meeting. */
export async function appointmentUploaderIsRequesterOnly(appointmentId: string): Promise<boolean> {
	const files = await db
		.select({ clientSigningDetails: documentReviewRequestFiles.clientSigningDetails })
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				inArray(
					documentReviewRequests.approvedAppointmentId,
					await reviewApprovedAppointmentIdsForMeeting(appointmentId)
				),
				activeReviewFileSql()
			)
		)
	return allSigningDetailsRequesterOnly(files.map(file => file.clientSigningDetails))
}

/**
 * Writes a corrected invite email into the meeting's active review files' signing details.
 * Returns how many files changed.
 */
export async function replacePartyEmailInAppointmentReviewFiles(
	appointmentId: string,
	oldEmail: string,
	newEmail: string
): Promise<number> {
	const files = await db
		.select({
			reviewRequestId: documentReviewRequestFiles.reviewRequestId,
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(eq(documentReviewRequests.approvedAppointmentId, appointmentId), activeReviewFileSql())
		)
	let changed = 0
	for (const file of files) {
		const next = replacePartyEmailInSigningDetails(file.clientSigningDetails, oldEmail, newEmail)
		if (!next) continue
		await db
			.update(documentReviewRequestFiles)
			.set({ clientSigningDetails: next })
			.where(
				and(
					eq(documentReviewRequestFiles.reviewRequestId, file.reviewRequestId),
					eq(documentReviewRequestFiles.fileObjectId, file.fileObjectId)
				)
			)
		changed += 1
	}
	return changed
}

/** ENP-confirmed signing verdict for one meeting file (matched by id, then sha256). */
export async function reviewFileSigningVerdictForAppointmentFile(
	appointmentId: string,
	fileObjectId: string
): Promise<{
	signingMode: SigningMode | null
	signingStatusConfirmedAt: Date | null
	clientSigningDetails: unknown
} | null> {
	const files = await db
		.select({
			fileObjectId: documentReviewRequestFiles.fileObjectId,
			signingMode: documentReviewRequestFiles.signingMode,
			signingStatusConfirmedAt: documentReviewRequestFiles.signingStatusConfirmedAt,
			clientSigningDetails: documentReviewRequestFiles.clientSigningDetails,
		})
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(eq(documentReviewRequests.approvedAppointmentId, appointmentId), activeReviewFileSql())
		)
	if (files.length === 0) return null

	const pick = (
		file: (typeof files)[number]
	): {
		signingMode: SigningMode | null
		signingStatusConfirmedAt: Date | null
		clientSigningDetails: unknown
	} => ({
		signingMode:
			file.signingMode === "pre_signed" || file.signingMode === "live" ? file.signingMode : null,
		signingStatusConfirmedAt: file.signingStatusConfirmedAt ?? null,
		clientSigningDetails: file.clientSigningDetails ?? null,
	})

	const direct = files.find(f => f.fileObjectId === fileObjectId)
	if (direct) return pick(direct)

	const [target] = await db
		.select({ sha256: fileObjects.sha256 })
		.from(fileObjects)
		.where(eq(fileObjects.id, fileObjectId))
		.limit(1)
	if (target?.sha256) {
		const sources = await db
			.select({ id: fileObjects.id, sha256: fileObjects.sha256 })
			.from(fileObjects)
			.where(
				inArray(
					fileObjects.id,
					files.map(f => f.fileObjectId)
				)
			)
		const match = files.find(
			f => sources.find(s => s.id === f.fileObjectId)?.sha256 === target.sha256
		)
		if (match) return pick(match)
	}
	return files.length === 1 ? pick(files[0]!) : null
}
