import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	appointmentDocuments,
	documentReviewOffers,
	documentReviewRequestFiles,
	documentReviewRequests,
	fileObjects,
} from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

type ReviewRow = {
	id: string
	clientUserId: string
	enpUserId: string | null
	status: string
	quoteAppointmentId: string | null
	quotePaymentChannel: string
	quoteFeePhp: number | null
	title: string
	sessionMode: string
	subOrgId?: string
	createdAt?: Date
	directEnpUserId?: string | null
}

const state: {
	review: ReviewRow | null
	updates: Array<{ table: unknown; values: Record<string, unknown> }>
	deletes: unknown[]
	inserts: Array<{ table: unknown; values: unknown }>
	withdrawnOffers: Array<{ enpUserId: string }>
} = { review: null, updates: [], deletes: [], inserts: [], withdrawnOffers: [] }

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "where", "limit", "set", "returning"]) {
		node[key] = jest.fn(() => node)
	}
	node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
		Promise.resolve(result()).then(resolve, reject)
	return node
}

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => chain(() => (state.review ? [state.review] : []))),
		update: jest.fn((table: unknown) => {
			let values: Record<string, unknown> = {}
			const node = chain(() => {
				state.updates.push({ table, values })
				if (table === documentReviewOffers) return state.withdrawnOffers
				return state.review ? [{ ...state.review, ...values }] : []
			})
			node.set = jest.fn((v: Record<string, unknown>) => {
				values = v
				return node
			})
			return node
		}),
		delete: jest.fn((table: unknown) => {
			state.deletes.push(table)
			return chain(() => [])
		}),
		insert: jest.fn((table: unknown) => {
			let values: unknown
			const node = chain(() => {
				state.inserts.push({ table, values })
				return []
			})
			node.values = jest.fn((v: unknown) => {
				values = v
				return node
			})
			return node
		}),
	},
}))

jest.mock("@/modules/v1/platform-modules/lib/payments-module", () => ({
	assertPaymentsModuleEnabled: jest.fn(async () => undefined),
}))

function makeService() {
	const events = {
		emitToUser: jest.fn(),
		connectedUserIds: jest.fn(async () => new Set<string>()),
		onUserSocketConnected: jest.fn(),
	}
	const quoteEinvoice = {
		isEnabled: jest.fn(() => false),
		supersedeOpen: jest.fn(async () => undefined),
		issueForAppointment: jest.fn(async () => undefined),
	}
	const quoteExternalPayment = {
		supersedeOpen: jest.fn(async () => undefined),
		issueForAppointment: jest.fn(async () => undefined),
	}
	const quotePaymongo = {
		supersedeOpen: jest.fn(async () => undefined),
		issueForAppointment: jest.fn(async () => undefined),
	}
	const service = new DocumentReviewRequestsService(
		{} as never,
		events as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		quoteEinvoice as never,
		quoteExternalPayment as never,
		quotePaymongo as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never
	)
	const internals = service as unknown as {
		loadOrderedReviewFiles: jest.Mock
		shapeMany: jest.Mock
		notifySecretaryUsersForEnp: jest.Mock
	}
	internals.loadOrderedReviewFiles = jest.fn()
	internals.shapeMany = jest.fn(async (rows: ReviewRow[]) =>
		rows.map(row => ({ id: row.id, status: row.status }))
	)
	internals.notifySecretaryUsersForEnp = jest.fn()
	return { service, events, internals, quoteEinvoice, quoteExternalPayment }
}

const quoted: ReviewRow = {
	id: "rev-1",
	clientUserId: "client-1",
	enpUserId: "enp-1",
	status: "quote_sent",
	quoteAppointmentId: "appt-1",
	quotePaymentChannel: "cash",
	quoteFeePhp: null,
	title: "Affidavit",
	sessionMode: "in_person",
}

const twoFiles = [
	{ fileObjectId: "file-a", feePhp: 500 },
	{ fileObjectId: "file-b", feePhp: 300 },
]

beforeEach(() => {
	state.review = { ...quoted }
	state.updates = []
	state.deletes = []
	state.inserts = []
	state.withdrawnOffers = []
})

describe("DocumentReviewRequestsService.removeFile", () => {
	it("stamps the removal, drops the quote total, and leaves the stored file alone", async () => {
		const { service, events, internals, quoteEinvoice } = makeService()
		internals.loadOrderedReviewFiles
			.mockResolvedValueOnce(twoFiles)
			.mockResolvedValueOnce([{ fileObjectId: "file-b", feePhp: 300 }])

		const result = await service.removeFile({ userId: "enp-1" } as never, {
			id: "rev-1",
			fileObjectId: "file-a",
			reason: "Wrong affidavit",
		})

		const fileUpdate = state.updates.find(update => update.table === documentReviewRequestFiles)
		expect(fileUpdate?.values).toMatchObject({
			removedByUserId: "enp-1",
			removedReason: "Wrong affidavit",
		})
		expect(fileUpdate?.values.removedAt).toBeInstanceOf(Date)
		expect(state.updates.some(update => update.table === fileObjects)).toBe(false)
		expect(state.deletes).toEqual([appointmentDocuments])
		expect(state.deletes).not.toContain(fileObjects)
		expect(quoteEinvoice.supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "appt-1" },
			"Document removed from quote"
		)
		expect(events.emitToUser).toHaveBeenCalledWith(
			"client-1",
			"document-review:updated",
			expect.objectContaining({ reviewRequestId: "rev-1", status: "quote_sent" })
		)
		expect(internals.notifySecretaryUsersForEnp).toHaveBeenCalledWith(
			"enp-1",
			"document-review:updated",
			expect.objectContaining({ status: "quote_sent" })
		)
		expect(internals.loadOrderedReviewFiles).toHaveBeenLastCalledWith("rev-1")
		expect(result).toMatchObject({ id: "rev-1", status: "quote_sent" })
	})

	it("reissues a remote AltPayNet shell from the remaining review fee, not the copied documents", async () => {
		state.review = {
			...quoted,
			sessionMode: "remote",
			quotePaymentChannel: "altpaynet",
			subOrgId: "org-1",
		}
		const { service, internals, quoteEinvoice } = makeService()
		quoteEinvoice.isEnabled.mockReturnValue(true)
		const files = service as unknown as {
			files: {
				copyReviewAttachmentToMeetingDocument: jest.Mock
			}
		}
		files.files = {
			copyReviewAttachmentToMeetingDocument: jest.fn(
				async ({ sourceFileId }: { sourceFileId: string }) => ({
					fileObjectId: `shell-${sourceFileId}`,
				})
			),
		}
		internals.loadOrderedReviewFiles
			.mockResolvedValueOnce([
				{ fileObjectId: "file-a", feePhp: 500, displayName: "Removed.pdf" },
				{ fileObjectId: "file-b", feePhp: 300, displayName: "Kept.pdf" },
			])
			.mockResolvedValueOnce([{ fileObjectId: "file-b", feePhp: 300, displayName: "Kept.pdf" }])

		await service.removeFile({ userId: "enp-1" } as never, {
			id: "rev-1",
			fileObjectId: "file-a",
			reason: "Wrong affidavit",
		})

		expect(files.files.copyReviewAttachmentToMeetingDocument).toHaveBeenCalledTimes(1)
		expect(files.files.copyReviewAttachmentToMeetingDocument).toHaveBeenCalledWith(
			expect.objectContaining({ sourceFileId: "file-b" })
		)
		const staged = state.inserts.find(insert => insert.table === appointmentDocuments)
		const stagedRows = staged?.values as Array<{ fileObjectId: string; feePhp: number | null }>
		expect(stagedRows?.map(row => row.feePhp)).toEqual([300])
		expect(stagedRows?.map(row => row.fileObjectId)).toEqual(["shell-file-b"])
		expect(state.deletes).toContain(appointmentDocuments)
		expect(state.deletes).not.toContain(fileObjects)
		expect(quoteEinvoice.issueForAppointment).toHaveBeenCalledWith("appt-1")
	})

	it("refuses to remove the last remaining document", async () => {
		const { service, internals } = makeService()
		internals.loadOrderedReviewFiles.mockResolvedValueOnce([
			{ fileObjectId: "file-a", feePhp: 500 },
		])

		await expect(
			service.removeFile({ userId: "enp-1" } as never, {
				id: "rev-1",
				fileObjectId: "file-a",
				reason: "Only copy",
			})
		).rejects.toThrow("A notarization needs at least one document")
		expect(state.updates).toHaveLength(0)
		expect(state.deletes).toHaveLength(0)
	})

	it("allows only the client or the assigned ENP", async () => {
		const { service } = makeService()

		await expect(
			service.removeFile(null, { id: "rev-1", fileObjectId: "file-a", reason: "Not mine" })
		).rejects.toThrow("Authentication required")
		await expect(
			service.removeFile({ userId: "enp-2" } as never, {
				id: "rev-1",
				fileObjectId: "file-a",
				reason: "Not mine",
			})
		).rejects.toThrow("Only the client or the assigned ENP can remove a document")
	})

	it("refuses removal after the request is approved", async () => {
		state.review = { ...quoted, status: "approved" }
		const { service } = makeService()

		await expect(
			service.removeFile({ userId: "enp-1" } as never, {
				id: "rev-1",
				fileObjectId: "file-a",
				reason: "Too late now",
			})
		).rejects.toThrow("Documents can only be removed while the request is open, pending, or quoted")
	})
})

describe("DocumentReviewRequestsService.removeFile as the client", () => {
	const pending: ReviewRow = {
		...quoted,
		status: "pending",
		quoteAppointmentId: null,
		createdAt: new Date("2026-12-01T00:00:00Z"),
		directEnpUserId: null,
	}
	const fileRows = (ids: string[]) =>
		ids.map(fileObjectId => ({
			fileObjectId,
			signingMode: "live",
			expectedSessionSignerCount: 2,
			clientSigningDetails: null,
		}))

	it("soft-removes a document before the quote, keeps the stored file, and withdraws stale offers", async () => {
		state.review = { ...pending }
		state.withdrawnOffers = [{ enpUserId: "enp-9" }]
		const { service, events, internals } = makeService()
		internals.loadOrderedReviewFiles
			.mockResolvedValueOnce(fileRows(["file-a", "file-b"]))
			.mockResolvedValueOnce(fileRows(["file-b"]))

		await service.removeFile({ userId: "client-1" } as never, {
			id: "rev-1",
			fileObjectId: "file-a",
			reason: "Client removed this document before the quote.",
		})

		const fileUpdate = state.updates.find(update => update.table === documentReviewRequestFiles)
		expect(fileUpdate?.values).toMatchObject({
			removedByUserId: "client-1",
			removedReason: "Client removed this document before the quote.",
		})
		expect(fileUpdate?.values.removedAt).toBeInstanceOf(Date)
		expect(state.updates.some(update => update.table === fileObjects)).toBe(false)
		expect(state.deletes).not.toContain(fileObjects)
		const offerUpdate = state.updates.find(update => update.table === documentReviewOffers)
		expect(offerUpdate?.values).toMatchObject({ status: "withdrawn" })
		const requestUpdate = state.updates.find(update => update.table === documentReviewRequests)
		expect(requestUpdate?.values).toMatchObject({ signingMode: "live" })
		expect(requestUpdate?.values.offersOpenUntil).toBeInstanceOf(Date)
		for (const userId of ["client-1", "enp-1", "enp-9"]) {
			expect(events.emitToUser).toHaveBeenCalledWith(
				userId,
				"document-review:updated",
				expect.objectContaining({ reviewRequestId: "rev-1", status: "pending" })
			)
		}
	})

	it("refuses to remove the last remaining document", async () => {
		state.review = { ...pending }
		const { service, internals } = makeService()
		internals.loadOrderedReviewFiles.mockResolvedValueOnce(fileRows(["file-a"]))

		await expect(
			service.removeFile({ userId: "client-1" } as never, {
				id: "rev-1",
				fileObjectId: "file-a",
				reason: "Only copy",
			})
		).rejects.toThrow("A notarization needs at least one document")
		expect(state.updates).toHaveLength(0)
	})

	it.each(["quote_sent", "approved"])("refuses once the request is %s", async status => {
		state.review = { ...pending, status }
		const { service } = makeService()

		await expect(
			service.removeFile({ userId: "client-1" } as never, {
				id: "rev-1",
				fileObjectId: "file-a",
				reason: "Too late now",
			})
		).rejects.toThrow("Documents can only be removed before the notary sends a quote")
		expect(state.updates).toHaveLength(0)
	})
})

describe("soft-removed review files stay out of default reads", () => {
	const serviceSource = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")
	const feeSource = readFileSync(
		join(__dirname, "../appointments/lib/document-review-quote-session-fees.ts"),
		"utf8"
	)
	const registrySource = readFileSync(join(__dirname, "../registry/registry.service.ts"), "utf8")
	const migration = readFileSync(
		join(
			__dirname,
			"../../../../../../packages/db/src/migrations/20261028150000_document_review_file_soft_remove/migration.sql"
		),
		"utf8"
	)

	it("filters operational reads and still returns removed files for the client", () => {
		const loader = serviceSource.slice(
			serviceSource.indexOf("private async loadOrderedReviewFiles("),
			serviceSource.indexOf("private async issueQuoteEinvoiceSafe(")
		)
		expect(loader).toContain("activeReviewFileSql()")
		const fileList = serviceSource.slice(
			serviceSource.indexOf("const fileRows = requestIds.length"),
			serviceSource.indexOf("const versionRows = requestIds.length")
		)
		// The request payload keeps removed files so the client can see the reason.
		expect(fileList).toContain("removedReason: documentReviewRequestFiles.removedReason")
		expect(fileList).not.toContain("activeReviewFileSql()")
		expect(feeSource).toContain("activeReviewFileSql()")
		expect(registrySource).toContain("isNull(documentReviewRequestFiles.removedAt)")
	})

	it("adds the audit columns idempotently as text, not uuid", () => {
		expect(migration).toContain('ADD COLUMN IF NOT EXISTS "removed_at" timestamp')
		expect(migration).toContain('ADD COLUMN IF NOT EXISTS "removed_by_user_id" text')
		expect(migration).toContain('ADD COLUMN IF NOT EXISTS "removed_reason" text')
		expect(migration).not.toMatch(/removed_by_user_id" uuid/)
		expect(migration.match(/ADD COLUMN IF NOT EXISTS/g)?.length).toBe(3)
	})
})
