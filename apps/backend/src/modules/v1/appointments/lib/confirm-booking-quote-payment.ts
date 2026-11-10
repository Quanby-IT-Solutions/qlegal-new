import { Logger } from "@nestjs/common"
import { eq, inArray } from "drizzle-orm"

import { appointments, users } from "@repo/db/schema"

import { appointmentIcsAttachment } from "@/services/email/appointment-ics"
import { createEmailAdapter } from "@/services/email/email-adapter.provider"
import { db } from "@/common/database/database.client"
import { env, publicAppUrl } from "@/config/env.config"
import { tryReserveEnbEntriesForPaidQuote } from "@/modules/v1/registry/lib/reserve-enb-on-quote-paid"

import { computeCanStart } from "./compute-can-start"
import { assertEnpSlotsAvailable, withEnpSlotOccupancyLock } from "./enp-slot-guard"

const logger = new Logger("ConfirmBookingQuotePayment")

/**
 * Email the confirmation for an appointment confirmed by online payment.
 *
 * Lives here rather than at the call sites because this function is the real confirm path for
 * every online payment — the TLPE webhook, wallet credit, the payment-status poll and the
 * document-review quote all route through it, and none of them went through the service method
 * that holds the other confirmation email. Built without DI, the same way bootstrap.ts sends.
 *
 * Runs inside a payment webhook, so a mail failure is logged and swallowed: it must never fail
 * the webhook and make the payment provider retry an already-successful payment.
 */
async function notifyConfirmedByPayment(row: typeof appointments.$inferSelect): Promise<void> {
	try {
		const recipientIds = [row.clientUserId, row.enpUserId].filter(
			(id, i, all) => all.indexOf(id) === i
		)
		const recipients = await db
			.select({ id: users.id, name: users.name, email: users.email })
			.from(users)
			.where(inArray(users.id, recipientIds))

		const enpName = recipients.find(r => r.id === row.enpUserId)?.name ?? ""
		const email = createEmailAdapter()
		const attachments = [
			appointmentIcsAttachment({
				appointmentId: row.id,
				title: row.title,
				scheduledAt: row.scheduledAt,
				durationMinutes: row.durationMinutes,
				description: row.description,
				location: row.location,
				meetingUrl: row.meetingUrl,
				enpName,
				appointmentUrl: `${publicAppUrl()}/appointments/${encodeURIComponent(row.id)}`,
				uidDomain: new URL(publicAppUrl()).host,
			}),
		]

		for (const recipient of recipients) {
			if (!recipient.email) continue
			await email.sendTransactional(
				recipient.email,
				"appointment_confirmed",
				{
					appointmentTitle: row.title,
					scheduledAt: row.scheduledAt.toISOString(),
					enpName,
					location: row.location ?? "",
					appointmentUrl: `${publicAppUrl()}/appointments/${encodeURIComponent(row.id)}`,
					reason: "",
					declineReason: "",
				},
				{ attachments }
			)
		}
	} catch (error) {
		logger.error(
			`Failed appointment_confirmed email after online payment for ${row.id}: ${
				error instanceof Error ? error.message : String(error)
			}`
		)
	}
}

/**
 * When TLPE/wallet succeeds for a quote-stage meeting_session intent, confirm the appointment.
 * Keeps the quoted/signer schedule (does not force "now") and sets canStart from that window.
 * No-op if the appointment is no longer awaiting acceptance.
 */
export async function tryConfirmAppointmentAfterOnlineBookingPayment(
	appointmentId: string,
	emitUpdated: (clientUserId: string, enpUserId: string) => void,
	onConfirmed?: (appointmentId: string) => void | Promise<void>
): Promise<boolean> {
	const [row] = await db
		.select()
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1)
	if (!row || row.status !== "quote_sent") return false

	const now = new Date()
	const scheduledAt = row.scheduledAt
	const canStart = computeCanStart({
		status: "confirmed",
		scheduledAt,
		durationMinutes: row.durationMinutes,
		now,
		leadMinutes: env.APPOINTMENT_SESSION_LEAD_MINUTES,
	})

	await withEnpSlotOccupancyLock(row.enpUserId, async tx => {
		await assertEnpSlotsAvailable({
			executor: tx,
			enpUserId: row.enpUserId,
			slots: [
				{
					start: scheduledAt,
					purpose: row.appointmentPurpose ?? "notarization",
					durationMinutes: row.durationMinutes,
				},
			],
			excludeAppointmentIds: [row.id],
		})
		await tx
			.update(appointments)
			.set({
				status: "confirmed",
				bookingPaymentMethod: "online",
				confirmedAt: now,
				canStart,
				updatedAt: now,
			})
			.where(eq(appointments.id, appointmentId))
	})

	emitUpdated(row.clientUserId, row.enpUserId)
	await notifyConfirmedByPayment(row)
	await tryReserveEnbEntriesForPaidQuote(appointmentId)
	if (onConfirmed) await onConfirmed(appointmentId)
	return true
}
