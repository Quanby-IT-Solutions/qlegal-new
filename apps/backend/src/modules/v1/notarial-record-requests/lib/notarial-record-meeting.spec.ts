import { inspectionMeetingError, inspectionMeetingRoomName } from "./notarial-record-workflow"

describe("inspection video meeting (RON-157)", () => {
	const ok = { viewerRole: "principal" as const, status: "approved_scheduled", method: "virtual" }

	it("lets the principal and the originating ENP join a scheduled virtual inspection", () => {
		expect(inspectionMeetingError(ok)).toBeNull()
		expect(inspectionMeetingError({ ...ok, viewerRole: "enp" })).toBeNull()
	})

	it("never lets a secretary join", () => {
		expect(inspectionMeetingError({ ...ok, viewerRole: "secretary" })).toMatch(/Only the/)
	})

	it("needs a scheduled inspection", () => {
		for (const status of ["received", "under_review", "completed", "no_show", "declined"]) {
			expect(inspectionMeetingError({ ...ok, status })).toMatch(/no scheduled inspection/)
		}
	})

	it("needs a virtual inspection", () => {
		expect(inspectionMeetingError({ ...ok, method: "physical" })).toMatch(/not virtual/)
		expect(inspectionMeetingError({ ...ok, method: null })).toMatch(/not virtual/)
	})

	it("ties the room to the request", () => {
		expect(inspectionMeetingRoomName("req-1")).toBe("notarial-inspection-req-1")
		expect(inspectionMeetingRoomName("req-1")).not.toBe(inspectionMeetingRoomName("req-2"))
	})
})