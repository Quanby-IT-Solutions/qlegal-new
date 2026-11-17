import {
	assertAppointmentNotarizationNotFrozen,
	isAppointmentNotarizationFrozen,
	isNotarialAppointment,
	NOTARIZATION_UNAVAILABLE_MESSAGE,
} from "./assert-notarization-not-frozen"

const mockLimit = jest.fn()

jest.mock("@/common/database/database.client", () => ({
	get db() {
		return {
			select: () => ({ from: () => ({ where: () => ({ limit: mockLimit }) }) }),
		}
	},
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			opts?: { message?: string }
		) {
			super(opts?.message)
		}
	},
}))

describe("notarization freeze (T-007)", () => {
	beforeEach(() => mockLimit.mockReset())

	it("treats consultations and commission hearings as not notarial", () => {
		expect(isNotarialAppointment({ appointmentPurpose: "consultation" })).toBe(false)
		expect(isNotarialAppointment({ kind: "commission_hearing" })).toBe(false)
		expect(isNotarialAppointment({ appointmentPurpose: "notarization" })).toBe(true)
		expect(isNotarialAppointment({ appointmentPurpose: null })).toBe(true)
	})

	it("never reads the certificate for a consultation", async () => {
		await expect(
			isAppointmentNotarizationFrozen({ enpUserId: "enp_1", appointmentPurpose: "consultation" })
		).resolves.toBe(false)
		expect(mockLimit).not.toHaveBeenCalled()
	})

	it.each([
		["approved", false],
		["revoked", true],
		["pending", true],
		["rejected", true],
		["none", true],
	])("a %s certificate frozen=%s for notarization", async (status, frozen) => {
		mockLimit.mockResolvedValue([{ status }])
		await expect(
			isAppointmentNotarizationFrozen({ enpUserId: "enp_1", appointmentPurpose: "notarization" })
		).resolves.toBe(frozen)
	})

	it("freezes when no ENP is assigned or no profile exists", async () => {
		await expect(isAppointmentNotarizationFrozen({ enpUserId: null })).resolves.toBe(true)
		mockLimit.mockResolvedValue([])
		await expect(isAppointmentNotarizationFrozen({ enpUserId: "ghost" })).resolves.toBe(true)
	})

	it("throws FORBIDDEN with the neutral message, never the reason", async () => {
		mockLimit.mockResolvedValue([{ status: "revoked" }])
		await expect(
			assertAppointmentNotarizationNotFrozen({ enpUserId: "enp_1" })
		).rejects.toMatchObject({ code: "FORBIDDEN", message: NOTARIZATION_UNAVAILABLE_MESSAGE })
		mockLimit.mockResolvedValue([{ status: "approved" }])
		await expect(assertAppointmentNotarizationNotFrozen({ enpUserId: "enp_1" })).resolves.toBe(
			undefined
		)
	})
})
