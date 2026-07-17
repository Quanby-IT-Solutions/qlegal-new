import { env } from "@/config/env.config"

export function buildVisaSrcDpaTransactionOptions(input: {
	amountPhp: number
	currencyCode?: string
}) {
	const currencyCode = input.currencyCode ?? "PHP"
	return {
		transactionAmount: {
			transactionAmount: input.amountPhp,
			transactionCurrencyCode: currencyCode,
		},
		authenticationPreferences: {
			payloadRequested: "AUTHENTICATED",
		},
		...(env.VISA_SRC_ACQUIRER_MERCHANT_ID?.trim()
			? { acquirerMerchantId: env.VISA_SRC_ACQUIRER_MERCHANT_ID.trim() }
			: {}),
		...(env.VISA_SRC_ACQUIRER_BIN?.trim() ? { acquirerBin: env.VISA_SRC_ACQUIRER_BIN.trim() } : {}),
		merchantName: "Q-Legal",
		paymentOptions: [
			{
				// AUTHENTICATED payloads require LONG_FORM per Visa SRC docs.
				dynamicDataType: "CARD_APPLICATION_CRYPTOGRAM_LONG_FORM",
			},
		],
	}
}
