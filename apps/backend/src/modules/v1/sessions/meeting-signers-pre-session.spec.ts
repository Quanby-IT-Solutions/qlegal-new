import { db } from "@/common/database/database.client"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import { MeetingSignersService } from "./meeting-signers.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), delete: jest.fn(), update: jest.fn() },
}))
jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock; delete: jest.Mock; update: jest.Mock }
const mockCanAct = secretaryCanActForEnp as jest.MockedFunction<typeof secretaryCanActForEnp>

/**
 * Pre-session signer assignment uses the real status gate (canPrepareMeetingSigning)
 * and the real ENP / assigned-secretary check. Everything after the gate is stubbed
 * so a save that passes stops at the signer-row delete.
 */
describe("MeetingSignersService.setMeetingDocumentSigners pre-session window", () => {
	function emptySelect() {
		const node: Record<string, unknown> = {}
		for (const key of ["from", "innerJoin", "leftJoin", "where", "limit", "orderBy"]) {
			node[key] = jest.fn(() => node)
		}
		node.then = (resolve: (v: unknown) => unknown) => Promise.resolve([]).then(resolve)
		return node
	}

	function setup(status: string) {
		const apt = {
			id: "apt-1",
			status,
			sessionMode: "remote",
			enpUserId: "enp-1",
			clientUserId: "client-1",
			clientAppearanceMode: null,
			expectedSessionSignerCount: 2,
		}
		mockDb.select.mockReset().mockImplementation(emptySelect)
		mockDb.update.mockReset()
		mockDb.delete.mockReset().mockImplementation(() => {
			throw new Error("stop at delete")
		})
		mockCanAct.mockReset().mockResolvedValue(false)
		const service = Object.create(MeetingSignersService.prototype) as MeetingSignersService
		const internals = service as unknown as Record<string, unknown>
		internals.loadAppointmentForMeeting = jest.fn().mockResolvedValue(apt)
		internals.assertEnpCommissionActiveForNotarialActs = jest.fn().mockResolvedValue(undefined)
		internals.assertDocumentOnAppointment = jest.fn().mockResolvedValue(undefined)
		internals.loadQuicksignProjectForDocument = jest.fn().mockResolvedValue({
			id: "qs-1",
			doconchainProjectUuid: null,
			signingProvider: "qsign",
			plotCompletedAt: null,
		})
		internals.quicksign = { resolveSessionSignerQuoteForProject: jest.fn().mockResolvedValue(null) }
		internals.notarizedArchive = {
			isPreSignedQuicksignProject: jest.fn().mockResolvedValue(false),
		}
		internals.listMeetingSignerParticipants = jest
			.fn()
			.mockResolvedValue([{ userId: "client-1", pendingJoin: false }])
		internals.loadSignerUserMeta = jest.fn().mockResolvedValue(
			new Map([
				["client-1", { firstName: "Client", lastName: "One", email: "client-1@example.test" }],
				["enp-1", { firstName: "Enp", lastName: "One", email: "enp-1@example.test" }],
			])
		)
		internals.enforceQuoteParticipantModes = jest.fn().mockResolvedValue(undefined)
		const assign = (actorUserId: string) =>
			service.setMeetingDocumentSigners({ userId: actorUserId } as never, "apt-1", "doc-1", [
				{ userId: "client-1", role: "principal" },
			])
		return { assign }
	}

	it("lets the ENP assign signers while the booking is pending or confirmed", async () => {
		for (const status of ["pending", "confirmed"]) {
			const { assign } = setup(status)
			await expect(assign("enp-1")).rejects.toThrow("stop at delete")
		}
	})

	it("lets the assigned secretary assign signers once the booking is confirmed", async () => {
		const { assign } = setup("confirmed")
		mockCanAct.mockResolvedValue(true)
		await expect(assign("sec-1")).rejects.toThrow("stop at delete")
	})

	it("keeps the secretary off a pending booking", async () => {
		const { assign } = setup("pending")
		mockCanAct.mockResolvedValue(true)
		await expect(assign("sec-1")).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(mockDb.delete).not.toHaveBeenCalled()
	})

	it("refuses everyone once the appointment is completed, declined or cancelled", async () => {
		for (const status of ["ended", "declined", "cancelled"]) {
			const { assign } = setup(status)
			mockCanAct.mockResolvedValue(true)
			await expect(assign("enp-1")).rejects.toMatchObject({ code: "BAD_REQUEST" })
			await expect(assign("sec-1")).rejects.toMatchObject({ code: "BAD_REQUEST" })
			expect(mockDb.delete).not.toHaveBeenCalled()
		}
	})

	it("refuses an unassigned secretary, a principal and another ENP", async () => {
		const { assign } = setup("confirmed")
		for (const actor of ["sec-2", "client-1", "enp-2"]) {
			await expect(assign(actor)).rejects.toMatchObject({ code: "FORBIDDEN" })
		}
		expect(mockDb.delete).not.toHaveBeenCalled()
	})

	it("never moves the appointment into session while assigning", async () => {
		const { assign } = setup("confirmed")
		await expect(assign("enp-1")).rejects.toThrow("stop at delete")
		// No appointment update at all before the signer rows: the status never changes.
		expect(mockDb.update).not.toHaveBeenCalled()
	})
})
