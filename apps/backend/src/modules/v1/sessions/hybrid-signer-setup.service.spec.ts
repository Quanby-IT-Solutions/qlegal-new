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
		documentReviewRequestFiles: table,
		documentReviewRequests: table,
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
		internals.isReviewManaged = jest.fn().mockResolvedValue(false)
		internals.loadSigningPartyGuestsForAppointment = jest.fn().mockResolvedValue([])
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

	
	it("accepts more upload signers than the quoted guest seats", async () => {
		arrange("enp", { ...baseApt, sessionSignerRoles: ["enp", "principal", "witness"] })
		internals.loadSigningPartyGuestsForAppointment = jest.fn().mockResolvedValue([
			{ email: "p2@qlegal.local", intendedRole: "principal", attendsSession: true },
			{ email: "p3@qlegal.local", intendedRole: "principal", attendsSession: true },
			{ email: "w1@qlegal.local", intendedRole: "witness", attendsSession: true },
			{ email: "w2@qlegal.local", intendedRole: "witness", attendsSession: true },
		])
		const { db } = jest.requireMock("@/common/database/database.client") as {
			db: { update: jest.Mock }
		}
		db.update.mockReturnValue({
			set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
		})

		await expect(
			service.saveSetup(ctxFor("enp-1"), {
				appointmentId: "apt-1",
				guests: [
					{ role: "principal", email: "p2@qlegal.local", appearanceMode: "in_person" },
					{ role: "principal", email: "p3@qlegal.local", appearanceMode: "remote" },
					{ role: "witness", email: "w1@qlegal.local", appearanceMode: "in_person" },
					{ role: "witness", email: "w2@qlegal.local", appearanceMode: "remote" },
				],
			})
		).resolves.toEqual({ locked: false })
		expect(sessions.deliverGuestInvite).toHaveBeenCalledTimes(4)
	})

	it("drops already-signed upload parties from the save payload so they are not emailed", async () => {
		arrange("enp")
		internals.loadSigningPartyGuestsForAppointment = jest.fn().mockResolvedValue([
			{
				email: "signed@qlegal.local",
				intendedRole: "principal",
				attendsSession: false,
				signingStatus: "pre_signed",
			},
			{ email: "witness@example.com", intendedRole: "witness", attendsSession: true },
		])
		const { db } = jest.requireMock("@/common/database/database.client") as {
			db: { update: jest.Mock }
		}
		db.update.mockReturnValue({
			set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
		})

		await expect(
			service.saveSetup(ctxFor("enp-1"), {
				appointmentId: "apt-1",
				guests: [
					{ role: "principal", email: "signed@qlegal.local", appearanceMode: "in_person" },
					{ role: "witness", email: "witness@example.com", appearanceMode: "remote" },
				],
			})
		).resolves.toEqual({ locked: false })
		expect(sessions.deliverGuestInvite).toHaveBeenCalledTimes(1)
		expect(sessions.deliverGuestInvite).toHaveBeenCalledWith(
			expect.anything(),
			"room-1",
			"enp-1",
			expect.objectContaining({
				recipientEmail: "witness@example.com",
				appearanceMode: "remote",
			})
		)
	})

describe("review-managed appointments (participants set on the quote)", () => {
		const reviewInvite = {
			inviteeEmail: "witness@example.com",
			inviteeUserId: null,
			intendedRole: "witness",
			appearanceMode: "remote",
			updatedAt: new Date(),
		}

		beforeEach(() => {
			internals.isReviewManaged = jest.fn().mockResolvedValue(true)
			internals.loadInvites = jest.fn().mockResolvedValue([reviewInvite])
			const { db } = jest.requireMock("@/common/database/database.client") as {
				db: { update: jest.Mock }
			}
			db.update.mockReturnValue({
				set: () => ({ where: jest.fn().mockResolvedValue(undefined) }),
			})
		})

		it("rejects an ENP guest change because participants are set on the quote", async () => {
			arrange("enp")

			await expect(
				service.saveSetup(ctxFor("enp-1"), {
					appointmentId: "apt-1",
					guests: [witnessGuest("in_person")],
				})
			).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: expect.stringContaining("set on the quote"),
			})
			expect(internals.isReviewManaged).toHaveBeenCalledWith("apt-1")
			expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
			expect(sessions.prepareGuestInviteRoom).not.toHaveBeenCalled()
		})

		it("still lets the client change their own mode", async () => {
			arrange("client")

			await expect(
				service.saveSetup(ctxFor("client-1"), {
					appointmentId: "apt-1",
					clientAppearanceMode: "in_person",
					guests: [],
				})
			).resolves.toBeDefined()
			expect(sessions.removeGuestInvite).not.toHaveBeenCalled()
			expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
		})

		it("lets the ENP change the client's mode without removing the quote's participants", async () => {
			arrange("enp")

			await expect(
				service.saveSetup(ctxFor("enp-1"), {
					appointmentId: "apt-1",
					clientAppearanceMode: "remote",
					guests: [],
				})
			).resolves.toBeDefined()
			expect(sessions.removeGuestInvite).not.toHaveBeenCalled()
			expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
		})
	})

	it("keeps the legacy ENP invite path when the appointment is not review-managed", async () => {
		arrange("enp")
		internals.isReviewManaged = jest.fn().mockResolvedValue(false)

		await service.saveSetup(ctxFor("enp-1"), {
			appointmentId: "apt-1",
			guests: [witnessGuest("remote")],
		})

		expect(internals.isReviewManaged).toHaveBeenCalledWith("apt-1")
		expect(sessions.deliverGuestInvite).toHaveBeenCalled()
	})
})

describe("HybridSignerSetupService.isReviewManaged", () => {
	const { db } = jest.requireMock("@/common/database/database.client") as {
		db: { select: jest.Mock }
	}

	function selectResolving(rows: unknown[]) {
		db.select.mockReturnValue({
			from: () => ({ where: () => ({ limit: jest.fn().mockResolvedValue(rows) }) }),
		})
	}

	it("is true when a review with participants points at the appointment", async () => {
		selectResolving([
			{
				participants: [
					{ role: "witness", email: "w@example.com", appearanceMode: "remote", modeEdited: false },
				],
			},
		])
		const service = new HybridSignerSetupService({} as never, {} as never)
		await expect(service.isReviewManaged("apt-1")).resolves.toBe(true)
	})

	it("is false when no review with participants points at the appointment", async () => {
		selectResolving([])
		const service = new HybridSignerSetupService({} as never, {} as never)
		await expect(service.isReviewManaged("apt-1")).resolves.toBe(false)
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
		const internals = service as unknown as Record<string, jest.Mock>
		internals.loadSigningPartyGuestsForAppointment = jest.fn().mockResolvedValue([])

		const setup = await (
			service as unknown as {
				shapeSetup: (apt: unknown, role: string) => Promise<{ locked: boolean; editable: boolean }>
			}
		).shapeSetup({ ...baseApt, hybridSignersLockedAt: new Date() }, "enp")

		expect(setup.locked).toBe(true)
		expect(setup.editable).toBe(false)
	})
})

describe("HybridSignerSetupService.shapeSetup reviewManaged", () => {
	const { db } = jest.requireMock("@/common/database/database.client") as {
		db: { select: jest.Mock }
	}

	async function shape(reviewManaged: boolean) {
		const service = new HybridSignerSetupService({} as never, {} as never)
		const internals = service as unknown as Record<string, jest.Mock>
		internals.isReviewManaged = jest.fn().mockResolvedValue(reviewManaged)
		internals.loadSigningPartyGuestsForAppointment = jest.fn().mockResolvedValue([])
		db.select.mockReturnValue({
			from: () => ({ where: () => ({ limit: jest.fn().mockResolvedValue([]) }) }),
		})
		const setup = await (
			service as unknown as {
				shapeSetup: (apt: unknown, role: string) => Promise<{ reviewManaged: boolean }>
			}
		).shapeSetup(baseApt, "client")
		return { setup, internals }
	}

	it("reports reviewManaged when the appointment's participants came from the review", async () => {
		const { setup, internals } = await shape(true)
		expect(setup.reviewManaged).toBe(true)
		expect(internals.isReviewManaged).toHaveBeenCalledWith("apt-1")
	})

	it("reports not reviewManaged for a legacy hybrid booking", async () => {
		const { setup } = await shape(false)
		expect(setup.reviewManaged).toBe(false)
	})
})

describe("HybridSignerSetupService.provisionFromReview", () => {
	const { db } = jest.requireMock("@/common/database/database.client") as {
		db: { select: jest.Mock; update: jest.Mock }
	}
	const paidApt = {
		...baseApt,
		title: "Affidavit",
		sessionSignerRoles: ["enp", "principal", "witness", "witness"],
	}
	let service: HybridSignerSetupService
	let sessions: {
		prepareGuestInviteRoom: jest.Mock
		deliverGuestInvite: jest.Mock
		registerGuestAwaitingAppearance: jest.Mock
		removeGuestInvite: jest.Mock
	}
	let internals: Record<string, jest.Mock>

	/** Each db.select(...).from().where().limit() resolves the next queued result. */
	function queueSelects(...results: unknown[][]) {
		db.select.mockReset()
		for (const rows of results) {
			db.select.mockReturnValueOnce({
				from: () => ({ where: () => ({ limit: jest.fn().mockResolvedValue(rows) }) }),
			})
		}
	}

	const review = (participants: unknown[]) => ({ participants, sessionMode: "hybrid" })
	const ren = {
		role: "witness",
		email: "Ren@Example.com",
		appearanceMode: "remote",
		modeEdited: false,
	}
	const ien = {
		role: "principal",
		email: "ien@example.com",
		appearanceMode: "in_person",
		modeEdited: false,
	}

	beforeEach(() => {
		sessions = {
			prepareGuestInviteRoom: jest.fn().mockResolvedValue({ id: "room-1" }),
			deliverGuestInvite: jest
				.fn()
				.mockResolvedValue({ joinMeetingUrl: "https://app.test/meet/apt-1?guest=tok" }),
			registerGuestAwaitingAppearance: jest.fn().mockResolvedValue(undefined),
			removeGuestInvite: jest.fn().mockResolvedValue(undefined),
		}
		service = new HybridSignerSetupService(sessions as never, {} as never)
		internals = service as unknown as Record<string, jest.Mock>
		internals.loadInvites = jest.fn().mockResolvedValue([])
		internals.syncSignatureRequestAppearance = jest.fn().mockResolvedValue(undefined)
	})

	const provision = () => service.provisionFromReview({ reviewId: "rev-1", appointmentId: "apt-1" })

	it("emails a REN participant's meeting link through deliverGuestInvite, which also sends QChat", async () => {
		queueSelects([review([ren])], [paidApt], [{ id: "user-ren" }])

		await provision()

		expect(sessions.deliverGuestInvite).toHaveBeenCalledWith(
			expect.objectContaining({ id: "apt-1" }),
			"room-1",
			"enp-1",
			expect.objectContaining({
				recipientEmail: "ren@example.com",
				intendedRole: "witness",
				appearanceMode: "remote",
				sendEmail: true,
			})
		)
		expect(internals.syncSignatureRequestAppearance).toHaveBeenCalled()
	})

	it("registers an IEN participant without emailing or messaging them", async () => {
		queueSelects([review([ien])], [paidApt])

		await provision()

		expect(sessions.deliverGuestInvite).toHaveBeenCalledWith(
			expect.anything(),
			"room-1",
			"enp-1",
			expect.objectContaining({ appearanceMode: "in_person", sendEmail: false })
		)
	})

	it("still emails a REN participant who has no account", async () => {
		queueSelects([review([ren])], [paidApt], [])

		await provision()

		expect(sessions.deliverGuestInvite).toHaveBeenCalledWith(
			expect.anything(),
			"room-1",
			"enp-1",
			expect.objectContaining({ sendEmail: true })
		)
	})

	it("does not re-send an invite that already matches the participant", async () => {
		queueSelects([review([ren])], [paidApt])
		internals.loadInvites = jest.fn().mockResolvedValue([
			{
				inviteeEmail: "ren@example.com",
				inviteeUserId: null,
				intendedRole: "witness",
				appearanceMode: "remote",
				updatedAt: new Date(),
			},
		])

		await provision()

		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
	})

	it("logs and continues when one invite fails, removing the half-made invite", async () => {
		queueSelects([review([ren, ien])], [paidApt])
		sessions.deliverGuestInvite
			.mockRejectedValueOnce(new Error("smtp down"))
			.mockResolvedValueOnce({ joinMeetingUrl: "https://app.test/sign" })

		await expect(provision()).resolves.toBeUndefined()

		expect(sessions.removeGuestInvite).toHaveBeenCalledWith("room-1", "ren@example.com")
		expect(sessions.deliverGuestInvite).toHaveBeenCalledTimes(2)
	})

	it("logs the failure with how the ENP can re-send it, and logs a failed cleanup instead of hiding it", async () => {
		queueSelects([review([ren])], [paidApt])
		const log = { error: jest.fn(), warn: jest.fn() }
		;(service as unknown as { log: typeof log }).log = log
		sessions.deliverGuestInvite.mockRejectedValueOnce(new Error("smtp down"))
		sessions.removeGuestInvite.mockRejectedValueOnce(new Error("db down"))

		await expect(provision()).resolves.toBeUndefined()

		expect(log.error).toHaveBeenCalledWith(
			expect.stringMatching(
				/invite failed appointment=apt-1 email=ren@example\.com: smtp down.*guest invite/
			)
		)
		expect(log.error).toHaveBeenCalledWith(
			expect.stringMatching(/cleanup failed appointment=apt-1 email=ren@example\.com: db down/)
		)
	})

	it("restores a changed invite's prior role and mode when delivery fails, so a retry re-sends it", async () => {
		queueSelects([review([ren])], [paidApt])
		internals.loadInvites = jest.fn().mockResolvedValue([
			{
				inviteeEmail: "ren@example.com",
				inviteeUserId: null,
				intendedRole: "witness",
				appearanceMode: "in_person",
				updatedAt: new Date(),
			},
		])
		sessions.deliverGuestInvite.mockRejectedValueOnce(new Error("smtp down"))
		const set = jest.fn()
		const where = jest.fn().mockResolvedValue(undefined)
		set.mockReturnValue({ where })
		db.update.mockReset()
		db.update.mockReturnValue({ set })

		await expect(provision()).resolves.toBeUndefined()

		expect(sessions.removeGuestInvite).not.toHaveBeenCalled()
		const schema = jest.requireMock("@repo/db/schema") as { sessionRoomGuestInvites: unknown }
		expect(db.update).toHaveBeenCalledTimes(1)
		expect(db.update.mock.calls[0][0]).toBe(schema.sessionRoomGuestInvites)
		expect(set).toHaveBeenCalledWith(
			expect.objectContaining({ intendedRole: "witness", appearanceMode: "in_person" })
		)
		expect(where).toHaveBeenCalled()
	})

	it("registers pending guests from upload signing details when hybrid participants are empty", async () => {
		const apt = { ...paidApt, sessionSignerRoles: ["enp", "principal", "principal"] }
		queueSelects([{ participants: [], sessionMode: "hybrid" }], [apt])
		internals.loadHybridReviewForCarryOver = jest.fn().mockResolvedValue({ id: "rev-1" })
		internals.loadPartyEmails = jest
			.fn()
			.mockResolvedValue(new Set(["client@qlegal.local", "enp@qlegal.local"]))
		internals.loadSigningPartyGuests = jest.fn().mockResolvedValue([
			{
				email: "principal2@qlegal.local",
				intendedRole: "principal",
				name: "Ana Reyes",
				principalCapacity: "individual",
			},
		])
		sessions.registerGuestAwaitingAppearance = jest.fn().mockResolvedValue(undefined)

		await provision()

		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
		expect(sessions.registerGuestAwaitingAppearance).toHaveBeenCalledWith(
			"room-1",
			"enp-1",
			expect.objectContaining({
				recipientEmail: "principal2@qlegal.local",
				intendedRole: "principal",
			})
		)
	})

	it("does not re-register or email upload parties that already have an invite", async () => {
		const apt = { ...paidApt, sessionSignerRoles: ["enp", "principal", "principal"] }
		queueSelects([{ participants: [], sessionMode: "hybrid" }], [apt])
		internals.loadHybridReviewForCarryOver = jest.fn().mockResolvedValue({ id: "rev-1" })
		internals.loadPartyEmails = jest.fn().mockResolvedValue(new Set(["client@qlegal.local"]))
		internals.loadSigningPartyGuests = jest.fn().mockResolvedValue([
			{
				email: "principal2@qlegal.local",
				intendedRole: "principal",
				name: "Ana Reyes",
				principalCapacity: "individual",
			},
		])
		internals.loadInvites = jest.fn().mockResolvedValue([
			{
				inviteeEmail: "principal2@qlegal.local",
				inviteeUserId: null,
				intendedRole: "principal",
				appearanceMode: null,
				updatedAt: new Date(),
			},
		])
		sessions.registerGuestAwaitingAppearance = jest.fn().mockResolvedValue(undefined)

		await provision()
		queueSelects([{ participants: [], sessionMode: "hybrid" }], [apt])
		await provision()

		expect(sessions.registerGuestAwaitingAppearance).not.toHaveBeenCalled()
		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
	})


	it("registers every attending upload signer past the quoted three-seat cap and skips pre-signed ones", async () => {
		const apt = { ...paidApt, sessionSignerRoles: ["enp", "principal", "witness"] }
		queueSelects([{ participants: [], sessionMode: "hybrid" }], [apt])
		internals.loadHybridReviewForCarryOver = jest.fn().mockResolvedValue({ id: "rev-1" })
		internals.loadPartyEmails = jest.fn().mockResolvedValue(new Set(["client@qlegal.local"]))
		internals.loadSigningPartyGuests = jest.fn().mockResolvedValue([
			{
				email: "p2@qlegal.local",
				intendedRole: "principal",
				appearanceMode: "in_person",
				attendsSession: true,
			},
			{
				email: "p3@qlegal.local",
				intendedRole: "principal",
				appearanceMode: "remote",
				attendsSession: true,
			},
			{
				email: "p4@qlegal.local",
				intendedRole: "principal",
				appearanceMode: "in_person",
				attendsSession: true,
			},
			{
				email: "w2@qlegal.local",
				intendedRole: "witness",
				appearanceMode: "remote",
				attendsSession: true,
			},
			{
				email: "signed@qlegal.local",
				intendedRole: "principal",
				signingStatus: "pre_signed",
				attendsSession: false,
			},
			{ email: null, intendedRole: "witness", name: "No Email", attendsSession: true },
		])
		sessions.registerGuestAwaitingAppearance = jest.fn().mockResolvedValue(undefined)

		await provision()

		expect(sessions.deliverGuestInvite).not.toHaveBeenCalled()
		expect(sessions.registerGuestAwaitingAppearance).toHaveBeenCalledTimes(4)
		expect(sessions.registerGuestAwaitingAppearance.mock.calls.map(call => call[2].recipientEmail)).toEqual(
			["p2@qlegal.local", "p3@qlegal.local", "p4@qlegal.local", "w2@qlegal.local"]
		)
	})

	it("does nothing for non-hybrid reviews", async () => {
		queueSelects([{ participants: [ren], sessionMode: "remote" }])

		await provision()

		expect(sessions.prepareGuestInviteRoom).not.toHaveBeenCalled()
	})
})
