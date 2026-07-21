import { hitpayConfigured } from "@/services/hitpay/hitpay.client"
import type { HitpayService } from "@/services/hitpay/hitpay.service"
import { tlpeConfigured } from "@/services/tlpe/tlpe.client"
import type { TlpeService } from "@/services/tlpe/tlpe.service"
import { env } from "@/config/env.config"

import { renMeetingSessionDevSimulateAllowed } from "./booking-quote-payment"

export type MeetingPaymentProviderName = "hitpay" | "tlpe" | "visa_src"

export function getMeetingPaymentProvider(): MeetingPaymentProviderName {
	const raw = env.MEETING_PAYMENT_PROVIDER?.trim().toLowerCase()
	if (raw === "hitpay") return "hitpay"
	return "tlpe"
}

export function isMeetingPaymentProviderConfigured(
	provider: MeetingPaymentProviderName = getMeetingPaymentProvider()
): boolean {
	return provider === "hitpay" ? hitpayConfigured() : tlpeConfigured()
}

export function meetingPaymentProviderLabel(provider: MeetingPaymentProviderName): string {
	if (provider === "hitpay") return "HitPay"
	if (provider === "visa_src") return "Visa Click to Pay"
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

export interface MeetingProviderServices {
	hitpay: HitpayService
	tlpe: TlpeService
}

export function assertActiveMeetingPaymentProviderConfigured(
	services: MeetingProviderServices
): MeetingPaymentProviderName {
	const provider = getMeetingPaymentProvider()
	if (!isMeetingPaymentProviderConfigured(provider)) {
		throw new Error(
			`${meetingPaymentProviderLabel(provider)} is not configured on this server (MEETING_PAYMENT_PROVIDER=${provider})`
		)
	}
	return provider
}
