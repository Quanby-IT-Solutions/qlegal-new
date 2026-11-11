import { enpGovernmentIdNotice } from "./enp-government-id-notice"
import { deriveGovernmentIdValidation } from "./government-id-expiry-validation"

const validUntil = new Date("2026-11-10T12:00:00.000Z")

function validation(nowIso: string) {
	return deriveGovernmentIdValidation(
		{
			governmentIdValidUntil: validUntil,
			governmentIdExpiryNoticeDismissals: [],
			governmentIdExpiryNoticeSnoozeUntil: null,
		},
		new Date(nowIso),
		3
	)
}

describe("enpGovernmentIdNotice", () => {
	it("warns when a still-valid ID lapses before the scheduled session", () => {
		const notice = enpGovernmentIdNotice({
			validation: validation("2026-11-09T15:30:00.000Z"),
			scheduledAt: new Date("2026-11-12T02:00:00.000Z"),
			previous: null,
		})
		expect(notice).toBe("lapses_before_session")
	})

	it("does not repeat the same warning", () => {
		expect(
			enpGovernmentIdNotice({
				validation: validation("2026-11-09T15:30:00.000Z"),
				scheduledAt: new Date("2026-11-12T02:00:00.000Z"),
				previous: "lapses_before_session",
			})
		).toBeNull()
	})

	it("notifies expired after grace, and again when the client re-verifies", () => {
		const expired = validation("2026-11-13T16:00:00.000Z")
		expect(
			enpGovernmentIdNotice({
				validation: expired,
				scheduledAt: new Date("2026-11-20T02:00:00.000Z"),
				previous: null,
			})
		).toBe("expired")

		const current = deriveGovernmentIdValidation(
			{
				governmentIdValidUntil: new Date("2028-01-01T12:00:00.000Z"),
				governmentIdExpiryNoticeDismissals: [],
				governmentIdExpiryNoticeSnoozeUntil: null,
			},
			new Date("2026-11-20T04:00:00.000Z"),
			3
		)
		expect(
			enpGovernmentIdNotice({
				validation: current,
				scheduledAt: new Date("2026-11-20T02:00:00.000Z"),
				previous: "expired",
			})
		).toBe("reverified")
	})

	it("warns during grace when a session is already booked", () => {
		expect(
			enpGovernmentIdNotice({
				validation: validation("2026-11-10T16:30:00.000Z"),
				scheduledAt: new Date("2026-11-12T02:00:00.000Z"),
				previous: null,
			})
		).toBe("expired")
	})
})
