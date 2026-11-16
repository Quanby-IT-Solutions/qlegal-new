import { PgDialect } from "drizzle-orm/pg-core"

import { RECORDING_EXTENSION_PRICE_PHP } from "@repo/contracts"
import { appointmentDocuments, appointments, paymentIntents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { computeExtendedAccessUntil } from "./lib/recording-access-extension-state"
import { RecordingAccessExtensionService } from "./recording-access-extension.service"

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

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		execute: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/modules/v1/files/files.service", () => ({ FilesService: class FilesService {} }))
jest.mock("@/modules/v1/payments/lib/payment-settlement", () => ({
	buildPaymentCaptureUpdate: () => ({
		status: "succeeded",
		paidAt: new Date("2026-11-16T00:00:00Z"),
	}),
}))

const mockDb = db as unknown as {
	select: jest.Mock
	insert: jest.Mock
	update: jest.Mock
	execute: jest.Mock
	transaction: jest.Mock
}
const dialect = new PgDialect()
const NOW = new Date("2026-11-16T00:00:00.000Z")

type Doc = {
	fileObjectId: string
	linkedAt: Date
	accessUntil: Date | null
	displayName: string | null
	s3Key: string
	title: string
}
type Intent = Record<string, any>

const ctx = (userId: string): QlegalSessionContext => ({
	userId,
	sessionId: "s",
	role: "client",
	subOrgIds: [],
	complianceAuditAccess: false,
	activeContext: "personal",
	activeSubOrgId: null,
	availableContexts: { personal: true, firm: null },
})

/** Docs for one appointment: `perRun` recordings in each of several runs. */
function docsFor(perRun: number[]): Doc[] {
	const docs: Doc[] = []
	let n = 0
	perRun.forEach((count, run) => {
		for (let i = 0; i < count; i += 1) {
			n += 1
			docs.push({
				fileObjectId: `file-${n}`,
				// Each recording linked on its own day, so each has its own default expiry.
				linkedAt: new Date(Date.UTC(2026, 10, run * 3 + i + 1, 1, 0, 0)),
				accessUntil: null,
				displayName: `Session recording ${n}`,
				s3Key: `commission-hearings/room/${n}.mp4`,
				title: "Deed of Sale",
			})
		}
	})
	return docs
}

describe("RecordingAccessExtensionService (per appointment)", () => {
	let docs: Doc[]
	let intents: Intent[]
	let inserts: Intent[]
	let docUpdates: Array<{ fileObjectId: string; accessUntil: Date; params: unknown[] }>
	const apt = { id: "apt-1", title: "Deed of Sale", clientUserId: "client-1", enpUserId: "enp-1" }

	function paramsOf(clause: unknown): unknown[] {
		return clause ? dialect.sqlToQuery(clause as never).params : []
	}

	function installDb() {
		const tx: Record<string, unknown> = {}
		const select = () => {
			let table: unknown
			let whereArg: unknown
			const node: Record<string, unknown> = {}
			const passthrough = () => node
			node.from = (t: unknown) => {
				table = t
				return node
			}
			node.innerJoin = passthrough
			node.limit = passthrough
			node.for = passthrough
			node.orderBy = passthrough
			node.where = (c: unknown) => {
				whereArg = c
				return node
			}
			node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
				Promise.resolve()
					.then(() => {
						if (table === appointments) return [apt]
						if (table === appointmentDocuments) return docs.map(d => ({ ...d }))
						if (table === paymentIntents) {
							const params = paramsOf(whereArg)
							const byId = intents.find(i => params.includes(i.id))
							if (byId) return [{ ...byId }]
							return intents
								.filter(
									i =>
										["pending", "processing"].includes(i.status) &&
										params.includes(i.userId) &&
										// create() narrows by appointment; the status lookup lists all of the user's
										(!params.some(p => typeof p === "string" && p.startsWith("apt-")) ||
											params.includes(i.metadata?.appointmentId))
								)
								.map(i => ({ ...i }))
						}
						return []
					})
					.then(resolve, reject)
			return node
		}
		mockDb.select.mockImplementation(select)
		tx.select = select
		tx.execute = mockDb.execute
		tx.insert = (table: unknown) => ({
			values: (v: Intent) => ({
				returning: async () => {
					if (table !== paymentIntents) throw new Error("unexpected insert")
					const row = { id: `intent-${inserts.length + 1}`, createdAt: NOW, paidAt: null, ...v }
					inserts.push(row)
					intents.push(row)
					return [row]
				},
			}),
		})
		tx.update = (table: unknown) => ({
			set: (values: Record<string, any>) => ({
				where: (clause: unknown) => {
					const params = paramsOf(clause)
					if (table === appointmentDocuments) {
						const fileObjectId = params.find(p => docs.some(d => d.fileObjectId === p)) as string
						docUpdates.push({
							fileObjectId,
							accessUntil: values.accessUntil,
							params,
						})
						const doc = docs.find(d => d.fileObjectId === fileObjectId)
						if (doc) doc.accessUntil = values.accessUntil
						return Promise.resolve([])
					}
					const intent = intents.find(i => params.includes(i.id))!
					Object.assign(intent, values)
					const rows = [{ ...intent }]
					const pending = Promise.resolve(rows) as Promise<unknown> & {
						returning: () => Promise<unknown>
					}
					pending.returning = () => Promise.resolve(rows)
					return pending
				},
			}),
		})
		mockDb.transaction.mockImplementation(async (cb: (t: unknown) => unknown) => cb(tx))
	}

	beforeEach(() => {
		jest.clearAllMocks()
		intents = []
		inserts = []
		docUpdates = []
		docs = docsFor([2, 3])
		installDb()
		jest.useFakeTimers({ now: NOW })
	})
	afterEach(() => jest.useRealTimers())

	const service = () => new RecordingAccessExtensionService({} as never)

	describe("create: one price and one request per appointment", () => {
		it.each([
			["a single recording", [1]],
			["several segments in one run", [4]],
			["several reschedule runs", [2, 1, 3]],
		])("charges one extension for %s", async (_label, perRun) => {
			docs = docsFor(perRun as number[])
			const result = await service().create(ctx("client-1"), {
				appointmentId: "apt-1",
				fileObjectId: "file-1",
			})

			expect(inserts).toHaveLength(1)
			expect(inserts[0]).toMatchObject({
				amount: RECORDING_EXTENSION_PRICE_PHP,
				purpose: "recording_access_extension",
				appointmentId: "apt-1",
				metadata: expect.objectContaining({ appointmentId: "apt-1", scope: "appointment" }),
			})
			expect(result.amountPhp).toBe(RECORDING_EXTENSION_PRICE_PHP)
			const total = (perRun as number[]).reduce((a, b) => a + b, 0)
			expect(result.fileName).toBe(total > 1 ? `All ${total} recordings` : "Session recording 1")
		})

		it("returns the same open request on a repeat purchase, with no second charge", async () => {
			const first = await service().create(ctx("client-1"), {
				appointmentId: "apt-1",
				fileObjectId: "file-1",
			})
			const again = await service().create(ctx("client-1"), {
				appointmentId: "apt-1",
				fileObjectId: "file-1",
			})
			expect(inserts).toHaveLength(1)
			expect(again.paymentIntentId).toBe(first.paymentIntentId)
		})

		it("treats a request from a different recording of the same appointment as the same purchase", async () => {
			const first = await service().create(ctx("client-1"), {
				appointmentId: "apt-1",
				fileObjectId: "file-1",
			})
			const fromAnotherPart = await service().create(ctx("client-1"), {
				appointmentId: "apt-1",
				fileObjectId: "file-5",
			})
			const withoutAFile = await service().create(ctx("client-1"), { appointmentId: "apt-1" })
			expect(inserts).toHaveLength(1)
			expect(fromAnotherPart.paymentIntentId).toBe(first.paymentIntentId)
			expect(withoutAFile.paymentIntentId).toBe(first.paymentIntentId)
		})

		it("takes the per-appointment lock before checking for an open request", async () => {
			await service().create(ctx("client-1"), { appointmentId: "apt-1" })
			expect(mockDb.execute).toHaveBeenCalledTimes(1)
			const lock = dialect.sqlToQuery(mockDb.execute.mock.calls[0]![0] as never)
			expect(lock.sql).toContain("pg_advisory_xact_lock")
			expect(lock.params).toContain("recording_access_extension:apt-1:client-1")
		})

		it("rejects someone who is not the client or ENP, a recording of another appointment, and no recordings", async () => {
			await expect(service().create(ctx("stranger"), { appointmentId: "apt-1" })).rejects.toThrow(
				"Recording not found"
			)
			await expect(
				service().create(ctx("client-1"), { appointmentId: "apt-1", fileObjectId: "file-999" })
			).rejects.toThrow("Recording not found")
			docs = []
			await expect(service().create(ctx("client-1"), { appointmentId: "apt-1" })).rejects.toThrow(
				"Recording not found"
			)
			expect(inserts).toHaveLength(0)
		})
	})

	describe("adminConfirm: one confirmation extends every recording of the appointment", () => {
		async function requestAndSubmit(): Promise<string> {
			const created = await service().create(ctx("client-1"), {
				appointmentId: "apt-1",
				fileObjectId: "file-1",
			})
			// The client submitted proof of payment.
			const intent = intents.find(i => i.id === created.paymentIntentId)!
			intent.status = "processing"
			intent.metadata = { ...intent.metadata, proofFileObjectId: "proof-1", referenceNo: "REF" }
			return created.paymentIntentId
		}

		it.each([
			["several segments in one run", [4]],
			["several reschedule runs", [2, 1, 3]],
		])("extends all recordings for %s, each from its own expiry", async (_label, perRun) => {
			docs = docsFor(perRun as number[])
			const before = docs.map(d => ({ id: d.fileObjectId, linkedAt: d.linkedAt }))
			const intentId = await requestAndSubmit()

			await service().adminConfirm(intentId, "admin-1")

			expect(docUpdates).toHaveLength(docs.length)
			expect(docUpdates.map(u => u.fileObjectId).sort()).toEqual(before.map(b => b.id).sort())
			for (const update of docUpdates) {
				const doc = before.find(b => b.id === update.fileObjectId)!
				const defaultUntil = new Date(doc.linkedAt)
				defaultUntil.setDate(defaultUntil.getDate() + 90)
				expect(update.accessUntil).toEqual(computeExtendedAccessUntil(defaultUntil, NOW))
				// Keyed on the appointment and that one document, never on the request's file id.
				expect(update.params).toEqual([
					"appointmentId",
					"apt-1",
					"fileObjectId",
					update.fileObjectId,
				])
			}
			expect(intents[0]!.status).toBe("succeeded")
		})

		it("confirming twice does not extend again", async () => {
			const intentId = await requestAndSubmit()
			await service().adminConfirm(intentId, "admin-1")
			const extended = docs.map(d => d.accessUntil!.getTime())
			docUpdates = []

			await expect(service().adminConfirm(intentId, "admin-1")).rejects.toThrow(
				"has not submitted proof"
			)
			expect(docUpdates).toHaveLength(0)
			expect(docs.map(d => d.accessUntil!.getTime())).toEqual(extended)
		})

		it("still applies to the whole appointment for an older request that names one file", async () => {
			const intentId = await requestAndSubmit()
			const intent = intents.find(i => i.id === intentId)!
			delete intent.metadata.scope
			await service().adminConfirm(intentId, "admin-1")
			expect(docUpdates).toHaveLength(docs.length)
		})

		it("fails clearly when the appointment has no recordings left", async () => {
			const intentId = await requestAndSubmit()
			docs = []
			await expect(service().adminConfirm(intentId, "admin-1")).rejects.toThrow(
				"Recording not found"
			)
			expect(intents[0]!.status).toBe("processing")
		})
	})

	describe("openProofStatusByRecording", () => {
		it("gives every recording of the appointment the open request's status", async () => {
			const created = await service().create(ctx("client-1"), { appointmentId: "apt-1" })
			expect(created.externalPayment.proofStatus).toBe("awaiting_proof")

			const map = await service().openProofStatusByRecording("client-1", [
				{ appointmentId: "apt-1", fileObjectId: "file-1" },
				{ appointmentId: "apt-1", fileObjectId: "file-4" },
				{ appointmentId: "apt-2", fileObjectId: "file-9" },
			])
			expect(map.get("apt-1:file-1")).toBe("awaiting_proof")
			expect(map.get("apt-1:file-4")).toBe("awaiting_proof")
			expect(map.has("apt-2:file-9")).toBe(false)
		})
	})
})
