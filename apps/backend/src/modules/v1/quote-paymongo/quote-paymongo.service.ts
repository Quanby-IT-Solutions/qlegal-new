import { Injectable, Logger } from "@nestjs/common"
import { and, desc, eq, inArray } from "drizzle-orm"

import type { MeetingFeeBreakdown } from "@repo/contracts"
import { appointments, paymentIntents } from "@repo/db/schema"

import { PaymongoService } from "@/services/paymongo/paymongo.service"
import { PAYMONGO_CHILD_PAYMENT_METHOD_TYPES, PaymongoApiError } from "@/services/paymongo/paymongo-accounts"
import {
	PAYMONGO_CHILD_REJECTED_MESSAGE,
	PaymongoChildAccountsService,
} from "@/modules/v1/paymongo-child-accounts/paymongo-child-accounts.service"
import { PAYMONGO_QUOTE_PAYMENT_METHOD_TYPES } from "@/services/paymongo/paymongo-checkout-session"
import type { PaymongoCheckoutPaidRemote } from "@/services/paymongo/paymongo-retrieve-checkout"
import { paymongoBookingQuotePaymentCallbackUrl } from "@/services/tlpe/tlpe-callback-url"
import { db } from "@/common/database/database.client"
import {
	computeMeetingPaymentBreakdown,
	estimateQuoteAppointmentQreditsConsumed,
} from "@/modules/v1/appointments/lib/meeting-payment-breakdown"
import { resolveMeetingSessionFeeTotal } from "@/modules/v1/appointments/lib/resolve-meeting-session-fee-total"
import { resolveUploadLimitMbForAppointment } from "@/modules/v1/appointments/lib/resolve-upload-limit-mb"
import { findCtcReviewForQuoteAppointment } from "@/modules/v1/document-review-requests/lib/ctc-quote-appointment"

type PaymentIntentRow = typeof paymentIntents.$inferSelect

export type PaymongoIntentMetadata = {
	feeBreakdown?: MeetingFeeBreakdown
	checkoutUrl?: string
	paymongoLinkId?: string
	paymongoCheckoutSessionId?: string
	paymongoReferenceNumber?: string | null
	paymentBrandLabel?: string
	paymentMethodTypes?: string[]
	/** Child account (org_…) the checkout was created on; absent = Quanby parent account. */
	paymongoChildAccountId?: string | null
	issueAttempts?: number
	lastError?: string | null
	supersededAt?: string
	supersededReason?: string
}

const OPEN_STATUSES = ["pending", "processing"] as const

/** ENP quote payments never settle in the Quanby parent account. */
export const PAYMONGO_ENP_NOT_LINKED_MESSAGE =
	"This notary hasn't set up PayMongo yet, so PayMongo checkout is unavailable. Choose another payment method."

/**
 * Platform PayMongo payment links for quote settlement.
 * Funds land in the platform PayMongo account — ENP wallets / connected accounts are out of scope.
 */
@Injectable()
export class QuotePaymongoService {
	private readonly log = new Logger(QuotePaymongoService.name)

	constructor(
		private readonly paymongo: PaymongoService,
		private readonly childAccounts: PaymongoChildAccountsService
	) {}

	isEnabled(): boolean {
		return this.paymongo.isConfigured()
	}

	/**
	 * Rollback when webhooks lag: retrieve Hosted Checkout and return paid details if settled.
	 * Pass the child account stored on the intent so the retrieve uses the same Account-ID.
	 */
	async retrievePaidCheckout(
		checkoutSessionId: string,
		childAccountId?: string | null
	): Promise<PaymongoCheckoutPaidRemote | null> {
		if (!this.isEnabled()) return null
		return this.paymongo.retrievePaidCheckoutSession(checkoutSessionId, childAccountId)
	}

	async assertCanIssue(_enpUserId: string, _workspaceSubOrgId?: string | null): Promise<void> {
		if (!this.isEnabled()) {
			throw new Error("PayMongo is not configured on this server")
		}
	}

	/**
	 * True only when the ENP has an active, verified PayMongo child-account link.
	 * Unlinked, rejected/invalid or unreadable links → false (never fall back to Quanby).
	 */
	async isEnpPaymongoLinked(enpUserId: string | null | undefined): Promise<boolean> {
		if (!enpUserId) return false
		try {
			const link = await this.childAccounts.activeLinkForEnp(enpUserId)
			return Boolean(link && link.status === "linked")
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			this.log.warn(`Could not read PayMongo link for ENP ${enpUserId}: ${msg}`)
			return false
		}
	}

	async issueForAppointment(appointmentId: string): Promise<PaymentIntentRow | null> {
		if (!this.isEnabled()) return null

		const [apt] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt || apt.status !== "quote_sent") return null
		if (apt.bookingPaymentMethod === "cash") return null
		if (apt.quotePaymentChannel !== "paymongo") return null

		const pricing = await this.appointmentPricing(apt)
		if (pricing.totalPhp <= 0) {
			await this.supersedeOpen(appointmentId, "Quote total is now ₱0")
			return null
		}

		const reusable = await this.findReusableOpenIntent(appointmentId, pricing.totalPhp)
		if (reusable) {
			const meta = this.metadata(reusable)
			if (meta.checkoutUrl) return reusable
			return this.attemptIssue(reusable.id)
		}

		await this.supersedeOpen(appointmentId, "Quote was revised")

		const now = new Date()
		const purposeLabel =
			(apt.appointmentPurpose ?? "notarization") === "consultation"
				? "Consultation quote"
				: "Notarial quote"
		const [intent] = await db
			.insert(paymentIntents)
			.values({
				userId: apt.clientUserId,
				appointmentId,
				amount: pricing.totalPhp,
				currency: "PHP",
				status: "pending",
				description: `${purposeLabel} · ${apt.title}`.slice(0, 500),
				purpose: "meeting_session",
				provider: "paymongo",
				metadata: {
					feeBreakdown: pricing.breakdown,
					paymentBrandLabel: "Card or QR Ph",
					issueAttempts: 0,
				} satisfies PaymongoIntentMetadata,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!intent) return null
		return this.attemptIssue(intent.id)
	}

	async attemptIssue(intentId: string): Promise<PaymentIntentRow | null> {
		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, intentId))
			.limit(1)
		if (!intent || intent.provider !== "paymongo") return intent ?? null
		if (intent.status !== "pending" && intent.status !== "processing") return intent

		const meta = this.metadata(intent)
		if (meta.checkoutUrl && intent.status === "processing") return intent

		const attempts = (meta.issueAttempts ?? 0) + 1
		try {
			const appointmentId = intent.appointmentId ?? ""
			const returnUrl = appointmentId
				? paymongoBookingQuotePaymentCallbackUrl(appointmentId)
				: paymongoBookingQuotePaymentCallbackUrl("unknown")
			const routing = await this.routingForIntent(intent.appointmentId)
			if (routing.kind !== "child") {
				throw new Error(PAYMONGO_ENP_NOT_LINKED_MESSAGE)
			}
			const childAccountId = routing.childAccountId
			const methods: readonly string[] = childAccountId
				? PAYMONGO_CHILD_PAYMENT_METHOD_TYPES
				: PAYMONGO_QUOTE_PAYMENT_METHOD_TYPES
			const session = await this.paymongo.createCheckoutSession({
				amountPhp: Math.floor(intent.amount),
				description: intent.description || "QLegal quote payment",
				paymentIntentId: intent.id,
				appointmentId: intent.appointmentId,
				successUrl: returnUrl,
				cancelUrl: returnUrl,
				paymentMethodTypes: methods,
				childAccountId,
			})

			const [updated] = await db
				.update(paymentIntents)
				.set({
					status: "processing",
					externalId: session.id,
					metadata: {
						...meta,
						checkoutUrl: session.url,
						paymongoCheckoutSessionId: session.id,
						paymentBrandLabel: childAccountId ? "QR Ph" : "Card or QR Ph",
						paymentMethodTypes: [...methods],
						paymongoChildAccountId: childAccountId,
						issueAttempts: attempts,
						lastError: null,
					} satisfies PaymongoIntentMetadata,
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()

			this.log.log(
				`PayMongo checkout session issued intent=${intent.id} session=${session.id}`
			)
			return updated ?? intent
		} catch (e) {
			let msg = e instanceof Error ? e.message : String(e)
			const routedChild = meta.paymongoChildAccountId ?? (await this.currentChildForAppointment(intent.appointmentId))
			if (routedChild && e instanceof PaymongoApiError && e.childAccountRejected) {
				await this.childAccounts.noteChildRejected(routedChild, msg).catch(() => undefined)
				msg = `${PAYMONGO_CHILD_REJECTED_MESSAGE} (${msg})`
			}
			this.log.warn(`PayMongo issue failed intent=${intent.id} attempt=${attempts}: ${msg}`)
			const [updated] = await db
				.update(paymentIntents)
				.set({
					metadata: {
						...meta,
						issueAttempts: attempts,
						lastError: msg.slice(0, 500),
					} satisfies PaymongoIntentMetadata,
					updatedAt: new Date(),
				})
				.where(eq(paymentIntents.id, intent.id))
				.returning()
			return updated ?? intent
		}
	}

	async supersedeOpen(appointmentId: string, reason: string): Promise<void> {
		const now = new Date()
		const open = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "paymongo"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
		for (const intent of open) {
			const meta = this.metadata(intent)
			await db
				.update(paymentIntents)
				.set({
					status: "cancelled",
					metadata: {
						...meta,
						supersededAt: now.toISOString(),
						supersededReason: reason,
					} satisfies PaymongoIntentMetadata,
					updatedAt: now,
				})
				.where(eq(paymentIntents.id, intent.id))
		}
	}

	private async findReusableOpenIntent(
		appointmentId: string,
		amountPhp: number
	): Promise<PaymentIntentRow | null> {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.appointmentId, appointmentId),
					eq(paymentIntents.purpose, "meeting_session"),
					eq(paymentIntents.provider, "paymongo"),
					inArray(paymentIntents.status, [...OPEN_STATUSES])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		if (!row) return null
		if (Math.floor(row.amount) !== Math.floor(amountPhp)) return null
		return row
	}

	private async appointmentPricing(apt: typeof appointments.$inferSelect): Promise<{
		breakdown: MeetingFeeBreakdown
		totalPhp: number
	}> {
		const [notarialFeePhp, uploadLimitMb, ctc] = await Promise.all([
			resolveMeetingSessionFeeTotal(apt.id),
			resolveUploadLimitMbForAppointment(apt.id),
			findCtcReviewForQuoteAppointment(apt.id),
		])
		const qreditsConsumed = estimateQuoteAppointmentQreditsConsumed({
			expectedSessionSignerCount: apt.expectedSessionSignerCount,
			sessionSignerRoles: apt.sessionSignerRoles,
			sessionMode: apt.sessionMode,
			appointmentPurpose: apt.appointmentPurpose,
			durationMinutes: apt.durationMinutes,
			clientRecordingRequested: apt.clientRecordingRequested,
			enpRecordingRequested: apt.enpRecordingRequested,
			enpUserId: apt.enpUserId,
			uploadLimitMb,
			isCtc: Boolean(ctc),
		})
		const breakdown = computeMeetingPaymentBreakdown(notarialFeePhp, {
			qreditsConsumed,
			vatApplicable: apt.quoteVatApplied,
			includeProcessingFee: false,
		})
		return {
			breakdown,
			totalPhp: notarialFeePhp > 0 ? breakdown.totalPhp : 0,
		}
	}

	/** Linked ENP → child account; unlinked → Quanby parent. Throws (no fallback) if the link is invalid. */
	private async routingForIntent(appointmentId: string | null) {
		if (!appointmentId) return { kind: "platform" as const }
		const [apt] = await db
			.select({ enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return { kind: "platform" as const }
		return this.childAccounts.routingForEnp(apt.enpUserId)
	}

	private async currentChildForAppointment(appointmentId: string | null): Promise<string | null> {
		if (!appointmentId) return null
		try {
			const routing = await this.routingForIntent(appointmentId)
			return routing.kind === "child" ? routing.childAccountId : null
		} catch {
			return null
		}
	}

	private metadata(intent: PaymentIntentRow): PaymongoIntentMetadata {
		if (intent.metadata && typeof intent.metadata === "object") {
			return intent.metadata as PaymongoIntentMetadata
		}
		return {}
	}
}
