import { PgDialect } from "drizzle-orm/pg-core"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { AppointmentsService } from "./appointments.service"

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
	},
}))

const mockDb = db as unknown as { select: jest.Mock }
const dialect = new PgDialect()
const orderBys: unknown[][] = []
const documentWheres: unknown[] = []

const appointment = {
	id: "apt-1",
	title: "Deed of sale",
	enpUserId: "enp-1",
	clientUserId: "client-1",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	kind: "standard",
	clientRecordingRequested: false,
	enpRecordingRequested: true,
}

const segments = [
	{
		fileObjectId: "file-newer",
		mime: "video/mp4",
		linkedAt: new Date("2026-11-14T03:00:00.000Z"),
		accessUntil: null,
		sizeBytes: 30,
		s3Key: "commission-hearings/room/222.mp4",
		displayName: "Session recording 2026-11-14T03:00:00.000Z",
		appointmentId: "apt-1",
	},
	{
		fileObjectId: "file-older",
		mime: "video/mp4",
		linkedAt: new Date("2026-11-14T01:00:00.000Z"),
		accessUntil: null,
		sizeBytes: 10,
		s3Key: "commission-hearings/room/111.mp4",
		displayName: "Session recording 2026-11-14T01:00:00.000Z",
		appointmentId: "apt-1",
	},
]

function installSelect(links: typeof segments) {
	orderBys.length = 0
	documentWheres.length = 0
	mockDb.select.mockImplementation(() => {
		let tableName = ""
		const node: Record<string, unknown> = {}
		const passthrough = () => node
		node.from = (table: { __table?: string } | undefined) => {
			tableName = table?.__table ?? ""
			return node
		}
		node.where = (clause: unknown) => {
			if (tableName === "appointmentDocuments") documentWheres.push(clause)
			return node
		}
		node.limit = passthrough
		node.innerJoin = passthrough
		node.orderBy = (...args: unknown[]) => {
			orderBys.push(args)
			return node
		}
		node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
			Promise.resolve()
				.then(() => {
					if (tableName === "appointments") return [appointment]
					if (tableName === "appointmentDocuments") return links
					return []
				})
				.then(resolve, reject)
		return node
	})
}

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
			get: (_target, prop) => {
				if (prop === "__esModule") return true
				if (typeof prop !== "string") return undefined
				return make(prop)
			},
		}
	)
})

function service() {
	const recordingAccessExtensions = {
		openProofStatusByRecording: jest.fn(async () => new Map()),
	}
	const deps = Array.from({ length: 23 }, () => ({}) as never)
	deps[22] = recordingAccessExtensions as never
	const created = new AppointmentsService(
		...(deps as unknown as ConstructorParameters<typeof AppointmentsService>)
	)
	jest
		.spyOn(
			created as unknown as { assertAppointmentParticipantAccess: () => Promise<void> },
			"assertAppointmentParticipantAccess"
		)
		.mockResolvedValue(undefined)
	return created
}

const enpCtx: QlegalSessionContext = {
	userId: "enp-1",
	sessionId: "session-1",
	role: "enp",
	subOrgIds: [],
	complianceAuditAccess: false,
	activeContext: "personal",
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
}

describe("listMeetingRecordings segments", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("returns every session recording for the appointment, newest first", async () => {
		installSelect(segments)
		const rows = await service().listMeetingRecordings(enpCtx, "apt-1")

		expect(rows.map(row => row.fileObjectId)).toEqual(["file-newer", "file-older"])
		expect(new Set(rows.map(row => row.appointmentId))).toEqual(new Set(["apt-1"]))
		expect(rows.map(row => row.fileName)).toEqual([
			"Session recording 2026-11-14T03:00:00.000Z",
			"Session recording 2026-11-14T01:00:00.000Z",
		])
		expect(orderBys).toHaveLength(1)
		const orderSql = dialect.sqlToQuery(orderBys[0]![0] as never)
		expect(orderSql.sql).toContain("desc")
		expect(orderSql.params).toContain("createdAt")
	})

	it("returns an empty list when the appointment has no recordings", async () => {
		installSelect([])
		await expect(service().listMeetingRecordings(enpCtx, "apt-1")).resolves.toEqual([])
	})

	it("returns the single recording when only one segment is linked", async () => {
		installSelect([segments[1]!])
		const rows = await service().listMeetingRecordings(enpCtx, "apt-1")
		expect(rows).toHaveLength(1)
		expect(rows[0]).toMatchObject({
			appointmentId: "apt-1",
			fileObjectId: "file-older",
		})
	})

	it("lets the client see recordings from before a reschedule, with no run filter", async () => {
		const clientCtx: QlegalSessionContext = { ...enpCtx, userId: "client-1", role: "client" }
		installSelect([
			{ ...segments[0]!, recordingSessionSeq: 2 },
			{ ...segments[1]!, recordingSessionSeq: 1 },
		] as never)

		const rows = await service().listMeetingRecordings(clientCtx, "apt-1")

		expect(rows.map(row => [row.fileObjectId, row.sessionRun, row.appointmentId])).toEqual([
			["file-newer", 2, "apt-1"],
			["file-older", 1, "apt-1"],
		])
		expect(documentWheres).toHaveLength(1)
		const whereSql = dialect.sqlToQuery(documentWheres[0] as never)
		expect(whereSql.params).not.toContain("recordingSessionSeq")
		expect(whereSql.sql).not.toContain("recordingSessionSeq")
	})

	it("tags each recording with the meeting run it was recorded in (untagged = run 1)", async () => {
		const rescheduled = { ...segments[0]!, recordingSessionSeq: 2 }
		const beforeReschedule = { ...segments[1]!, recordingSessionSeq: 1 }
		const legacy = { ...segments[1]!, fileObjectId: "file-legacy", recordingSessionSeq: null }
		installSelect([rescheduled, beforeReschedule, legacy] as never)

		const rows = await service().listMeetingRecordings(enpCtx, "apt-1")

		// Nothing is dropped: the earlier run's recordings stay listed beside the new run's.
		expect(rows.map(row => [row.fileObjectId, row.sessionRun])).toEqual([
			["file-newer", 2],
			["file-older", 1],
			["file-legacy", 1],
		])
	})
})
