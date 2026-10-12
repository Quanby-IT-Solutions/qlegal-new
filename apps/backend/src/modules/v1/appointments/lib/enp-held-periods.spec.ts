import {
	findProposedSlotClash,
	loadEnpHeldPeriods,
	type HeldPeriodsReader,
} from "./enp-held-periods"

jest.mock("@repo/db/schema", () => ({
	appointments: {
		enpUserId: "enp_user_id",
		scheduledAt: "scheduled_at",
		durationMinutes: "duration_minutes",
		status: "status",
	},
	documentReviewRequests: {
		enpUserId: "enp_user_id",
		proposedSlots: "proposed_slots",
		quoteDurationMinutes: "quote_duration_minutes",
		status: "status",
	},
}))

jest.mock("@/common/database/database.client", () => ({ db: {} }))

/** Answers the appointments query first and the requests query second, as the loader asks. */
function readerReturning(
	appointmentRows: { scheduledAt: Date; durationMinutes: number }[],
	reviewRows: { proposedSlots: string[]; durationMinutes: number | null }[]
): HeldPeriodsReader {
	const answers: unknown[][] = [appointmentRows, reviewRows]
	return {
		select: () => ({
			from: () => ({ where: () => Promise.resolve(answers.shift() ?? []) }),
		}),
	} as unknown as HeldPeriodsReader
}

// Mon 21 Sep 2026, Manila (UTC+8): 10:00 = 02:00Z
const at = (hhmmUtc: string) => `2026-09-21T${hhmmUtc}:00.000Z`
const fromMs = Date.parse(at("01:00"))
const toMs = Date.parse(at("09:00"))

describe("loadEnpHeldPeriods", () => {
	it("CON22-T06 holds a booking for its length and each proposed time of a pending request for the request's length", async () => {
		const held = await loadEnpHeldPeriods(
			readerReturning(
				[{ scheduledAt: new Date(at("02:00")), durationMinutes: 90 }],
				[
					{ proposedSlots: [at("05:00"), at("07:00")], durationMinutes: 60 },
					{ proposedSlots: [at("08:00")], durationMinutes: null },
				]
			),
			"enp-1",
			fromMs,
			toMs
		)
		expect(held).toEqual([
			{ start: at("02:00"), end: at("03:30") },
			{ start: at("05:00"), end: at("06:00") },
			{ start: at("07:00"), end: at("08:00") },
			{ start: at("08:00"), end: at("08:30") },
		])
	})

	it("CON22-T07 drops proposed times outside the window, keeps one still running into it", async () => {
		const held = await loadEnpHeldPeriods(
			readerReturning(
				[],
				[
					{
						proposedSlots: [at("00:30"), at("09:00"), "2026-10-30T02:00:00.000Z"],
						durationMinutes: 60,
					},
				]
			),
			"enp-1",
			fromMs,
			toMs
		)
		expect(held).toEqual([{ start: at("00:30"), end: at("01:30") }])
	})
})

describe("findProposedSlotClash", () => {
	const bookedTenToElevenThirty = () =>
		readerReturning([{ scheduledAt: new Date(at("02:00")), durationMinutes: 90 }], [])

	it("CON22-T08 refuses an hour starting 10:30 when 10:00 to 11:30 is booked", async () => {
		expect(
			await findProposedSlotClash(bookedTenToElevenThirty(), "enp-1", [at("02:30")], 60)
		).toEqual({ start: at("02:30"), end: at("03:30") })
	})

	it("CON22-T09 refuses a two-hour request at 09:00 that runs into the 10:00 booking", async () => {
		expect(
			await findProposedSlotClash(bookedTenToElevenThirty(), "enp-1", [at("01:00")], 120)
		).not.toBeNull()
	})

	it("CON22-T10 accepts a time that starts when the booking ends", async () => {
		expect(
			await findProposedSlotClash(bookedTenToElevenThirty(), "enp-1", [at("03:30")], 90)
		).toBeNull()
	})

	it("CON22-T11 a request with no proposed time is not checked against the calendar at all", async () => {
		const unread = {
			select: () => {
				throw new Error("read the lawyer's bookings for a request with no time")
			},
		} as unknown as HeldPeriodsReader
		expect(await findProposedSlotClash(unread, "enp-1", [], 60)).toBeNull()
	})
})
