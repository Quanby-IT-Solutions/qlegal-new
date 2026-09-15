import { tlpeConfigured } from "@/services/tlpe/tlpe.client"
import { env } from "@/config/env.config"

import { renMeetingSessionDevSimulateAllowed } from "./booking-quote-payment"

export type MeetingPaymentProviderName = "hitpay" | "tlpe" | "visa_src"

export function getMeetingPaymentProvider(): "tlpe" {
	return "tlpe"
}

export function isMeetingPaymentProviderConfigured(
	provider: MeetingPaymentProviderName = getMeetingPaymentProvider()
): boolean {
	if (provider === "hitpay") return false
	return tlpeConfigured()
}

export function meetingPaymentProviderLabel(provider: MeetingPaymentProviderName): string {
	if (provider === "visa_src") return "Visa Click to Pay"
	if (provider === "hitpay") return "HitPay"
	return "AltPayNet TLPE"
}

/** True when explicit dev payment skip is enabled (development only). */
export function meetingPaymentDevSkipConfigured(): boolean {
	if (env.LOAD_TEST_MODE === "true") return true
	if (env.NODE_ENV !== "development") return false
	return env.MEETING_PAYMENT_DEV_SKIP === "true"
}

/** Dev skip for REN session fees (booking quote + in-meeting payment; not in-person IEN). */
export function renMeetingSessionDevSimulateEnabled(
	sessionMode: "remote" | "in_person" | "hybrid"
): boolean {
	return renMeetingSessionDevSimulateAllowed(sessionMode) && meetingPaymentDevSkipConfigured()
}

export function assertActiveMeetingPaymentProviderConfigured(): "tlpe" {
	const provider = getMeetingPaymentProvider()
	if (!isMeetingPaymentProviderConfigured(provider)) {
		throw new Error(
			`${meetingPaymentProviderLabel(provider)} is not configured on this server (MEETING_PAYMENT_PROVIDER=${provider})`
		)
	}
	return provider
}
