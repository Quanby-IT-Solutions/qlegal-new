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

const { hasFreshEnpPresenceAnchor } =
	require("./session-presence.service") as typeof import("./session-presence.service")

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

function setupAnchorRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const where = jest.fn().mockReturnValue({ limit })
	const from = jest.fn().mockReturnValue({ where })
	mockDb.select.mockReturnValue({ from })
}
