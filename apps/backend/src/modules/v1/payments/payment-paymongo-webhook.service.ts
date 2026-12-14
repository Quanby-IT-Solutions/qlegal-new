import {
	BadRequestException,
	forwardRef,
	Inject,
	Injectable,
	Logger,
	UnauthorizedException,
} from "@nestjs/common"
import { eq } from "drizzle-orm"

import { appointments, paymentIntents } from "@repo/db/schema"

import { PaymongoService } from "@/services/paymongo/paymongo.service"
import { PaymongoChildAccountsService } from "@/modules/v1/paymongo-child-accounts/paymongo-child-accounts.service"
import { db } from "@/common/database/database.client"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "@/modules/v1/appointments/lib/confirm-booking-quote-payment"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "@/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment"
import { GoogleCalendarService } from "@/modules/v1/google-calendar/google-calendar.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import { TokensService } from "@/modules/v1/tokens/tokens.service"

import { EventsService } from "../events/events.service"

const getDocumentReviewRequestsService = () =>
	require("../document-review-requests/document-review-requests.service")
		.DocumentReviewRequestsService as typeof import("../document-review-requests/document-review-requests.service").DocumentReviewRequestsService

@Injectable()
export class PaymentPaymongoWebhookService {
	private readonly log = new Logger(PaymentPaymongoWebhookService.name)

	constructor(
		private readonly paymongo: PaymongoService,
		private readonly childAccounts: PaymongoChildAccountsService,
		private readonly events: EventsService,
		@Inject(forwardRef(() => TokensService))
		private readonly tokens: TokensService,
		@Inject(forwardRef(() => getDocumentReviewRequestsService()))
		private readonly documentReviewRequests: InstanceType<
			ReturnType<typeof getDocumentReviewRequestsService>
		>,
		private readonly googleCalendar: GoogleCalendarService
	) {}

	private enqueueIndependentEnpCalendarSync(appointmentId: string): void {
		void this.googleCalendar.enqueueEnpAppointmentSync(appointmentId).catch(error => {
			this.log.warn(
				`Google Calendar enqueue failed for paid appointment ${appointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})
	}

	async handleRawWebhook(headers: Record<string, unknown>, rawBody: Buffer): Promise<void> {
		// Child accounts (linked ENPs) sign with their own webhook secret, stored encrypted on link.
		const childSecrets = await this.childAccounts.childWebhookSecrets().catch(() => [] as string[])
		if (!this.paymongo.isWebhookConfigured() && childSecrets.length === 0) {
			throw new BadRequestException("PAYMONGO_WEBHOOK_SECRET is not configured")
		}
		if (!this.paymongo.assertValidWebhookSignature(headers, rawBody, childSecrets)) {
			throw new UnauthorizedException("Invalid PayMongo webhook signature")
		}

		let json: unknown
		try {
			json = JSON.parse(rawBody.toString("utf8")) as unknown
		} catch {
			throw new BadRequestException("Invalid JSON")
		}

		const parsed = this.paymongo.parseWebhookEvent(json)
		const accepted =
			!parsed.type ||
			parsed.type === "link.payment.paid" ||
			parsed.type === "checkout_session.payment.paid" ||
			parsed.type === "payment.paid"
		if (!accepted) {
			this.log.debug(`Ignoring PayMongo event type=${parsed.type}`)
			return
		}

		let intent =
			parsed.paymentIntentId !== null && parsed.paymentIntentId !== undefined
				? await db
						.select()
						.from(paymentIntents)
						.where(eq(paymentIntents.id, parsed.paymentIntentId))
						.limit(1)
						.then(rows => rows[0])
				: undefined

		if (!intent && parsed.paymongoLinkId) {
			intent = await db
				.select()
				.from(paymentIntents)
				.where(eq(paymentIntents.externalId, parsed.paymongoLinkId))
				.limit(1)
				.then(rows => rows[0])
		}

		if (!intent) {
			throw new BadRequestException("Unknown payment intent for PayMongo webhook")
		}
		if (intent.provider !== "paymongo") {
			this.log.warn(
				`PayMongo webhook for non-PayMongo intent ${intent.id} (provider=${intent.provider})`
			)
			return
		}

		const amountPhp =
			typeof parsed.amountCentavos === "number"
				? Math.floor(parsed.amountCentavos / 100)
				: undefined
		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId: parsed.paymongoPaymentId ?? parsed.paymongoLinkId ?? intent.id,
				merchantReferenceId: intent.id,
				amountPhp,
			},
			actorUserId: intent.userId,
			source: "payment-paymongo-webhook",
		})
		if (!owned) {
			throw new BadRequestException("PayMongo notify does not match payment intent ownership")
		}

		const alreadySucceeded = intent.status === "succeeded"
		if (!alreadySucceeded) {
			const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
			const prevMeta =
				typeof intent.metadata === "object" && intent.metadata
					? (intent.metadata as Record<string, unknown>)
					: {}
			await db
				.update(paymentIntents)
				.set({
					...capture,
					...(parsed.paymongoLinkId && !intent.externalId
						? { externalId: parsed.paymongoLinkId }
						: {}),
					metadata: {
						...prevMeta,
						...(parsed.paymongoLinkId ? { paymongoLinkId: parsed.paymongoLinkId } : {}),
						...(parsed.paymongoPaymentId
							? { paymongoPaymentId: parsed.paymongoPaymentId }
							: {}),
					},
				})
				.where(eq(paymentIntents.id, intent.id))
		}

		if (intent.purpose !== "meeting_session") {
			this.log.warn(
				`PayMongo webhook for unsupported intent purpose ${intent.id} (${intent.purpose})`
			)
			return
		}

		const appointmentId = intent.appointmentId
		if (!appointmentId) return

		const [apt] = await db
			.select({ clientUserId: appointments.clientUserId, enpUserId: appointments.enpUserId })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!apt) return

		if (!alreadySucceeded) {
			const payloadEvent = { appointmentId, status: "succeeded" as const }
			this.events.emitToUser(apt.clientUserId, "appointments:payment-updated", payloadEvent)
			if (apt.enpUserId !== apt.clientUserId) {
				this.events.emitToUser(apt.enpUserId, "appointments:payment-updated", payloadEvent)
			}
		}

		await tryConfirmAppointmentAfterOnlineBookingPayment(
			appointmentId,
			(clientId, enpId) => {
				const confirmedPayload = { appointmentId, status: "confirmed" as const }
				this.events.emitToUser(clientId, "appointments:updated", confirmedPayload)
				if (enpId !== clientId) {
					this.events.emitToUser(enpId, "appointments:updated", confirmedPayload)
				}
			},
			confirmedAppointmentId => this.enqueueIndependentEnpCalendarSync(confirmedAppointmentId)
		)

		await tryFinalizeDocumentReviewAfterQuotePayment(
			appointmentId,
			(clientId, enpId, payload) => {
				this.events.emitToUser(clientId, "document-review:updated", payload)
				if (enpId && enpId !== clientId) {
					this.events.emitToUser(enpId, "document-review:updated", payload)
				}
			},
			{
				bootstrapQuicksignMeetings: args =>
					this.documentReviewRequests.bootstrapQuicksignAfterQuoteFinalize(args),
			}
		)
		await this.documentReviewRequests.finalizeInPersonQuoteAfterOnlinePayment(appointmentId)
		void this.tokens.chargeEnpQreditsForPaidQuote(appointmentId).catch(error => {
			this.log.warn(
				`Quote-paid Qredit charge failed for appointment ${appointmentId}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})
	}
}
