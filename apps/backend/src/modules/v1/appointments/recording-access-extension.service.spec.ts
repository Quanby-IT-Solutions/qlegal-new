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
	let orderBys: Array<{ table: unknown; args: unknown[] }>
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
			node.orderBy = (...args: unknown[]) => {
				orderBys.push({ table, args })
				return node
			}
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
							if (params.includes("succeeded")) {
								return intents
									.filter(
										i => i.status === "succeeded" && params.includes(i.metadata?.appointmentId)
									)
									.map(i => ({ ...i }))
							}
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
		orderBys = []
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

		it("takes one lock per appointment (either party) before checking for an active or open request", async () => {
			await service().create(ctx("client-1"), { appointmentId: "apt-1" })
			expect(mockDb.execute).toHaveBeenCalledTimes(1)
			const lock = dialect.sqlToQuery(mockDb.execute.mock.calls[0]![0] as never)
			expect(lock.sql).toContain("pg_advisory_xact_lock")
			expect(lock.params).toContain("recording_access_extension:apt-1")
		})

		describe("an extension that is already confirmed and active", () => {
			async function confirmedBy(userId: string): Promise<string> {
				const created = await service().create(ctx(userId), { appointmentId: "apt-1" })
				const intent = intents.find(i => i.id === created.paymentIntentId)!
				intent.status = "succeeded"
				intent.metadata = {
					...intent.metadata,
					proofFileObjectId: "p",
					confirmedAt: NOW.toISOString(),
				}
				// What adminConfirm does to every recording of the appointment.
				for (const doc of docs) doc.accessUntil = computeExtendedAccessUntil(NOW, NOW)
				inserts.length = 0
				return intent.id
			}

			it("blocks a second charge and returns the existing extension, from any part", async () => {
				const id = await confirmedBy("client-1")
				for (const fileObjectId of ["file-1", "file-5", undefined]) {
					const again = await service().create(ctx("client-1"), {
						appointmentId: "apt-1",
						fileObjectId,
					})
					expect(again.paymentIntentId).toBe(id)
					expect(again.externalPayment?.proofStatus).toBe("confirmed")
				}
				expect(inserts).toHaveLength(0)
			})

			it("covers several reschedule runs and several segments with one charge", async () => {
				docs = docsFor([3, 1, 2])
				const id = await confirmedBy("client-1")
				const again = await service().create(ctx("client-1"), {
					appointmentId: "apt-1",
					fileObjectId: "file-6",
				})
				expect(again.paymentIntentId).toBe(id)
				expect(inserts).toHaveLength(0)
			})

			it("tells the other party it is already extended instead of charging them", async () => {
				await confirmedBy("client-1")
				await expect(service().create(ctx("enp-1"), { appointmentId: "apt-1" })).rejects.toThrow(
					"already extended"
				)
				expect(inserts).toHaveLength(0)
			})

			it("allows a new request once the extension year has passed", async () => {
				await confirmedBy("client-1")
				jest.setSystemTime(new Date("2027-12-01T00:00:00.000Z"))
				const fresh = await service().create(ctx("client-1"), { appointmentId: "apt-1" })
				expect(inserts).toHaveLength(1)
				expect(fresh.externalPayment?.proofStatus).toBe("awaiting_proof")
			})

			it("allows a request when a recording saved after the confirmation was not extended", async () => {
				await confirmedBy("client-1")
				docs.push({
					fileObjectId: "file-late",
					linkedAt: NOW,
					accessUntil: null,
					displayName: "late",
					s3Key: "k/late.mp4",
					title: "Deed of Sale",
				})
				await service().create(ctx("client-1"), { appointmentId: "apt-1" })
				expect(inserts).toHaveLength(1)
			})

			it("ignores a cancelled or still-open request when deciding it is active", async () => {
				await service().create(ctx("client-1"), { appointmentId: "apt-1" })
				const again = await service().create(ctx("client-1"), { appointmentId: "apt-1" })
				expect(inserts).toHaveLength(1)
				expect(again.externalPayment?.proofStatus).toBe("awaiting_proof")
			})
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

		it("confirming several older per-recording requests does not stack +365 days", async () => {
			docs = docsFor([2, 2])
			const firstId = await requestAndSubmit()
			// Two more legacy requests, one per recording, for the same appointment.
			for (const [index, fileObjectId] of ["file-2", "file-3"].entries()) {
				intents.push({
					id: `legacy-${index}`,
					userId: "client-1",
					status: "processing",
					purpose: "recording_access_extension",
					provider: "external",
					amount: 50,
					createdAt: NOW,
					paidAt: null,
					metadata: { appointmentId: "apt-1", fileObjectId, proofFileObjectId: `proof-l${index}` },
				})
			}

			await service().adminConfirm(firstId, "admin-1")
			const afterFirst = docs.map(d => d.accessUntil!.getTime())
			const updatesAfterFirst = docUpdates.length
			expect(updatesAfterFirst).toBe(docs.length)

			await expect(service().adminConfirm("legacy-0", "admin-1")).rejects.toThrow("already covered")
			await expect(service().adminConfirm("legacy-1", "admin-1")).rejects.toThrow("already covered")

			// Each recording was extended once, by one year, however many requests were confirmed.
			expect(docUpdates).toHaveLength(updatesAfterFirst)
			expect(docs.map(d => d.accessUntil!.getTime())).toEqual(afterFirst)
		})

		it("does not mark a request succeeded when everything is already covered; it stays open for a refund", async () => {
			docs = docsFor([2, 2])
			const firstId = await requestAndSubmit()
			await service().adminConfirm(firstId, "admin-1")
			intents.push({
				id: "duplicate",
				userId: "client-1",
				status: "processing",
				purpose: "recording_access_extension",
				provider: "external",
				amount: 50,
				createdAt: NOW,
				paidAt: null,
				metadata: { appointmentId: "apt-1", fileObjectId: "file-2", proofFileObjectId: "proof-d" },
			})
			docUpdates = []

			await expect(service().adminConfirm("duplicate", "admin-1")).rejects.toMatchObject({
				code: "CONFLICT",
				message:
					"All recordings are already covered; this request was flagged for a manual refund.",
			})

			expect(docUpdates).toHaveLength(0)
			const duplicate = intents.find(i => i.id === "duplicate")!
			expect(duplicate.status).toBe("processing")
			expect(duplicate.metadata.needsRefund).toBe(true)
			expect(duplicate.metadata.needsRefundReason).toBe("all_recordings_already_covered")
			expect(duplicate.metadata.confirmedAt).toBeUndefined()
			expect(intents.filter(i => i.status === "succeeded")).toHaveLength(1)
		})

		it("still extends a recording a prior confirmation did not cover (saved later)", async () => {
			const firstId = await requestAndSubmit()
			await service().adminConfirm(firstId, "admin-1")
			docs.push({
				fileObjectId: "file-late",
				linkedAt: NOW,
				accessUntil: null,
				displayName: "late",
				s3Key: "k/late.mp4",
				title: "Deed of Sale",
			})
			intents.push({
				id: "legacy-late",
				userId: "client-1",
				status: "processing",
				purpose: "recording_access_extension",
				provider: "external",
				amount: 50,
				createdAt: NOW,
				paidAt: null,
				metadata: { appointmentId: "apt-1", fileObjectId: "file-late", proofFileObjectId: "p" },
			})
			docUpdates = []

			await service().adminConfirm("legacy-late", "admin-1")

			expect(docUpdates.map(u => u.fileObjectId)).toEqual(["file-late"])
		})

		it("lists an appointment's recordings in a fixed order, so the first one is deterministic", async () => {
			await service().create(ctx("client-1"), { appointmentId: "apt-1" })

			const ordered = orderBys.filter(call => call.table === appointmentDocuments)
			expect(ordered).toHaveLength(1)
			const queries = ordered[0]!.args.map(arg => dialect.sqlToQuery(arg as never))
			expect(queries.map(q => q.params[0])).toEqual(["createdAt", "fileObjectId"])
			expect(queries.every(q => q.sql.includes("asc"))).toBe(true)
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

	describe("a request flagged for a manual refund", () => {
		const flaggedAt = "2026-11-15T08:00:00.000Z"

		function flaggedIntent(id = "flagged", overrides: Intent = {}): Intent {
			const row: Intent = {
				id,
				userId: "client-1",
				status: "processing",
				purpose: "recording_access_extension",
				provider: "external",
				amount: 50,
				createdAt: NOW,
				paidAt: null,
				metadata: {
					appointmentId: "apt-1",
					fileObjectId: "file-2",
					proofFileObjectId: "proof-f",
					needsRefund: true,
					needsRefundReason: "all_recordings_already_covered",
					needsRefundFlaggedAt: flaggedAt,
					needsRefundFlaggedByUserId: "admin-1",
				},
				...overrides,
			}
			intents.push(row)
			return row
		}

		describe("adminMarkRefunded", () => {
			it("ends the request as refunded, clears the flag and records who and when", async () => {
				const row = flaggedIntent()

				const result = await service().adminMarkRefunded("flagged", "admin-2")

				expect(row.status).toBe("refunded")
				expect(row.refundedAt).toEqual(NOW)
				expect(row.refundReason).toBe("all_recordings_already_covered")
				expect(row.adminActorId).toBe("admin-2")
				expect(row.metadata).toMatchObject({
					needsRefund: false,
					refundResolvedByUserId: "admin-2",
					refundResolvedAt: NOW.toISOString(),
					// the audit trail of the flag itself is kept
					needsRefundFlaggedAt: flaggedAt,
					needsRefundFlaggedByUserId: "admin-1",
				})
				expect(result).toMatchObject({
					paymentIntentId: "flagged",
					status: "refunded",
					proofStatus: "refunded",
					needsRefund: false,
					refundResolvedAt: NOW.toISOString(),
				})
				expect(docUpdates).toHaveLength(0)
			})

			it("runs on the locked transaction row", async () => {
				flaggedIntent()
				await service().adminMarkRefunded("flagged", "admin-2")
				expect(mockDb.transaction).toHaveBeenCalledTimes(1)
			})

			it.each([
				["pending", "pending", {}],
				["processing but not flagged", "processing", { proofFileObjectId: "p" }],
				["confirmed (succeeded)", "succeeded", { confirmedAt: NOW.toISOString() }],
			])("refuses a request that is %s", async (_label, status, meta) => {
				const row = flaggedIntent("plain", {
					status,
					metadata: { appointmentId: "apt-1", fileObjectId: "file-1", ...meta },
				})

				await expect(service().adminMarkRefunded("plain", "admin-2")).rejects.toMatchObject({
					code: "BAD_REQUEST",
				})
				expect(row.status).toBe(status)
				expect(row.metadata.refundResolvedAt).toBeUndefined()
			})

			it("cannot be done twice", async () => {
				flaggedIntent()
				await service().adminMarkRefunded("flagged", "admin-2")

				await expect(service().adminMarkRefunded("flagged", "admin-3")).rejects.toMatchObject({
					code: "BAD_REQUEST",
				})
				expect(intents[0]!.metadata.refundResolvedByUserId).toBe("admin-2")
			})

			it("refuses an unknown request and one that is not a recording extension", async () => {
				mockDb.transaction.mockImplementationOnce(async (cb: (t: unknown) => unknown) =>
					cb({
						select: () => {
							const node: Record<string, unknown> = {}
							const same = () => node
							node.from = same
							node.where = same
							node.for = same
							node.limit = same
							node.then = (resolve: (v: unknown) => unknown) => Promise.resolve([]).then(resolve)
							return node
						},
					})
				)
				await expect(service().adminMarkRefunded("missing", "admin-2")).rejects.toMatchObject({
					code: "BAD_REQUEST",
				})
			})
		})

		describe("adminReject is blocked", () => {
			it("does not reopen a flagged request for a new upload", async () => {
				const row = flaggedIntent()

				await expect(
					service().adminReject("flagged", "Reference not found", "admin-2")
				).rejects.toMatchObject({ code: "BAD_REQUEST" })

				expect(row.status).toBe("processing")
				expect(row.metadata.needsRefund).toBe(true)
				expect(row.metadata.proofFileObjectId).toBe("proof-f")
				expect(row.metadata.rejectionReason).toBeUndefined()
			})

			it("still rejects an ordinary submitted request", async () => {
				const row = flaggedIntent("plain", {
					metadata: { appointmentId: "apt-1", fileObjectId: "file-1", proofFileObjectId: "p" },
				})

				await service().adminReject("plain", "Reference not found", "admin-2")

				expect(row.status).toBe("pending")
				expect(row.metadata.rejectionReason).toBe("Reference not found")
			})
		})

		describe("adminConfirm is blocked", () => {
			it("does not overwrite who flagged it and when, and extends nothing", async () => {
				const row = flaggedIntent()

				await expect(service().adminConfirm("flagged", "admin-9")).rejects.toMatchObject({
					code: "BAD_REQUEST",
				})

				expect(docUpdates).toHaveLength(0)
				expect(row.status).toBe("processing")
				expect(row.metadata.needsRefundFlaggedAt).toBe(flaggedAt)
				expect(row.metadata.needsRefundFlaggedByUserId).toBe("admin-1")
				expect(row.metadata.confirmedAt).toBeUndefined()
			})

			it("keeps the first flagger when an all-covered request is confirmed twice", async () => {
				docs = docsFor([2, 2])
				const created = await service().create(ctx("client-1"), { appointmentId: "apt-1" })
				const first = intents.find(i => i.id === created.paymentIntentId)!
				first.status = "processing"
				first.metadata = { ...first.metadata, proofFileObjectId: "proof-1" }
				await service().adminConfirm(first.id, "admin-1")
				const dup = flaggedIntent("dup", {
					metadata: {
						appointmentId: "apt-1",
						fileObjectId: "file-2",
						proofFileObjectId: "proof-d",
					},
				})

				await expect(service().adminConfirm("dup", "admin-1")).rejects.toMatchObject({
					code: "CONFLICT",
				})
				const flaggedBy = dup.metadata.needsRefundFlaggedByUserId
				const flaggedAtFirst = dup.metadata.needsRefundFlaggedAt
				jest.setSystemTime(new Date(NOW.getTime() + 60_000))

				await expect(service().adminConfirm("dup", "admin-2")).rejects.toMatchObject({
					code: "BAD_REQUEST",
				})
				expect(dup.metadata.needsRefundFlaggedByUserId).toBe(flaggedBy)
				expect(dup.metadata.needsRefundFlaggedAt).toBe(flaggedAtFirst)
			})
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

describe("RecordingAccessExtensionService.adminList: needs-refund flag", () => {
	const flaggedAt = "2026-11-15T08:00:00.000Z"
	let whereClauses: unknown[]

	function row(id: string, metadata: Record<string, unknown>) {
		return {
			intent: {
				id,
				userId: "client-1",
				status: "processing",
				purpose: "recording_access_extension",
				provider: "external",
				amount: "50",
				createdAt: NOW,
				paidAt: null,
				metadata: {
					appointmentId: "apt-1",
					fileObjectId: "file-1",
					proofFileObjectId: "p",
					...metadata,
				},
			},
			name: "Ana Client",
			email: "ana@example.test",
		}
	}

	function installList(rows: ReturnType<typeof row>[]) {
		whereClauses = []
		mockDb.select.mockImplementation((fields?: Record<string, unknown>) => {
			const node: Record<string, unknown> = {}
			const passthrough = () => node
			node.from = passthrough
			node.leftJoin = passthrough
			node.innerJoin = passthrough
			node.orderBy = passthrough
			node.limit = passthrough
			node.offset = passthrough
			node.where = (clause: unknown) => {
				if (fields && "intent" in fields) whereClauses.push(clause)
				return node
			}
			node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
				Promise.resolve(
					fields && "intent" in fields
						? rows
						: fields && "total" in fields
							? [{ total: rows.length }]
							: []
				).then(resolve, reject)
			return node
		})
	}

	const service = () => new RecordingAccessExtensionService({} as never)

	beforeEach(() => jest.clearAllMocks())

	it("maps a flagged request to needsRefund with its reason and time", async () => {
		installList([
			row("flagged", {
				needsRefund: true,
				needsRefundReason: "all_recordings_already_covered",
				needsRefundFlaggedAt: flaggedAt,
			}),
		])

		const result = await service().adminList({ status: "submitted", page: 1, pageSize: 20 })

		expect(result.items[0]).toMatchObject({
			paymentIntentId: "flagged",
			needsRefund: true,
			needsRefundReason: "all_recordings_already_covered",
			needsRefundFlaggedAt: flaggedAt,
		})
	})

	it("an ordinary request is not flagged", async () => {
		installList([row("plain", {})])

		const result = await service().adminList({ status: "submitted", page: 1, pageSize: 20 })

		expect(result.items[0]).toMatchObject({
			needsRefund: false,
			needsRefundReason: null,
			needsRefundFlaggedAt: null,
		})
	})

	it("the needs_refund filter selects on the stored flag", async () => {
		installList([row("flagged", { needsRefund: true })])

		await service().adminList({ status: "needs_refund", page: 1, pageSize: 20 })

		const { sql: text } = dialect.sqlToQuery(whereClauses[0] as never)
		expect(text).toContain("needsRefund")
	})
	describe("which list a request shows up in", () => {
		const text = async (
			status: "submitted" | "needs_refund" | "refunded" | "all" | "confirmed"
		) => {
			installList([row("x", {})])
			await service().adminList({ status, page: 1, pageSize: 20 })
			const query = dialect.sqlToQuery(whereClauses[0] as never)
			return { sql: query.sql, params: query.params }
		}

		it("the Submitted list excludes flagged requests", async () => {
			const { sql: text_, params } = await text("submitted")
			expect(params).toContain("processing")
			expect(text_).toMatch(/needsRefund'\s*,\s*'false'\)\s*<>\s*'true'/)
		})

		it("the needs_refund list is only flagged requests that are still open", async () => {
			const { sql: text_, params } = await text("needs_refund")
			expect(params).toContain("processing")
			expect(text_).toMatch(/needsRefund'\s*,\s*'false'\)\s*=\s*'true'/)
			expect(text_).not.toMatch(/<>\s*'true'/)
		})

		it("the refunded list is the terminal status, and All includes it", async () => {
			expect((await text("refunded")).params).toContain("refunded")
			expect((await text("all")).params).toContain("refunded")
			expect((await text("confirmed")).params).not.toContain("refunded")
		})
	})

	it("shows a refunded request as refunded, no longer flagged", async () => {
		const refunded = row("done", {
			needsRefund: false,
			refundResolvedAt: "2026-11-16T01:00:00.000Z",
			refundResolvedByUserId: "admin-2",
		})
		refunded.intent.status = "refunded"
		installList([refunded])

		const result = await service().adminList({ status: "refunded", page: 1, pageSize: 20 })

		expect(result.items[0]).toMatchObject({
			status: "refunded",
			proofStatus: "refunded",
			needsRefund: false,
			refundResolvedAt: "2026-11-16T01:00:00.000Z",
		})
	})
})

describe("RecordingAccessExtensionService.getProofUrl", () => {
	/** Rows returned by successive `select` calls (FIFO). */
	const selectResults: unknown[][] = []

	function proofIntent(overrides: Record<string, unknown> = {}) {
		return {
			id: "pi-1",
			userId: "client-1",
			status: "processing",
			purpose: "recording_access_extension",
			provider: "external",
			amount: "50",
			createdAt: NOW,
			paidAt: null,
			metadata: {
				appointmentId: "apt-1",
				fileObjectId: "file-1",
				proofFileObjectId: "proof-1",
			},
			...overrides,
		}
	}

	function installSelectFifo() {
		mockDb.select.mockImplementation(() => {
			const node: Record<string, unknown> = {}
			const passthrough = () => node
			node.from = passthrough
			node.where = passthrough
			node.limit = passthrough
			node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
				Promise.resolve(selectResults.shift() ?? []).then(resolve, reject)
			return node
		})
	}

	beforeEach(() => {
		jest.clearAllMocks()
		selectResults.length = 0
		installSelectFifo()
	})

	it.each(["super_admin", "admin"] as const)(
		"lets a %s open another user's proof",
		async role => {
			const files = {
				getSignedDownloadUrlById: jest.fn(async () => ({ url: "https://signed" })),
			}
			selectResults.push([proofIntent({ userId: "client-2" })], [{ mime: "image/png" }])

			const result = await new RecordingAccessExtensionService(files as never).getProofUrl(
				{ ...ctx("admin-1"), role },
				"pi-1"
			)

			expect(files.getSignedDownloadUrlById).toHaveBeenCalledWith("proof-1", 300, {
				viewerUserId: "admin-1",
			})
			expect(result).toEqual({ url: "https://signed", mimeType: "image/png" })
		}
	)

	it("lets the owner open their own proof", async () => {
		const files = {
			getSignedDownloadUrlById: jest.fn(async () => ({ url: "https://signed" })),
		}
		selectResults.push([proofIntent()], [{ mime: "application/pdf" }])

		const result = await new RecordingAccessExtensionService(files as never).getProofUrl(
			ctx("client-1"),
			"pi-1"
		)

		expect(result).toEqual({ url: "https://signed", mimeType: "application/pdf" })
	})

	it("hides another user's proof from a regular user (including role none fallback)", async () => {
		selectResults.push([proofIntent({ userId: "client-2" })])

		await expect(
			new RecordingAccessExtensionService({} as never).getProofUrl(
				{ ...ctx("client-1"), role: "none" },
				"pi-1"
			)
		).rejects.toThrow("Extension request not found")
	})
})
