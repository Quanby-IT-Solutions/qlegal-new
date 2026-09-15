import { env } from "@/config/env.config"

import {
	assertActiveMeetingPaymentProviderConfigured,
	getMeetingPaymentProvider,
	isMeetingPaymentProviderConfigured,
	meetingPaymentDevSkipConfigured,
	meetingPaymentProviderLabel,
	renMeetingSessionDevSimulateEnabled,
} from "./meeting-payment-provider"

const mutableEnv = env as {
	MEETING_PAYMENT_PROVIDER: string | undefined
	NODE_ENV: string
	MEETING_PAYMENT_DEV_SKIP: string | undefined
	LOAD_TEST_MODE: string | undefined
}

jest.mock("@/config/env.config", () => ({
	env: {
		MEETING_PAYMENT_PROVIDER: "tlpe",
		NODE_ENV: "test",
		MEETING_PAYMENT_DEV_SKIP: "false",
		LOAD_TEST_MODE: "false",
	},
}))

const tlpeConfigured = jest.fn()

jest.mock("@/services/tlpe/tlpe.client", () => ({
	tlpeConfigured: () => tlpeConfigured(),
}))

describe("getMeetingPaymentProvider", () => {
	it("always uses TLPE", () => {
		expect(getMeetingPaymentProvider()).toBe("tlpe")
		mutableEnv.MEETING_PAYMENT_PROVIDER = "hitpay"
		expect(getMeetingPaymentProvider()).toBe("tlpe")
		mutableEnv.MEETING_PAYMENT_PROVIDER = undefined
		expect(getMeetingPaymentProvider()).toBe("tlpe")
	})
})

describe("isMeetingPaymentProviderConfigured", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		tlpeConfigured.mockReturnValue(true)
	})

	it("never treats leftover HitPay as configured", () => {
		expect(isMeetingPaymentProviderConfigured("hitpay")).toBe(false)
		expect(tlpeConfigured).not.toHaveBeenCalled()
	})

	it("checks tlpe for tlpe and visa_src", () => {
		expect(isMeetingPaymentProviderConfigured("tlpe")).toBe(true)
		expect(isMeetingPaymentProviderConfigured("visa_src")).toBe(true)
		expect(tlpeConfigured).toHaveBeenCalledTimes(2)
	})
})

describe("meetingPaymentProviderLabel", () => {
	it("returns human-readable labels", () => {
		expect(meetingPaymentProviderLabel("hitpay")).toBe("HitPay")
		expect(meetingPaymentProviderLabel("visa_src")).toBe("Visa Click to Pay")
		expect(meetingPaymentProviderLabel("tlpe")).toBe("AltPayNet TLPE")
	})
})

describe("meetingPaymentDevSkipConfigured", () => {
	beforeEach(() => {
		mutableEnv.LOAD_TEST_MODE = "false"
		mutableEnv.NODE_ENV = "test"
		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "true"
	})

	it("is true in load-test mode regardless of NODE_ENV", () => {
		mutableEnv.LOAD_TEST_MODE = "true"
		mutableEnv.NODE_ENV = "test"
		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "false"
		expect(meetingPaymentDevSkipConfigured()).toBe(true)
	})

	it("is false outside development", () => {
		expect(meetingPaymentDevSkipConfigured()).toBe(false)
	})

	it("is true only in development with flag enabled", () => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "true"
		expect(meetingPaymentDevSkipConfigured()).toBe(true)

		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "false"
		expect(meetingPaymentDevSkipConfigured()).toBe(false)
	})
})

describe("renMeetingSessionDevSimulateEnabled", () => {
	beforeEach(() => {
		mutableEnv.NODE_ENV = "development"
		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "true"
	})

	it("enables for remote and hybrid when dev skip is on", () => {
		expect(renMeetingSessionDevSimulateEnabled("remote")).toBe(true)
		expect(renMeetingSessionDevSimulateEnabled("hybrid")).toBe(true)
	})

	it("disables for in_person even when dev skip is on", () => {
		expect(renMeetingSessionDevSimulateEnabled("in_person")).toBe(false)
	})

	it("disables when dev skip is off", () => {
		mutableEnv.MEETING_PAYMENT_DEV_SKIP = "false"
		expect(renMeetingSessionDevSimulateEnabled("remote")).toBe(false)
	})
})

describe("assertActiveMeetingPaymentProviderConfigured", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		tlpeConfigured.mockReturnValue(true)
	})

	it("returns tlpe when configured", () => {
		expect(assertActiveMeetingPaymentProviderConfigured()).toBe("tlpe")
	})

	it("throws when TLPE is not configured", () => {
		tlpeConfigured.mockReturnValue(false)
		expect(() => assertActiveMeetingPaymentProviderConfigured()).toThrow(
			/AltPayNet TLPE is not configured on this server \(MEETING_PAYMENT_PROVIDER=tlpe\)/
		)
	})
})
