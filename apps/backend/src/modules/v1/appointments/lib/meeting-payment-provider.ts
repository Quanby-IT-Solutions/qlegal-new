import type { HitpayService } from "@/services/hitpay/hitpay.service"
import { tlpeConfigured, tlpeDevTestSimulateEnabled } from "@/services/tlpe/tlpe.client"
import type { TlpeService } from "@/services/tlpe/tlpe.service"

export type MeetingPaymentProviderName = "hitpay" | "tlpe"

/** Meeting session payments use AltPayNet TLPE only (HitPay rollback disabled). */
export function getMeetingPaymentProvider(): MeetingPaymentProviderName {
	return "tlpe"
}

export function isMeetingPaymentProviderConfigured(
	_provider: MeetingPaymentProviderName = getMeetingPaymentProvider()
): boolean {
	return tlpeConfigured()
}

export function isMeetingPaymentDevSimulateAllowed(
	_provider: MeetingPaymentProviderName = getMeetingPaymentProvider()
): boolean {
	return tlpeDevTestSimulateEnabled()
}

export function meetingPaymentProviderLabel(provider: MeetingPaymentProviderName): string {
	return provider === "hitpay" ? "HitPay" : "AltPayNet TLPE"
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
