import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray } from "drizzle-orm"

import type { ExternalPaymentDetails } from "@repo/contracts"
import { appointments, enpProfiles, paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { formatExtensionBlockDurationPhrase } from "@/modules/v1/appointments/lib/meeting-time-extension"
import {
	applyCashExtensionRejection,
	cashExtensionRejectionIsAwaitingNewMethod,
	isPendingCashExtensionIntent,
} from "@/modules/v1/appointments/lib/ren-extension-cash-payment"
import { isRenMeetingExtensionPayment } from "@/modules/v1/appointments/lib/ren-meeting-extension"
import { QuoteEinvoiceService } from "@/modules/v1/quote-einvoice/quote-einvoice.service"

import {
	applyExternalProofReceived,
	applyProofRejection,
	applyProofSubmission,
	externalIntentMetadata,
	externalProofPausesQuoteTimer,
	sameExternalDetails,
	type ExternalIntentMetadata,
} from "./external-quote-payment-state"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

const OPEN_STATUSES = ["pending", "processing"] as const

/**
 * Quotes the client pays directly to the ENP (GCash, Maya, bank transfer). Owns the
 * `provider = "external"` intent; the client submits proof and the ENP confirms it.
 * Payment side effects (confirm appointment, finalize review) live in AppointmentsService.
 */
@Injectable()
export class QuoteExternalPaymentService {
	constructor(private readonly quoteEinvoice: QuoteEinvoiceService) {}

	/** Remember the ENP's account so the next quote dialog is prefilled. */
	async saveEnpDetails(enpUserId: string, details: ExternalPaymentDetails): Promise<void> {
		await db
			.update(enpProfiles)
			.set({ externalPaymentDetails: details, updatedAt: new Date() })
			.where(eq(enpProfiles.userId, enpUserId))
	}

	/**
	 * Create (or keep) the external intent for a `quote_sent` appointment whose channel is
	 * `external`. Cancels any open e-Snapped invoice and releases wallet credit held by it.
	 */
	async issueForAppointment(appointmentId: string): Promise<PaymentIntentRow | null> {
		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || apt.status !== "quote_sent" || apt.quotePaymentChannel !== "external") return null
		if (apt.bookingPaymentMethod === "cash") return null

		await this.quoteEinvoice.supersedeOpen({ appointmentId }, "Switched to direct payment")

		const [enp] = await db
			.select({ details: enpProfiles.externalPaymentDetails })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, apt.enpUserId))
			.limit(1)
		const details = enp?.details ?? null
		const pricing = await this.quoteEinvoice.appointmentPricing(apt)
		if (!details || pricing.totalPhp <= 0) {
			await this.supersedeOpen(appointmentId, "Quote no longer needs direct payment")
			return null
		}

		const open = await this.latestOpenIntent(appointmentId)
		const openMeta = open ? externalIntentMetadata(open) : null
		if (
			open &&
			openMeta &&
			Math.floor(open.amount) === Math.floor(pricing.totalPhp) &&
			sameExternalDetails(openMeta.details, details)
		) {
			return open
		}
		await this.supersedeOpen(appointmentId, "Quote was revised")

		const now = new Date()
		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: apt.clientUserId,
				appointmentId,
				amount: pricing.totalPhp,
				currency: "PHP",
				status: "pending",
				description: `Notarial quote direct payment · ${apt.title}`.slice(0, 500),
				purpose: "meeting_session",
				provider: "external",
				metadata: { details } satisfies ExternalIntentMetadata,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		return intent ?? null
	}

	/** Cancel open external intents (quote revised, switched back to AltPayNet, ₱0). */
	async supersedeOpen(appointmentId: string, reason: string): Promise<number> {
		const open = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "external"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
		const now = new Date()
		for (const row of open) {
			const meta = externalIntentMetadata(row)
			await db
				.update(paymentIntents)
				.set({
					status: "cancelled",
					updatedAt: now,
					metadata: meta
						? ({
								...meta,
								supersededAt: now.toISOString(),
								supersededReason: reason,
							} satisfies ExternalIntentMetadata)
						: row.metadata,
				})
				.where(eq(paymentIntents.id, row.id))
		}
		return open.length
	}

	async latestOpenIntent(appointmentId: string): Promise<PaymentIntentRow | null> {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "external"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	/**
	 * A separate checkout for one extra meeting-time block (REN ₱50 / consultation quote fee).
	 * Does not replace a quote the client already paid.
	 */
	async issueExtensionPayment(
		appointmentId: string,
		clientUserId: string,
		title: string,
		details: ExternalPaymentDetails,
		opts: { amountPhp: number; blockMinutes: number }
	): Promise<PaymentIntentRow> {
		const amountPhp = Math.max(0, Math.floor(opts.amountPhp))
		const durationLabel = formatExtensionBlockDurationPhrase(opts.blockMinutes)
		const open = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
		const now = new Date()
		const reusable = open.find(row => {
			if (row.provider !== "external" || !isRenMeetingExtensionPayment(row.metadata)) return false
			const meta = externalIntentMetadata(row)
			return Boolean(
				meta && Math.floor(row.amount) === amountPhp && sameExternalDetails(meta.details, details)
			)
		})
		const cancelIds = open.filter(row => row.id !== reusable?.id).map(row => row.id)
		if (cancelIds.length > 0) {
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: now })
				.where(inArray(paymentIntents.id, cancelIds))
		}
		if (reusable) return reusable

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: clientUserId,
				appointmentId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description: `Extra ${durationLabel} meeting time · ${title}`.slice(0, 500),
				purpose: "meeting_session",
				provider: "external",
				metadata: { details, renMeetingExtension: true } satisfies ExternalIntentMetadata,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not create the extra meeting-time payment",
			})
		}
		return intent
	}

	/** Pending extension fee the client will hand to the notary in cash. Cancels other open checkouts. */
	async issueCashExtensionPayment(
		appointmentId: string,
		clientUserId: string,
		title: string,
		opts: { amountPhp: number; blockMinutes: number }
	): Promise<PaymentIntentRow> {
		const amountPhp = Math.max(0, Math.floor(opts.amountPhp))
		const durationLabel = formatExtensionBlockDurationPhrase(opts.blockMinutes)
		const open = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
		const now = new Date()
		const reusable = open.find(
			row =>
				row.provider === "cash" &&
				isRenMeetingExtensionPayment(row.metadata) &&
				Math.floor(row.amount) === amountPhp
		)
		const cancelIds = open.filter(row => row.id !== reusable?.id).map(row => row.id)
		if (cancelIds.length > 0) {
			await db
				.update(paymentIntents)
				.set({ status: "cancelled", updatedAt: now })
				.where(inArray(paymentIntents.id, cancelIds))
		}
		if (reusable) return reusable

		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: clientUserId,
				appointmentId,
				amount: amountPhp,
				currency: "PHP",
				status: "pending",
				description: `Extra ${durationLabel} meeting time · ${title}`.slice(0, 500),
				purpose: "meeting_session",
				provider: "cash",
				metadata: { renMeetingExtension: true, paymentBrandLabel: "Cash" },
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not create the cash meeting-time payment",
			})
		}
		return intent
	}

	/** ENP declined cash; cancel the open cash extension so the client can choose again. */
	async rejectCashExtensionPayment(
		appointmentId: string,
		rejectedByUserId: string
	): Promise<PaymentIntentRow> {
		const open = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "cash"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
		const intent = open.find(row => isPendingCashExtensionIntent(row)) ?? null
		const next = applyCashExtensionRejection(intent, new Date(), rejectedByUserId)
		const [updated] = await db
			.update(paymentIntents)
			.set({ status: next.status, metadata: next.metadata, updatedAt: new Date() })
			.where(eq(paymentIntents.id, intent!.id))
			.returning()
		if (!updated) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not reject the cash meeting-time payment",
			})
		}
		return updated
	}

	/** True when the ENP just rejected cash and the client has not chosen a new method yet. */
	async hasRejectedCashExtensionAwaitingNewMethod(appointmentId: string): Promise<boolean> {
		const [cancelled] = await db
			.select({ metadata: paymentIntents.metadata })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "cash"),
					eq(paymentIntents.status, "cancelled")
				)
			)
			.orderBy(desc(paymentIntents.updatedAt))
			.limit(1)
		if (!cancelled) return false
		const open = await db
			.select({ metadata: paymentIntents.metadata })
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
		const hasOpenExtensionIntent = open.some(row => isRenMeetingExtensionPayment(row.metadata))
		return cashExtensionRejectionIsAwaitingNewMethod({
			latestCancelledCashMetadata: cancelled.metadata,
			hasOpenExtensionIntent,
		})
	}

	/** Appointments whose quote payment window is frozen while the ENP reviews proof. */
	async quoteTimerPausedAppointmentIds(): Promise<Set<string>> {
		const rows = await db
			.select({
				appointmentId: paymentIntents.appointmentId,
				provider: paymentIntents.provider,
				status: paymentIntents.status,
				purpose: paymentIntents.purpose,
				metadata: paymentIntents.metadata,
			})
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.provider, "external"),
					inArray(paymentIntents.status, ["pending", "processing"]),
					eq(paymentIntents.purpose, "meeting_session")
				)
			)
		return new Set(
			rows
				.filter(row => row.appointmentId && externalProofPausesQuoteTimer(row))
				.map(row => row.appointmentId as string)
		)
	}

	/**
	 * Why an expired quote must not be cancelled.
	 * `settle` — the meeting fee already succeeded; finish the booking instead.
	 * `pause` — a receipt is uploaded or a checkout is still in flight.
	 */
	async quoteExpiryHold(appointmentId: string): Promise<"settle" | "pause" | null> {
		const rows = await db
			.select({
				provider: paymentIntents.provider,
				status: paymentIntents.status,
				purpose: paymentIntents.purpose,
				metadata: paymentIntents.metadata,
			})
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					inArray(paymentIntents.status, ["pending", "processing", "succeeded"])
				)
			)
		let pause = false
		for (const row of rows) {
			if (isRenMeetingExtensionPayment(row.metadata)) continue
			if (row.status === "succeeded") return "settle"
			if (externalProofPausesQuoteTimer(row)) pause = true
			if (row.status === "processing" && (row.provider === "tlpe" || row.provider === "esnapped")) {
				pause = true
			}
		}
		return pause ? "pause" : null
	}

	/** Keep the receipt on the open direct-payment intent as soon as the file exists. */
	async rememberUploadedProof(appointmentId: string, fileObjectId: string): Promise<void> {
		const intent = await this.latestOpenIntent(appointmentId)
		if (!intent || intent.provider !== "external" || intent.status !== "pending") return
		if (isRenMeetingExtensionPayment(intent.metadata)) return
		const meta = externalIntentMetadata(intent)
		if (!meta || meta.proofFileObjectId === fileObjectId) return
		await this.patch(intent.id, {
			status: "pending",
			metadata: { ...meta, proofFileObjectId: fileObjectId },
		})
	}

	/** Client submitted proof; caller has already checked the client owns the appointment. */
	async submitProof(
		appointmentId: string,
		input: { proofFileObjectId: string; referenceNo: string; pausedQuoteRemainingMs?: number }
	): Promise<PaymentIntentRow> {
		const current = await this.latestOpenIntent(appointmentId)
		const next = applyProofSubmission(current, input, new Date())
		return this.patch(current!.id, next)
	}

	async recordProofReceivedOutsidePlatform(
		appointmentId: string,
		input: {
			referenceNo: string
			reasonEvidenceNote: string
			proofFileObjectId?: string
			actorUserId: string
		}
	): Promise<PaymentIntentRow> {
		const current = await this.latestOpenIntent(appointmentId)
		const next = applyExternalProofReceived(current, input, new Date())
		return this.patch(current!.id, next)
	}

	/** ENP rejected the proof; caller has already checked the ENP owns the appointment. */
	async rejectProof(appointmentId: string, reason: string): Promise<PaymentIntentRow> {
		const current = await this.latestOpenIntent(appointmentId)
		const next = applyProofRejection(current, reason, new Date())
		return this.patch(current!.id, next)
	}

	private async patch(
		intentId: string,
		next: { status: PaymentIntentRow["status"]; metadata: ExternalIntentMetadata }
	): Promise<PaymentIntentRow> {
		const [updated] = await db
			.update(paymentIntents)
			.set({ status: next.status, metadata: next.metadata, updatedAt: new Date() })
			.where(eq(paymentIntents.id, intentId))
			.returning()
		return updated!
	}
}
