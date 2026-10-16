import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { HybridSignerSetupService } from "./hybrid-signer-setup.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string; data?: unknown } = {}
		) {
			super(options.message)
		}
	},
}))

jest.mock("@repo/db/schema", () => {
	const table = new Proxy({}, { get: (_target, property) => String(property) })
	return {
		appointments: table,
		meetingSignatureRequests: table,
		sessionRoomGuestInvites: table,
		sessionRooms: table,
		users: table,
	}
})

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), update: jest.fn() },
}))

jest.mock("../quicksign/quicksign.service", () => ({ QuicksignService: class QuicksignService {} }))
jest.mock("../secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn().mockResolvedValue(false),
}))
jest.mock("./sessions.service", () => ({ SessionsService: class SessionsService {} }))
jest.mock("@repo/contracts", () => ({
	resolveEnpAppearance: jest
		.fn()
		.mockReturnValue({ appearanceMode: "remote", forcedRemote: false }),
}))

function ctxFor(userId: string): QlegalSessionContext {
	return {
		userId,
		sessionId: "session-1",
		role: "client",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

const baseApt = {
	id: "apt-1",
	status: "confirmed",
	sessionMode: "hybrid",
	enpUserId: "enp-1",
	clientUserId: "client-1",
	sessionSignerRoles: ["enp", "principal", "witness"],
	hybridSignersLockedAt: null as Date | null,
}

describe("HybridSignerSetupService.saveSetup", () => {
	let service: HybridSignerSetupService
	let sessions: {
		prepareGuestInviteRoom: jest.Mock
		deliverGuestInvite: jest.Mock
		registerGuestAwaitingAppearance: jest.Mock
		removeGuestInvite: jest.Mock
	}
	let internals: Record<string, jest.Mock>

	function arrange(viewerRole: "client" | "enp", apt = baseApt) {
		internals.loadForViewer = jest.fn().mockResolvedValue({ apt, viewerRole })
	}

	beforeEach(() => {
		sessions = {
			prepareGuestInviteRoom: jest.fn().mockResolvedValue({ id: "room-1" }),
			deliverGuestInvite: jest.fn().mockResolvedValue(undefined),
			registerGuestAwaitingAppearance: jest.fn().mockResolvedValue(undefined),
			removeGuestInvite: jest.fn().mockResolvedValue(undefined),
		}
		service = new HybridSignerSetupService(sessions as never, {} as never)
		internals = service as unknown as Record<string, jest.Mock>
		internals.loadPartyEmails = jest.fn().mockResolvedValue(new Set())
		internals.loadInvites = jest.fn().mockResolvedValue([])
		internals.syncSignatureRequestAppearance = jest.fn().mockResolvedValue(undefined)
		internals.deliverClientIenLink = jest.fn().mockResolvedValue(undefined)
		internals.shapeSetup = jest.fn().mockResolvedValue({ locked: false })
	})

	const witnessGuest = (appearanceMode?: "in_person" | "remote") => ({
		role: "witness" as const,
		email: "witness@example.com",
		...(appearanceMode ? { appearanceMode } : {}),
	})

	it("rejects every change once the ENP locked signer setup", async () => {
		arrange("enp", { ...baseApt, hybridSignersLockedAt: new Date() })

		await expect(
			service.saveSetup(ctxFor("enp-1"), {
				appointmentId: "apt-1",
				guests: [witnessGuest("remote")],
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringContaining("locked"),
		})
		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
		expect(sessions.prepareGuestInviteRoom).not.toHaveBeenCalled()
	})

	it("does not let the booking client set a witness appearance mode", async () => {
		arrange("client")

		await expect(
			service.saveSetup(ctxFor("client-1"), {
				appointmentId: "apt-1",
				guests: [witnessGuest("remote")],
			})
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
	})

	it("lets the ENP set a witness appearance mode and delivers the matching invite", async () => {
		arrange("enp")

		await service.saveSetup(ctxFor("enp-1"), {
			appointmentId: "apt-1",
			guests: [witnessGuest("in_person")],
		})

		expect(sessions.deliverGuestInvite).toHaveBeenCalledWith(
			expect.objectContaining({ id: "apt-1" }),
			"room-1",
			"enp-1",
			expect.objectContaining({
				recipientEmail: "witness@example.com",
				intendedRole: "witness",
				appearanceMode: "in_person",
				// IEN signing links wait until the ENP confirms plotting.
				sendEmail: false,
			})
		)
	})

	it("rejects an ENP save that leaves a guest without IEN or REN", async () => {
		arrange("enp")

		await expect(
			service.saveSetup(ctxFor("enp-1"), {
				appointmentId: "apt-1",
				guests: [witnessGuest()],
			})
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringContaining("Choose IEN or REN"),
		})
		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
		expect(sessions.registerGuestAwaitingAppearance).not.toHaveBeenCalled()
	})

	it("accepts an ENP save for a guest who already has a stored mode", async () => {
		arrange("enp")
		internals.loadInvites = jest.fn().mockResolvedValue([
			{
				inviteeEmail: "witness@example.com",
				inviteeUserId: null,
				intendedRole: "witness",
				appearanceMode: "remote",
				updatedAt: new Date(),
			},
		])

		await expect(
			service.saveSetup(ctxFor("enp-1"), { appointmentId: "apt-1", guests: [witnessGuest()] })
		).resolves.toBeDefined()
	})

	it("emails the meeting link right away for a REN guest", async () => {
		arrange("enp")

		await service.saveSetup(ctxFor("enp-1"), {
			appointmentId: "apt-1",
			guests: [witnessGuest("remote")],
		})

		expect(sessions.deliverGuestInvite).toHaveBeenCalledWith(
			expect.anything(),
			"room-1",
			"enp-1",
			expect.objectContaining({ appearanceMode: "remote", sendEmail: true })
		)
	})

	it("does not let the client invite any guest", async () => {
		arrange("client")

		await expect(
			service.saveSetup(ctxFor("client-1"), { appointmentId: "apt-1", guests: [witnessGuest()] })
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
		expect(sessions.registerGuestAwaitingAppearance).not.toHaveBeenCalled()
	})

	it("lets the client change their own mode without touching invited guests", async () => {
		arrange("client")
		const { db } = jest.requireMock("@/common/database/database.client") as {
			db: { update: jest.Mock }
		}
		db.update.mockReturnValue({
			set: () => ({ where: jest.fn().mockResolvedValue(undefined) }),
		})
		internals.loadInvites = jest.fn().mockResolvedValue([
			{
				inviteeEmail: "witness@example.com",
				inviteeUserId: null,
				intendedRole: "witness",
				appearanceMode: "remote",
				updatedAt: new Date(),
			},
		])

		await service.saveSetup(ctxFor("client-1"), {
			appointmentId: "apt-1",
			clientAppearanceMode: "remote",
			guests: [],
		})

		expect(sessions.removeGuestInvite).not.toHaveBeenCalled()
		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
	})
})

describe("HybridSignerSetupService.shapeSetup lock state", () => {
	it("reports locked and not editable once the ENP confirmed plotting", async () => {
		const service = new HybridSignerSetupService({} as never, {} as never)
		const { db } = jest.requireMock("@/common/database/database.client") as {
			db: { select: jest.Mock }
		}
		db.select.mockReturnValue({
			from: () => ({ where: () => ({ limit: jest.fn().mockResolvedValue([]) }) }),
		})

		const setup = await (
			service as unknown as {
				shapeSetup: (apt: unknown, role: string) => Promise<{ locked: boolean; editable: boolean }>
			}
		).shapeSetup({ ...baseApt, hybridSignersLockedAt: new Date() }, "enp")

		expect(setup.locked).toBe(true)
		expect(setup.editable).toBe(false)
	})
})
