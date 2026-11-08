import { db } from "@/common/database/database.client"

import { AppointmentsService } from "./appointments.service"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("@/config/env.config", () => ({
	env: { NODE_ENV: "test" },
	publicAppUrl: () => "https://app.test",
	privacyPolicyUrl: () => "https://app.test/privacy-policy",
	termsUrl: () => "https://app.test/terms-of-use",
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_t, prop) => String(prop) })
	return new Proxy({}, { get: () => table })
})

const mockDb = db as unknown as { select: jest.Mock }

/** db.select().from().where() -> rows */
function mockRecipients(rows: Array<{ email: string | null }>) {
	const where = jest.fn().mockResolvedValue(rows)
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValueOnce({ from })
}

function appointmentRow(overrides: Record<string, unknown> = {}) {
	return {
		id: "appt-1",
		clientUserId: "client-1",
		enpUserId: "enp-1",
		title: "Deed of Absolute Sale",
		scheduledAt: new Date("2026-10-20T06:30:00.000Z"),
		durationMinutes: 45,
		description: null,
		location: "Makati City",
		meetingUrl: null,
		...overrides,
	} as never
}

describe("appointment lifecycle notifications", () => {
	const sendTransactional = jest.fn()
	// `email` is the first constructor arg; nothing else is touched by the notifier.
	const service = new (AppointmentsService as unknown as new (email: {
		sendTransactional: jest.Mock
	}) => AppointmentsService)({ sendTransactional })

	const notify = (service as any).notifyAppointmentLifecycle.bind(service)

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("emails the client only when the notary is not included", async () => {
		mockRecipients([{ email: "client@outlook.com" }])

		await notify(appointmentRow(), "appointment_requested", { enpName: "Atty. Reyes" })

		expect(sendTransactional).toHaveBeenCalledTimes(1)
		expect(sendTransactional.mock.calls[0][0]).toBe("client@outlook.com")
		expect(sendTransactional.mock.calls[0][1]).toBe("appointment_requested")
	})

	it("emails both the client and the notary when notifyEnp is set", async () => {
		mockRecipients([{ email: "client@outlook.com" }, { email: "enp@quanbyit.com" }])

		await notify(appointmentRow(), "appointment_confirmed", {
			enpName: "Atty. Reyes",
			notifyEnp: true,
		})

		expect(sendTransactional).toHaveBeenCalledTimes(2)
		expect(sendTransactional.mock.calls.map(c => c[0])).toEqual([
			"client@outlook.com",
			"enp@quanbyit.com",
		])
	})

	it("attaches the .ics only on a confirmation", async () => {
		mockRecipients([{ email: "client@outlook.com" }])
		await notify(appointmentRow(), "appointment_confirmed", {})
		const confirmedOpts = sendTransactional.mock.calls[0][3] as
			| { attachments?: Array<{ filename: string }> }
			| undefined
		expect(confirmedOpts?.attachments?.[0]?.filename).toBe("appointment.ics")

		jest.clearAllMocks()
		mockRecipients([{ email: "client@outlook.com" }])
		await notify(appointmentRow(), "appointment_cancelled", { reason: "client request" })
		expect(sendTransactional.mock.calls[0][3]).toBeUndefined()
	})

	it("passes the cancellation reason through", async () => {
		mockRecipients([{ email: "client@outlook.com" }])

		await notify(appointmentRow(), "appointment_cancelled", { reason: "Notary unavailable" })

		const vars = sendTransactional.mock.calls[0][2] as Record<string, string>
		expect(vars.reason).toBe("Notary unavailable")
		expect(vars.scheduledAt).toBe("2026-10-20T06:30:00.000Z")
		expect(vars.appointmentUrl).toBe("https://app.test/appointments/appt-1")
		expect(vars.appointmentPurpose).toBe("notarization")
	})

	it("marks consultation cancellations so the email copy can name the booking", async () => {
		mockRecipients([{ email: "client@outlook.com" }])

		await notify(appointmentRow({ appointmentPurpose: "consultation" }), "appointment_cancelled", {
			reason: "Lawyer unavailable",
		})

		const vars = sendTransactional.mock.calls[0][2] as Record<string, string>
		expect(vars.appointmentPurpose).toBe("consultation")
		expect(vars.reason).toBe("Lawyer unavailable")
	})

	it("skips recipients with no email instead of throwing", async () => {
		mockRecipients([{ email: null }, { email: "client@outlook.com" }])

		await notify(appointmentRow(), "appointment_requested", {})

		expect(sendTransactional).toHaveBeenCalledTimes(1)
		expect(sendTransactional.mock.calls[0][0]).toBe("client@outlook.com")
	})

	it("never lets a mail failure propagate and roll back the booking", async () => {
		mockRecipients([{ email: "client@outlook.com" }])
		sendTransactional.mockRejectedValueOnce(new Error("Resend error 403"))

		// Must resolve, not reject: the status change is already committed.
		await expect(notify(appointmentRow(), "appointment_cancelled", {})).resolves.toBeUndefined()
	})

	it("does not duplicate the send when the client and notary are the same user", async () => {
		mockRecipients([{ email: "same@quanbyit.com" }])

		await notify(appointmentRow({ enpUserId: "client-1" }), "appointment_confirmed", {
			notifyEnp: true,
		})

		expect(sendTransactional).toHaveBeenCalledTimes(1)
	})
})

describe("signing slot reschedule notification", () => {
	const sendTransactional = jest.fn()
	const service = new (AppointmentsService as unknown as new (email: {
		sendTransactional: jest.Mock
	}) => AppointmentsService)({ sendTransactional })

	const emailSlot = (service as any).emailSignerScheduleChange.bind(service)

	beforeEach(() => jest.clearAllMocks())

	it("emails the signer their new window and signing link", async () => {
		const limit = jest.fn().mockResolvedValue([{ email: "signer@outlook.com" }])
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		mockDb.select.mockReturnValueOnce({ from })

		await emailSlot({
			userId: "signer-1",
			documentTitle: "Deed of Absolute Sale",
			scheduledAt: "2026-10-20T06:30:00.000Z",
			url: "https://app.test/sign/abc",
		})

		expect(sendTransactional).toHaveBeenCalledTimes(1)
		expect(sendTransactional.mock.calls[0][1]).toBe("appointment_signing_slot_rescheduled")
		const vars = sendTransactional.mock.calls[0][2] as Record<string, string>
		expect(vars.appointmentTitle).toBe("Deed of Absolute Sale")
		expect(vars.appointmentUrl).toBe("https://app.test/sign/abc")
	})

	it("sends nothing when the signer has no email on file", async () => {
		const limit = jest.fn().mockResolvedValue([])
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		mockDb.select.mockReturnValueOnce({ from })

		await emailSlot({ userId: "ghost", documentTitle: "X", scheduledAt: "2026-01-01T00:00:00Z" })

		expect(sendTransactional).not.toHaveBeenCalled()
	})

	it("never lets a mail failure fail the reschedule", async () => {
		const limit = jest.fn().mockResolvedValue([{ email: "signer@outlook.com" }])
		const where = jest.fn().mockReturnValue({ limit })
		const from = jest.fn().mockReturnValue({ where })
		mockDb.select.mockReturnValueOnce({ from })
		sendTransactional.mockRejectedValueOnce(new Error("mail down"))

		await expect(
			emailSlot({ userId: "signer-1", documentTitle: "X", scheduledAt: "2026-01-01T00:00:00Z" })
		).resolves.toBeUndefined()
	})
})
