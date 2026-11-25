import { qreditChargeLabel, summarizeAppointmentQreditCharges } from "./qredit-charge-summary"

describe("summarizeAppointmentQreditCharges", () => {
	it("returns null when the appointment has no charges", () => {
		expect(summarizeAppointmentQreditCharges([])).toBeNull()
	})

	it("groups debits by type and splits balance vs postpaid", () => {
		const summary = summarizeAppointmentQreditCharges([
			{
				entryType: "session_fee",
				amountTokens: -2,
				postpaidTokens: 1,
				createdAt: new Date("2026-10-15T01:00:00Z"),
			},
			{
				entryType: "session_liveness",
				amountTokens: -1,
				postpaidTokens: 0,
				createdAt: new Date("2026-10-15T02:00:00Z"),
			},
			{
				entryType: "session_fee",
				amountTokens: -1,
				postpaidTokens: 1,
				createdAt: new Date("2026-10-15T01:30:00Z"),
			},
		])

		expect(summary).toEqual({
			totalTokens: 4,
			coveredByBalanceTokens: 2,
			postpaidTokens: 2,
			chargedAt: "2026-10-15T02:00:00.000Z",
			lines: [
				{ entryType: "session_fee", label: "Session fee", tokens: 3 },
				{ entryType: "session_liveness", label: "Liveness check", tokens: 1 },
			],
		})
	})

	it("uses the quote-style breakdown when it matches the session charge", () => {
		const summary = summarizeAppointmentQreditCharges(
			[
				{
					entryType: "session_fee",
					amountTokens: -3,
					postpaidTokens: 3,
					createdAt: new Date("2026-10-15T01:00:00Z"),
				},
				{
					entryType: "ren_reschedule",
					amountTokens: -1,
					postpaidTokens: 0,
					createdAt: new Date("2026-10-14T01:00:00Z"),
				},
			],
			[
				{ label: "1 Principal × 1 Qredit", tokens: 1 },
				{ label: "ENP × 1 Qredit", tokens: 1 },
				{ label: "ENP recording × 1 Qredit", tokens: 1 },
			]
		)

		expect(summary?.lines).toEqual([
			{ entryType: "session_fee", label: "1 Principal × 1 Qredit", tokens: 1 },
			{ entryType: "session_fee", label: "ENP × 1 Qredit", tokens: 1 },
			{ entryType: "session_fee", label: "ENP recording × 1 Qredit", tokens: 1 },
			{ entryType: "ren_reschedule", label: "REN reschedule", tokens: 1 },
		])
		expect(summary?.totalTokens).toBe(4)
	})

	it("falls back to ledger types when the breakdown does not match the charge", () => {
		const summary = summarizeAppointmentQreditCharges(
			[
				{
					entryType: "session_fee",
					amountTokens: -3,
					postpaidTokens: 0,
					createdAt: new Date("2026-10-15T01:00:00Z"),
				},
			],
			[
				{ label: "1 Principal × 1 Qredit", tokens: 1 },
				{ label: "ENP × 1 Qredit", tokens: 1 },
			]
		)

		expect(summary?.lines).toEqual([{ entryType: "session_fee", label: "Session fee", tokens: 3 }])
	})

	it("labels unknown entry types readably", () => {
		expect(qreditChargeLabel("session_extra_thing")).toBe("Session extra thing")
	})

	it("keeps fractional OFW promo Qredits (2.5) instead of flooring", () => {
		const summary = summarizeAppointmentQreditCharges(
			[
				{
					entryType: "session_fee",
					amountTokens: -2.5,
					postpaidTokens: 2.5,
					createdAt: new Date("2026-11-24T13:07:23Z"),
				},
			],
			[{ label: "1 × 30 min × 5 Qredits × 50%", tokens: 2.5 }]
		)

		expect(summary?.totalTokens).toBe(2.5)
		expect(summary?.postpaidTokens).toBe(2.5)
		expect(summary?.lines).toEqual([
			{ entryType: "session_fee", label: "1 × 30 min × 5 Qredits × 50%", tokens: 2.5 },
		])
	})
})
