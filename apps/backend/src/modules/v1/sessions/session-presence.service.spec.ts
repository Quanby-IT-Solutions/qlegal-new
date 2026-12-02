const mockDb = {
	select: jest.fn(),
}

jest.mock("@/common/database/database.client", () => ({
	db: mockDb,
}))

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		readonly code: string
		readonly data: unknown

		constructor(code: string, options?: { message?: string; data?: unknown }) {
			super(options?.message ?? code)
			this.code = code
			this.data = options?.data
		}
	},
}))

jest.mock("@repo/db/schema", () => {
	const table = (name: string, columns: string[]) =>
		Object.fromEntries(columns.map(column => [column, `${name}.${column}`]))
	return {
		appointments: table("appointments", ["id", "enpUserId", "clientUserId", "kind", "sessionMode"]),
		auditEvents: table("auditEvents", [
			"actorUserId",
			"eventType",
			"occurredAt",
			"payload",
			"targetId",
		]),
		livenessValidations: table("livenessValidations", [
			"id",
			"userId",
			"appointmentId",
			"status",
			"createdAt",
		]),
		dailyLivenessValidations: table("dailyLivenessValidations", [
			"id",
			"userId",
			"validForDate",
			"status",
			"createdAt",
		]),
		meetingSignatureRequests: table("meetingSignatureRequests", [
			"id",
			"appointmentId",
			"signerUserId",
			"signerRole",
		]),
		sessionPresenceAnchors: table("sessionPresenceAnchors", [
			"appointmentId",
			"capturedAt",
			"livenessPassed",
			"locationVerified",
		]),
		sessionPresenceCaptures: table("sessionPresenceCaptures", [
			"appointmentId",
			"userId",
			"capturedAt",
			"livenessPassed",
			"locationVerified",
		]),
	}
})

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		SESSION_DEV_RELAX_LOCATION: "false",
		SESSION_DEV_RELAX_PROXIMITY: "false",
		SESSION_LOCATION_TOKEN_TTL_MIN: 5,
		SESSION_PRESENCE_TTL_MIN: 5,
		SESSION_PROXIMITY_MAX_M: 50,
		SESSION_GPS_MAX_ACCURACY_M: 200,
	},
}))

jest.mock("./location-verification.service", () => ({
	getRecentAllowedLocationAudit: jest.fn(),
}))

jest.mock("./lib/is-session-room-guest", () => ({
	isSessionRoomGuestForAppointment: jest.fn(),
}))

jest.mock("./lib/is-assigned-meeting-signer", () => ({
	isMeetingSigningParticipant: jest.fn(),
}))

jest.mock("@/modules/v1/platform-modules/lib/daily-liveness-module", () => ({
	isDailyLivenessModuleEnabled: jest.fn().mockResolvedValue(true),
}))

jest.mock("./lib/is-dev-session-liveness-bypass", () => ({
	isDevSessionLivenessBypass: jest.fn().mockResolvedValue(false),
}))

const { assertPresenceAccess, hasFreshEnpPresenceAnchor } =
	require("./session-presence.service") as typeof import("./session-presence.service")
const { isSessionRoomGuestForAppointment } =
	require("./lib/is-session-room-guest") as typeof import("./lib/is-session-room-guest")
const { isMeetingSigningParticipant } =
	require("./lib/is-assigned-meeting-signer") as typeof import("./lib/is-assigned-meeting-signer")

describe("hasFreshEnpPresenceAnchor", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("keeps an ENP anchor valid for the appointment after the presence TTL passes", async () => {
		setupAnchorRows([
			{
				capturedAt: new Date("2026-08-28T00:00:00.000Z"),
				livenessPassed: true,
				locationVerified: true,
			},
		])

		await expect(hasFreshEnpPresenceAnchor("appointment-1")).resolves.toBe(true)
	})

	it("does not accept an anchor missing liveness or location verification", async () => {
		setupAnchorRows([
			{
				capturedAt: new Date("2026-08-28T00:00:00.000Z"),
				livenessPassed: true,
				locationVerified: false,
			},
		])

		await expect(hasFreshEnpPresenceAnchor("appointment-1")).resolves.toBe(false)
	})
})

describe("assertPresenceAccess", () => {
	const ienApt = {
		enpUserId: "enp-1",
		clientUserId: "client-1",
		kind: "quicksign" as const,
		sessionMode: "in_person" as const,
	}

	beforeEach(() => {
		jest.clearAllMocks()
		;(isSessionRoomGuestForAppointment as jest.Mock).mockResolvedValue(false)
		;(isMeetingSigningParticipant as jest.Mock).mockResolvedValue(false)
	})

	it("allows the ENP and booking client", async () => {
		await expect(assertPresenceAccess("enp-1", ienApt, "apt-1")).resolves.toBeUndefined()
		await expect(assertPresenceAccess("client-1", ienApt, "apt-1")).resolves.toBeUndefined()
		expect(isMeetingSigningParticipant).not.toHaveBeenCalled()
	})

	it("allows an assigned additional principal / viewer via meeting signing participant", async () => {
		;(isMeetingSigningParticipant as jest.Mock).mockResolvedValue(true)

		await expect(assertPresenceAccess("principal-2", ienApt, "apt-1")).resolves.toBeUndefined()
		expect(isMeetingSigningParticipant).toHaveBeenCalledWith(
			{ id: "apt-1", kind: "quicksign", sessionMode: "in_person" },
			"principal-2"
		)
	})

	it("rejects strangers who are not meeting participants", async () => {
		await expect(assertPresenceAccess("stranger", ienApt, "apt-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Not a party to this appointment",
		})
	})
})

function setupAnchorRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValue({ from })
}
