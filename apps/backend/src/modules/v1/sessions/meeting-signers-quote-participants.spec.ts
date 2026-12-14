import { db } from "@/common/database/database.client"

import { isReviewManagedAppointment } from "./lib/is-review-managed-appointment"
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
jest.mock("./lib/is-review-managed-appointment", () => ({
	REVIEW_MANAGED_PARTICIPANTS_LOCKED_MESSAGE:
		"Participants are set on the quote and can no longer be changed.",
	isReviewManagedAppointment: jest.fn(),
}))

const mockDb = db as unknown as { select: jest.Mock; delete: jest.Mock }
const mockIsReviewManaged = isReviewManagedAppointment as jest.Mock

type Signer = { userId: string; role: string; appearanceMode?: "in_person" | "remote" }

describe("MeetingSignersService quote participant modes", () => {
	const apt = {
		id: "apt-1",
		sessionMode: "hybrid",
		enpUserId: "enp-1",
		clientUserId: "client-1",
	}
	const userMeta = new Map([
		["client-1", { firstName: "C", lastName: "L", email: "client@example.com" }],
		["guest-1", { firstName: "G", lastName: "One", email: "guest1@example.com" }],
		["guest-2", { firstName: "G", lastName: "Two", email: "guest2@example.com" }],
		["enp-1", { firstName: "E", lastName: "N", email: "enp@example.com" }],
	])

	function setup() {
		mockDb.select.mockReset()
		mockDb.select.mockReturnValue({
			from: () => ({
				where: () => ({ limit: jest.fn().mockResolvedValue([{ id: "room-1" }]) }),
			}),
		})
		mockIsReviewManaged.mockReset().mockResolvedValue(true)
		const service = Object.create(MeetingSignersService.prototype) as MeetingSignersService
		const loadInvites = jest.fn().mockResolvedValue([
			{
				id: "inv-1",
				inviteeUserId: "guest-1",
				inviteeEmail: "guest1@example.com",
				intendedRole: "witness",
				appearanceMode: "in_person",
			},
			{
				id: "inv-2",
				inviteeUserId: null,
				inviteeEmail: "guest2@example.com",
				intendedRole: "principal",
				appearanceMode: "remote",
			},
		])
		;(service as unknown as { loadGuestInviteRows: jest.Mock }).loadGuestInviteRows = loadInvites
		const enforce = (
			service as unknown as {
				enforceQuoteParticipantModes: (
					apt: Record<string, unknown>,
					signers: Signer[],
					meta: typeof userMeta
				) => Promise<void>
			}
		).enforceQuoteParticipantModes.bind(service)
		return { enforce, loadInvites }
	}

	it("rejects changing a quote participant's IEN/REN mode", async () => {
		const { enforce } = setup()

		await expect(
			enforce(apt, [{ userId: "guest-1", role: "witness", appearanceMode: "remote" }], userMeta)
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Participants are set on the quote and can no longer be changed.",
		})
		expect(mockIsReviewManaged).toHaveBeenCalledWith("apt-1")
	})

	it("matches a participant by email when the invite has no account yet", async () => {
		const { enforce } = setup()

		await expect(
			enforce(
				apt,
				[{ userId: "guest-2", role: "principal", appearanceMode: "in_person" }],
				userMeta
			)
		).rejects.toMatchObject({ code: "FORBIDDEN" })
	})

	it("accepts an unchanged resubmit and fills a missing mode from the invite", async () => {
		const { enforce } = setup()
		const signers: Signer[] = [
			{ userId: "guest-1", role: "witness", appearanceMode: "in_person" },
			{ userId: "guest-2", role: "principal" },
			{ userId: "enp-1", role: "notary" },
		]

		await expect(enforce(apt, signers, userMeta)).resolves.toBeUndefined()
		expect(signers[0]?.appearanceMode).toBe("in_person")
		expect(signers[1]?.appearanceMode).toBe("remote")
		expect(signers[2]?.appearanceMode).toBeUndefined()
	})

	it("leaves the booking client's own mode alone", async () => {
		const { enforce, loadInvites } = setup()
		loadInvites.mockResolvedValue([
			{
				id: "inv-c",
				inviteeUserId: "client-1",
				inviteeEmail: "client@example.com",
				intendedRole: "principal",
				appearanceMode: "remote",
			},
		])

		await expect(
			enforce(
				apt,
				[{ userId: "client-1", role: "principal", appearanceMode: "in_person" }],
				userMeta
			)
		).resolves.toBeUndefined()
	})

	it("does nothing on hybrid bookings the quote does not manage", async () => {
		const { enforce, loadInvites } = setup()
		mockIsReviewManaged.mockResolvedValue(false)

		await expect(
			enforce(apt, [{ userId: "guest-1", role: "witness", appearanceMode: "remote" }], userMeta)
		).resolves.toBeUndefined()
		expect(loadInvites).not.toHaveBeenCalled()
	})

	it("does nothing on non-hybrid bookings", async () => {
		const { enforce } = setup()

		await expect(
			enforce(
				{ ...apt, sessionMode: "remote" },
				[{ userId: "guest-1", role: "witness", appearanceMode: "remote" }],
				userMeta
			)
		).resolves.toBeUndefined()
		expect(mockIsReviewManaged).not.toHaveBeenCalled()
	})
})

describe("MeetingSignersService.setMeetingDocumentSigners quote participant guard", () => {
	const apt = {
		id: "apt-1",
		status: "in_session",
		sessionMode: "hybrid",
		enpUserId: "enp-1",
		clientUserId: "client-1",
		clientAppearanceMode: "in_person",
		expectedSessionSignerCount: 3,
	}
	const userMeta = new Map([
		["guest-1", { firstName: "G", lastName: "One", email: "guest1@example.com" }],
		["enp-1", { firstName: "E", lastName: "N", email: "enp@example.com" }],
	])

	/** Every select chain resolves to no rows, whether awaited after where() or limit(). */
	function emptySelect() {
		const node: Record<string, unknown> = {}
		for (const key of ["from", "innerJoin", "leftJoin", "where", "limit", "orderBy"]) {
			node[key] = jest.fn(() => node)
		}
		node.then = (resolve: (v: unknown) => unknown) => Promise.resolve([]).then(resolve)
		return node
	}

	function setup() {
		mockDb.select.mockReset().mockImplementation(emptySelect)
		mockDb.delete.mockReset()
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
		internals.listMeetingSignerParticipants = jest
			.fn()
			.mockResolvedValue([{ userId: "guest-1", pendingJoin: false }])
		internals.loadSignerUserMeta = jest.fn().mockResolvedValue(userMeta)
		const enforce = jest.fn()
		internals.enforceQuoteParticipantModes = enforce
		const assign = () =>
			service.setMeetingDocumentSigners({ userId: "enp-1" } as never, "apt-1", "doc-1", [
				{ userId: "guest-1", role: "witness", appearanceMode: "remote" },
			])
		return { enforce, assign }
	}

	it("refuses the signer list without touching signer rows when the guard rejects it", async () => {
		const { enforce, assign } = setup()
		enforce.mockRejectedValue(
			Object.assign(new Error("Participants are set on the quote and can no longer be changed."), {
				code: "FORBIDDEN",
			})
		)

		await expect(assign()).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(enforce).toHaveBeenCalledWith(
			apt,
			[
				{ userId: "guest-1", role: "witness", appearanceMode: "remote" },
				{ userId: "enp-1", role: "notary", appearanceMode: undefined },
			],
			userMeta
		)
		expect(mockDb.delete).not.toHaveBeenCalled()
	})

	it("checks the guard before replacing the signer rows when it passes", async () => {
		const { enforce, assign } = setup()
		enforce.mockResolvedValue(undefined)
		mockDb.delete.mockImplementation(() => {
			throw new Error("stop at delete")
		})

		await expect(assign()).rejects.toThrow("stop at delete")
		expect(enforce).toHaveBeenCalledTimes(1)
		expect(enforce.mock.invocationCallOrder[0]).toBeLessThan(
			mockDb.delete.mock.invocationCallOrder[0]!
		)
	})
})
