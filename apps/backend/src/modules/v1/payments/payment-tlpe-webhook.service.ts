import {
	BadRequestException,
	forwardRef,
	Inject,
	Injectable,
	Logger,
	UnauthorizedException,
} from "@nestjs/common"
import { eq } from "drizzle-orm"

import { appointments, enbAccessRequests, paymentIntents } from "@repo/db/schema"

import { validateTlpeNotifyAuthorization } from "@/services/tlpe/tlpe-notify"
import { tlpeAuthorizationHeader } from "@/services/tlpe/tlpe.client"
import { TlpeService } from "@/services/tlpe/tlpe.service"
import { intentUsesBillerooGenerateCredit } from "@/services/billeroo/billeroo-mapping"
import { db } from "@/common/database/database.client"
import { tryConfirmAppointmentAfterOnlineBookingPayment } from "@/modules/v1/appointments/lib/confirm-booking-quote-payment"
import { tryFinalizeDocumentReviewAfterQuotePayment } from "@/modules/v1/document-review-requests/lib/finalize-document-review-quote-payment"
import { GoogleCalendarService } from "@/modules/v1/google-calendar/google-calendar.service"
import { buildPaymentCaptureUpdate } from "@/modules/v1/payments/lib/payment-settlement"
import { verifyGatewayOwnsIntentOrReject } from "@/modules/v1/payments/lib/verify-gateway-owns-intent"
import { SubOrgTokensService } from "@/modules/v1/sub-org-tokens/sub-org-tokens.service"
import { TokensService } from "@/modules/v1/tokens/tokens.service"
import { WalletService } from "@/modules/v1/wallet/wallet.service"

import { EventsService } from "../events/events.service"

const getDocumentReviewRequestsService = () =>
	require("../document-review-requests/document-review-requests.service")
		.DocumentReviewRequestsService as typeof import("../document-review-requests/document-review-requests.service").DocumentReviewRequestsService

@Injectable()
export class PaymentTlpeWebhookService {
	private readonly log = new Logger(PaymentTlpeWebhookService.name)

	constructor(
		private readonly tlpe: TlpeService,
		private readonly events: EventsService,
		@Inject(forwardRef(() => WalletService))
		private readonly wallet: WalletService,
		@Inject(forwardRef(() => TokensService))
		private readonly tokens: TokensService,
		@Inject(forwardRef(() => SubOrgTokensService))
		private readonly subOrgTokens: SubOrgTokensService,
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

		if (!intent) {
			throw new BadRequestException("Unknown payment intent for TLPE webhook")
		}
		if (intent.provider !== "tlpe") {
			this.log.warn(`TLPE webhook for non-TLPE intent ${intent.id} (provider=${intent.provider})`)
			return
		}

		const owned = await verifyGatewayOwnsIntentOrReject({
			intent,
			remote: {
				transactionId,
				merchantReferenceId: reference,
				amountPhp: parsed.amountPhp,
			},
			actorUserId: intent.userId,
			source: "payment-tlpe-webhook",
		})
		if (!owned) {
			throw new BadRequestException("TLPE notify does not match payment intent ownership")
		}

		const now = new Date()
		const alreadySucceeded = intent.status === "succeeded"
		const billerooGenerateCredit = intentUsesBillerooGenerateCredit(intent)

		if (!alreadySucceeded) {
			const shouldStoreExternalId =
				Boolean(transactionId) && (!intent.externalId || intent.externalId === intent.id)
			const prevMeta =
				typeof intent.metadata === "object" && intent.metadata
					? (intent.metadata as Record<string, unknown>)
					: {}

			if (billerooGenerateCredit && intent.purpose === "token_purchase") {
				/** Do not mark succeeded — Qredit credit waits for Billeroo generate webhook. */
				await db
					.update(paymentIntents)
					.set({
						...(shouldStoreExternalId && transactionId ? { externalId: transactionId } : {}),
						metadata: {
							...prevMeta,
							...(transactionId ? { tlpeTransactionId: transactionId } : {}),
							tlpePaidAwaitingBillerooGenerate: true,
						},
						updatedAt: now,
					})
					.where(eq(paymentIntents.id, intent.id))
			} else {
				const capture = buildPaymentCaptureUpdate({ provider: intent.provider })
				await db
					.update(paymentIntents)
					.set({
						...capture,
						...(shouldStoreExternalId && transactionId ? { externalId: transactionId } : {}),
					})
					.where(eq(paymentIntents.id, intent.id))
			}
		}

		if (intent.purpose === "ctc_request" || intent.purpose === "enb_access_request") {
			if (alreadySucceeded) return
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

		if (intent.purpose === "token_purchase") {
			if (billerooGenerateCredit) {
				this.log.log(
					`TLPE webhook for Billeroo-backed token purchase ${intent.id}; awaiting generate webhook for credit`
				)
				return
			}
			const succeededIntent = alreadySucceeded
				? intent
				: {
						...intent,
						status: "succeeded" as const,
					}
			await this.tokens.creditFromSucceededPurchase(succeededIntent)
			return
		}

		if (intent.purpose === "wallet_topup") {
			const succeededIntent = alreadySucceeded
				? intent
				: {
						...intent,
						status: "succeeded" as const,
					}
			await this.wallet.creditFromSucceededTopUp(succeededIntent)
			this.events.emitToUser(intent.userId, "wallet:topup-updated", {
				paymentIntentId: intent.id,
				status: "succeeded" as const,
			})
			return
		}

		if (intent.purpose === "document_upload_limit") {
			if (alreadySucceeded) return
			this.events.emitToUser(intent.userId, "document-review:upload-limit-payment-updated", {
				paymentIntentId: intent.id,
				status: "succeeded" as const,
			})
			return
		}

		if (intent.purpose === "sub_org_token_allocation") {
			const succeededIntent = alreadySucceeded
				? intent
				: {
						...intent,
						status: "succeeded" as const,
					}
			await this.subOrgTokens.creditFromSucceededAllocation(succeededIntent)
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

		if (!alreadySucceeded) {
			const payloadEvent = { appointmentId, status: "succeeded" as const }
			this.events.emitToUser(apt.clientUserId, "appointments:payment-updated", payloadEvent)
			if (apt.enpUserId !== apt.clientUserId) {
				this.events.emitToUser(apt.enpUserId, "appointments:payment-updated", payloadEvent)
			}
		}

		// Always confirm/finalize — capture may have succeeded while these were skipped.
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

		/** Quote checkout may include deferred cancellation fees — mark them collected now. */
		await this.wallet.collectPendingCancellationFeeDebts({
			clientUserId: apt.clientUserId,
			collectedOnAppointmentId: appointmentId,
		})
	}
}
