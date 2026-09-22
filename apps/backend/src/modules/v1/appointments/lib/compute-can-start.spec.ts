import {
	computeCanStart,
	formatRenMeetingStartBlockedMessage,
	meetingStartWindowOpensAt,
} from "./compute-can-start"

describe("computeCanStart", () => {
	const scheduledAt = new Date("2026-09-10T10:00:00.000Z")
	const leadMinutes = 15
	const durationMinutes = 60

	it("is false when status is not confirmed", () => {
		expect(
			computeCanStart({
				status: "quote_sent",
				scheduledAt,
				durationMinutes,
				now: scheduledAt,
				leadMinutes,
			})
		).toBe(false)
	})

	it("opens lead minutes before scheduledAt", () => {
		const opensAt = meetingStartWindowOpensAt(scheduledAt, leadMinutes)
		expect(
			computeCanStart({
				status: "confirmed",
				scheduledAt,
				durationMinutes,
				now: new Date(opensAt.getTime() - 1),
				leadMinutes,
			})
		).toBe(false)
		expect(
			computeCanStart({
				status: "confirmed",
				scheduledAt,
				durationMinutes,
				now: opensAt,
				leadMinutes,
			})
		).toBe(true)
	})

	it("closes at scheduledAt + duration", () => {
		const closesAt = new Date(scheduledAt.getTime() + durationMinutes * 60_000)
		expect(
			computeCanStart({
				status: "confirmed",
				scheduledAt,
				durationMinutes,
				now: new Date(closesAt.getTime() - 1),
				leadMinutes,
			})
		).toBe(true)
		expect(
			computeCanStart({
				status: "confirmed",
				scheduledAt,
				durationMinutes,
				now: closesAt,
				leadMinutes,
			})
		).toBe(false)
	})

	it("allows consultation start any time after confirm until the window ends", () => {
		expect(
			computeCanStart({
				status: "confirmed",
				scheduledAt,
				durationMinutes,
				now: new Date(scheduledAt.getTime() - 24 * 60 * 60_000),
				leadMinutes,
				appointmentPurpose: "consultation",
			})
		).toBe(true)
		expect(
			computeCanStart({
				status: "confirmed",
				scheduledAt,
				durationMinutes,
				now: new Date(scheduledAt.getTime() + durationMinutes * 60_000),
				leadMinutes,
				appointmentPurpose: "consultation",
			})
		).toBe(false)
	})
})

describe("formatRenMeetingStartBlockedMessage", () => {
	const scheduledAt = new Date("2026-09-10T10:00:00.000Z")

	it("mentions open time when too early", () => {
		const message = formatRenMeetingStartBlockedMessage({
			scheduledAt,
			durationMinutes: 60,
			now: new Date("2026-09-10T09:00:00.000Z"),
			leadMinutes: 15,
		})
		expect(message).toMatch(/opens at/i)
	})

	it("mentions ended window when too late", () => {
		const message = formatRenMeetingStartBlockedMessage({
			scheduledAt,
			durationMinutes: 60,
			now: new Date("2026-09-10T12:00:00.000Z"),
			leadMinutes: 15,
		})
		expect(message).toMatch(/ended/i)
	})
})
