import { Logger } from "@nestjs/common"
import { PgDialect } from "drizzle-orm/pg-core"
import { EgressStatus } from "livekit-server-sdk"

import {
	appointmentDocuments,
	appointments,
	enpProfiles,
	fileObjects,
	sessionRooms,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { SessionsService } from "./sessions.service"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
			this.name = "ORPCError"
		}
	},
}))

jest.mock("@repo/db/schema", () => {
	const cache = new Map<string, object>()
	const make = (name: string) => {
		const existing = cache.get(name)
		if (existing) return existing
		const table = new Proxy(
			{ __table: name },
			{
				get: (target, prop) => {
					if (prop === "__table" || prop === "then") return Reflect.get(target, prop)
					return String(prop)
				},
			}
		)
		cache.set(name, table)
		return table
	}
	return new Proxy(
		{ __esModule: true },
		{
			get: (target, prop) => {
				if (prop === "__esModule") return true
				if (typeof prop !== "string") return Reflect.get(target, prop)
				return make(prop)
			},
		}
	)
})

jest.mock("@repo/contracts", () => ({
	sessionUsesVideoMeeting: (mode: string) => mode === "remote" || mode === "hybrid",
	shouldAutoStartRenRoomRecording: (input: {
		kind?: string | null
		appointmentPurpose?: string | null
		sessionMode?: string
		clientRecordingRequested?: boolean | null
		enpRecordingRequested?: boolean | null
	}) => {
		if (input.kind === "commission_hearing") return true
		if (input.appointmentPurpose === "consultation") return false
		if (input.sessionMode !== "remote" && input.sessionMode !== "hybrid") return false
		return Boolean(input.clientRecordingRequested) || Boolean(input.enpRecordingRequested)
	},
	canAccessRenSessionRecording: () => true,
	signerUsesIenSigningPath: () => false,
	signerUsesVideoMeeting: () => true,
	nonEnpSessionSignerSlots: (slots: unknown[]) => slots,
	areSignerSchedulesShared: () => true,
	DEFAULT_CONSULTATION_DURATION_MINUTES: 30,
	REN_DEFAULT_DURATION_MINUTES: 60,
}))

jest.mock("@/config/env.config", () => ({
	env: { LIVEKIT_API_KEY: "test", LIVEKIT_API_SECRET: "test" },
	publicAppUrl: () => "http://localhost:3000",
}))

// The T-007 freeze reads the ENP's certificate; start-server-recording-freeze.spec.ts covers it.
jest.mock("@/modules/v1/auth-profile/lib/assert-notarization-not-frozen", () => ({
	NOTARIZATION_UNAVAILABLE_MESSAGE:
		"Notarization is unavailable for this appointment right now. Contact support.",
	isAppointmentNotarizationFrozen: jest.fn().mockResolvedValue(false),
	assertAppointmentNotarizationNotFrozen: jest.fn().mockResolvedValue(undefined),
}))

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

const mockDb = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	transaction: jest.Mock
}

const dialect = new PgDialect()

type RoomRow = {
	id: string
	appointmentId: string
	endedAt: Date | null
	livekitRoomName: string
	recordingEgressId: string | null
	recordingStartedAt: Date | null
	recordingFileObjectId: string | null
	recordingStoppedAt: Date | null
	recordingSessionSeq: number
	recordingEgressSessionSeq?: number | null
	recordingPriorEgressMinutes?: number
	startedAt?: Date | null
	meetingPausedAt: Date | null
	meetingPausedByUserId: string | null
	updatedAt: Date | null
}

type LinkRow = {
	appointmentId: string
	fileObjectId: string
	s3Key: string
	createdAt: Date
	recordingSessionSeq?: number
}

const ctx: QlegalSessionContext = {
	userId: "enp-1",
	sessionId: "session-1",
	role: "enp",
	subOrgIds: [],
	complianceAuditAccess: false,
	activeContext: "personal",
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
}

const apt = {
	id: "apt-1",
	status: "in_session",
	enpUserId: "enp-1",
	clientUserId: "client-1",
	appointmentPurpose: "notarization",
	sessionMode: "remote",
	kind: "standard",
	clientRecordingRequested: false,
	enpRecordingRequested: true,
}

function freshRoom(): RoomRow {
	return {
		id: "room-1",
		appointmentId: "apt-1",
		endedAt: null,
		livekitRoomName: "qlegal-apt-apt-1",
		recordingEgressId: "egress-1",
		recordingStartedAt: new Date("2026-11-14T01:00:00.000Z"),
		recordingFileObjectId: null,
		recordingStoppedAt: null,
		recordingSessionSeq: 1,
		recordingPriorEgressMinutes: 0,
		meetingPausedAt: null,
		meetingPausedByUserId: null,
		updatedAt: new Date("2026-11-14T01:00:00.000Z"),
	}
}

function compiled(whereArg: unknown) {
	return dialect.sqlToQuery(whereArg as never)
}

/** Apply the WHERE clause the service builds. Column names are the mocked schema keys. */
function rowMatches(row: Record<string, unknown>, whereArg: unknown): boolean {
	const query = compiled(whereArg)
	const equals = [...query.sql.matchAll(/\$(\d+) = \$(\d+)/g)]
	const nulls = [...query.sql.matchAll(/\$(\d+) is null/g)]
	const notNulls = [...query.sql.matchAll(/\$(\d+) is not null/g)]
	if (equals.length + nulls.length + notNulls.length === 0) {
		throw new Error(`Unhandled where SQL: ${query.sql} params=${JSON.stringify(query.params)}`)
	}
	for (const match of equals) {
		const column = query.params[Number(match[1]) - 1]
		const value = query.params[Number(match[2]) - 1]
		if (typeof column !== "string" || row[column] !== value) return false
	}
	for (const match of nulls) {
		const column = query.params[Number(match[1]) - 1]
		if (typeof column !== "string" || (row[column] !== null && row[column] !== undefined))
			return false
	}
	for (const match of notNulls) {
		const column = query.params[Number(match[1]) - 1]
		if (typeof column !== "string" || row[column] === null || row[column] === undefined)
			return false
	}
	return true
}

function eqParam(whereArg: unknown, column: string): string | undefined {
	if (!whereArg) return undefined
	const query = compiled(whereArg)
	for (const match of query.sql.matchAll(/\$(\d+) = \$(\d+)/g)) {
		const left = query.params[Number(match[1]) - 1]
		const right = query.params[Number(match[2]) - 1]
		if (left === column && typeof right === "string") return right
	}
	return undefined
}

function fileResult(key: string) {
	return {
		egressId: "egress-1",
		roomName: "qlegal-apt-apt-1",
		s3Key: key,
		info: {
			fileResults: [{ filename: `qlegal-sessions/${key}`, size: 100n }],
			status: EgressStatus.EGRESS_COMPLETE,
		},
	}
}

describe("session recording rejoin", () => {
	let room: RoomRow
	const files = new Map<string, { id: string; s3Key: string }>()
	const links = new Map<string, LinkRow>()
	const trace: string[] = []
	let linkAttempts = 0
	let nextEgress = 2
	/** Lets a test make one kind of room UPDATE match no row ("zero") or fail ("throw"). */
	let interceptUpdate: ((patch: Record<string, unknown>) => "zero" | "throw" | undefined) | null =
		null

	/** When true, transactions run one at a time, like a row lock held until commit. */
	let serializeTransactions = true

	/** When true the appointment has no session room yet (first open). */
	let noRoom = false
	const insertedRooms: Record<string, unknown>[] = []

	function rowsFor(table: unknown, whereArg: unknown): unknown[] {
		if (table === sessionRooms) return noRoom ? [] : [{ ...room }]
		if (table === appointments) return [{ ...apt }]
		if (table === enpProfiles) return [{ subOrgId: "org-1" }]
		if (table === appointmentDocuments) {
			const key = eqParam(whereArg, "s3Key")
			return [...links.values()]
				.filter(link => !key || link.s3Key === key)
				.map(link => ({ fileObjectId: link.fileObjectId }))
		}
		if (table === fileObjects) {
			const key = eqParam(whereArg, "s3Key")
			const file = key ? files.get(key) : undefined
			return file ? [{ id: file.id }] : []
		}
		const name =
			table && typeof table === "object" && "__table" in table
				? String((table as { __table: string }).__table)
				: "unknown"
		throw new Error(`Unexpected select on ${name}`)
	}

	function installDb() {
		mockDb.select.mockImplementation(() => {
			let table: unknown
			const node: Record<string, unknown> = {}
			const passthrough = () => node
			node.where = (clause: unknown) => {
				node.whereArg = clause
				return node
			}
			node.limit = passthrough
			node.for = passthrough
			node.innerJoin = passthrough
			node.orderBy = passthrough
			node.from = (next: unknown) => {
				table = next
				return node
			}
			node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
				Promise.resolve()
					.then(() => rowsFor(table, node.whereArg))
					.then(resolve, reject)
			return node
		})

		// A transaction runs against the same in-memory room. With `serializeTransactions` it also
		// behaves like SELECT ... FOR UPDATE: the next transaction waits for the previous one.
		let txQueue: Promise<unknown> = Promise.resolve()
		mockDb.transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
			if (!serializeTransactions) return cb(mockDb)
			const run = txQueue.then(() => cb(mockDb))
			txQueue = run.catch(() => undefined)
			return run
		})

		mockDb.update.mockImplementation(() => {
			let patch: Record<string, unknown> = {}
			return {
				set(values: Record<string, unknown>) {
					patch = values
					return {
						where(whereArg: unknown) {
							const action = interceptUpdate?.(patch)
							if (action === "throw") throw new Error("db write failed")
							const matched =
								action !== "zero" &&
								rowMatches(room as unknown as Record<string, unknown>, whereArg)
							if (matched) {
								const {
									recordingSessionSeq,
									recordingEgressSessionSeq,
									recordingPriorEgressMinutes,
									...rest
								} = patch
								// `priorEgressMinutesAfterClosingSegment()` is a drizzle SQL object: bank the
								// segment's minutes from the row as it is BEFORE this write clears it.
								if (recordingPriorEgressMinutes !== undefined) {
									const start = room.recordingStartedAt
									const stop = room.recordingStoppedAt
									const minutes =
										start && stop && stop > start
											? Math.ceil((stop.getTime() - start.getTime()) / 1000 / 60)
											: 0
									room.recordingPriorEgressMinutes =
										(room.recordingPriorEgressMinutes ?? 0) + minutes
								}
								Object.assign(room, rest)
								// `recordingEgressSessionSeq = recording_session_seq` (a drizzle SQL object) is
								// evaluated against the row as it is BEFORE this write, like Postgres does.
								if (recordingEgressSessionSeq && typeof recordingEgressSessionSeq === "object")
									room.recordingEgressSessionSeq = room.recordingSessionSeq
								else if (recordingEgressSessionSeq !== undefined)
									room.recordingEgressSessionSeq = recordingEgressSessionSeq as number | null
								// `recordingSessionSeq + 1` reaches the mock as a drizzle SQL object.
								if (typeof recordingSessionSeq === "number")
									room.recordingSessionSeq = recordingSessionSeq
								else if (recordingSessionSeq) room.recordingSessionSeq += 1
							}
							const rows = matched ? [{ id: room.id }] : []
							const pending = Promise.resolve(rows) as Promise<unknown> & {
								returning: () => Promise<unknown>
							}
							pending.returning = () => Promise.resolve(rows)
							return pending
						},
					}
				},
			}
		})

		mockDb.insert.mockImplementation(() => ({
			values(row: Record<string, unknown>) {
				if (typeof row.livekitRoomName === "string") insertedRooms.push(row)
				return {
					onConflictDoNothing() {
						if (typeof row.s3Key === "string") {
							const existing = files.get(row.s3Key)
							if (!existing) {
								const created = { id: `file-${files.size + 1}`, s3Key: row.s3Key }
								files.set(row.s3Key, created)
								const returning = () => Promise.resolve([{ id: created.id }])
								const pending = Promise.resolve([{ id: created.id }]) as Promise<unknown> & {
									returning: typeof returning
								}
								pending.returning = returning
								return pending
							}
							const returning = () => Promise.resolve([])
							const pending = Promise.resolve([]) as Promise<unknown> & {
								returning: typeof returning
							}
							pending.returning = returning
							return pending
						}
						let linkedRows: Array<{ fileObjectId: string }> = []
						if (typeof row.appointmentId === "string" && typeof row.fileObjectId === "string") {
							linkAttempts += 1
							const key = `${row.appointmentId}:${row.fileObjectId}`
							if (!links.has(key)) {
								linkedRows = [{ fileObjectId: row.fileObjectId }]
								links.set(key, {
									appointmentId: row.appointmentId,
									fileObjectId: row.fileObjectId,
									s3Key:
										[...files.values()].find(file => file.id === row.fileObjectId)?.s3Key ?? "",
									createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(),
									recordingSessionSeq:
										typeof row.recordingSessionSeq === "number"
											? row.recordingSessionSeq
											: undefined,
								})
								trace.push("link")
							}
						}
						const returning = () => Promise.resolve(linkedRows)
						const pending = Promise.resolve(linkedRows) as Promise<unknown> & {
							returning: typeof returning
						}
						pending.returning = returning
						return pending
					},
				}
			},
		}))
	}

	/** A second API process: same database, but its own in-flight map (no in-process sharing). */
	function anotherProcess(service: SessionsService): SessionsService {
		const other = Object.create(service) as SessionsService
		;(
			other as unknown as { recordingStartsInFlight: Map<string, unknown> }
		).recordingStartsInFlight = new Map()
		return other
	}

	function serviceFor(
		stopImpl?: () => Promise<unknown>,
		rateLimit?: SlidingWindowRateLimitService
	) {
		const startRoomRecording = jest.fn(async () => {
			trace.push("start")
			const egressId = `egress-${nextEgress}`
			nextEgress += 1
			return { egressId }
		})
		const stopRoomRecording = jest.fn(
			stopImpl ??
				(async () => {
					trace.push("recover")
					return fileResult("commission-hearings/qlegal-apt-apt-1/111.mp4")
				})
		)
		const getRoomRecording = jest.fn()
		const events = { emitToSession: jest.fn(), emitToUser: jest.fn() }
		const service = new SessionsService(
			{ deleteRoom: jest.fn().mockResolvedValue(undefined) } as never,
			{
				isConfigured: () => true,
				startRoomRecording,
				stopRoomRecording,
				getRoomRecording,
			} as never,
			events as never,
			{} as never,
			{ finalizeRoomUsage: jest.fn().mockResolvedValue(undefined) } as never,
			{} as never,
			{ assertCanMintLiveKitToken: jest.fn() } as never,
			{} as never,
			{} as never,
			{} as never,
			rateLimit
		)
		;(service as unknown as { assertSessionChatAccess: jest.Mock }).assertSessionChatAccess = jest
			.fn()
			.mockResolvedValue(undefined)
		return { service, startRoomRecording, stopRoomRecording, getRoomRecording, events }
	}

	beforeEach(() => {
		room = freshRoom()
		files.clear()
		links.clear()
		trace.length = 0
		linkAttempts = 0
		nextEgress = 2
		interceptUpdate = null
		noRoom = false
		serializeTransactions = true
		insertedRooms.length = 0
		jest.clearAllMocks()
		installDb()
	})

	it.each([EgressStatus.EGRESS_STARTING, EgressStatus.EGRESS_ACTIVE])(
		"keeps an in-flight egress (%s) without stopping or starting another",
		async status => {
			const { service, startRoomRecording, stopRoomRecording, getRoomRecording } = serviceFor()
			getRoomRecording.mockResolvedValue({ status, fileResults: [] })

			const result = await service.startServerRecording(ctx, "room-1")

			expect(result).toMatchObject({
				recordingActive: true,
				reason: "already_active",
				recordingStartedAt: "2026-11-14T01:00:00.000Z",
			})
			expect(getRoomRecording).toHaveBeenCalledTimes(1)
			expect(getRoomRecording).toHaveBeenCalledWith("egress-1")
			expect(stopRoomRecording).not.toHaveBeenCalled()
			expect(startRoomRecording).not.toHaveBeenCalled()
			expect(room.recordingEgressId).toBe("egress-1")
			expect(links.size).toBe(0)
		}
	)

	it("tells the caller to retry while the previous egress is still ending, not that one is active", async () => {
		const { service, startRoomRecording, stopRoomRecording, getRoomRecording } = serviceFor()
		getRoomRecording.mockResolvedValue({ status: EgressStatus.EGRESS_ENDING, fileResults: [] })

		const result = await service.startServerRecording(ctx, "room-1")

		expect(result).toMatchObject({ recordingActive: false, reason: "finalizing" })
		expect(result.reason).not.toBe("already_active")
		expect(stopRoomRecording).not.toHaveBeenCalled()
		expect(startRoomRecording).not.toHaveBeenCalled()
		expect(room.recordingEgressId).toBe("egress-1")
	})

	describe("startRecording is shared and rate limited (guests can reach it)", () => {
		const limiter = () => new SlidingWindowRateLimitService({ getClient: () => null } as never)
		const guestCtx = { ...ctx, userId: "guest-1" }

		it("concurrent callers for one room share a single run", async () => {
			const { service } = serviceFor()
			const ensure = jest.spyOn(
				service as unknown as { ensureServerRecording: () => Promise<unknown> },
				"ensureServerRecording"
			)

			const [a, b, c] = await Promise.all([
				service.startServerRecording(ctx, "room-1"),
				service.startServerRecording(guestCtx, "room-1"),
				service.startServerRecording(ctx, "room-1"),
			])

			expect(ensure).toHaveBeenCalledTimes(1)
			expect(b).toEqual(a)
			expect(c).toEqual(a)

			// Once settled, the next call runs again.
			await service.startServerRecording(ctx, "room-1")
			expect(ensure).toHaveBeenCalledTimes(2)
		})

		it("keeps the client's 5 finalizing retries 3 seconds apart working", async () => {
			jest.useFakeTimers({ now: new Date("2026-11-16T08:00:00.000Z") })
			const { service, getRoomRecording } = serviceFor(undefined, limiter())
			getRoomRecording.mockResolvedValue({ status: EgressStatus.EGRESS_ENDING, fileResults: [] })

			for (let attempt = 1; attempt <= 5; attempt += 1) {
				const result = await service.startServerRecording(guestCtx, "room-1")
				expect(result.reason).toBe("finalizing")
				jest.setSystemTime(Date.now() + 3000)
			}
		})

		it("keys the limit on the caller's identity and room, never on a shared 'guest' bucket", async () => {
			const check = jest.fn().mockResolvedValue(undefined)
			const { service } = serviceFor(undefined, { check } as never)

			await service.startServerRecording(guestCtx, "room-1")
			await service.startServerRecording(ctx, "room-1")

			expect(check.mock.calls.map(([key]) => key)).toEqual([
				"start-recording:room-1:guest-1",
				"start-recording:room-1:enp-1",
			])
		})

		it("refuses a caller with no identity before touching the limiter or LiveKit", async () => {
			const check = jest.fn().mockResolvedValue(undefined)
			const { service, startRoomRecording } = serviceFor(undefined, { check } as never)

			await expect(service.startServerRecording(null, "room-1")).rejects.toMatchObject({
				code: "UNAUTHORIZED",
			})

			expect(check).not.toHaveBeenCalled()
			expect(startRoomRecording).not.toHaveBeenCalled()
		})

		it("rejects a caller that hammers it, per user and room, but not others", async () => {
			jest.useFakeTimers({ now: new Date("2026-11-16T08:00:00.000Z") })
			const { service, getRoomRecording } = serviceFor(undefined, limiter())
			getRoomRecording.mockResolvedValue({ status: EgressStatus.EGRESS_ENDING, fileResults: [] })

			for (let i = 0; i < 30; i += 1) {
				await service.startServerRecording(guestCtx, "room-1")
			}
			await expect(service.startServerRecording(guestCtx, "room-1")).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})
			// Another participant is unaffected, and the window slides.
			await expect(service.startServerRecording(ctx, "room-1")).resolves.toBeDefined()
			jest.setSystemTime(Date.now() + 61_000)
			await expect(service.startServerRecording(guestCtx, "room-1")).resolves.toBeDefined()
		})

		it("shares the 30/60s budget for one user across two service instances, and not with another user", async () => {
			const shared = limiter()
			const first = serviceFor(undefined, shared)
			const second = serviceFor(undefined, shared)
			const ending = { status: EgressStatus.EGRESS_ENDING, fileResults: [] }
			first.getRoomRecording.mockResolvedValue(ending)
			second.getRoomRecording.mockResolvedValue(ending)

			for (let i = 0; i < 15; i += 1) {
				await first.service.startServerRecording(guestCtx, "room-1")
			}
			for (let i = 0; i < 15; i += 1) {
				await second.service.startServerRecording(guestCtx, "room-1")
			}

			await expect(second.service.startServerRecording(guestCtx, "room-1")).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})
			await expect(first.service.startServerRecording(guestCtx, "room-1")).rejects.toMatchObject({
				code: "TOO_MANY_REQUESTS",
			})
			await expect(second.service.startServerRecording(ctx, "room-1")).resolves.toMatchObject({
				reason: "finalizing",
			})
		})
	})

	it("recovers the completed file and links it before starting the next segment", async () => {
		const { service, getRoomRecording } = serviceFor()
		getRoomRecording.mockResolvedValue({
			status: EgressStatus.EGRESS_COMPLETE,
			fileResults: [],
		})

		await service.startServerRecording(ctx, "room-1")

		expect(trace).toEqual(["recover", "link", "start"])
		expect([...links.values()][0]).toMatchObject({
			appointmentId: "apt-1",
			s3Key: "commission-hearings/qlegal-apt-apt-1/111.mp4",
		})
	})

	it("stores the new segment on the same room after the empty-room egress is linked", async () => {
		const { service, startRoomRecording, getRoomRecording } = serviceFor()
		getRoomRecording.mockResolvedValue({
			status: EgressStatus.EGRESS_COMPLETE,
			fileResults: [],
		})

		const result = await service.startServerRecording(ctx, "room-1")

		expect(links.size).toBe(1)
		expect(startRoomRecording).toHaveBeenCalledTimes(1)
		expect(startRoomRecording).toHaveBeenCalledWith("qlegal-apt-apt-1")
		expect({
			reason: result.reason,
			recordingEgressId: room.recordingEgressId,
			recordingStoppedAt: room.recordingStoppedAt,
		}).toEqual({
			reason: "started",
			recordingEgressId: "egress-2",
			recordingStoppedAt: null,
		})
	})

	it("does not link or start a new segment while a completed egress still has no file", async () => {
		const { service, startRoomRecording, getRoomRecording } = serviceFor(async () => {
			trace.push("recover")
			throw new Error("LiveKit egress egress-1 did not return a completed file result (status 3)")
		})
		getRoomRecording.mockResolvedValue({
			status: EgressStatus.EGRESS_COMPLETE,
			fileResults: [],
		})

		const result = await service.startServerRecording(ctx, "room-1")

		expect(result).toMatchObject({
			recordingActive: false,
			reason: "failed",
			message: "The previous session recording is still being finalized.",
		})
		expect(trace).toEqual(["recover"])
		expect(links.size).toBe(0)
		expect(startRoomRecording).not.toHaveBeenCalled()
		expect(room.recordingEgressId).toBe("egress-1")
	})

	it("replaces a failed egress that has no file with one new segment", async () => {
		const { service, startRoomRecording, getRoomRecording } = serviceFor(async () => {
			trace.push("recover")
			throw new Error("LiveKit egress egress-1 failed: encoder")
		})
		getRoomRecording.mockResolvedValue({
			status: EgressStatus.EGRESS_FAILED,
			fileResults: [],
			error: "encoder",
		})

		const result = await service.startServerRecording(ctx, "room-1")

		expect(result).toMatchObject({ reason: "started", recordingActive: true })
		expect(links.size).toBe(0)
		expect(startRoomRecording).toHaveBeenCalledTimes(1)
		expect(room).toMatchObject({
			recordingEgressId: "egress-2",
			recordingStoppedAt: null,
		})
	})

	it("links an aborted egress file once, then stores the replacement segment", async () => {
		const { service, getRoomRecording } = serviceFor(async () => {
			trace.push("recover")
			return {
				...fileResult("commission-hearings/qlegal-apt-apt-1/aborted.mp4"),
				info: {
					fileResults: [
						{
							filename: "qlegal-sessions/commission-hearings/qlegal-apt-apt-1/aborted.mp4",
							size: 5n,
						},
					],
					status: EgressStatus.EGRESS_ABORTED,
				},
			}
		})
		getRoomRecording.mockResolvedValue({
			status: EgressStatus.EGRESS_ABORTED,
			fileResults: [{ filename: "aborted.mp4" }],
		})

		const result = await service.startServerRecording(ctx, "room-1")

		expect(links.size).toBe(1)
		expect(result.reason).toBe("started")
		expect(room.recordingEgressId).toBe("egress-2")
		expect(room.recordingStoppedAt).toBeNull()
	})

	it("links the same completed egress only once", async () => {
		const { service } = serviceFor()
		const finalize = (
			service as unknown as {
				finalizeActiveEgressRecording: (
					roomRow: RoomRow,
					appointment: typeof apt
				) => Promise<{ finalized: boolean }>
			}
		).finalizeActiveEgressRecording.bind(service)

		await finalize(room, apt)
		await finalize({ ...room, recordingStoppedAt: null }, apt)

		expect(links.size).toBe(1)
		expect(linkAttempts).toBe(1)
		expect(trace.filter(event => event === "link")).toEqual(["link"])
	})

	it("announces a recording only for the finalizer that linked it; the loser logs a warning", async () => {
		const { service, events } = serviceFor()
		const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const finalize = (
			service as unknown as {
				finalizeActiveEgressRecording: (
					roomRow: RoomRow,
					appointment: typeof apt
				) => Promise<{ finalized: boolean }>
			}
		).finalizeActiveEgressRecording.bind(service)

		await finalize(room, apt)
		const announced = events.emitToSession.mock.calls.length
		expect(announced).toBe(1)
		expect(events.emitToSession).toHaveBeenCalledWith(
			room.id,
			"appointments:meeting-recording-added",
			expect.objectContaining({ appointmentId: apt.id })
		)

		// A second finalizer of the same egress loses the link insert.
		const userEmits = events.emitToUser.mock.calls.length
		await finalize({ ...room, recordingStoppedAt: null }, apt)
		expect(events.emitToSession).toHaveBeenCalledTimes(announced)
		expect(events.emitToUser).toHaveBeenCalledTimes(userEmits)
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining("already linked by another finalizer")
		)
		warn.mockRestore()
	})

	it("links two different segments to the same appointment", async () => {
		const { service, stopRoomRecording } = serviceFor()
		stopRoomRecording
			.mockResolvedValueOnce(fileResult("commission-hearings/qlegal-apt-apt-1/111.mp4"))
			.mockResolvedValueOnce(fileResult("commission-hearings/qlegal-apt-apt-1/222.mp4"))
		const finalize = (
			service as unknown as {
				finalizeActiveEgressRecording: (
					roomRow: RoomRow,
					appointment: typeof apt
				) => Promise<unknown>
			}
		).finalizeActiveEgressRecording.bind(service)

		await finalize({ ...freshRoom(), recordingEgressId: "egress-1" }, apt)
		await finalize({ ...freshRoom(), recordingEgressId: "egress-2", recordingStoppedAt: null }, apt)

		expect([...links.values()].map(link => link.appointmentId)).toEqual(["apt-1", "apt-1"])
		expect(new Set([...links.values()].map(link => link.s3Key)).size).toBe(2)
	})

	it("does not treat a missing LiveKit egress as still active", async () => {
		const { service, startRoomRecording, stopRoomRecording, getRoomRecording } = serviceFor()
		getRoomRecording.mockResolvedValue(null)

		const result = await service.startServerRecording(ctx, "room-1")

		expect(result.reason).not.toBe("already_active")
		expect(stopRoomRecording).not.toHaveBeenCalled()
		expect(startRoomRecording).toHaveBeenCalledTimes(1)
		expect(room.recordingEgressId).toBe("egress-2")
	})

	it("starts only one replacement egress when two rejoins race", async () => {
		const { service, startRoomRecording, stopRoomRecording, getRoomRecording } = serviceFor()
		let stops = 0
		let releaseSecond: () => void = () => undefined
		const secondStop = new Promise<void>(resolve => {
			releaseSecond = resolve
		})
		getRoomRecording.mockResolvedValue({
			status: EgressStatus.EGRESS_COMPLETE,
			fileResults: [],
		})
		stopRoomRecording.mockImplementation(async () => {
			trace.push("recover")
			stops += 1
			if (stops > 1) await secondStop
			return fileResult("commission-hearings/qlegal-apt-apt-1/111.mp4")
		})
		const releaseOnLink = releaseSecond
		const originalInsert = mockDb.insert.getMockImplementation()
		mockDb.insert.mockImplementation((...args: unknown[]) => {
			const query = originalInsert?.(...args) as {
				values: (row: Record<string, unknown>) => {
					onConflictDoNothing: () => Promise<unknown> & { returning: () => Promise<unknown> }
				}
			}
			return {
				values(row: Record<string, unknown>) {
					const built = query.values(row)
					const onConflictDoNothing = built.onConflictDoNothing
					built.onConflictDoNothing = () => {
						const pending = onConflictDoNothing()
						if (typeof row.appointmentId === "string") releaseOnLink()
						return pending
					}
					return built
				},
			}
		})

		const results = await Promise.all([
			service.startServerRecording(ctx, "room-1"),
			anotherProcess(service).startServerRecording(ctx, "room-1"),
		])

		expect(startRoomRecording).toHaveBeenCalledTimes(1)
		expect(results.map(result => result.reason).sort()).toEqual(["already_active", "started"])
		expect(room.recordingEgressId).toBe("egress-2")
		expect(room.recordingStoppedAt).toBeNull()
		expect(links.size).toBe(1)
	})

	describe("recording slot (claim before start, row counts checked)", () => {
		const isClaimPatch = (patch: Record<string, unknown>) =>
			typeof patch.recordingEgressId === "string" && patch.recordingEgressId.startsWith("claiming:")
		const isStartedPatch = (patch: Record<string, unknown>) =>
			typeof patch.recordingEgressId === "string" && patch.recordingEgressId.startsWith("egress-")

		it("starts a new segment on a rejoin after an empty-room end finalized the previous one", async () => {
			// finalize wrote recordingStoppedAt for egress-1 while the room itself stayed open
			room.recordingStoppedAt = new Date("2026-11-14T01:30:00.000Z")
			room.recordingFileObjectId = "file-1"
			const { service, startRoomRecording, stopRoomRecording, getRoomRecording } = serviceFor()

			const result = await service.startServerRecording(ctx, "room-1")

			expect(result).toMatchObject({ reason: "started", recordingActive: true })
			expect(getRoomRecording).not.toHaveBeenCalled()
			expect(stopRoomRecording).not.toHaveBeenCalled()
			expect(startRoomRecording).toHaveBeenCalledTimes(1)
			expect(room).toMatchObject({
				recordingEgressId: "egress-2",
				recordingStoppedAt: null,
				recordingFileObjectId: null,
			})
		})

		it("tracks that new segment: a later call sees it active, and end-room would finalize it", async () => {
			room.recordingStoppedAt = new Date("2026-11-14T01:30:00.000Z")
			const { service, startRoomRecording, getRoomRecording } = serviceFor()
			await service.startServerRecording(ctx, "room-1")
			getRoomRecording.mockResolvedValue({ status: EgressStatus.EGRESS_ACTIVE, fileResults: [] })

			const again = await service.startServerRecording(ctx, "room-1")

			expect(again).toMatchObject({ reason: "already_active", recordingActive: true })
			expect(getRoomRecording).toHaveBeenCalledWith("egress-2")
			expect(startRoomRecording).toHaveBeenCalledTimes(1)
			// What endRoomForAppointment keys on to stop the egress.
			expect(Boolean(room.recordingEgressId && !room.recordingStoppedAt)).toBe(true)
		})

		it("endRoom finalizes the egress the rejoin stored, not the one LiveKit already ended", async () => {
			room.recordingStoppedAt = new Date("2026-11-14T01:30:00.000Z")
			room.recordingFileObjectId = "file-old"
			const { service, stopRoomRecording } = serviceFor(async () => {
				trace.push("recover")
				return fileResult("commission-hearings/qlegal-apt-apt-1/new-segment.mp4")
			})
			await service.startServerRecording(ctx, "room-1")
			expect(room.recordingEgressId).toBe("egress-2")
			links.clear()
			trace.length = 0

			await service.endRoomForAppointment("apt-1")

			expect(stopRoomRecording).toHaveBeenCalledWith("egress-2")
			expect([...links.values()]).toEqual([
				expect.objectContaining({
					appointmentId: "apt-1",
					s3Key: "commission-hearings/qlegal-apt-apt-1/new-segment.mp4",
					recordingSessionSeq: 1,
				}),
			])
			expect(room.endedAt).toBeInstanceOf(Date)
			expect(room.recordingStoppedAt).toBeInstanceOf(Date)
		})

		it("never answers started when the claim wrote 0 rows, and starts no egress", async () => {
			interceptUpdate = patch => (isClaimPatch(patch) ? "zero" : undefined)
			const { service, startRoomRecording } = serviceFor()
			room.recordingEgressId = null
			room.recordingStartedAt = null

			const result = await service.startServerRecording(ctx, "room-1")

			expect(result.reason).toBe("already_active")
			expect(result.reason).not.toBe("started")
			expect(startRoomRecording).not.toHaveBeenCalled()
		})

		it("stops the orphan egress and does not answer started when the post-start write hits 0 rows", async () => {
			room.recordingEgressId = null
			room.recordingStartedAt = null
			interceptUpdate = patch => (isStartedPatch(patch) ? "zero" : undefined)
			const { service, startRoomRecording, stopRoomRecording } = serviceFor(async () => ({
				...fileResult("orphan.mp4"),
			}))

			const result = await service.startServerRecording(ctx, "room-1")

			expect(startRoomRecording).toHaveBeenCalledTimes(1)
			expect(stopRoomRecording).toHaveBeenCalledWith("egress-2")
			expect(result).toMatchObject({ recordingActive: false, reason: "failed" })
		})

		it("stops the orphan egress and frees the slot when the post-start write throws", async () => {
			room.recordingEgressId = null
			room.recordingStartedAt = null
			interceptUpdate = patch => (isStartedPatch(patch) ? "throw" : undefined)
			const { service, stopRoomRecording } = serviceFor(async () => fileResult("orphan.mp4"))

			const result = await service.startServerRecording(ctx, "room-1")

			expect(stopRoomRecording).toHaveBeenCalledWith("egress-2")
			expect(result).toMatchObject({ recordingActive: false, reason: "failed" })
			expect(room.recordingEgressId).toBeNull()
		})

		it("releases the claim when LiveKit refuses to start", async () => {
			room.recordingEgressId = null
			room.recordingStartedAt = null
			const { service, startRoomRecording } = serviceFor()
			startRoomRecording.mockRejectedValueOnce(new Error("livekit down"))

			const result = await service.startServerRecording(ctx, "room-1")

			expect(result).toMatchObject({
				recordingActive: false,
				reason: "failed",
				message: "livekit down",
			})
			expect(room.recordingEgressId).toBeNull()
			expect(room.recordingStartedAt).toBeNull()
		})

		it("lets only one of two overlapping rejoins claim an idle slot and start egress", async () => {
			room.recordingEgressId = null
			room.recordingStartedAt = null
			const { service, startRoomRecording } = serviceFor()
			let releaseStart: () => void = () => undefined
			const gate = new Promise<void>(resolve => {
				releaseStart = resolve
			})
			startRoomRecording.mockImplementation(async () => {
				trace.push("start")
				await gate
				const egressId = `egress-${nextEgress}`
				nextEgress += 1
				return { egressId }
			})

			const first = service.startServerRecording(ctx, "room-1")
			const second = anotherProcess(service).startServerRecording(ctx, "room-1")
			// The loser answers while the winner is still starting LiveKit egress.
			const loser = await Promise.race([first, second])
			expect(loser.reason).toBe("already_active")
			releaseStart()
			const results = await Promise.all([first, second])

			expect(results.map(result => result.reason).sort()).toEqual(["already_active", "started"])
			expect(startRoomRecording).toHaveBeenCalledTimes(1)
			expect(room.recordingEgressId).toBe("egress-2")
		})

		it("treats a fresh claim as a start in progress without asking LiveKit", async () => {
			room.recordingEgressId = "claiming:other-request"
			room.recordingStartedAt = new Date()
			const { service, startRoomRecording, getRoomRecording } = serviceFor()

			const result = await service.startServerRecording(ctx, "room-1")

			expect(result.reason).toBe("already_active")
			expect(getRoomRecording).not.toHaveBeenCalled()
			expect(startRoomRecording).not.toHaveBeenCalled()
			expect(room.recordingEgressId).toBe("claiming:other-request")
		})

		it("takes over a stale claim left by a request that died before starting egress", async () => {
			room.recordingEgressId = "claiming:dead-request"
			room.recordingStartedAt = new Date(Date.now() - 10 * 60 * 1000)
			const { service, startRoomRecording } = serviceFor()

			const result = await service.startServerRecording(ctx, "room-1")

			expect(result.reason).toBe("started")
			expect(startRoomRecording).toHaveBeenCalledTimes(1)
			expect(room.recordingEgressId).toBe("egress-2")
		})

		it("never marks a newer segment stopped when a slower finalize of the old one lands late", async () => {
			const { service } = serviceFor()
			const finalize = (
				service as unknown as {
					finalizeActiveEgressRecording: (
						roomRow: RoomRow,
						appointment: typeof apt
					) => Promise<unknown>
				}
			).finalizeActiveEgressRecording.bind(service)
			const stale = { ...freshRoom(), recordingEgressId: "egress-1" }
			// Meanwhile a rejoin already moved the room on to the next segment.
			room.recordingEgressId = "egress-2"
			room.recordingStoppedAt = null

			await finalize(stale, apt)

			expect(room.recordingEgressId).toBe("egress-2")
			expect(room.recordingStoppedAt).toBeNull()
		})
	})

	describe("rescheduled meeting starts a fresh recording run", () => {
		const finalizeOf = (service: SessionsService) =>
			(
				service as unknown as {
					finalizeActiveEgressRecording: (
						roomRow: RoomRow,
						appointment: typeof apt
					) => Promise<unknown>
				}
			).finalizeActiveEgressRecording.bind(service)

		/** The room a mid-session reschedule leaves behind: ended, egress state still on the row. */
		function endedRoom(overrides: Partial<RoomRow> = {}) {
			room = { ...freshRoom(), endedAt: new Date("2026-11-14T02:00:00.000Z"), ...overrides }
		}

		it("clears the recording state and moves the room to the next run", async () => {
			const { service, stopRoomRecording } = serviceFor()
			endedRoom({
				recordingStoppedAt: new Date("2026-11-14T02:00:00.000Z"),
				recordingFileObjectId: "file-old",
			})

			await service.ensureRoomForAppointment("apt-1")

			expect(room).toMatchObject({
				endedAt: null,
				recordingEgressId: null,
				recordingStartedAt: null,
				recordingFileObjectId: null,
				recordingStoppedAt: null,
				recordingSessionSeq: 2,
			})
			// Already finalized at end time, so nothing is stopped or re-linked on reopen.
			expect(stopRoomRecording).not.toHaveBeenCalled()
			expect(links.size).toBe(0)
		})

		it("links a never-finalized previous egress to the OLD run before the reset", async () => {
			const { service, stopRoomRecording } = serviceFor()
			endedRoom({ recordingStoppedAt: null })

			await service.ensureRoomForAppointment("apt-1")

			expect(stopRoomRecording).toHaveBeenCalledWith("egress-1")
			expect(trace).toEqual(["recover", "link"])
			expect([...links.values()]).toHaveLength(1)
			expect([...links.values()][0]!.recordingSessionSeq).toBe(1)
			expect(room).toMatchObject({
				endedAt: null,
				recordingEgressId: null,
				recordingStoppedAt: null,
				recordingSessionSeq: 2,
			})
		})

		it("still reopens with fresh state if the old egress cannot be finalized", async () => {
			const { service } = serviceFor(async () => {
				throw new Error("LiveKit egress egress-1 did not return a completed file result")
			})
			endedRoom({ recordingStoppedAt: null })

			await expect(service.ensureRoomForAppointment("apt-1")).resolves.toBeUndefined()

			expect(links.size).toBe(0)
			expect(room).toMatchObject({
				endedAt: null,
				recordingEgressId: null,
				recordingSessionSeq: 2,
			})
		})

		it("does not try to finalize a claim placeholder left by a crashed start", async () => {
			const { service, stopRoomRecording } = serviceFor()
			endedRoom({ recordingEgressId: "claiming:abc", recordingStoppedAt: null })

			await service.ensureRoomForAppointment("apt-1")

			expect(stopRoomRecording).not.toHaveBeenCalled()
			expect(room).toMatchObject({ recordingEgressId: null, recordingSessionSeq: 2 })
		})

		it("does not start a new run for a room that is still open", async () => {
			const { service } = serviceFor()
			room = { ...freshRoom(), endedAt: null }

			await service.ensureRoomForAppointment("apt-1")

			expect(room.recordingSessionSeq).toBe(1)
			expect(room.recordingEgressId).toBe("egress-1")
		})

		it("records the rescheduled meeting as its own run, kept apart from the first run's segments", async () => {
			const { service, stopRoomRecording } = serviceFor()
			stopRoomRecording
				.mockResolvedValueOnce(fileResult("commission-hearings/qlegal-apt-apt-1/111.mp4"))
				.mockResolvedValueOnce(fileResult("commission-hearings/qlegal-apt-apt-1/222.mp4"))
			const finalize = finalizeOf(service)

			// Run 1 ends and is finalized the normal way.
			await finalize(room, apt)
			// Reschedule: same appointment id, same room row and LiveKit room name, reopened.
			room.endedAt = new Date("2026-11-14T02:00:00.000Z")
			await service.ensureRoomForAppointment("apt-1")
			expect(room.livekitRoomName).toBe("qlegal-apt-apt-1")
			expect(room.recordingEgressId).toBeNull()

			// Run 2 starts a brand-new egress and finalizes into its own run.
			const started = await service.startServerRecording(ctx, "room-1")
			expect(started.reason).toBe("started")
			expect(room.recordingEgressId).toBe("egress-2")
			await finalize(room, apt)

			const byRun = [...links.values()].map(link => [link.s3Key, link.recordingSessionSeq])
			expect(byRun).toEqual([
				["commission-hearings/qlegal-apt-apt-1/111.mp4", 1],
				["commission-hearings/qlegal-apt-apt-1/222.mp4", 2],
			])
		})

		it("stamps the run when the segment is claimed, so a late finalize after a reschedule gets that run", async () => {
			const { service, stopRoomRecording } = serviceFor()
			stopRoomRecording.mockResolvedValueOnce(
				fileResult("commission-hearings/qlegal-apt-apt-1/333.mp4")
			)
			// Run 1: the segment is claimed and started.
			room = { ...freshRoom(), recordingEgressId: null, recordingStartedAt: null }
			expect((await service.startServerRecording(ctx, "room-1")).reason).toBe("started")
			expect(room.recordingSessionSeq).toBe(1)
			expect(room.recordingEgressSessionSeq).toBe(1)
			// A finalize (the retryable end-of-room one) already holds this snapshot of the room.
			const snapshot = { ...room }

			// Reschedule reopens the room first: run 2, recording state cleared.
			room.endedAt = null
			room.recordingSessionSeq = 2
			room.recordingEgressSessionSeq = null
			room.recordingEgressId = null

			// ...and only then does the late finalize land.
			await finalizeOf(service)(snapshot, apt)

			expect([...links.values()]).toHaveLength(1)
			expect([...links.values()][0]).toMatchObject({
				s3Key: "commission-hearings/qlegal-apt-apt-1/333.mp4",
				recordingSessionSeq: 1,
			})
		})

		it("a segment claimed in run 2 is stamped run 2", async () => {
			const { service } = serviceFor()
			room = { ...freshRoom(), recordingSessionSeq: 2, recordingEgressId: null }
			await service.startServerRecording(ctx, "room-1")
			expect(room.recordingEgressSessionSeq).toBe(2)
		})

		it("releasing a failed claim clears the stamped run with the rest of the slot", async () => {
			const { service, startRoomRecording } = serviceFor()
			startRoomRecording.mockRejectedValueOnce(new Error("LiveKit down"))
			room = { ...freshRoom(), recordingEgressId: null }
			await service.startServerRecording(ctx, "room-1")
			expect(room.recordingEgressId).toBeNull()
			expect(room.recordingEgressSessionSeq).toBeNull()
			expect(room.recordingSessionSeq).toBe(1)
		})

		it("reports the room's current run in the start result, so the panel can place the live row", async () => {
			const { service } = serviceFor()
			room = { ...freshRoom(), recordingEgressId: null }
			expect(await service.startServerRecording(ctx, "room-1")).toMatchObject({
				reason: "started",
				sessionRun: 1,
			})

			// After a reschedule reopen the same call reports run 2 for the new meeting.
			room.endedAt = new Date("2026-11-14T02:00:00.000Z")
			room.recordingStoppedAt = new Date("2026-11-14T02:00:00.000Z")
			await service.ensureRoomForAppointment("apt-1")
			expect(await service.startServerRecording(ctx, "room-1")).toMatchObject({
				reason: "started",
				sessionRun: 2,
			})
		})

		describe("egress minutes are banked per segment so usage can sum every segment", () => {
			const at = (hhmm: string) => new Date(`2026-11-14T${hhmm}:00.000Z`)

			it("banks an ended segment's minutes when the next one in the same run is claimed", async () => {
				const { service } = serviceFor()
				// Segment 1 ran 01:00-01:10 (10 min) and was finalized when the room emptied.
				room = {
					...freshRoom(),
					recordingStartedAt: at("01:00"),
					recordingStoppedAt: at("01:10"),
				}

				await service.startServerRecording(ctx, "room-1")
				expect(room.recordingPriorEgressMinutes).toBe(10)
				expect(room.recordingEgressId).toBe("egress-2")

				// Segment 2 (new start, no stop yet) adds nothing until it ends, then segment 3 banks it.
				room.recordingStartedAt = at("01:20")
				room.recordingStoppedAt = new Date("2026-11-14T01:25:30.000Z")
				await service.startServerRecording(ctx, "room-1")
				// 5 min 30 s rounds up to 6, on top of the first segment's 10.
				expect(room.recordingPriorEgressMinutes).toBe(16)
			})

			it("keeps the minutes through a reschedule reopen, so the new run adds to them", async () => {
				const { service } = serviceFor()
				endedRoom({
					recordingStartedAt: at("01:00"),
					recordingStoppedAt: at("01:45"),
					recordingPriorEgressMinutes: 10,
				})

				await service.ensureRoomForAppointment("apt-1")

				expect(room.recordingPriorEgressMinutes).toBe(55)
				expect(room.recordingStartedAt).toBeNull()
				expect(room.recordingStoppedAt).toBeNull()
				expect(room.recordingSessionSeq).toBe(2)
			})

			it("never counts the same segment twice, however often the slot is cleared", async () => {
				const { service } = serviceFor()
				endedRoom({ recordingStartedAt: at("01:00"), recordingStoppedAt: at("01:10") })

				await service.ensureRoomForAppointment("apt-1")
				// A repeat reopen on an already-open room, and a start that finds the slot empty.
				await service.ensureRoomForAppointment("apt-1")
				await service.startServerRecording(ctx, "room-1")

				expect(room.recordingPriorEgressMinutes).toBe(10)
			})

			it("banks nothing for a segment that never stopped (a failed claim or a lost egress)", async () => {
				const { service, startRoomRecording } = serviceFor()
				startRoomRecording.mockRejectedValueOnce(new Error("LiveKit down"))
				room = { ...freshRoom(), recordingEgressId: null, recordingStartedAt: null }

				await service.startServerRecording(ctx, "room-1")

				expect(room.recordingPriorEgressMinutes).toBe(0)
			})
		})

		describe("the run only goes up when a reschedule reopens an ended room", () => {
			it("does not bump on the first open (the room is created, defaulting to run 1)", async () => {
				const { service } = serviceFor()
				noRoom = true

				await service.ensureRoomForAppointment("apt-1")

				expect(insertedRooms).toHaveLength(1)
				expect(insertedRooms[0]).not.toHaveProperty("recordingSessionSeq")
				expect(insertedRooms[0]).toMatchObject({ appointmentId: "apt-1" })
				expect(mockDb.update).not.toHaveBeenCalled()
			})

			it("does not bump when ensureServerRecording recovers an egress LiveKit ended", async () => {
				const { service, getRoomRecording } = serviceFor()
				getRoomRecording.mockResolvedValue({
					status: EgressStatus.EGRESS_COMPLETE,
					fileResults: [],
				})

				const result = await service.startServerRecording(ctx, "room-1")

				expect(result.reason).toBe("started")
				// The ended egress is linked to the run it was in, and the new part stays in that run.
				expect([...links.values()][0]!.recordingSessionSeq).toBe(1)
				expect(room.recordingSessionSeq).toBe(1)
				expect(room.recordingEgressSessionSeq).toBe(1)
			})

			it("bumps once when a reschedule reopens an ended room, and not on a repeat call", async () => {
				const { service } = serviceFor()
				endedRoom({ recordingStoppedAt: new Date("2026-11-14T02:00:00.000Z") })

				await service.ensureRoomForAppointment("apt-1")
				expect(room.recordingSessionSeq).toBe(2)

				// The room is open again now, so another call must not bump it.
				await service.ensureRoomForAppointment("apt-1")
				expect(room.recordingSessionSeq).toBe(2)
			})
		})
	})

	describe("segment end time, reopen race and giving up on a lost file", () => {
		const ns = (iso: string) => BigInt(new Date(iso).getTime()) * 1_000_000n
		const endedFile = (iso: string) => async () => {
			trace.push("recover")
			const base = fileResult("commission-hearings/qlegal-apt-apt-1/111.mp4")
			return { ...base, info: { ...base.info, endedAt: ns(iso) } }
		}

		afterEach(() => {
			jest.useRealTimers()
			jest.restoreAllMocks()
		})

		describe("H1: the segment ends when LiveKit ended the egress, not when we finalize it", () => {
			it("banks 30 minutes, not 5 hours, when a rejoin comes hours after the room emptied", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T06:00:00.000Z") })
				const { service, getRoomRecording } = serviceFor(endedFile("2026-11-14T01:30:00.000Z"))
				// Egress started 01:00, LiveKit ended it 01:30, the next join is at 06:00.
				getRoomRecording.mockResolvedValue({
					status: EgressStatus.EGRESS_COMPLETE,
					fileResults: [],
					endedAt: ns("2026-11-14T01:30:00.000Z"),
				})

				const result = await service.startServerRecording(ctx, "room-1")

				expect(result.reason).toBe("started")
				expect(room.recordingPriorEgressMinutes).toBe(30)
				// The new segment starts fresh at the rejoin time.
				expect(room.recordingStartedAt?.toISOString()).toBe("2026-11-14T06:00:00.000Z")
			})

			it("stamps recordingStoppedAt with the egress end when ending the room late", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T06:00:00.000Z") })
				const { service } = serviceFor(endedFile("2026-11-14T01:30:00.000Z"))

				await service.endRoomForAppointment("apt-1")

				expect(room.recordingStoppedAt?.toISOString()).toBe("2026-11-14T01:30:00.000Z")
			})

			it("banks a failed egress up to its real end too, though it was never finalized", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T06:00:00.000Z") })
				const { service, getRoomRecording } = serviceFor(async () => {
					throw new Error("LiveKit egress egress-1 failed: encoder")
				})
				getRoomRecording.mockResolvedValue({
					status: EgressStatus.EGRESS_FAILED,
					fileResults: [],
					endedAt: ns("2026-11-14T01:20:00.000Z"),
				})

				const result = await service.startServerRecording(ctx, "room-1")

				expect(result.reason).toBe("started")
				expect(room.recordingPriorEgressMinutes).toBe(20)
			})

			it("falls back to now only when the egress carries no end time", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T02:00:00.000Z") })
				const { service } = serviceFor()

				await service.endRoomForAppointment("apt-1")

				expect(room.recordingStoppedAt?.toISOString()).toBe("2026-11-14T02:00:00.000Z")
			})

			it("a reopen after hours banks the egress end, not the reopen time", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T09:00:00.000Z") })
				const { service } = serviceFor(endedFile("2026-11-14T01:45:00.000Z"))
				room = {
					...freshRoom(),
					endedAt: new Date("2026-11-14T02:00:00.000Z"),
					recordingStoppedAt: null,
				}

				await service.ensureRoomForAppointment("apt-1")

				expect(room.recordingPriorEgressMinutes).toBe(45)
				expect(room.recordingSessionSeq).toBe(2)
			})

			it("an open segment whose finalize fails still banks real minutes at reopen (not 0)", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T02:00:00.000Z") })
				const { service } = serviceFor(async () => {
					throw new Error("no file")
				})
				room = {
					...freshRoom(),
					endedAt: new Date("2026-11-14T02:00:00.000Z"),
					recordingStoppedAt: null,
				}

				await service.ensureRoomForAppointment("apt-1")

				expect(room.recordingPriorEgressMinutes).toBe(60)
			})
		})

		describe("M1: a reschedule reopen is one atomic, once-only step", () => {
			it("two simultaneous reopens bump the run once and bank the segment once", async () => {
				const { service } = serviceFor(endedFile("2026-11-14T01:30:00.000Z"))
				room = {
					...freshRoom(),
					endedAt: new Date("2026-11-14T02:00:00.000Z"),
					recordingStoppedAt: null,
				}

				await Promise.all([
					service.ensureRoomForAppointment("apt-1"),
					service.ensureRoomForAppointment("apt-1"),
				])

				expect(room.recordingSessionSeq).toBe(2)
				expect(room.recordingPriorEgressMinutes).toBe(30)
				expect(room.endedAt).toBeNull()
				expect(links.size).toBe(1)
			})

			it("even without the row lock the conditional update lets only one reopen win", async () => {
				serializeTransactions = false
				installDb()
				const { service } = serviceFor(endedFile("2026-11-14T01:30:00.000Z"))
				room = {
					...freshRoom(),
					endedAt: new Date("2026-11-14T02:00:00.000Z"),
					recordingStoppedAt: null,
				}

				await Promise.all([
					service.ensureRoomForAppointment("apt-1"),
					service.ensureRoomForAppointment("apt-1"),
					service.ensureRoomForAppointment("apt-1"),
				])

				expect(room.recordingSessionSeq).toBe(2)
				expect(room.recordingPriorEgressMinutes).toBe(30)
			})

			it("does nothing when the room was already reopened by someone else", async () => {
				const { service } = serviceFor()
				room = { ...freshRoom(), endedAt: null, recordingSessionSeq: 2 }
				const before = { ...room }

				await service.ensureRoomForAppointment("apt-1")

				expect(room.recordingSessionSeq).toBe(2)
				expect(room.recordingEgressId).toBe(before.recordingEgressId)
			})

			it("runs the finalize, the bank and the bump inside one transaction", async () => {
				const { service } = serviceFor()
				room = {
					...freshRoom(),
					endedAt: new Date("2026-11-14T02:00:00.000Z"),
					recordingStoppedAt: null,
				}

				await service.ensureRoomForAppointment("apt-1")

				expect(mockDb.transaction).toHaveBeenCalledTimes(1)
			})

			it("a 0-row reopen update changes nothing and reports no bump", async () => {
				const { service } = serviceFor()
				room = {
					...freshRoom(),
					endedAt: new Date("2026-11-14T02:00:00.000Z"),
					recordingStoppedAt: new Date("2026-11-14T02:00:00.000Z"),
				}
				interceptUpdate = patch =>
					"endedAt" in patch && patch.endedAt === null ? "zero" : undefined

				await service.ensureRoomForAppointment("apt-1")

				expect(room.recordingSessionSeq).toBe(1)
				expect(room.endedAt).not.toBeNull()
			})
		})

		describe("N1/N2: a late reopen is bounded by the room end, and LiveKit I/O stays out of the lock", () => {
			const lateRoom = () => {
				room = {
					...freshRoom(),
					endedAt: new Date("2026-11-14T02:00:00.000Z"),
					recordingStoppedAt: null,
				}
			}

			it("days later: an egress without an end time banks up to the room end, not to now", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-17T09:00:00.000Z") })
				// stopRoomRecording's info has no endedAt (default fileResult).
				const { service } = serviceFor()
				lateRoom()

				await service.ensureRoomForAppointment("apt-1")

				// Started 01:00, the room ended 02:00: 60 minutes, not 3 days.
				expect(room.recordingPriorEgressMinutes).toBe(60)
				expect(room.recordingSessionSeq).toBe(2)
			})

			it("days later: a segment that cannot be finalized is also bounded by the room end", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-17T09:00:00.000Z") })
				const { service } = serviceFor(async () => {
					throw new Error("no file")
				})
				lateRoom()

				await service.ensureRoomForAppointment("apt-1")

				expect(room.recordingPriorEgressMinutes).toBe(60)
			})

			it("an egress end after the room closed is clamped to the room end", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-17T09:00:00.000Z") })
				const { service } = serviceFor(endedFile("2026-11-16T10:00:00.000Z"))
				lateRoom()

				await service.ensureRoomForAppointment("apt-1")

				expect(room.recordingPriorEgressMinutes).toBe(60)
			})

			it("ignores the end time found for an egress the locked row no longer holds", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-17T09:00:00.000Z") })
				const inner = endedFile("2026-11-14T01:30:00.000Z")
				const { service } = serviceFor(async () => {
					// While LiveKit is being stopped, the room's segment is replaced by another one.
					room.recordingEgressId = "egress-swapped"
					return inner()
				})
				lateRoom()

				await service.ensureRoomForAppointment("apt-1")

				// 01:30 belonged to the old egress; the swapped segment is bounded by the room end.
				expect(room.recordingPriorEgressMinutes).toBe(60)
			})

			it("stops the egress BEFORE the transaction (and its row lock) begins", async () => {
				const { service } = serviceFor()
				lateRoom()
				const impl = mockDb.transaction.getMockImplementation()!
				mockDb.transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
					trace.push("tx-begin")
					return impl(cb)
				})

				await service.ensureRoomForAppointment("apt-1")

				expect(trace.indexOf("recover")).toBeGreaterThanOrEqual(0)
				expect(trace.indexOf("recover")).toBeLessThan(trace.indexOf("tx-begin"))
			})

			it("a database error while linking the old recording does not abort the reopen", async () => {
				const { service } = serviceFor()
				lateRoom()
				mockDb.insert.mockImplementationOnce(() => {
					throw new Error("insert failed")
				})
				const error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)

				await expect(service.ensureRoomForAppointment("apt-1")).resolves.toBeUndefined()

				expect(room.endedAt).toBeNull()
				expect(room.recordingSessionSeq).toBe(2)
				expect(room.recordingEgressId).toBeNull()
				expect(error).toHaveBeenCalled()
			})

			it("socket events for the old recording are not emitted from inside the transaction", async () => {
				const { service, events } = serviceFor()
				lateRoom()
				let inTx = false
				let emittedInTx = false
				const impl = mockDb.transaction.getMockImplementation()!
				mockDb.transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
					inTx = true
					try {
						return await impl(cb)
					} finally {
						inTx = false
					}
				})
				events.emitToSession.mockImplementation(() => {
					if (inTx) emittedInTx = true
				})
				events.emitToUser.mockImplementation(() => {
					if (inTx) emittedInTx = true
				})

				await service.ensureRoomForAppointment("apt-1")

				expect(events.emitToSession).toHaveBeenCalled()
				expect(emittedInTx).toBe(false)
			})
		})

		describe("M2: a finished egress with no usable file cannot block recording forever", () => {
			const noFile = async () => {
				trace.push("recover")
				throw new Error("LiveKit egress egress-1 did not return a completed file result (status 3)")
			}

			it("keeps retrying while the egress ended only minutes ago", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T02:00:00.000Z") })
				const { service, startRoomRecording, getRoomRecording } = serviceFor(noFile)
				getRoomRecording.mockResolvedValue({
					status: EgressStatus.EGRESS_COMPLETE,
					fileResults: [],
					endedAt: ns("2026-11-14T01:55:00.000Z"),
				})

				const result = await service.startServerRecording(ctx, "room-1")

				expect(result).toMatchObject({ recordingActive: false, reason: "failed" })
				expect(startRoomRecording).not.toHaveBeenCalled()
				expect(room.recordingEgressId).toBe("egress-1")
			})

			it("gives up after the cap, logs an error, releases the slot and starts a new segment", async () => {
				jest.useFakeTimers({ now: new Date("2026-11-14T04:00:00.000Z") })
				const error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined)
				const { service, startRoomRecording, getRoomRecording } = serviceFor(noFile)
				getRoomRecording.mockResolvedValue({
					status: EgressStatus.EGRESS_COMPLETE,
					fileResults: [],
					endedAt: ns("2026-11-14T01:30:00.000Z"),
				})

				const result = await service.startServerRecording(ctx, "room-1")

				expect(result).toMatchObject({ recordingActive: true, reason: "started" })
				expect(startRoomRecording).toHaveBeenCalledTimes(1)
				expect(room.recordingEgressId).toBe("egress-2")
				expect(links.size).toBe(0)
				// The lost segment is still billed up to its real end.
				expect(room.recordingPriorEgressMinutes).toBe(30)
				expect(error).toHaveBeenCalledWith(expect.stringContaining("Giving up on egress egress-1"))
			})
		})
	})
})
