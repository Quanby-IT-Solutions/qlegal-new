import {
	findSignerSlotScheduledAt,
	formatSignerScheduleNotOpenMessage,
	isSignerScheduleWindowOpen,
	signerScheduleWindowOpensAt,
} from "./signer-schedule-window"

describe("signer schedule window", () => {
	const scheduledAt = "2026-09-10T10:00:00.000Z"

	it("opens leadMinutes before scheduledAt", () => {
		const opensAt = signerScheduleWindowOpensAt(scheduledAt, 15)
		expect(opensAt?.toISOString()).toBe("2026-09-10T09:45:00.000Z")
		expect(
			isSignerScheduleWindowOpen({
				scheduledAt,
				now: new Date("2026-09-10T09:44:00.000Z"),
				leadMinutes: 15,
			})
		).toBe(false)
		expect(
			isSignerScheduleWindowOpen({
				scheduledAt,
				now: new Date("2026-09-10T09:45:00.000Z"),
				leadMinutes: 15,
			})
		).toBe(true)
	})

	it("treats missing schedule as always open", () => {
		expect(
			isSignerScheduleWindowOpen({
				scheduledAt: null,
				now: new Date("2026-01-01T00:00:00.000Z"),
				leadMinutes: 15,
			})
		).toBe(true)
	})

	it("maps notary meeting role onto ENP slot", () => {
		expect(
			findSignerSlotScheduledAt({
				slots: [
					{ role: "enp", scheduledAt },
					{ role: "principal", scheduledAt: "2026-09-11T10:00:00.000Z" },
				],
				role: "notary",
			})
		).toBe(scheduledAt)
	})

	it("formats a soft UI gate message", () => {
		expect(formatSignerScheduleNotOpenMessage(scheduledAt)).toMatch(/^Available at /)
	})
})
