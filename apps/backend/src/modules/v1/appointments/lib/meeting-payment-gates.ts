import { ORPCError } from "@orpc/server"
import { and, desc, eq, isNull } from "drizzle-orm"

import {
	appointmentDocuments,
	clientTokenLedger,
	fileObjects,
	paymentIntents,
	sessionRooms,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import {
	CTC_DOWNLOAD_LOCKED_MESSAGE,
	isCtcAppointmentLockedForViewer,
	isNotarizedRecordLockedByOpenCtc,
} from "@/modules/v1/document-review-requests/lib/ctc-download-gate"

import { bookingSettlesOutsidePlatform } from "./booking-quote-payment"
import {
	extensionPhpFromSessionTimeLedgerMetadata,
	REN_MEETING_EXTENSION_PHP,
	renExtensionAmountStillOwedPhp,
} from "./ren-meeting-extension"

async function computeMeetingSessionFeeTotal(appointmentId: string): Promise<number> {
	const rows = await db
		.select({ feePhp: appointmentDocuments.feePhp })
		.from(appointmentDocuments)
		.innerJoin(fileObjects, eq(appointmentDocuments.fileObjectId, fileObjects.id))
		.where(
			and(
				eq(appointmentDocuments.appointmentId, appointmentId),
				eq(fileObjects.purpose, "appointment_attachment"),
				isNull(fileObjects.deletedAt)
			)
		)

	let total = 0
	for (const r of rows) {
		if (typeof r.feePhp === "number" && r.feePhp > 0) total += Math.floor(r.feePhp)
	}
	return total
}

async function findSucceededMeetingPaymentIntent(appointmentId: string) {
	const [row] = await db
		.select({ id: paymentIntents.id })
		.from(paymentIntents)
		.where(
			and(
				eq(paymentIntents.appointmentId, appointmentId),
				eq(paymentIntents.purpose, "meeting_session"),
				eq(paymentIntents.status, "succeeded")
			)
		)
		.orderBy(desc(paymentIntents.paidAt))
		.limit(1)
	return row ?? null
}

export type MeetingBookingPaymentMethod = "cash" | "online" | "billed" | "waived" | null

/**
 * Whether clients/witnesses may receive the sealed notarized PDF (Docs view/download + email).
 * Matches getMeetingPaymentStatus: cash / billed / waived booking, or a succeeded meeting_session intent.
 * Client wallet credit does not settle fees. ₱0 quotes are unlocked.
 */
export async function isMeetingNotarizedPdfUnlockedForClients(
	appointmentId: string,
	opts?: { bookingPaymentMethod?: MeetingBookingPaymentMethod }
): Promise<boolean> {
	try {
		await assertMeetingNotarizedPdfViewAllowed(appointmentId, "client", "enp", {
			bookingPaymentMethod: opts?.bookingPaymentMethod,
		})
		return true
	} catch {
		return false
	}
}

/**
 * ENP may always view notarized PDFs. Clients and witnesses (everyone else) must wait until
 * session fees are paid when document fees are required. The sealed notarized PDF itself is
 * available after session settlement.
 *
 * RON-201: while the viewer has an open Certified True Copy request on this record (or this is
 * the CTC's own quote appointment), the principal may not view or download it until the copy
 * is certified and released.
 *
 * Settlement matches getMeetingPaymentStatus: cash / billed / waived booking, or a succeeded
 * meeting_session intent (e-Snapped / card). Client wallet credit does not settle fees.
 */
export async function assertMeetingNotarizedPdfViewAllowed(
	appointmentId: string,
	viewerUserId: string,
	enpUserId: string,
	opts?: {
		documentFileObjectId?: string
		appointmentStatus?: string
		clientUserId?: string
		bookingPaymentMethod?: MeetingBookingPaymentMethod
	}
): Promise<void> {
	if (viewerUserId === enpUserId) return

	if (
		(await isCtcAppointmentLockedForViewer(appointmentId, viewerUserId)) ||
		(await isNotarizedRecordLockedByOpenCtc({
			viewerUserId,
			appointmentId,
			documentFileId: opts?.documentFileObjectId,
		}))
	) {
		throw new ORPCError("FORBIDDEN", { message: CTC_DOWNLOAD_LOCKED_MESSAGE })
	}

	const notarialFeePhp = await computeMeetingSessionFeeTotal(appointmentId)
	const settlesOutside = bookingSettlesOutsidePlatform(opts?.bookingPaymentMethod)
	// A ₱0 quote has no client extension fee, so an extra block must not hold the PDF.
	if (notarialFeePhp > 0 && !settlesOutside) {
		await assertRenTimeExtensionPaid(appointmentId)
	}

	if (notarialFeePhp > 0) {
		if (settlesOutside) {
			// Cash / billed / waived: settled at quote acceptance (or outside the platform).
		} else {
			const succeeded = await findSucceededMeetingPaymentIntent(appointmentId)
			if (!succeeded) {
				throw new ORPCError("FORBIDDEN", {
					message: "Complete session fee payment before viewing or downloading notarized documents",
				})
			}
		}
	}
}

/**
 * Extra meeting-time blocks stay unpaid until a payment lands after they were added.
 * Prefer ledger `extensionPhp` metadata (consultation quote fee or REN ₱50); fall back
 * to ₱50 for older REN rows that did not store the amount.
 */
async function assertRenTimeExtensionPaid(appointmentId: string): Promise<void> {
	const [extensions, payments] = await Promise.all([
		db
			.select({
				createdAt: clientTokenLedger.createdAt,
				metadata: clientTokenLedger.metadata,
			})
			.from(clientTokenLedger)
			.where(
				and(
					eq(clientTokenLedger.appointmentId, appointmentId),
					eq(clientTokenLedger.entryType, "session_time")
				)
			),
		db
			.select({
				amount: paymentIntents.amount,
				createdAt: paymentIntents.createdAt,
			})
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.status, "succeeded")
				)
			),
	])
	if (extensions.length === 0) {
		const rooms = await db
			.select({ extensionRequestedAt: sessionRooms.extensionRequestedAt })
			.from(sessionRooms)
			.where(eq(sessionRooms.appointmentId, appointmentId))
		const room = rooms[0]
		if (room?.extensionRequestedAt) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"Pay the extra meeting time on your session fee before viewing or downloading notarized documents",
			})
		}
		return
	}

	const owed = renExtensionAmountStillOwedPhp({
		extensions: extensions.map(row => ({
			atMs: row.createdAt.getTime(),
			php: extensionPhpFromSessionTimeLedgerMetadata(row.metadata, REN_MEETING_EXTENSION_PHP),
		})),
		payments: payments.map(row => ({
			atMs: row.createdAt.getTime(),
			php: Math.max(0, Math.floor(Number(row.amount) || 0)),
		})),
	})
	if (owed > 0) {
		throw new ORPCError("FORBIDDEN", {
			message:
				"Pay the extra meeting time on your session fee before viewing or downloading notarized documents",
		})
	}
}
