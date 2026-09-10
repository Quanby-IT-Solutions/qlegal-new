import { describe, expect, it } from "vitest"

import {
	canStartRenMeetingFromSchedule,
	childRenMeetingStartLabel,
	isSharedRenSignerSchedule,
	resolveReviewSessionSignerSlots,
	splitRenSignerMeetings,
} from "./ren-signer-meeting-schedules"

describe("ren-signer-meeting-schedules", () => {
	it("treats identical minute schedules as shared", () => {
		expect(
			isSharedRenSignerSchedule([
				{ role: "enp", scheduledAt: "2026-09-07T04:22:00.000Z" },
				{ role: "principal", scheduledAt: "2026-09-07T04:22:00.000Z" },
			])
		).toBe(true)
		// ENP time is ignored — only client/witness schedules decide shared vs split.
		expect(
			isSharedRenSignerSchedule([
				{ role: "enp", scheduledAt: "2026-09-07T09:00:00.000Z" },
				{ role: "principal", scheduledAt: "2026-09-07T04:22:00.000Z" },
				{ role: "witness", scheduledAt: "2026-09-07T04:22:00.000Z" },
			])
		).toBe(true)
		expect(
			isSharedRenSignerSchedule([
				{ role: "enp", scheduledAt: "2026-09-07T04:22:00.000Z" },
				{ role: "principal", scheduledAt: "2026-09-07T04:22:00.000Z" },
				{ role: "witness", scheduledAt: "2026-09-07T05:22:00.000Z" },
			])
		).toBe(false)
	})

	it("pairs split children with non-ENP signer slots in order", () => {
		expect(
			splitRenSignerMeetings({
				slots: [
					{ role: "enp", scheduledAt: "2026-09-07T04:00:00.000Z" },
					{ role: "principal", scheduledAt: "2026-09-07T05:00:00.000Z" },
					{ role: "witness", scheduledAt: "2026-09-08T05:00:00.000Z" },
				],
				childAppointmentIds: ["child_1", "child_2"],
			})
		).toEqual([
			{
				childAppointmentId: "child_1",
				role: "principal",
				scheduledAt: "2026-09-07T05:00:00.000Z",
				label: "Client",
			},
			{
				childAppointmentId: "child_2",
				role: "witness",
				scheduledAt: "2026-09-08T05:00:00.000Z",
				label: "Witness 1",
			},
		])
	})

	it("resolves slots from review, then file, then appointment", () => {
		expect(
			resolveReviewSessionSignerSlots({
				request: {
					sessionSignerSlots: [{ role: "enp", scheduledAt: "2026-09-07T04:00:00.000Z" }],
					files: [],
				},
			})[0]?.scheduledAt
		).toBe("2026-09-07T04:00:00.000Z")

		expect(
			resolveReviewSessionSignerSlots({
				request: {
					sessionSignerSlots: [],
					files: [
						{
							sessionSignerSlots: [
								{ role: "principal", scheduledAt: "2026-09-07T05:00:00.000Z" },
							],
						} as never,
					],
				},
			})[0]?.role
		).toBe("principal")
	})

	it("opens the meeting window 15 minutes before the signer schedule", () => {
		expect(
			canStartRenMeetingFromSchedule({
				sessionMode: "remote",
				scheduledAt: "2026-09-07T04:22:00.000Z",
				durationMinutes: 60,
				now: new Date("2026-09-07T04:06:00.000Z"),
			})
		).toBe(false)
		expect(
			canStartRenMeetingFromSchedule({
				sessionMode: "remote",
				scheduledAt: "2026-09-07T04:22:00.000Z",
				durationMinutes: 60,
				now: new Date("2026-09-07T04:07:00.000Z"),
			})
		).toBe(true)
	})

	it("labels child REN meetings from a two-slot appointment", () => {
		expect(
			childRenMeetingStartLabel([
				{ role: "enp", scheduledAt: "2026-09-07T04:00:00.000Z" },
				{ role: "principal", scheduledAt: "2026-09-07T04:00:00.000Z" },
			])
		).toBe("Start Client meeting")
		expect(
			childRenMeetingStartLabel([
				{ role: "enp", scheduledAt: "2026-09-07T04:00:00.000Z" },
				{ role: "witness", scheduledAt: "2026-09-07T05:00:00.000Z" },
			])
		).toBe("Start Witness meeting")
		expect(
			childRenMeetingStartLabel([
				{ role: "enp", scheduledAt: "2026-09-07T04:00:00.000Z" },
				{ role: "principal", scheduledAt: "2026-09-07T04:00:00.000Z" },
				{ role: "witness", scheduledAt: "2026-09-07T05:00:00.000Z" },
			])
		).toBeNull()
	})
})
