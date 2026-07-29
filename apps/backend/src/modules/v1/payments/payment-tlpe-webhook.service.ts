import { BadRequestException, Injectable, Logger, UnauthorizedException } from "@nestjs/common"
import { eq, or, sql } from "drizzle-orm"

import { appointments, enbAccessRequests, paymentIntents } from "@repo/db/schema"

import { validateTlpeNotifyAuthorization } from "@/services/tlpe/tlpe-notify"
import { tlpeAuthorizationHeader } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { db } from "@/common/database/database.client"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "@/modules/v1/appointments/lib/confirm-booking-quote-payment"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "@/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"

import { EventsService } from "../events/events.service"
import { FirmCreditsService } from "../firm-credits/firm-credits.service"

@Injectable()
export class PaymentTlpeWebhookService {
	private readonly log = new Logger(PaymentTlpeWebhookService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService,
		private readonly firmCredits: FirmCreditsService
	) {}

	async handleRawWebhook(headers: Record<string, unknown>, rawBody: Buffer): Promise<void> {
		if (!validateTlpeNotifyAuthorization(headers, tlpeAuthorizationHeader())) {
			throw new UnauthorizedException("Invalid or missing TLPE Authorization header")
		}

		const parsed = this.tlpe.parseNotifyBody(rawBody.toString("utf8"), headers)
		if (!parsed) {
			throw new BadRequestException("Invalid TLPE notify payload")
		}
		if (!parsed.paid) {
			this.log.debug(`Ignoring TLPE notify status=${parsed.statusCode}`)
			return
		}

		const transactionId = parsed.transactionId
		const reference = parsed.referenceNumber

		let intent =
			reference !== null
				? await db
						.select()
						.from(paymentIntents)
						.where(eq(paymentIntents.id, reference))
						.limit(1)
						.then(rows => rows[0])
				: undefined

		if (!intent) {
			intent = await db
				.select()
				.from(paymentIntents)
				.where(eq(paymentIntents.id, transactionId))
				.limit(1)
				.then(rows => rows[0])
		}

		if (!intent) {
			intent = await db
				.select()
				.from(paymentIntents)
				.where(eq(paymentIntents.externalId, transactionId))
				.limit(1)
				.then(rows => rows[0])
		}

		if (!intent && transactionId) {
			intent = await db
				.select()
				.from(paymentIntents)
				.where(
					or(
						sql`${paymentIntents.metadata}->>'tlpeTransactionId' = ${transactionId}`,
						sql`${paymentIntents.metadata}->>'tlpeGatewayTransactionId' = ${transactionId}`
					)
				)
				.limit(1)
				.then(rows => rows[0])
		}

		if (!intent) {
			throw new BadRequestException("Unknown payment intent for TLPE webhook")
		}
		if (intent.provider !== "tlpe") {
			this.log.warn(`TLPE webhook for non-TLPE intent ${intent.id} (provider=${intent.provider})`)
			return
		}
		if (intent.status === "succeeded") return

		const now = new Date()
		const shouldStoreExternalId =
			Boolean(transactionId) && (!intent.externalId || intent.externalId === intent.id)
		const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
		await db
			.update(paymentIntents)
			.set({
				...capture,
				...(shouldStoreExternalId && transactionId ? { externalId: transactionId } : {}),
			})
			.where(eq(paymentIntents.id, intent.id))

		if (intent.purpose === "ctc_request" || intent.purpose === "enb_access_request") {
			const requestId = intent.enbAccessRequestId
			if (!requestId) return

			await db
				.update(enbAccessRequests)
				.set({ paymentIntentId: intent.id, updatedAt: now })
				.where(eq(enbAccessRequests.id, requestId))

			const [request] = await db
				.select({
					requesterUserId: enbAccessRequests.requesterUserId,
					enpUserId: enbAccessRequests.enpUserId,
				})
				.from(enbAccessRequests)
				.where(eq(enbAccessRequests.id, requestId))
				.limit(1)
			if (!request?.requesterUserId) return

			const payload = { requestId, status: "succeeded" as const }
			const eventType =
				intent.purpose === "ctc_request"
					? "signed:ctc-payment-updated"
					: "enb-access:payment-updated"
			this.events.emitToUser(request.requesterUserId, eventType, payload)
			if (request.enpUserId !== request.requesterUserId) {
				this.events.emitToUser(request.enpUserId, eventType, payload)
			}
			return
		}

		if (intent.purpose === "firm_credit_top_up") {
			const meta = (intent.metadata ?? null) as Record<string, unknown> | null
			const requestId =
				typeof meta?.firmCreditTopUpRequestId === "string"
					? meta.firmCreditTopUpRequestId
					: undefined
			try {
				await this.firmCredits.fulfillTopUpFromPaymentIntent(intent.id)
			} catch (e) {
				this.log.warn(
					`Firm credit top-up fulfill failed for intent ${intent.id}: ${
						e instanceof Error ? e.message : String(e)
					}`
				)
			}
			this.events.emitToUser(intent.userId, "firm-credits:top-up-updated", {
				paymentIntentId: intent.id,
				requestId,
				status: "succeeded" as const,
			})
			return
		}

		if (intent.purpose !== "meeting_session") {
			this.log.warn(`TLPE webhook for unsupported intent purpose ${intent.id} (${intent.purpose})`)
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

		const payloadEvent = { appointmentId, status: "succeeded" as const }
		this.events.emitToUser(apt.clientUserId, "appointments:payment-updated", payloadEvent)
		if (apt.enpUserId !== apt.clientUserId) {
			this.events.emitToUser(apt.enpUserId, "appointments:payment-updated", payloadEvent)
		}

		await tryConfirmAppointmentAfterOnlineBookingPayment(appointmentId, (clientId, enpId) => {
			const confirmedPayload = { appointmentId, status: "confirmed" as const }
			this.events.emitToUser(clientId, "appointments:updated", confirmedPayload)
			if (enpId !== clientId) {
				this.events.emitToUser(enpId, "appointments:updated", confirmedPayload)
			}
		})

		await tryFinalizeDocumentReviewAfterQuotePayment(appointmentId, (clientId, enpId, payload) => {
			this.events.emitToUser(clientId, "document-review:updated", payload)
			if (enpId && enpId !== clientId) {
				this.events.emitToUser(enpId, "document-review:updated", payload)
			}
		})
	}
}
