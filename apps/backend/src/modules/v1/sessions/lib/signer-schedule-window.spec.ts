import {
	findSignerSlotScheduledAt,
	formatSignerScheduleNotOpenMessage,
	formatSignerScheduleWindowEndedMessage,
	getSignerLiveKitAdmissionWindowState,
	isSignerScheduleWindowOpen,
	signerScheduleWindowEndsAt,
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

	it("maps a client party onto the principal slot and an ENP onto the notary slot", () => {
		expect(
			findSignerSlotScheduledAt({
				slots: [
					{ role: "enp", scheduledAt },
					{ role: "principal", scheduledAt: "2026-09-11T10:00:00.000Z" },
				],
				role: "client",
			})
		).toBe("2026-09-11T10:00:00.000Z")
		expect(
			findSignerSlotScheduledAt({
				slots: [
					{ role: "enp", scheduledAt },
					{ role: "principal", scheduledAt: "2026-09-11T10:00:00.000Z" },
				],
				role: "enp",
			})
		).toBe(scheduledAt)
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
		expect(formatSignerScheduleNotOpenMessage(scheduledAt, { suggestReschedule: true })).toMatch(
			/Reschedule the signing time to continue in this live session/
		)
	})

	it("gates LiveKit admission from lead open through duration end", () => {
		expect(signerScheduleWindowEndsAt(scheduledAt, 30)?.toISOString()).toBe(
			"2026-09-10T10:30:00.000Z"
		)
		expect(
			getSignerLiveKitAdmissionWindowState({
				scheduledAt,
				durationMinutes: 30,
				leadMinutes: 15,
				now: new Date("2026-09-10T09:44:00.000Z"),
			})
		).toBe("before")
		expect(
			getSignerLiveKitAdmissionWindowState({
				scheduledAt,
				durationMinutes: 30,
				leadMinutes: 15,
				now: new Date("2026-09-10T10:00:00.000Z"),
			})
		).toBe("open")
		expect(
			getSignerLiveKitAdmissionWindowState({
				scheduledAt,
				durationMinutes: 30,
				leadMinutes: 15,
				now: new Date("2026-09-10T10:30:00.000Z"),
			})
		).toBe("ended")
		expect(formatSignerScheduleWindowEndedMessage(scheduledAt, 30)).toMatch(
			/joining window ended at /
		)
	})
})
