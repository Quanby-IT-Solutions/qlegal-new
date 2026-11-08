import { meetingSignatureScheduleUpdatesFromSlots } from "./sync-meeting-signature-schedules-from-slots"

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
