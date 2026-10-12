import { env } from "@/config/env.config"

import { ResendEmailAdapter } from "./resend-email.adapter"

jest.mock("@/config/env.config", () => ({
	env: { RESEND_API_KEY: "re_test", RESEND_FROM_EMAIL: undefined },
	privacyPolicyUrl: () => "https://example.test/privacy",
	termsUrl: () => "https://example.test/terms",
	publicAppUrl: () => "https://example.test",
}))

const mutableEnv = env as unknown as {
	RESEND_API_KEY?: string
	RESEND_FROM_EMAIL?: string
}

describe("ResendEmailAdapter sender resolution", () => {
	const adapter = new ResendEmailAdapter()
	const fetchMock = jest.fn()

	beforeEach(() => {
		jest.clearAllMocks()
		mutableEnv.RESEND_API_KEY = "re_test"
		global.fetch = fetchMock as unknown as typeof fetch
		fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => "" })
	})

	it("refuses to send when RESEND_FROM_EMAIL is unset", async () => {
		mutableEnv.RESEND_FROM_EMAIL = undefined

		// Falling back to Resend's shared `onboarding@resend.dev` sandbox sender would deliver
		// only to the Resend account owner, silently dropping every other recipient. Failing
		// loudly here is the whole point.
		await expect(
			adapter.sendTransactional("someone@yahoo.com", "login_mfa_otp", { otp: "123456" })
		).rejects.toThrow("RESEND_FROM_EMAIL is not set")
		expect(fetchMock).not.toHaveBeenCalled()
	})

	it("never falls back to the Resend sandbox sender", async () => {
		mutableEnv.RESEND_FROM_EMAIL = "   "

		await expect(
			adapter.sendTransactional("someone@yahoo.com", "login_mfa_otp", { otp: "123456" })
		).rejects.toThrow("RESEND_FROM_EMAIL is not set")
	})

	it("sends from the configured verified sender", async () => {
		mutableEnv.RESEND_FROM_EMAIL = "Quanby Legal <noreply@quanbyit.com>"

		await adapter.sendTransactional("someone@yahoo.com", "login_mfa_otp", {
			otp: "123456",
			expiresMinutes: "5",
			name: "Ada",
		})

		expect(fetchMock).toHaveBeenCalledTimes(1)
		const body = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as {
			from: string
			to: string[]
			subject: string
		}
		expect(body.from).toBe("Quanby Legal <noreply@quanbyit.com>")
		expect(body.to).toEqual(["someone@yahoo.com"])
		expect(body.subject).toBeTruthy()
	})
})
