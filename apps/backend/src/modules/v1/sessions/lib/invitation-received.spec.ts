import {
	emitInvitationReceived,
	INVITATION_RECEIVED_EVENT,
	selectNewlyInvitedSignerUserIds,
} from "./invitation-received"

describe("selectNewlyInvitedSignerUserIds", () => {
	it("returns only signers who had no row before", () => {
		expect(
			selectNewlyInvitedSignerUserIds({
				previousSignerUserIds: ["a"],
				nextSignerUserIds: ["a", "b", "c"],
			})
		).toEqual(["b", "c"])
	})

	it("returns nothing when the same list is saved again", () => {
		expect(
			selectNewlyInvitedSignerUserIds({
				previousSignerUserIds: ["a", "b", "enp"],
				nextSignerUserIds: ["a", "b", "enp"],
			})
		).toEqual([])
	})

	it("never notifies excluded users and dedupes", () => {
		expect(
			selectNewlyInvitedSignerUserIds({
				previousSignerUserIds: [],
				nextSignerUserIds: ["enp", "b", "b"],
				excludeUserIds: ["enp"],
			})
		).toEqual(["b"])
	})
})

describe("emitInvitationReceived", () => {
	it("emits invitation:received { appointmentId } once to each user only", () => {
		const events = { emitToUser: jest.fn() }
		emitInvitationReceived(events, "apt-1", ["b"])
		expect(events.emitToUser).toHaveBeenCalledTimes(1)
		expect(events.emitToUser).toHaveBeenCalledWith("b", INVITATION_RECEIVED_EVENT, {
			appointmentId: "apt-1",
		})
		expect(INVITATION_RECEIVED_EVENT).toBe("invitation:received")
	})

	it("emits nothing for an empty list", () => {
		const events = { emitToUser: jest.fn() }
		emitInvitationReceived(events, "apt-1", [])
		expect(events.emitToUser).not.toHaveBeenCalled()
	})
})
