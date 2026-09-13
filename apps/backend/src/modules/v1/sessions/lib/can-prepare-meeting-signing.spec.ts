import { canPrepareMeetingSigning } from "./can-prepare-meeting-signing"

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(),
}))

import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

const secretaryCanActForEnpMock = secretaryCanActForEnp as jest.MockedFunction<
	typeof secretaryCanActForEnp
>

describe("canPrepareMeetingSigning", () => {
	beforeEach(() => {
		secretaryCanActForEnpMock.mockReset()
	})

	it("allows any manage actor during in_session without secretary check", async () => {
		await expect(
			canPrepareMeetingSigning({
				appointmentStatus: "in_session",
				actorUserId: "enp-1",
				enpUserId: "enp-1",
			})
		).resolves.toBe(true)
		expect(secretaryCanActForEnpMock).not.toHaveBeenCalled()
	})

	it("allows assigned secretary on confirmed", async () => {
		secretaryCanActForEnpMock.mockResolvedValue(true)
		await expect(
			canPrepareMeetingSigning({
				appointmentStatus: "confirmed",
				actorUserId: "sec-1",
				enpUserId: "enp-1",
			})
		).resolves.toBe(true)
		expect(secretaryCanActForEnpMock).toHaveBeenCalledWith("sec-1", "enp-1")
	})

	it("rejects ENP (non-secretary) on confirmed", async () => {
		secretaryCanActForEnpMock.mockResolvedValue(false)
		await expect(
			canPrepareMeetingSigning({
				appointmentStatus: "confirmed",
				actorUserId: "enp-1",
				enpUserId: "enp-1",
			})
		).resolves.toBe(false)
	})

	it("rejects pending and other statuses", async () => {
		await expect(
			canPrepareMeetingSigning({
				appointmentStatus: "pending",
				actorUserId: "sec-1",
				enpUserId: "enp-1",
			})
		).resolves.toBe(false)
		expect(secretaryCanActForEnpMock).not.toHaveBeenCalled()
	})
})
