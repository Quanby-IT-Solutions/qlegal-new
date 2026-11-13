/** Rows each table returns, so tests state data instead of the order of queries. */
const state: {
	appointment: Record<string, unknown> | null
	captures: Record<string, unknown>[]
	anchors: Record<string, unknown>[]
	daily: Record<string, unknown>[]
	liveness: Record<string, unknown>[]
	/** The gate reads the caller's capture first, then the counterpart's. */
	captureCursor: number
} = { appointment: null, captures: [], anchors: [], daily: [], liveness: [], captureCursor: 0 }

const insertedValues: { table: unknown; values: Record<string, unknown> }[] = []

function chain(rowsFor: () => unknown[]): Record<string, unknown> {
	const node: Record<string, unknown> = {}
	for (const key of ["where", "orderBy", "limit"]) node[key] = () => node
	node.then = (resolve: (rows: unknown[]) => unknown) => resolve(rowsFor())
	return node
}

const mockDb = {
	select: jest.fn(() => ({
		from: (table: unknown) => {
			const schema = jest.requireMock("@repo/db/schema") as Record<string, unknown>
			if (table === schema.appointments)
				return chain(() => (state.appointment ? [state.appointment] : []))
			if (table === schema.sessionPresenceCaptures)
				return chain(() => {
					const row = state.captures[state.captureCursor++]
					return row ? [row] : []
				})
			if (table === schema.sessionPresenceAnchors) return chain(() => state.anchors)
			if (table === schema.dailyLivenessValidations) return chain(() => state.daily)
			if (table === schema.livenessValidations) return chain(() => state.liveness)
			return chain(() => [])
		},
	})),
	insert: jest.fn((table: unknown) => ({
		values: (values: Record<string, unknown>) => {
			insertedValues.push({ table, values })
			const done: Record<string, unknown> = {
				onConflictDoUpdate: () => Promise.resolve(),
			}
			done.then = (resolve: () => unknown) => resolve()
			return done
		},
	})),
	update: jest.fn(() => ({ set: () => ({ where: () => Promise.resolve() }) })),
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

jest.mock("./lib/is-dev-session-liveness-bypass", () => ({
	isDevSessionLivenessBypass: jest.fn().mockResolvedValue(false),
}))

const presence =
	require("./session-presence.service") as typeof import("./session-presence.service")
const { getRecentAllowedLocationAudit } = jest.requireMock("./location-verification.service") as {
	getRecentAllowedLocationAudit: jest.Mock
}
const schema = jest.requireMock("@repo/db/schema") as Record<string, unknown>

const ENP = "enp-1"
const CLIENT = "client-1"
const ctxFor = (userId: string) => ({ userId, subOrgIds: [] }) as never

function appointment(kind: "standard" | "quicksign" = "standard") {
	return {
		enpUserId: ENP,
		clientUserId: CLIENT,
		kind,
		sessionMode: kind === "quicksign" ? "in_person" : "remote",
	}
}

function capture(userId: string, latitude: number, longitude: number, liveness = true) {
	return {
		userId,
		latitude,
		longitude,
		livenessPassed: liveness,
		locationVerified: true,
		capturedAt: new Date(),
	}
}

beforeEach(() => {
	jest.clearAllMocks()
	state.appointment = appointment()
	state.captures = []
	state.anchors = []
	state.daily = []
	state.liveness = []
	state.captureCursor = 0
	insertedValues.length = 0
	getRecentAllowedLocationAudit.mockResolvedValue(null)
})

describe("presence gate never blocks on location", () => {
	it("opens on liveness alone when no location was ever captured (permission denied)", async () => {
		state.daily = [{ id: "d1" }]

		const gate = await presence.evaluatePresenceGate(CLIENT, "apt-1")

		expect(gate.gateOpen).toBe(true)
		expect(gate.blockedReason).toBeNull()
		expect(gate.self.captured).toBe(false)
		expect(gate.self.locationVerified).toBe(false)
	})

	it("stays closed only for missing liveness", async () => {
		const gate = await presence.evaluatePresenceGate(CLIENT, "apt-1")

		expect(gate.gateOpen).toBe(false)
		expect(gate.blockedReason).toBe("liveness_missing")
	})

	it("computes distance and too-far but does not block on them", async () => {
		state.captures = [capture(CLIENT, 14.5995, 120.9842), capture(ENP, 10.3157, 123.8854)]

		const gate = await presence.evaluatePresenceGate(CLIENT, "apt-1")

		expect(gate.withinRadius).toBe(false)
		expect(gate.distanceMeters).toBeGreaterThan(gate.radiusMeters)
		expect(gate.gateOpen).toBe(true)
		expect(gate.blockedReason).toBeNull()
	})

	it("does not wait for a counterpart that has not captured or has gone stale", async () => {
		state.captures = [capture(CLIENT, 14.5995, 120.9842)]

		const gate = await presence.evaluatePresenceGate(CLIENT, "apt-1")

		expect(gate.counterpartRequired).toBe(true)
		expect(gate.counterpart.present).toBe(false)
		expect(gate.gateOpen).toBe(true)
		expect(gate.blockedReason).toBeNull()
	})

	it("opens for an IEN QuickSign signer with no ENP anchor and records the distance when there is one", async () => {
		state.appointment = appointment("quicksign")
		state.daily = [{ id: "d1" }]
		expect((await presence.evaluatePresenceGate(CLIENT, "apt-1")).gateOpen).toBe(true)

		state.captureCursor = 0
		state.captures = [capture(CLIENT, 14.5995, 120.9842)]
		state.anchors = [{ latitude: 10.3157, longitude: 123.8854, livenessPassed: true }]
		const gate = await presence.evaluatePresenceGate(CLIENT, "apt-1")
		expect(gate.withinRadius).toBe(false)
		expect(gate.gateOpen).toBe(true)
	})
})

describe("capture endpoints save data without requiring location or liveness", () => {
	it("capturePresence saves coordinates with no verified location and no liveness, without throwing", async () => {
		const result = await presence.SessionPresenceService.prototype.capturePresence.call(
			new presence.SessionPresenceService(),
			ctxFor(CLIENT),
			{ appointmentId: "apt-1", latitude: 14.5, longitude: 121, accuracyMeters: 30 }
		)

		expect(result.captured).toBe(true)
		const saved = insertedValues.find(row => row.table === schema.sessionPresenceCaptures)
		expect(saved?.values).toMatchObject({
			latitude: 14.5,
			longitude: 121,
			locationVerified: false,
			livenessPassed: false,
		})
	})

	it("capturePresence records locationVerified when a recent allowed audit exists", async () => {
		getRecentAllowedLocationAudit.mockResolvedValue({ payload: {}, occurredAt: new Date() })
		state.daily = [{ id: "d1" }]

		await presence.SessionPresenceService.prototype.capturePresence.call(
			new presence.SessionPresenceService(),
			ctxFor(CLIENT),
			{ appointmentId: "apt-1", latitude: 14.5, longitude: 121 }
		)

		const saved = insertedValues.find(row => row.table === schema.sessionPresenceCaptures)
		expect(saved?.values).toMatchObject({ locationVerified: true, livenessPassed: true })
	})

	it("captureEnpAnchor saves the anchor with no verified location and no liveness, without throwing", async () => {
		state.appointment = appointment("quicksign")

		const result = await presence.SessionPresenceService.prototype.captureEnpAnchor.call(
			new presence.SessionPresenceService(),
			ctxFor(ENP),
			{ appointmentId: "apt-1", latitude: 14.5, longitude: 121 }
		)

		expect(result.captured).toBe(true)
		const saved = insertedValues.find(row => row.table === schema.sessionPresenceAnchors)
		expect(saved?.values).toMatchObject({
			latitude: 14.5,
			longitude: 121,
			locationVerified: false,
			livenessPassed: false,
		})
	})

	it("captureEnpAnchor still only lets the assigned ENP save an anchor", async () => {
		state.appointment = appointment("quicksign")

		await expect(
			presence.SessionPresenceService.prototype.captureEnpAnchor.call(
				new presence.SessionPresenceService(),
				ctxFor(CLIENT),
				{ appointmentId: "apt-1", latitude: 14.5, longitude: 121 }
			)
		).rejects.toThrow("Only the assigned ENP")
	})
})

describe("ENP liveness replaces the ENP anchor requirement", () => {
	it("is true when the ENP passed liveness, whether or not an anchor exists", async () => {
		state.daily = [{ id: "d1" }]
		await expect(presence.hasEnpLivenessForAppointment("apt-1")).resolves.toBe(true)
	})

	it("is false when the ENP has no liveness pass, even with a verified anchor", async () => {
		state.anchors = [{ livenessPassed: true, locationVerified: true }]
		await expect(presence.hasEnpLivenessForAppointment("apt-1")).resolves.toBe(false)
	})

	it("counts a prior presence capture with liveness, regardless of its location flag", async () => {
		state.captures = [{ livenessPassed: true, locationVerified: false }]
		await expect(presence.hasCapturedInPersonPresence(CLIENT, "apt-1")).resolves.toBe(true)
		state.captureCursor = 0
		state.captures = [{ livenessPassed: false, locationVerified: true }]
		await expect(presence.hasCapturedInPersonPresence(CLIENT, "apt-1")).resolves.toBe(false)
	})
})

describe("getEnpAnchorStatus is informational", () => {
	it("reports what was recorded and no longer reports a location or freshness block", async () => {
		state.appointment = appointment("quicksign")
		state.anchors = [
			{
				capturedAt: new Date("2026-11-13T01:00:00.000Z"),
				livenessPassed: true,
				locationVerified: false,
			},
		]

		const status = await presence.SessionPresenceService.prototype.getEnpAnchorStatus.call(
			new presence.SessionPresenceService(),
			ctxFor(ENP),
			"apt-1"
		)

		expect(status).toEqual({
			anchorCaptured: true,
			anchorCapturedAt: "2026-11-13T01:00:00.000Z",
			radiusMeters: 50,
			freshnessTtlMinutes: 5,
		})
		expect(status).not.toHaveProperty("blockedReason")
		expect(status).not.toHaveProperty("anchorFresh")
		expect(JSON.stringify(status)).not.toContain("enp_location_missing")
	})

	it("reports not captured without any block when there is no anchor", async () => {
		state.appointment = appointment("quicksign")

		const status = await presence.SessionPresenceService.prototype.getEnpAnchorStatus.call(
			new presence.SessionPresenceService(),
			ctxFor(ENP),
			"apt-1"
		)

		expect(status.anchorCaptured).toBe(false)
		expect(status.anchorCapturedAt).toBeNull()
	})
})

describe("counterpart presence", () => {
	it("counts a counterpart with a liveness pass as present even when their location was not verified", async () => {
		state.captures = [
			capture(CLIENT, 14.5995, 120.9842),
			{ ...capture(ENP, 14.5996, 120.9843), locationVerified: false },
		]

		const gate = await presence.evaluatePresenceGate(CLIENT, "apt-1")

		expect(gate.counterpart.present).toBe(true)
	})

	it("does not count a counterpart without a liveness pass", async () => {
		state.captures = [capture(CLIENT, 14.5995, 120.9842), capture(ENP, 14.5996, 120.9843, false)]

		const gate = await presence.evaluatePresenceGate(CLIENT, "apt-1")

		expect(gate.counterpart.present).toBe(false)
	})
})
