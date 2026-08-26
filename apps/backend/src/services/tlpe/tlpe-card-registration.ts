import { randomUUID } from "node:crypto"

import { env } from "@/config/env.config"

import type { TlpeCustomerInput } from "./tlpe-customer-mapper"
import { resolveTlpeSigningAlgorithm, signTlpeJwt } from "./tlpe-jwt"
import { resolveTlpePaymentOption } from "./tlpe-options"
import { buildTlpeRouterJwtPayload } from "./tlpe-payload"
import { tlpeApiBaseUrl, tlpeRequest, tlpeSecret } from "./tlpe.client"

export interface CreateCardRegistrationPageInput {
	customer: TlpeCustomerInput
	/** Custom param used to correlate webhook → pending tlpe_saved_cards row. */
	pendingCardId: string
	callbackUrl?: string
	paymentOptionCode?: string
}

export interface CardRegistrationPageResult {
	registrationPageId: string | null
	redirectUrl: string
	statusCode: string | null
}

interface CardRegistrationPageApiResponse {
	data?: {
		registration_page_id?: string
		reference?: string
		redirect_url?: string
		status_code?: string
		status_description?: string
		masked_pan?: string
	}
}

function splitName(full: string): { firstName: string; lastName: string } {
	const trimmed = full.trim()
	if (!trimmed) return { firstName: "Client", lastName: "User" }
	const parts = trimmed.split(/\s+/)
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	const lastName = parts.pop()!
	return { firstName: parts.join(" "), lastName }
}

/**
 * Hosted Card Registration Page — POST /card-registration/page
 * ([docs](https://developers.tlpe.io/post-card-registration/))
 */
export async function createCardRegistrationPage(
	input: CreateCardRegistrationPageInput
): Promise<CardRegistrationPageResult> {
	const option = input.paymentOptionCode?.trim()
		? await resolveTlpePaymentOption(input.paymentOptionCode)
		: // Card registration must use a card brand option — not GCash/Maya/QR defaults.
			(await resolveTlpePaymentOption("Card")) ??
			(await resolveTlpePaymentOption("Mastercard")) ??
			(await resolveTlpePaymentOption("Visa")) ??
			(await resolveTlpePaymentOption())
	if (!option) {
		throw new Error(
			"TLPE returned no payment options for card registration. Confirm credentials and IP whitelist."
		)
	}
	const optionLabel = option.value.trim().toLowerCase()
	if (!/card|visa|master/.test(optionLabel)) {
		throw new Error(
			`Card registration requires a Card/Visa/Mastercard payment option from AltPayNet; got "${option.value}". Ask AltPayNet to enable card options for this merchant.`
		)
	}

	const email =
		typeof input.customer.email === "string" && input.customer.email.includes("@")
			? input.customer.email.trim()
			: "client@qlegal.local"
	const { firstName, lastName } = splitName(input.customer.name ?? "Client User")
	const mobile =
		typeof input.customer.phone === "string" && input.customer.phone.trim().length >= 10
			? input.customer.phone.trim().startsWith("+")
				? input.customer.phone.trim()
				: `+63${input.customer.phone.trim().replace(/^0/, "")}`
			: "+639000000000"

	const billing = {
		line1:
			typeof input.customer.address === "string" && input.customer.address.trim().length > 0
				? input.customer.address.trim()
				: "Philippines",
		line2: "N/A",
		city_municipality:
			typeof input.customer.city === "string" && input.customer.city.trim().length > 0
				? input.customer.city.trim()
				: "Manila",
		zip:
			typeof input.customer.zipCode === "string" && input.customer.zipCode.trim().length > 0
				? input.customer.zipCode.trim()
				: "1000",
		state_province_region:
			typeof input.customer.province === "string" && input.customer.province.trim().length > 0
				? input.customer.province.trim()
				: "NCR",
		country_code: "PH",
	}

	const callbackUrl =
		input.callbackUrl?.trim() ||
		env.TLPE_CALLBACK_URL?.trim() ||
		`${(env.PUBLIC_APP_URL ?? "http://localhost:3001").replace(/\/$/, "")}/profile?focus=cards`

	const data = {
		customer: {
			first_name: firstName,
			last_name: lastName,
			billing_address: billing,
			shipping_address: billing,
			contact: { email, mobile },
		},
		custom_parameters: {
			qlegal_saved_card_id: input.pendingCardId,
		},
		route: {
			callback_url: callbackUrl,
			notify_user: false,
		},
		option: option.code,
		time_offset: "+08:00",
		customer_ip_address: "0.0.0.0",
	}

	const secret = tlpeSecret()
	const apiUrl = tlpeApiBaseUrl()
	const jwtPayload = buildTlpeRouterJwtPayload("/card-registration/page", data)
	const payload = signTlpeJwt(jwtPayload, secret, {
		algorithm: resolveTlpeSigningAlgorithm(secret, apiUrl),
	})

	const res = await tlpeRequest<CardRegistrationPageApiResponse>("/card-registration/page", {
		method: "POST",
		body: JSON.stringify({ payload }),
	})

	const redirectUrl =
		typeof res.data?.redirect_url === "string" ? res.data.redirect_url.trim() : ""
	if (!redirectUrl) {
		const code = res.data?.status_code ?? "unknown"
		const desc = res.data?.status_description ?? "missing redirect_url"
		throw new Error(`TLPE card registration page failed (${code}): ${desc}`)
	}

	const registrationPageId =
		(typeof res.data?.registration_page_id === "string" && res.data.registration_page_id.trim()) ||
		(typeof res.data?.reference === "string" && res.data.reference.trim()) ||
		null

	return {
		registrationPageId,
		redirectUrl,
		statusCode: typeof res.data?.status_code === "string" ? res.data.status_code : null,
	}
}

/**
 * Delete Card Registration — DELETE /card-registration
 * ([docs](https://developers.tlpe.io/post-card-registration/))
 */
export async function deleteCardRegistration(reference: string): Promise<void> {
	const ref = reference.trim()
	if (!ref) throw new Error("Card registration reference is required")
	await tlpeRequest<unknown>("/card-registration", {
		method: "DELETE",
		body: JSON.stringify({ reference: ref }),
	})
}

/** Correlation id for a new pending saved-card row before TLPE redirect. */
export function newPendingSavedCardCorrelationId(): string {
	return randomUUID()
}
