import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import { canPrepareMeetingSigning } from "./can-prepare-meeting-signing"

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(),
}))

const secretaryCanActForEnpMock = secretaryCanActForEnp as jest.MockedFunction<
	typeof secretaryCanActForEnp
>

/** Signing project and signer assignment opt in to ENP pre-session prep. */
function prep(appointmentStatus: string, actorUserId: string, enpPreSession = true) {
	return canPrepareMeetingSigning(
		{ appointmentStatus, actorUserId, enpUserId: "enp-1" },
		{ enpPreSession }
	)
}

describe("canPrepareMeetingSigning", () => {
	beforeEach(() => {
		secretaryCanActForEnpMock.mockReset()
	})

	it("allows any manage actor during in_session without secretary check", async () => {
		await expect(prep("in_session", "enp-1")).resolves.toBe(true)
		expect(secretaryCanActForEnpMock).not.toHaveBeenCalled()
	})

	it("allows assigned secretary on confirmed", async () => {
		secretaryCanActForEnpMock.mockResolvedValue(true)
		await expect(prep("confirmed", "sec-1")).resolves.toBe(true)
		expect(secretaryCanActForEnpMock).toHaveBeenCalledWith("sec-1", "enp-1")
	})

	it("allows the appointment's ENP pre-session on pending and confirmed", async () => {
		await expect(prep("pending", "enp-1")).resolves.toBe(true)
		await expect(prep("confirmed", "enp-1")).resolves.toBe(true)
		expect(secretaryCanActForEnpMock).not.toHaveBeenCalled()
	})

	it("keeps DocOnChain plotting (no opt-in) to the session or an assigned secretary", async () => {
		await expect(prep("confirmed", "enp-1", false)).resolves.toBe(false)
		await expect(prep("pending", "enp-1", false)).resolves.toBe(false)
		await expect(prep("in_session", "enp-1", false)).resolves.toBe(true)
		await expect(
			canPrepareMeetingSigning({
				appointmentStatus: "confirmed",
				actorUserId: "enp-1",
				enpUserId: "enp-1",
			})
		).resolves.toBe(false)
	})

	it("rejects the ENP after completed, declined or cancelled, and on quote_sent", async () => {
		for (const status of ["ended", "declined", "cancelled", "quote_sent"]) {
			await expect(prep(status, "enp-1")).resolves.toBe(false)
		}
	})

	it("rejects an unassigned secretary on confirmed", async () => {
		secretaryCanActForEnpMock.mockResolvedValue(false)
		await expect(prep("confirmed", "sec-2")).resolves.toBe(false)
	})

	it("keeps the secretary off pending and closed bookings", async () => {
		secretaryCanActForEnpMock.mockResolvedValue(true)
		for (const status of ["pending", "quote_sent", "ended", "declined", "cancelled"]) {
			await expect(prep(status, "sec-1")).resolves.toBe(false)
		}
		expect(secretaryCanActForEnpMock).not.toHaveBeenCalled()
	})

	it("never lets a principal or another ENP prepare pre-session", async () => {
		secretaryCanActForEnpMock.mockResolvedValue(false)
		await expect(prep("confirmed", "principal-1")).resolves.toBe(false)
		await expect(prep("pending", "enp-2")).resolves.toBe(false)
	})
})
