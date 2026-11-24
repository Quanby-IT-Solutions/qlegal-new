import { brandById } from "@/common/brand/brand"
import { runWithBrand } from "@/common/brand/brand-context"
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

	it("signs mail as the brand the request came through (SET-3)", async () => {
		// Reported from a NotarioPH inbox: the login-code mail read correctly and arrived
		// from "Quanby Legal". Only the welcome ever passed a sender name, so everything
		// else fell through to one process-wide env value — the part of a message a reader
		// sees before they open it.
		mutableEnv.RESEND_FROM_EMAIL = "Quanby Legal <noreply@quanbyit.com>"

		await runWithBrand(brandById("notarioph"), () =>
			adapter.sendTransactional("someone@example.test", "login_mfa_otp", {
				otp: "123456",
				name: "Ada",
			})
		)

		const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
			from: string
			subject: string
		}
		expect(body.from).toBe('"Notario.PH" <noreply@quanbyit.com>')
		// The verified address is untouched; only the name in front of it is the brand's.
		expect(body.subject).toBe("Your Notario.PH login code")
	})

	it("keeps the configured sender when no brand is in scope", async () => {
		mutableEnv.RESEND_FROM_EMAIL = "Quanby Legal <noreply@quanbyit.com>"

		await adapter.sendTransactional("someone@example.test", "login_mfa_otp", {
			otp: "123456",
			name: "Ada",
		})

		const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
			from: string
		}
		expect(body.from).toBe("Quanby Legal <noreply@quanbyit.com>")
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
	it("sends attachments as base64 with an explicit content type", async () => {
		mutableEnv.RESEND_FROM_EMAIL = "Quanby Legal <noreply@quanbyit.com>"

		await adapter.sendTransactional(
			"someone@outlook.com",
			"appointment_confirmed",
			{ appointmentTitle: "Notarization", scheduledAt: "2026-10-20T06:30:00.000Z" },
			{
				attachments: [
					{
						filename: "appointment.ics",
						content: Buffer.from("BEGIN:VCALENDAR\r\n", "utf8"),
						contentType: "text/calendar; charset=utf-8; method=PUBLISH",
					},
				],
			}
		)

		const body = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as {
			attachments: Array<{ filename: string; content: string; content_type: string }>
		}
		expect(body.attachments).toHaveLength(1)
		expect(body.attachments[0]!.filename).toBe("appointment.ics")
		// Resend expects snake_case `content_type`; a camelCase key is silently ignored and the
		// file arrives as application/octet-stream, which clients will not offer to add.
		expect(body.attachments[0]!.content_type).toBe("text/calendar; charset=utf-8; method=PUBLISH")
		expect(Buffer.from(body.attachments[0]!.content, "base64").toString("utf8")).toBe(
			"BEGIN:VCALENDAR\r\n"
		)
	})

	it("omits the attachments key entirely when there are none", async () => {
		mutableEnv.RESEND_FROM_EMAIL = "Quanby Legal <noreply@quanbyit.com>"

		await adapter.sendTransactional("someone@outlook.com", "appointment_declined", {})

		const body = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as Record<
			string,
			unknown
		>
		expect(body).not.toHaveProperty("attachments")
	})
})
