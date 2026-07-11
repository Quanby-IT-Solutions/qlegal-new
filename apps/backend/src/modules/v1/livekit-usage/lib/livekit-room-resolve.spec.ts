import { parseAppointmentIdFromRoomName } from "./livekit-room-name"

describe("parseAppointmentIdFromRoomName", () => {
	it("parses qlegal-apt-{uuid} room names", () => {
		const id = "44132a78-1234-5678-9abc-def012345678"
		expect(parseAppointmentIdFromRoomName(`qlegal-apt-${id}`)).toBe(id)
	})

	it("returns null for commission hearing rooms", () => {
		expect(parseAppointmentIdFromRoomName("qlegal-hearing-abc")).toBeNull()
	})

	it("returns null for unrelated room names", () => {
		expect(parseAppointmentIdFromRoomName("my-room")).toBeNull()
	})
})
