import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import {
	appointmentDocuments,
	clientTokenLedger,
	clientWalletLedger,
	fileObjects,
	paymentIntents,
	sessionRooms,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { expectedMeetingChargePhp } from "./meeting-payment-credit.utils"
import { REN_MEETING_EXTENSION_PHP, renExtensionAmountStillOwedPhp } from "./ren-meeting-extension"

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

/** Same ledger sum as WalletService.walletAppliedPhpForAppointment. */
async function walletAppliedPhpForAppointment(appointmentId: string): Promise<number> {
	const rows = await db
		.select({ amountPhp: clientWalletLedger.amountPhp, entryType: clientWalletLedger.entryType })
		.from(clientWalletLedger)
		.where(
			and(
				eq(clientWalletLedger.appointmentId, appointmentId),
				inArray(clientWalletLedger.entryType, ["quote_apply", "quote_apply_reversal"])
			)
		)
	let applied = 0
	for (const r of rows) {
		if (r.entryType === "quote_apply") applied += Math.abs(r.amountPhp)
		else applied -= Math.abs(r.amountPhp)
	}
	return Math.max(0, applied)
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

/**
 * ENP may always view notarized PDFs. Clients and witnesses (everyone else) must wait until
 * session fees are paid when document fees are required. The sealed notarized PDF itself is
 * available after session settlement — certified true copy requests are a separate optional flow
 * and do not gate view/download of the original notarized document.
 *
 * Settlement matches getMeetingPaymentStatus: cash booking, succeeded meeting_session intent,
 * or wallet quote_apply credit that fully covers the notarial fee.
 */
export async function assertMeetingNotarizedPdfViewAllowed(
	appointmentId: string,
	viewerUserId: string,
	enpUserId: string,
	opts?: {
		documentFileObjectId?: string
		appointmentStatus?: string
		clientUserId?: string
		bookingPaymentMethod?: "cash" | "online" | "billed" | null
	}
): Promise<void> {
	if (viewerUserId === enpUserId) return

	const notarialFeePhp = await computeMeetingSessionFeeTotal(appointmentId)
	const settlesOutside =
		opts?.bookingPaymentMethod === "cash" || opts?.bookingPaymentMethod === "billed"
	// A ₱0 quote has no client extension fee, so an extra block must not hold the PDF.
	if (notarialFeePhp > 0 && !settlesOutside) {
		await assertRenTimeExtensionPaid(appointmentId)
	}

	if (notarialFeePhp > 0) {
		if (opts?.bookingPaymentMethod === "cash" || opts?.bookingPaymentMethod === "billed") {
			// Cash settles in person. A billing arrangement is already paid outside QLegal.
		} else {
			const succeeded = await findSucceededMeetingPaymentIntent(appointmentId)
			if (!succeeded) {
				const walletAppliedPhp = await walletAppliedPhpForAppointment(appointmentId)
				const amountDuePhp = expectedMeetingChargePhp(notarialFeePhp, walletAppliedPhp)
				if (!(amountDuePhp <= 0 && walletAppliedPhp > 0)) {
					throw new ORPCError("FORBIDDEN", {
						message:
							"Complete session fee payment before viewing or downloading notarized documents",
					})
				}
			}
		}
	}
}

/** Extra 30-minute blocks stay unpaid until a payment lands after they were added. */
async function assertRenTimeExtensionPaid(appointmentId: string): Promise<void> {
	const [extensions, payments] = await Promise.all([
		db
			.select({ createdAt: clientTokenLedger.createdAt })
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
			php: REN_MEETING_EXTENSION_PHP,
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
