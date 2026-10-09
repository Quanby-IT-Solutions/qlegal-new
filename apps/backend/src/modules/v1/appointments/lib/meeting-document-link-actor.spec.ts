import { resolveMeetingDocumentLinkActor } from "./meeting-document-link-actor"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? "ORPCError")
			this.code = code
		}
	},
}))

const base = {
	enpUserId: "enp-1",
	clientUserId: "client-1",
	status: "in_session",
	appointmentPurpose: "consultation",
}

describe("resolveMeetingDocumentLinkActor", () => {
	it("lets the booking client link during their own in-session consultation", () => {
		expect(resolveMeetingDocumentLinkActor(base, "client-1")).toBe("client")
	})

	it("still lets the ENP link, on a consultation and on a notarisation", () => {
		expect(resolveMeetingDocumentLinkActor(base, "enp-1")).toBe("enp")
		expect(
			resolveMeetingDocumentLinkActor({ ...base, appointmentPurpose: "notarization" }, "enp-1")
		).toBe("enp")
		expect(resolveMeetingDocumentLinkActor({ ...base, appointmentPurpose: null }, "enp-1")).toBe(
			"enp"
		)
	})

	it("refuses the client on a notarisation, and on a missing purpose (defaults to notarisation)", () => {
		for (const appointmentPurpose of ["notarization", null, undefined]) {
			expect(() =>
				resolveMeetingDocumentLinkActor({ ...base, appointmentPurpose }, "client-1")
			).toThrow(expect.objectContaining({ code: "FORBIDDEN" }))
		}
	})

	it("refuses the client on a consultation that is not in session", () => {
		for (const status of ["pending", "confirmed", "completed", "cancelled"]) {
			expect(() => resolveMeetingDocumentLinkActor({ ...base, status }, "client-1")).toThrow(
				expect.objectContaining({ code: "BAD_REQUEST" })
			)
		}
	})

	it("refuses every other user, including on an in-session consultation", () => {
		expect(() => resolveMeetingDocumentLinkActor(base, "guest-9")).toThrow(
			expect.objectContaining({ code: "FORBIDDEN" })
		)
		expect(() =>
			resolveMeetingDocumentLinkActor({ ...base, clientUserId: null }, "guest-9")
		).toThrow(expect.objectContaining({ code: "FORBIDDEN" }))
	})
})
