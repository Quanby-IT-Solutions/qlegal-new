// ---- DB mock (module-level, before importing service) ----
const mockDb = {
	select: jest.fn(),
	insert: jest.fn(),
	update: jest.fn(),
}

jest.mock("@orpc/server", () => ({
	__esModule: true,
	ORPCError: class ORPCError extends Error {
		code: string
		constructor(code: string, opts?: { message?: string }) {
			super(opts?.message ?? code)
			this.code = code
		}
	},
}))

jest.mock("@repo/db/schema", () => ({
	__esModule: true,
	accounts: {},
	appointmentDocuments: { appointmentId: "appointmentDocuments.appointmentId", fileObjectId: "fileObjectId" },
	appointments: {
		id: "appointments.id",
		clientUserId: "appointments.clientUserId",
		enpUserId: "appointments.enpUserId",
		status: "appointments.status",
		title: "appointments.title",
	},
	clientProfiles: { userId: "clientProfiles.userId", firstName: "firstName", lastName: "lastName" },
	enpProfiles: { userId: "enpProfiles.userId" },
	hypervergeTransactions: {},
	livenessValidations: {},
	sessionMessages: { id: "sessionMessages.id" },
	sessionRoomGuests: { userId: "sessionRoomGuests.userId", sessionRoomId: "sessionRoomGuests.sessionRoomId" },
	sessionRooms: { id: "sessionRooms.id", appointmentId: "sessionRooms.appointmentId", endedAt: "endedAt" },
	users: { id: "users.id", name: "users.name" },
}))

jest.mock("@/config/env.config", () => ({
	__esModule: true,
	env: { NODE_ENV: "test", SESSION_DEV_RELAX_IDENTITY: "false", SESSION_DEV_RELAX_LOCATION: "false" },
	publicAppUrl: () => "https://example.test",
}))

jest.mock("@/services/livekit/livekit-token.service", () => ({
	__esModule: true,
	LiveKitTokenService: class LiveKitTokenService {},
}))

jest.mock("@/services/email/email-adapter", () => ({
	__esModule: true,
	EMAIL_ADAPTER: "EMAIL_ADAPTER",
}))

jest.mock("@/services/email/session-guest-invite-email", () => ({
	__esModule: true,
	buildSessionGuestInviteEmail: jest.fn(() => ({ subject: "s", html: "h", text: "t" })),
	formatSessionGuestRoleLabel: jest.fn(() => "Guest"),
}))

jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	__esModule: true,
	assertProfileKycVerified: jest.fn(async () => ({ ok: true })),
}))

jest.mock("./location-verification.service", () => ({
	__esModule: true,
	hasRecentAllowedLocationAudit: jest.fn(async () => true),
}))

jest.mock("@/common/database/database.client", () => ({
	db: mockDb,
}))

import { SessionsService } from "./sessions.service"

describe("SessionsService", () => {
	const livekit = {
		livekitWsUrl: jest.fn(),
		mintParticipantToken: jest.fn(),
	}
	const events = {
		emitToSession: jest.fn(),
	}
	const email = {
		sendQuicksignSessionInvite: jest.fn(),
	}
	const appointments = {
		updateStatus: jest.fn(),
	}

	let service: SessionsService

	beforeEach(() => {
		jest.clearAllMocks()
		service = new SessionsService(livekit as never, events as never, email as never, appointments as never)
	})

	describe("ensureRoomForAppointment", () => {
		it("creates a room when appointment is in_session and none exists", async () => {
			// 1) load appointment (in_session)
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ id: "apt-1", status: "in_session" }],
					}),
				}),
			})

			// 2) check existing room (none)
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [undefined],
					}),
				}),
			})

			const valuesFn = jest.fn(async () => ({}))
			mockDb.insert.mockReturnValueOnce({ values: valuesFn })

			await service.ensureRoomForAppointment("apt-1")

			expect(mockDb.insert).toHaveBeenCalledTimes(1)
			expect(valuesFn).toHaveBeenCalledWith(
				expect.objectContaining({
					appointmentId: "apt-1",
					livekitRoomName: "qlegal-apt-apt-1",
				})
			)
		})

		it("does nothing when appointment is not in_session", async () => {
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					where: () => ({
						limit: async () => [{ id: "apt-1", status: "scheduled" }],
					}),
				}),
			})

			await service.ensureRoomForAppointment("apt-1")
			expect(mockDb.insert).not.toHaveBeenCalled()
		})
	})

	describe("updateSessionStatus", () => {
		it("rejects non-ENP updates", async () => {
			// select { room, apt } join
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					innerJoin: () => ({
						where: () => ({
							limit: async () => [
								{
									room: { id: "room-1", appointmentId: "apt-1" },
									apt: { id: "apt-1", enpUserId: "enp-1", clientUserId: "c-1" },
								},
							],
						}),
					}),
				}),
			})

			await expect(
				service.updateSessionStatus({ userId: "someone-else" } as never, "room-1", "active")
			).rejects.toMatchObject({ code: "FORBIDDEN" })
		})

		it("ends the appointment when status is completed", async () => {
			mockDb.select.mockReturnValueOnce({
				from: () => ({
					innerJoin: () => ({
						where: () => ({
							limit: async () => [
								{
									room: { id: "room-1", appointmentId: "apt-1" },
									apt: { id: "apt-1", enpUserId: "enp-1", clientUserId: "c-1" },
								},
							],
						}),
					}),
				}),
			})

			;(service as any).findOne = jest.fn(async () => ({ id: "room-1" }))

			await service.updateSessionStatus({ userId: "enp-1" } as never, "room-1", "completed")

			expect(appointments.updateStatus).toHaveBeenCalledWith(
				{ userId: "enp-1" },
				"apt-1",
				"ended",
				undefined
			)
			expect((service as any).findOne).toHaveBeenCalledWith({ userId: "enp-1" }, "room-1")
		})
	})
})

