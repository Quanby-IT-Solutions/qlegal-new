import { JUANNOTARIO_FOOTER_NOTE } from "@repo/notarial-pdf"

import { footerNoteAppointmentId, notarizedFooterNoteFor } from "./qsign-footer-note"

jest.mock("@repo/db/schema", () => ({
	appointments: { id: "appointments.id", clientUserId: "appointments.client_user_id" },
	users: { id: "users.id", signupChannel: "users.signup_channel" },
}))

function executor(rows: Array<{ signupChannel: string | null }>) {
	const chain = {
		select: jest.fn(() => chain),
		from: jest.fn(() => chain),
		innerJoin: jest.fn(() => chain),
		where: jest.fn(() => chain),
		limit: jest.fn(async () => rows),
	}
	return chain
}

describe("notarizedFooterNoteFor", () => {
	it("prints the JuanNotario note when the requesting client registered on the JuanNotario page", async () => {
		const tx = executor([{ signupChannel: "juannotaryo" }])
		await expect(notarizedFooterNoteFor(tx as never, "appt-1")).resolves.toBe(
			JUANNOTARIO_FOOTER_NOTE
		)
		expect(tx.innerJoin).toHaveBeenCalled()
	})

	it.each([[null], ["something-else"]])("prints nothing for a client tagged %p", async tag => {
		const tx = executor([{ signupChannel: tag }])
		await expect(notarizedFooterNoteFor(tx as never, "appt-1")).resolves.toBeUndefined()
	})

	it("prints nothing when the appointment is not found", async () => {
		await expect(notarizedFooterNoteFor(executor([]) as never, "appt-1")).resolves.toBeUndefined()
	})

	it("does not query without an appointment (QuickSign with no booking)", async () => {
		const tx = executor([{ signupChannel: "juannotaryo" }])
		await expect(notarizedFooterNoteFor(tx as never, null)).resolves.toBeUndefined()
		await expect(notarizedFooterNoteFor(tx as never, "  ")).resolves.toBeUndefined()
		expect(tx.select).not.toHaveBeenCalled()
	})
})

describe("footerNoteAppointmentId", () => {
	it("prefers the project's own appointment", () => {
		expect(
			footerNoteAppointmentId(
				{ appointmentId: "a1" },
				{ kind: "meeting", appointmentId: "a2" }
			)
		).toBe("a1")
	})
	it("falls back to the meeting scope's appointment", () => {
		expect(
			footerNoteAppointmentId({ appointmentId: null }, { kind: "meeting", appointmentId: "a2" })
		).toBe("a2")
	})
	it("has none for a QuickSign project with no booking", () => {
		expect(footerNoteAppointmentId({ appointmentId: null }, { kind: "quicksign" })).toBeNull()
	})
})
