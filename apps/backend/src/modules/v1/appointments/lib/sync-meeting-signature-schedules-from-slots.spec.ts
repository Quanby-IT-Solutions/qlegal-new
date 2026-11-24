import {
	meetingSignatureOrderUpdatesFromSchedules,
	meetingSignatureScheduleUpdatesFromSlots,
	withMergedMeetingSignatureSchedules,
} from "./sync-meeting-signature-schedules-from-slots"

describe("meetingSignatureScheduleUpdatesFromSlots", () => {
	const later = "2026-11-09T01:00:00.000Z"
	const sooner = "2026-11-08T07:00:00.000Z"

	it("updates pending principal and notary rows when their slots move", () => {
		const updates = meetingSignatureScheduleUpdatesFromSlots({
			nextSlots: [
				{ role: "enp", scheduledAt: sooner },
				{ role: "principal", scheduledAt: sooner },
			],
			changedIndexes: [0, 1],
			msrRows: [
				{
					id: "msr-principal",
					signerRole: "principal",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 1,
				},
				{
					id: "msr-notary",
					signerRole: "notary",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 2,
				},
			],
		})

		expect(updates).toEqual([
			{ id: "msr-notary", scheduledAt: new Date(sooner) },
			{ id: "msr-principal", scheduledAt: new Date(sooner) },
		])
	})

	it("skips signed rows and ignores unchanged slot indexes", () => {
		const updates = meetingSignatureScheduleUpdatesFromSlots({
			nextSlots: [
				{ role: "enp", scheduledAt: later },
				{ role: "principal", scheduledAt: sooner },
			],
			changedIndexes: [1],
			msrRows: [
				{
					id: "msr-principal",
					signerRole: "principal",
					status: "signed",
					documentFileObjectId: "doc-1",
					signingOrder: 1,
				},
				{
					id: "msr-witness",
					signerRole: "witness",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 2,
				},
			],
		})

		expect(updates).toEqual([])
	})

	it("matches the Nth principal when multiple principals share a document", () => {
		const updates = meetingSignatureScheduleUpdatesFromSlots({
			nextSlots: [
				{ role: "enp", scheduledAt: sooner },
				{ role: "principal", scheduledAt: later },
				{ role: "principal", scheduledAt: sooner },
			],
			changedIndexes: [2],
			msrRows: [
				{
					id: "msr-p1",
					signerRole: "principal",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 1,
				},
				{
					id: "msr-p2",
					signerRole: "principal",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 2,
				},
			],
		})

		expect(updates).toEqual([{ id: "msr-p2", scheduledAt: new Date(sooner) }])
	})
})

describe("meetingSignatureOrderUpdatesFromSchedules", () => {
	const early = new Date("2026-11-18T10:00:00.000Z")
	const late = new Date("2026-11-18T12:00:00.000Z")

	it("reorders pending principals by earliest scheduledAt and keeps notary last", () => {
		const updates = meetingSignatureOrderUpdatesFromSchedules({
			msrRows: [
				{
					id: "p1",
					signerRole: "principal",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 1,
					scheduledAt: late,
				},
				{
					id: "p2",
					signerRole: "principal",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 2,
					scheduledAt: early,
				},
				{
					id: "notary",
					signerRole: "notary",
					status: "pending",
					documentFileObjectId: "doc-1",
					signingOrder: 3,
					scheduledAt: late,
				},
			],
		})

		expect(updates).toEqual([
			{ id: "p2", signingOrder: 1 },
			{ id: "p1", signingOrder: 2 },
		])
	})

	it("keeps signed signers ahead of pending and skips single-pending documents", () => {
		expect(
			meetingSignatureOrderUpdatesFromSchedules({
				msrRows: [
					{
						id: "signed",
						signerRole: "principal",
						status: "signed",
						documentFileObjectId: "doc-1",
						signingOrder: 1,
						scheduledAt: early,
					},
					{
						id: "pending-late",
						signerRole: "principal",
						status: "pending",
						documentFileObjectId: "doc-1",
						signingOrder: 2,
						scheduledAt: late,
					},
					{
						id: "pending-early",
						signerRole: "principal",
						status: "pending",
						documentFileObjectId: "doc-1",
						signingOrder: 3,
						scheduledAt: early,
					},
					{
						id: "notary",
						signerRole: "notary",
						status: "pending",
						documentFileObjectId: "doc-1",
						signingOrder: 4,
						scheduledAt: late,
					},
				],
			})
		).toEqual([
			{ id: "pending-early", signingOrder: 2 },
			{ id: "pending-late", signingOrder: 3 },
		])

		expect(
			meetingSignatureOrderUpdatesFromSchedules({
				msrRows: [
					{
						id: "only",
						signerRole: "principal",
						status: "pending",
						documentFileObjectId: "doc-1",
						signingOrder: 1,
						scheduledAt: late,
					},
					{
						id: "notary",
						signerRole: "notary",
						status: "pending",
						documentFileObjectId: "doc-1",
						signingOrder: 2,
						scheduledAt: late,
					},
				],
			})
		).toEqual([])
	})

	it("merges schedule updates before order computation", () => {
		const rows = [
			{
				id: "p1",
				signerRole: "principal",
				status: "pending",
				documentFileObjectId: "doc-1",
				signingOrder: 1,
				scheduledAt: early,
			},
			{
				id: "p2",
				signerRole: "principal",
				status: "pending",
				documentFileObjectId: "doc-1",
				signingOrder: 2,
				scheduledAt: early,
			},
		]
		const merged = withMergedMeetingSignatureSchedules(rows, [
			{ id: "p1", scheduledAt: late },
			{ id: "p2", scheduledAt: early },
		])
		expect(meetingSignatureOrderUpdatesFromSchedules({ msrRows: merged })).toEqual([
			{ id: "p2", signingOrder: 1 },
			{ id: "p1", signingOrder: 2 },
		])
	})
})
