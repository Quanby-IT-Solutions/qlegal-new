import { Injectable } from "@nestjs/common"
import { randomUUID } from "node:crypto"

import type { TlpePaymentBrandWithProcess } from "@/services/tlpe/tlpe-payment-brands"
import {
	visaSrcClientId,
	visaSrcConfigured,
	visaSrcDevSimulateEnabled,
	visaSrcDpaId,
	visaSrcEnabled,
} from "./visa-src.client"
import { authorizeVisaSrcCheckout, refundVisaSrcPayment } from "./visa-src-acquirer"
import {
	type VisaSrcCardDetails,
	type VisaSrcConsumerDetails,
} from "./visa-src-card-crypto"
import {
	extractVisaSrcStepUpAuth,
	visaSrcCheckout,
	visaSrcGetCheckoutPayload,
} from "./visa-src-checkout"
import { visaSrcConfirmTransaction } from "./visa-src-confirm"
import { visaSrcEnrollCard } from "./visa-src-enroll"
import { visaSrcIdentityLookup, type VisaSrcConsumerIdentity } from "./visa-src-identity"
import { visaSrcDecryptEncryptedPayload } from "./visa-src-payload"
import { visaSrcPrepareProfile } from "./visa-src-profile"
import {
	visaSrcCompleteIdentityValidation,
	visaSrcInitiateIdentityValidation,
} from "./visa-src-validation"
import {
	isTlpeVisaBrandLabel,
	VISA_CLICK_TO_PAY_CODE,
	VISA_CLICK_TO_PAY_LABEL,
} from "./visa-click-to-pay-brand"

export interface VisaSrcCheckoutBootstrap {
	intentId: string
	amountPhp: number
	currency: string
	srcClientId: string
	srcDpaId: string
	srcCorrelationId: string
	consumerEmail: string | null
	consumerName: string | null
	devSimulate: boolean
	liveApi: boolean
}

export interface VisaSrcExecuteCheckoutResult {
	status: "ready" | "step_up_required"
	stepUpAuth?: { uri: string; uriType?: string }
	checkoutPayload: Record<string, unknown>
	srciTransactionId?: string | null
	encryptedPayload?: string | null
	assuranceData?: Record<string, unknown> | null
}

export interface VisaSrcCompletePaymentInput {
	intentId: string
	srcCorrelationId: string
	checkoutPayload: Record<string, unknown>
	srcDigitalCardId?: string
	maskedPanLastFour?: string
	assuranceData?: Record<string, unknown>
}

export interface VisaSrcCompletePaymentResult {
	approved: boolean
	authorizationCode: string | null
	confirmationId: string | null
	acquirerReference: string | null
	declineReason?: string | null
}

@Injectable()
export class VisaSrcService {
	isEnabled(): boolean {
		return visaSrcEnabled()
	}

	isConfigured(): boolean {
		return visaSrcConfigured()
	}

	isDevSimulateEnabled(): boolean {
		return visaSrcDevSimulateEnabled()
	}

	usesLiveApi(): boolean {
		return visaSrcConfigured()
	}

	buildClickToPayBrand(): TlpePaymentBrandWithProcess {
		return {
			code: VISA_CLICK_TO_PAY_CODE,
			label: VISA_CLICK_TO_PAY_LABEL,
			checkoutProcess: "visa_click_to_pay",
			processSummary: "Pay with your Visa card using Click to Pay.",
			clientSteps: [
				"Select Visa Click to Pay.",
				"Enter your card details (or use a saved card).",
				"Complete secure checkout with Visa.",
			],
		}
	}

	filterTlpeBrands(brands: TlpePaymentBrandWithProcess[]): TlpePaymentBrandWithProcess[] {
		if (!this.isEnabled()) return brands
		return brands.filter(brand => !isTlpeVisaBrandLabel(brand.label))
	}

	appendClickToPayBrand(brands: TlpePaymentBrandWithProcess[]): TlpePaymentBrandWithProcess[] {
		if (!this.isEnabled()) return brands
		const filtered = this.filterTlpeBrands(brands)
		if (filtered.some(brand => brand.code === VISA_CLICK_TO_PAY_CODE)) return filtered
		return [...filtered, this.buildClickToPayBrand()]
	}

	createCheckoutBootstrap(input: {
		intentId: string
		amountPhp: number
		currency?: string
		consumerEmail?: string | null
		consumerName?: string | null
		srcCorrelationId?: string
	}): VisaSrcCheckoutBootstrap {
		if (!this.isEnabled()) {
			throw new Error("Visa Click to Pay is not enabled on this server")
		}
		if (!this.isConfigured() && !this.isDevSimulateEnabled()) {
			throw new Error("Visa Click to Pay credentials are not configured")
		}

		return {
			intentId: input.intentId,
			amountPhp: input.amountPhp,
			currency: input.currency ?? "PHP",
			srcClientId: this.isConfigured() ? visaSrcClientId() : "dev-src-client",
			srcDpaId: this.isConfigured() ? visaSrcDpaId() : "dev-src-dpa",
			srcCorrelationId: input.srcCorrelationId ?? randomUUID(),
			consumerEmail: input.consumerEmail ?? null,
			consumerName: input.consumerName ?? null,
			devSimulate: this.isDevSimulateEnabled(),
			liveApi: this.usesLiveApi(),
		}
	}

	async identityLookup(consumerIdentity: VisaSrcConsumerIdentity) {
		if (this.isDevSimulateEnabled()) {
			return {
				consumerPresent: true,
				consumerPresent1: true,
				consumerStatus: "ACTIVE",
				idLookupSessionId: randomUUID(),
			}
		}
		const result = await visaSrcIdentityLookup(consumerIdentity)
		return {
			...result,
			consumerPresent: Boolean(result.consumerPresent ?? result.consumerPresent1),
		}
	}

	async initiateIdentityValidation(input: {
		consumerIdentity: VisaSrcConsumerIdentity
		idLookupSessionId?: string
	}) {
		if (this.isDevSimulateEnabled()) {
			return {
				idValidationSessionId: randomUUID(),
				maskedValidationChannel: {
					validationChannelId: "email",
					identityType: "EMAIL_ADDRESS",
					maskedValidationChannel: "de***@example.com",
				},
			}
		}
		return visaSrcInitiateIdentityValidation(input)
	}

	async completeIdentityValidation(input: { idValidationSessionId: string; validationData: string }) {
		if (this.isDevSimulateEnabled()) {
			return {
				idToken: `dev-id-token-${randomUUID()}`,
			}
		}
		return visaSrcCompleteIdentityValidation(input)
	}

	async prepareProfile(input: {
		srcCorrelationId: string
		transactionAmountPhp: number
		consumerEmail?: string
		idToken?: string
		currencyCode?: string
	}) {
		if (this.isDevSimulateEnabled()) {
			return {
				srcCorrelationId: input.srcCorrelationId,
				profiles: [
					{
						maskedCards: [
							{
								srcDigitalCardId: `dev-card-${randomUUID()}`,
								panLastFour: "4242",
								digitalCardData: { presentationName: "Visa · Sandbox" },
							},
						],
					},
				],
			}
		}
		return visaSrcPrepareProfile(input)
	}

	async enrollCard(input: {
		srcCorrelationId: string
		card: VisaSrcCardDetails
		consumer: VisaSrcConsumerDetails
		acceptedTerms: boolean
	}) {
		if (this.isDevSimulateEnabled()) {
			const panLastFour = input.card.primaryAccountNumber.replace(/\s+/g, "").slice(-4)
			return {
				srcCorrelationId: input.srcCorrelationId,
				srcDigitalCardId: `dev-card-${randomUUID()}`,
				panLastFour,
				presentationName: `Visa ·••• ${panLastFour}`,
				pendingEvents: [] as string[],
			}
		}

		const enrolled = await visaSrcEnrollCard({
			srcCorrelationId: input.srcCorrelationId,
			card: input.card,
			consumer: input.consumer,
			acceptedTerms: input.acceptedTerms,
		})

		const masked = enrolled.maskedCard
		return {
			srcCorrelationId: enrolled.srcCorrelationId ?? input.srcCorrelationId,
			srcDigitalCardId: enrolled.srcDigitalCardId ?? masked?.srcDigitalCardId ?? "",
			panLastFour: masked?.panLastFour,
			presentationName: masked?.digitalCardData?.presentationName,
			pendingEvents: masked?.digitalCardData?.pendingEvents ?? [],
		}
	}

	async executeCheckout(input: {
		srcCorrelationId: string
		srcDigitalCardId?: string
		encryptedCard?: string
		amountPhp: number
		currency?: string
		assuranceData?: Record<string, unknown>
	}): Promise<VisaSrcExecuteCheckoutResult> {
		if (this.isDevSimulateEnabled()) {
			return {
				status: "ready",
				checkoutPayload: {
					mode: "sandbox_simulate",
					srcDigitalCardId: input.srcDigitalCardId,
					encryptedCard: input.encryptedCard ? "[dev-encrypted-card]" : undefined,
					encryptedPayload: `dev-encrypted-${input.srcCorrelationId}`,
					srciTransactionId: `dev-txn-${randomUUID()}`,
				},
				encryptedPayload: `dev-encrypted-${input.srcCorrelationId}`,
				srciTransactionId: `dev-txn-${randomUUID()}`,
			}
		}

		const checkout = await visaSrcCheckout({
			srcCorrelationId: input.srcCorrelationId,
			srcDigitalCardId: input.srcDigitalCardId,
			encryptedCard: input.encryptedCard,
			amountPhp: input.amountPhp,
			currencyCode: input.currency,
			assuranceData: input.assuranceData,
		})

		const stepUp = extractVisaSrcStepUpAuth(checkout)
		if (stepUp && !input.assuranceData) {
			return {
				status: "step_up_required",
				stepUpAuth: stepUp,
				checkoutPayload: {
					srcCorrelationId: checkout.srcCorrelationId ?? input.srcCorrelationId,
					srcDigitalCardId: input.srcDigitalCardId,
					srciTransactionId: checkout.srciTransactionId ?? null,
				},
				srciTransactionId: checkout.srciTransactionId ?? null,
			}
		}

		let encryptedPayload = checkout.encryptedPayload ?? null
		let assuranceData = checkout.assuranceData ?? input.assuranceData ?? null

		if (!encryptedPayload) {
			const payload = await visaSrcGetCheckoutPayload({
				srcCorrelationId: input.srcCorrelationId,
				srciTransactionId: checkout.srciTransactionId,
			})
			encryptedPayload = payload.encryptedPayload ?? null
			assuranceData = assuranceData ?? payload.assuranceData ?? null
		}

		const decryptedPayload = encryptedPayload
			? visaSrcDecryptEncryptedPayload(encryptedPayload)
			: null

		const resolvedCardId =
			input.srcDigitalCardId ?? checkout.maskedCard?.srcDigitalCardId ?? null

		const checkoutPayload: Record<string, unknown> = {
			srcCorrelationId: checkout.srcCorrelationId ?? input.srcCorrelationId,
			srcDigitalCardId: resolvedCardId ?? null,
			srciTransactionId: checkout.srciTransactionId ?? null,
			encryptedPayload,
			decryptedPayload,
			assuranceData,
			checkout,
		}

		return {
			status: "ready",
			checkoutPayload,
			encryptedPayload,
			srciTransactionId: checkout.srciTransactionId ?? null,
			assuranceData,
		}
	}

	async completePayment(
		input: VisaSrcCompletePaymentInput & { amountPhp: number; currency?: string }
	): Promise<VisaSrcCompletePaymentResult> {
		let checkoutPayload = input.checkoutPayload

		if (this.usesLiveApi() && input.srcDigitalCardId) {
			const needsCheckout =
				typeof checkoutPayload.encryptedPayload !== "string" ||
				!String(checkoutPayload.encryptedPayload).trim()
			if (needsCheckout) {
				const executed = await this.executeCheckout({
					srcCorrelationId: input.srcCorrelationId,
					srcDigitalCardId: input.srcDigitalCardId,
					amountPhp: input.amountPhp,
					currency: input.currency,
					assuranceData: input.assuranceData,
				})
				if (executed.status === "step_up_required") {
					return {
						approved: false,
						authorizationCode: null,
						confirmationId: null,
						acquirerReference: null,
						declineReason:
							"Visa requires additional cardholder authentication. Complete step-up and retry payment.",
					}
				}
				checkoutPayload = executed.checkoutPayload
			}
		}

		const auth = await authorizeVisaSrcCheckout({
			intentId: input.intentId,
			amountPhp: input.amountPhp,
			currency: input.currency ?? "PHP",
			checkoutPayload,
		})

		if (!auth.approved) {
			if (this.usesLiveApi()) {
				try {
					await visaSrcConfirmTransaction({
						srcCorrelationId: input.srcCorrelationId,
						authorizationOutcome: "DECLINED",
						srciTransactionId:
							typeof checkoutPayload.srciTransactionId === "string"
								? checkoutPayload.srciTransactionId
								: undefined,
					})
				} catch {
					// Best-effort decline notification to Visa.
				}
			}
			return {
				approved: false,
				authorizationCode: null,
				confirmationId: null,
				acquirerReference: null,
				declineReason: auth.declineReason,
			}
		}

		let confirmationId: string | null = null
		if (this.isDevSimulateEnabled()) {
			confirmationId = `dev-confirm-${input.intentId}`
		} else if (this.usesLiveApi()) {
			const assuranceData =
				checkoutPayload.assuranceData && typeof checkoutPayload.assuranceData === "object"
					? (checkoutPayload.assuranceData as Record<string, unknown>)
					: input.assuranceData
			const confirmation = await visaSrcConfirmTransaction({
				srcCorrelationId: input.srcCorrelationId,
				authorizationOutcome: "APPROVED",
				authorizationCode: auth.authorizationCode ?? undefined,
				srciTransactionId:
					typeof checkoutPayload.srciTransactionId === "string"
						? checkoutPayload.srciTransactionId
						: undefined,
				assuranceData,
			})
			confirmationId = confirmation.confirmationId ?? null
		}

		return {
			approved: true,
			authorizationCode: auth.authorizationCode,
			confirmationId,
			acquirerReference: auth.acquirerReference,
		}
	}

	async refundPayment(input: {
		intentId: string
		amountPhp: number
		acquirerReference: string | null
		reason: string
	}) {
		return refundVisaSrcPayment(input)
	}
}
