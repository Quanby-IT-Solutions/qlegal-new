jest.mock("./tlpe.client", () => ({
	tlpeApiBaseUrl: () => "https://test-api.tlpe.io",
	tlpeSecret: () => "test-hmac-secret",
	tlpeRequest: jest.fn(),
	tlpeAuthorizationHeader: () => "auth-token",
	tlpeConfigured: () => true,
	tlpeTestMode: () => true,
	tlpeDevTestSimulateEnabled: () => true,
}))

jest.mock("@/config/env.config", () => ({
	env: {
		TLPE_CALLBACK_URL: "https://example.com/profile",
		PUBLIC_APP_URL: "https://example.com",
		TLPE_PAYMENT_OPTION_CODE: "",
	},
}))

jest.mock("./tlpe-options", () => ({
	resolveTlpePaymentOption: jest.fn(async () => ({ code: "opt", value: "Card" })),
}))

import { buildNearTermOneShotSchedule } from "./tlpe-schedule-payment"
import { buildTlpeRouterJwtPayload } from "./tlpe-payload"

describe("buildNearTermOneShotSchedule", () => {
	it("uses exact CRON fields (no open-ended wildcards on every unit)", () => {
		const schedule = buildNearTermOneShotSchedule(new Date("2026-08-25T04:00:00.000Z"))
		expect(schedule.second).toMatch(/^\d+$/)
		expect(schedule.minute).toMatch(/^\d+$/)
		expect(schedule.hour).toMatch(/^\d+$/)
		expect(schedule.day_of_month).toMatch(/^\d+$/)
		expect(schedule.month).toMatch(/^\d+$/)
		expect(schedule.day_of_week).toBe("?")
		expect(schedule.second).not.toBe("*")
		expect(schedule.minute).not.toBe("*")
		expect(schedule.hour).not.toBe("*")
		expect(schedule.day_of_month).not.toBe("*")
		expect(schedule.month).not.toBe("*")
	})
})

describe("saved-card TLPE JWT paths", () => {
	it("card registration page JWT path is /card-registration/page", () => {
		const envelope = buildTlpeRouterJwtPayload("/card-registration/page", {
			custom_parameters: { qlegal_saved_card_id: "card-1" },
		})
		expect(envelope.method).toBe("POST")
		expect(envelope.path).toBe("/card-registration/page")
	})

	it("schedule JWT includes credit_card.reference and finite schedule", () => {
		const schedule = buildNearTermOneShotSchedule()
		const envelope = buildTlpeRouterJwtPayload("/schedule", {
			credit_card: { reference: "reg-ref-abc" },
			schedule,
			payment: {
				amount: 100,
				currency: "PHP",
				merchant_reference_id: "intent-1",
			},
		})
		expect(envelope.path).toBe("/schedule")
		const data = envelope.data as Record<string, unknown>
		expect(data.credit_card).toEqual({ reference: "reg-ref-abc" })
		expect(data.schedule).toEqual(schedule)
	})
})
