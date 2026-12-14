import { db } from "@/common/database/database.client"

import { MeetingSignersService } from "./meeting-signers.service"

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
}))
jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), delete: jest.fn() },
}))
jest.mock("@/modules/v1/sessions/lib/can-prepare-meeting-signing", () => ({
	canPrepareMeetingSigning: jest.fn().mockResolvedValue(true),
}))

const mockDb = db as unknown as { select: jest.Mock; delete: jest.Mock }

/** Every select chain resolves to no rows, whether awaited after where() or limit(). */
function emptySelect() {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "innerJoin", "leftJoin", "where", "limit", "orderBy"]) {
		node[key] = jest.fn(() => node)
	}
	node.then = (resolve: (v: unknown) => unknown) => Promise.resolve([]).then(resolve)
	return node
}

describe("MeetingSignersService.setMeetingDocumentSigners uploader-first order", () => {
	const userMeta = new Map(
		["client-1", "witness-1", "guest-1", "enp-1"].map(id => [
			id,
			{ firstName: id, lastName: "X", email: `${id}@example.com` },
		])
	)

	/** Runs the save and returns the persisted signer order (stopped right before the DB write). */
	async function savedOrder(sessionMode: "hybrid" | "remote" | "in_person") {
		mockDb.select.mockReset().mockImplementation(emptySelect)
		mockDb.delete.mockReset().mockImplementation(() => {
			throw new Error("stop at delete")
		})
		const apt = {
			id: "apt-1",
			status: "in_session",
			sessionMode,
			enpUserId: "enp-1",
			clientUserId: "client-1",
			clientAppearanceMode: "in_person",
			expectedSessionSignerCount: 4,
		}
		const service = Object.create(MeetingSignersService.prototype) as MeetingSignersService
		const internals = service as unknown as Record<string, unknown>
		internals.loadAppointmentForMeeting = jest.fn().mockResolvedValue(apt)
		internals.assertCanManageMeetingSigning = jest.fn().mockResolvedValue(undefined)
		internals.assertEnpCommissionActiveForNotarialActs = jest.fn().mockResolvedValue(undefined)
		internals.assertDocumentOnAppointment = jest.fn().mockResolvedValue(undefined)
		internals.loadQuicksignProjectForDocument = jest.fn().mockResolvedValue({
			id: "qs-1",
			doconchainProjectUuid: "doc-uuid",
			plotCompletedAt: null,
		})
		internals.quicksign = { resolveSessionSignerQuoteForProject: jest.fn().mockResolvedValue(null) }
		internals.notarizedArchive = {
			isPreSignedQuicksignProject: jest.fn().mockResolvedValue(false),
		}
		internals.listMeetingSignerParticipants = jest.fn().mockResolvedValue(
			["client-1", "witness-1", "guest-1", "enp-1"].map(userId => ({
				userId,
				pendingJoin: false,
			}))
		)
		internals.loadSignerUserMeta = jest.fn().mockResolvedValue(userMeta)
		const enforce = jest.fn().mockResolvedValue(undefined)
		internals.enforceQuoteParticipantModes = enforce

		await expect(
			service.setMeetingDocumentSigners({ userId: "enp-1" } as never, "apt-1", "doc-1", [
				{ userId: "witness-1", role: "witness", appearanceMode: "remote" },
				{ userId: "enp-1", role: "notary" },
				{ userId: "guest-1", role: "witness", appearanceMode: "remote" },
				{ userId: "client-1", role: "principal", appearanceMode: "remote" },
			])
		).rejects.toThrow("stop at delete")

		const persisted = enforce.mock.calls[0]![1] as { userId: string }[]
		return persisted.map(s => s.userId)
	}

	it("saves the booking client first on hybrid even when the ENP reordered them", async () => {
		expect(await savedOrder("hybrid")).toEqual(["client-1", "witness-1", "guest-1", "enp-1"])
	})

	it("keeps the submitted order on remote sessions", async () => {
		expect(await savedOrder("remote")).toEqual(["witness-1", "guest-1", "client-1", "enp-1"])
	})

	it("keeps the submitted order on in-person sessions", async () => {
		expect(await savedOrder("in_person")).toEqual(["witness-1", "guest-1", "client-1", "enp-1"])
	})
})
