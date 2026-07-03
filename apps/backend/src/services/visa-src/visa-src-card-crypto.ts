import { env } from "@/config/env.config"

import { visaSrcJweEncrypt } from "./visa-src-jwe"
import { loadVisaSrcSandboxKeys } from "./visa-src-sandbox-keys"
import { visaSrcClientId } from "./visa-src.client"

export interface VisaSrcCardDetails {
	primaryAccountNumber: string
	panExpirationMonth: string
	panExpirationYear: string
	cardSecurityCode: string
	cardholderFullName: string
}

export interface VisaSrcConsumerDetails {
	email: string
	firstName?: string
	lastName?: string
	fullName?: string
	countryCode?: string
	languageCode?: string
}

function splitCardholderName(fullName: string): { firstName: string; lastName: string } {
	const trimmed = fullName.trim()
	if (!trimmed) return { firstName: "Cardholder", lastName: "Name" }
	const parts = trimmed.split(/\s+/)
	if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function panEncryptionPublicKey(): string {
	const keys = loadVisaSrcSandboxKeys()
	const fromEnv = env.VISA_SRC_SANDBOX_PAN_ENCRYPTION_KEY_PATH?.trim()
	if (!keys?.panEncryptionPublicKey && !fromEnv) {
		throw new Error(
			"Visa PAN encryption public key is not configured. Copy the sandbox PAN Encryption asset to visa-sandbox-assets/."
		)
	}
	return keys!.panEncryptionPublicKey
}

function panJweHeaderKid(): string {
	return env.VISA_SRC_API_KEY?.trim() || visaSrcClientId()
}

export function visaSrcEncryptCardDetails(card: VisaSrcCardDetails): string {
	const payload = JSON.stringify({
		card: {
			primaryAccountNumber: card.primaryAccountNumber.replace(/\s+/g, ""),
			panExpirationMonth: card.panExpirationMonth.padStart(2, "0"),
			panExpirationYear:
				card.panExpirationYear.length === 2
					? `20${card.panExpirationYear}`
					: card.panExpirationYear,
			cardSecurityCode: card.cardSecurityCode,
			cardholderFullName: card.cardholderFullName.trim(),
		},
	})

	return visaSrcJweEncrypt(payload, panEncryptionPublicKey(), {
		typ: "JOSE",
		kid: panJweHeaderKid(),
		iat: Date.now(),
	})
}

export function visaSrcEncryptConsumerDetails(consumer: VisaSrcConsumerDetails): string {
	const email = consumer.email.trim()
	const names = splitCardholderName(consumer.fullName ?? email.split("@")[0] ?? "Cardholder")
	const firstName = consumer.firstName?.trim() || names.firstName
	const lastName = consumer.lastName?.trim() || names.lastName
	const fullName = consumer.fullName?.trim() || `${firstName} ${lastName}`.trim()

	const payload = JSON.stringify({
		consumer: {
			firstName,
			lastName,
			fullName,
			consumerIdentity: {
				identityType: "EMAIL_ADDRESS",
				identityValue: email,
				identityProvider: "SRC",
			},
			emailAddress: email,
			countryCode: consumer.countryCode ?? "PH",
			languageCode: consumer.languageCode ?? "EN",
		},
	})

	return visaSrcJweEncrypt(payload, panEncryptionPublicKey(), {
		typ: "JOSE",
		kid: panJweHeaderKid(),
		iat: Date.now(),
	})
}
