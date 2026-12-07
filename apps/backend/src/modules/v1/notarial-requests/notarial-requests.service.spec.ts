/**
 * Notarial Request (CTC): service-level permission, privacy and gate tests. Every refusal is
 * checked before any write.
 */
import { NOTARIAL_REQUEST_ENTRY_NOT_MATCHED_MESSAGE } from "@repo/contracts"

import type * as PdfLib from "pdf-lib"

import { NotarialRequestsService } from "./notarial-requests.service"

type Row = Record<string, unknown>

const state: {
	selects: Row[][]
	updates: Array<Record<string, unknown>>
	inserts: Array<Record<string, unknown>>
	updateResult: Row[] | null
	/** When set, an update returns this row merged with the last `.set(...)` patch. */
	updateBase: Row | null
} = { selects: [], updates: [], inserts: [], updateResult: null, updateBase: null }

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of [
		"from",
		"where",
		"limit",
		"set",
		"values",
		"returning",
		"orderBy",
		"innerJoin",
		"leftJoin",
	]) {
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
		select: jest.fn(() => chain(() => state.selects.shift() ?? [])),
		insert: jest.fn(() => {
			const node = chain(() => [])
			node.values = jest.fn((v: Record<string, unknown>) => {
				state.inserts.push(v)
				return node
			})
			return node
		}),
		update: jest.fn(() => {
			const node = chain(
				() =>
					state.updateResult ??
					(state.updateBase ? [{ ...state.updateBase, ...state.updates.at(-1) }] : [])
			)
			node.set = jest.fn((v: Record<string, unknown>) => {
				state.updates.push(v)
				return node
			})
			return node
		}),
	},
}))

jest.mock("@/modules/v1/registry/registry.service", () => ({ RegistryService: class {} }))
jest.mock("@/modules/v1/tokens/tokens.service", () => ({ TokensService: class {} }))
jest.mock("@/modules/v1/notarial-record-requests/lib/notarial-record-documents", () => ({
	// A real one-page PDF per letter, so the released copy can be merged for real.
	renderNotarialRecordPdf: jest.fn(async () => {
		const { PDFDocument }: typeof PdfLib = jest.requireActual("pdf-lib")
		const doc = await PDFDocument.create()
		doc.addPage([300, 300])
		return Buffer.from(await doc.save())
	}),
}))
jest.mock("@/modules/v1/files/file-storage.adapter", () => ({
	FILE_STORAGE_ADAPTER: Symbol("FILE_STORAGE_ADAPTER"),
}))
jest.mock("@/common/rate-limit/sliding-window-rate-limit.service", () => ({
	SlidingWindowRateLimitService: class {},
}))

const CLIENT = { userId: "client-1", role: "client" } as never
const ENP = { userId: "enp-1", role: "enp" } as never
const OTHER_ENP = { userId: "enp-2", role: "enp" } as never
const ADMIN = { userId: "admin-1", role: "admin" } as never
const SUPER = { userId: "super-1", role: "super_admin" } as never
const ENP_SIGNATURE = {
	imageDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
	signatureType: "drawn" as const,
}

const certifiedEnp = {
	userId: "enp-1",
	prefix: "Atty.",
	firstName: "Maria",
	lastName: "Santos",
	suffix: null,
	npnCommissionNo: "ENP-2026-01",
	notaryAddress: "Legazpi City",
	certificateStatus: "certified",
	email: "maria@example.com",
}

const act = {
	id: "act-1",
	entryNumber: "2026-0042",
	actNumber: "42",
	pageNo: "9",
	bookNo: "1",
	executedAt: new Date("2026-04-10T02:00:00Z"),
	completionStatus: "completed",
	actType: "acknowledgment",
	title: "Special Power of Attorney",
	parties: [{ name: "Pedro Penduko", role: "principal", address: "" }],
	appointmentId: "appt-1",
}

function requestRow(over: Row = {}): Row {
	return {
		id: "req-1",
		type: "ctc",
		status: "submitted",
		referenceNo: "CTC-20261207-ABCDEF",
		clientUserId: "client-1",
		enpUserId: "enp-1",
		enteredEntryNo: "2026-0042",
		registryActId: "act-1",
		letter: {
			dateOfRequest: "December 7, 2026",
			requestingPartyName: "Juan Dela Cruz",
			address: "Albay",
			email: "juan@example.com",
			contactNumber: "0917",
			purpose: "Court filing",
			attachmentsDescribed: "",
			enpName: "Atty. Maria Santos",
			commissionNo: "ENP-2026-01",
			dateOfNotarization: "",
			documentType: "",
			principals: "",
			enfName: "Quanby",
			enbEntryNo: "2026-0042",
		},
		signature: { imageDataUrl: "data:image/png;base64,AA==", signatureType: "drawn" },
		signedAt: new Date("2026-12-07T00:00:00Z"),
		files: {
			validIdFileObjectId: "f-id",
			actingOnBehalf: false,
			authorityFileObjectId: null,
			notarizedDocumentFileObjectId: null,
		},
		enbSnapshot: {
			registryActId: "act-1",
			entryNumber: "2026-0042",
			actNumber: "42",
			bookNo: "1",
			pageNo: "9",
			actType: "acknowledgment",
			title: "Special Power of Attorney",
			executedAt: "2026-04-10T02:00:00.000Z",
			dateOfNotarization: "April 10, 2026",
			principals: "Pedro Penduko",
			parties: [{ name: "Pedro Penduko", role: "principal" }],
			completionStatus: "completed",
			enpName: "Atty. Maria Santos",
			commissionNo: "ENP-2026-01",
			enpAddress: "Legazpi City",
			enpEmail: "maria@example.com",
			appointmentId: "appt-1",
		},
		enpDecision: null,
		enpNote: null,
		enpVerification: null,
		enpReasons: [],
		enpReasonOther: null,
		enpDecidedAt: null,
		// 0 until the ENP sets the processing fee when they agree.
		feePhp: 0,
		feeQredits: 1,
		paymentReference: null,
		paymentProofFileObjectId: null,
		paymentSubmittedAt: null,
		paymentRejectedNote: null,
		paidAt: null,
		paymentConfirmedByUserId: null,
		adminDecision: null,
		adminNote: null,
		adminDecidedByUserId: null,
		adminDecidedAt: null,
		release: null,
		releasedAt: null,
		notices: {},
		history: [],
		createdAt: new Date("2026-12-07T00:00:00Z"),
		updatedAt: new Date("2026-12-07T00:00:00Z"),
		...over,
	}
}

function makeService() {
	const rateLimit = { check: jest.fn(async () => undefined) }
	const email = { sendTransactional: jest.fn(async () => undefined) }
	const registry = { streamActNotarizedPdf: jest.fn(async () => undefined) }
	const storage = { openReadStream: jest.fn() }
	const tokens = {
		chargeEnpNotarialRequestProcessing: jest.fn(async (..._args: unknown[]) => ({
			charged: true,
			availableTokens: 4,
			tokenDebt: 0,
		})),
		assertEnpNotarialRequestProcessingAffordable: jest.fn(async (..._args: unknown[]) => undefined),
	}
	const service = new NotarialRequestsService(
		registry as never,
		rateLimit as never,
		email as never,
		storage as never,
		tokens as never
	)
	return { service, rateLimit, email, registry, tokens }
}

beforeEach(() => {
	state.selects = []
	state.updates = []
	state.inserts = []
	state.updateResult = null
	state.updateBase = null
})

describe("NotarialRequestsService entry match", () => {
	it("answers matched only, and counts the check against the rate limit", async () => {
		const { service, rateLimit } = makeService()
		state.selects = [[certifiedEnp], [act]]
		const result = await service.matchEntry(CLIENT, {
			enpUserId: "enp-1",
			entryNumber: "2026 - 0042",
		})
		expect(result).toEqual({ matched: true })
		expect(Object.keys(result)).toEqual(["matched"])
		expect(rateLimit.check).toHaveBeenCalledWith(
			"notarial-request-entry-match:client-1",
			expect.objectContaining({ limit: 20 })
		)
	})

	it("answers not matched for an unknown ENP without reading any book", async () => {
		const { service } = makeService()
		state.selects = [[]]
		await expect(
			service.matchEntry(CLIENT, { enpUserId: "nobody", entryNumber: "2026-0042" })
		).resolves.toEqual({ matched: false })
		expect(state.selects).toEqual([])
	})

	it("is closed to admin accounts", async () => {
		const { service, rateLimit } = makeService()
		await expect(
			service.matchEntry(ADMIN, { enpUserId: "enp-1", entryNumber: "1" })
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(rateLimit.check).not.toHaveBeenCalled()
	})
})

describe("NotarialRequestsService submit", () => {
	const input = {
		enpUserId: "enp-1",
		entryNumber: "2026-0099",
		letter: {
			dateOfRequest: "December 7, 2026",
			requestingPartyName: "Juan Dela Cruz",
			address: "Albay",
			email: "juan@example.com",
			contactNumber: "0917",
			purpose: "Court filing",
			record: {},
		},
		files: { validIdFileObjectId: "f-id", actingOnBehalf: false },
		signature: { imageDataUrl: "data:image/png;base64,AA==", signatureType: "drawn" as const },
	}

	it("refuses an unverified client", async () => {
		const { service } = makeService()
		state.selects = [[{ identityStatus: "pending" }]]
		await expect(service.submitCtc(CLIENT, input as never)).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(state.inserts).toEqual([])
	})

	it("refuses an entry number that does not match the ENP's book", async () => {
		const { service } = makeService()
		state.selects = [[{ identityStatus: "verified" }], [certifiedEnp], [act]]
		await expect(service.submitCtc(CLIENT, input as never)).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: NOTARIAL_REQUEST_ENTRY_NOT_MATCHED_MESSAGE,
		})
		expect(state.inserts).toEqual([])
	})
})

describe("NotarialRequestsService viewing", () => {
	it("hides the request from an ENP it is not addressed to", async () => {
		const { service } = makeService()
		state.selects = [[requestRow()]]
		await expect(service.get(OTHER_ENP, "req-1")).rejects.toMatchObject({ code: "NOT_FOUND" })
	})

	it("never gives the client the ENB entry or the ENP's reasons", async () => {
		const { service } = makeService()
		state.selects = [
			[
				requestRow({
					status: "enp_disagreed",
					enpDecision: "disagreed",
					enpNote: "Private note",
					enpReasons: ["no_matching_records"],
					enpDecidedAt: new Date(),
				}),
			],
		]
		const detail = await service.get(CLIENT, "req-1")
		expect(detail.viewerRole).toBe("client")
		expect(detail.enbEntry).toBeNull()
		expect(detail.enpReview).toMatchObject({ decision: "disagreed", note: "", reasons: [] })
	})

	it("gives the ENP the ENB entry for the side-by-side check", async () => {
		const { service } = makeService()
		state.selects = [[requestRow()]]
		const detail = await service.get(ENP, "req-1")
		expect(detail.viewerRole).toBe("enp")
		expect(detail.enbEntry?.principals).toBe("Pedro Penduko")
	})

	it("lists requests addressed to the signed-in ENP by enp user id", async () => {
		const { service } = makeService()
		state.selects = [[requestRow()]]
		const rows = await service.listForEnp(ENP)
		expect(rows).toEqual([
			expect.objectContaining({
				id: "req-1",
				referenceNo: "CTC-20261207-ABCDEF",
				enpUserId: "enp-1",
				status: "submitted",
			}),
		])
	})
})

describe("NotarialRequestsService step emails", () => {
	it("still completes the step when Resend fails, and records the failure on notices", async () => {
		const { service, email } = makeService()
		email.sendTransactional.mockRejectedValue(
			new Error("Resend transactional email failed with status 422")
		)
		const row = requestRow({
			status: "paid_awaiting_admin",
			enpDecision: "agreed",
			enpDecidedAt: new Date(),
			enpVerification: {
				commissionResult: "valid",
				recordResults: ["reflected"],
				releaseItems: ["notarized_document"],
				releaseOther: "",
			},
			paidAt: new Date(),
			enpSignature: ENP_SIGNATURE,
			enpSignedByUserId: "enp-1",
		})
		state.selects = [
			[row],
			[
				{ id: "client-1", email: "juan@example.com" },
				{ id: "enp-1", email: "maria@example.com" },
			],
		]
		state.updateBase = row
		await service.adminApprove(SUPER, { id: "req-1", modeOfRelease: "Email" })
		expect(state.updates[0]).toMatchObject({ status: "approved_released" })
		const delivery = state.updates
			.map(update => (update.notices as { emailDelivery?: { approved?: { ok: boolean } } })?.emailDelivery)
			.find(Boolean)
		expect(delivery?.approved?.ok).toBe(false)
	})
})

describe("NotarialRequestsService ENP decision", () => {
	const agree = {
		id: "req-1",
		decision: "agreed" as const,
		note: "Matches my ENB",
		verification: {
			commissionResult: "valid" as const,
			recordResults: ["enb_matched" as const],
			releaseItems: ["notarized_document" as const],
		},
		feePhp: 750,
	}

	it("refuses an agreement without the ENP's e-signature", async () => {
		const { service } = makeService()
		state.selects = [[requestRow()]]
		await expect(service.enpDecide(ENP, agree as never)).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(state.updates).toEqual([])
	})

	it("stores the ENP's signature and signer on agreement", async () => {
		const { service } = makeService()
		const row = requestRow()
		state.selects = [[row], []]
		state.updateBase = row
		await service.enpDecide(ENP, { ...agree, signature: ENP_SIGNATURE } as never)
		expect(state.updates[0]).toMatchObject({
			status: "enp_agreed_awaiting_payment",
			enpDecision: "agreed",
			enpSignature: ENP_SIGNATURE,
			enpSignedByUserId: "enp-1",
		})
	})

	it("saves the ENP-set fee on agreement and puts it on the Acknowledgment", async () => {
		const { service } = makeService()
		const row = requestRow()
		state.selects = [[row], []]
		state.updateBase = row
		const detail = await service.enpDecide(ENP, { ...agree, signature: ENP_SIGNATURE } as never)
		expect(state.updates[0]).toMatchObject({ feePhp: 750 })
		const notices = state.updates[0]!.notices as { acknowledgment: { feePhp: number } }
		expect(notices.acknowledgment.feePhp).toBe(750)
		expect(detail.fee).toEqual({ feePhp: 750 })
		expect(JSON.stringify(detail.fee)).not.toMatch(/qredit|550/i)
	})

	it.each([
		["missing", undefined],
		["zero", 0],
		["negative", -5],
		["fractional", 10.5],
		["too large", 50_001],
	])("refuses an agreement when the fee is %s", async (_label, feePhp) => {
		const { service } = makeService()
		state.selects = [[requestRow()]]
		await expect(
			service.enpDecide(ENP, { ...agree, feePhp, signature: ENP_SIGNATURE } as never)
		).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringMatching(/processing fee/i) })
		expect(state.updates).toEqual([])
	})

	it("blocks the ENP's agree and disagree when 1 Qredit is not available, saving nothing", async () => {
		const { service, tokens } = makeService()
		tokens.assertEnpNotarialRequestProcessingAffordable.mockRejectedValue(
			Object.assign(new Error("Each Notarial Request debits 1 Qredit"), { code: "BAD_REQUEST" })
		)
		state.selects = [[requestRow()], [requestRow()]]
		await expect(
			service.enpDecide(ENP, { ...agree, signature: ENP_SIGNATURE } as never)
		).rejects.toMatchObject({ message: expect.stringMatching(/1 Qredit/) })
		await expect(
			service.enpDecide(ENP, {
				id: "req-1",
				decision: "disagreed",
				note: "No",
				reasons: ["no_matching_records"],
			} as never)
		).rejects.toMatchObject({ message: expect.stringMatching(/1 Qredit/) })
		expect(state.updates).toEqual([])
		expect(tokens.chargeEnpNotarialRequestProcessing).not.toHaveBeenCalled()
	})

	it("never charges the Qredit at the ENP's decision (only at the final decision)", async () => {
		const { service, tokens } = makeService()
		const row = requestRow()
		state.selects = [[row], []]
		state.updateBase = row
		await service.enpDecide(ENP, { ...agree, signature: ENP_SIGNATURE } as never)
		expect(tokens.assertEnpNotarialRequestProcessingAffordable).toHaveBeenCalledWith(
			expect.objectContaining({ userId: "enp-1", requestId: "req-1" })
		)
		expect(tokens.chargeEnpNotarialRequestProcessing).not.toHaveBeenCalled()
	})

	it("only lets the addressed ENP decide", async () => {
		const { service } = makeService()
		state.selects = [[requestRow()]]
		await expect(
			service.enpDecide(OTHER_ENP, { ...agree, signature: ENP_SIGNATURE } as never)
		).rejects.toMatchObject({ code: "NOT_FOUND" })
	})
})

describe("NotarialRequestsService ENP fee edit", () => {
	const awaiting = () =>
		requestRow({
			status: "enp_agreed_awaiting_payment",
			enpDecision: "agreed",
			enpDecidedAt: new Date(),
			feePhp: 750,
			notices: {
				acknowledgment: {
					dateLabel: "December 7, 2026",
					referenceNo: "CTC-20261207-ABCDEF",
					requester: { name: "Juan Dela Cruz", address: "Albay", email: "juan@example.com" },
					dateOfRequest: "December 7, 2026",
					record: {
						enpName: "Atty. Maria Santos",
						commissionNo: "ENP-2026-01",
						dateOfNotarization: "April 10, 2026",
						documentType: "Special Power of Attorney",
						principals: "Pedro Penduko",
						enbEntryNo: "2026-0042",
					},
					feePhp: 750,
				},
			},
		})

	it("lets the ENP change the fee while awaiting payment, rebuilds the Acknowledgment and tells the client", async () => {
		const { service, email } = makeService()
		const row = awaiting()
		state.selects = [
			[row],
			[
				{ id: "client-1", email: "juan@example.com" },
				{ id: "enp-1", email: "maria@example.com" },
			],
		]
		state.updateBase = row
		const detail = await service.enpUpdateFee(ENP, { id: "req-1", feePhp: 900 })
		expect(state.updates[0]).toMatchObject({ feePhp: 900, status: "enp_agreed_awaiting_payment" })
		const notices = state.updates[0]!.notices as { acknowledgment: { feePhp: number } }
		expect(notices.acknowledgment.feePhp).toBe(900)
		expect(detail.fee).toEqual({ feePhp: 900 })
		const calls = email.sendTransactional.mock.calls as unknown as Array<
			[string, string, Record<string, string>]
		>
		const client = calls.find(c => c[0] === "juan@example.com")
		expect(client?.[1]).toBe("notarial_ctc_fee_updated_client")
		expect(client?.[2].fee).toBe("PHP 900.00")
	})

	it("refuses once the client has paid or the fee is out of range", async () => {
		const { service } = makeService()
		state.selects = [[{ ...awaiting(), status: "payment_submitted" }]]
		await expect(service.enpUpdateFee(ENP, { id: "req-1", feePhp: 900 })).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		state.selects = [[awaiting()]]
		await expect(service.enpUpdateFee(ENP, { id: "req-1", feePhp: 0 })).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
		expect(state.updates).toEqual([])
	})

	it("is only for the addressed ENP", async () => {
		const { service } = makeService()
		state.selects = [[awaiting()]]
		await expect(service.enpUpdateFee(CLIENT, { id: "req-1", feePhp: 900 })).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		state.selects = [[awaiting()]]
		await expect(service.enpUpdateFee(SUPER, { id: "req-1", feePhp: 900 })).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
	})
})

describe("NotarialRequestsService released copy", () => {
	async function sealedPdf(pages: number): Promise<Buffer> {
		const { PDFDocument } = await import("pdf-lib")
		const doc = await PDFDocument.create()
		for (let i = 0; i < pages; i++) doc.addPage([300, 300])
		return Buffer.from(await doc.save())
	}

	function fakeRes() {
		const sent: { body: Buffer | null; headers: Record<string, string> } = { body: null, headers: {} }
		const res = {
			setHeader: (k: string, v: string) => {
				sent.headers[k] = v
				return res
			},
			status: () => res,
			send: (b: Buffer) => {
				sent.body = b
				return res
			},
		}
		return { res: res as never, sent }
	}

	const approvalNotice = {
		dateOfApproval: "December 8, 2026",
		referenceNo: "CTC-20261207-ABCDEF",
		requester: { name: "Juan Dela Cruz", address: "Albay", email: "juan@example.com" },
		dateOfRequest: "December 7, 2026",
		record: {
			enpName: "Atty. Maria Santos",
			commissionNo: "ENP-2026-01",
			dateOfNotarization: "April 10, 2026",
			documentType: "Affidavit of Loss",
			principals: "Pedro Penduko",
			enbEntryNo: "2026-0042",
		},
		commissionResult: "valid",
		commissionValidFrom: "",
		commissionValidTo: "",
		recordResults: ["reflected"],
		releaseItems: ["notarized_document"],
		releaseOther: "",
		modeOfRelease: "Email",
		dateOfRelease: "December 8, 2026",
		enpSignatory: { name: "Atty. Maria Santos", address: "Legazpi City", email: "maria@example.com" },
		attachments: ["Copy of the electronically notarized document"],
	}

	const approvedRow = () =>
		requestRow({
			status: "approved_released",
			enpDecision: "agreed",
			release: {
				modeOfRelease: "Email",
				dateOfRelease: "December 8, 2026",
				items: ["notarized_document"],
				other: "",
			},
			notices: { approval: approvalNotice },
			enpSignature: ENP_SIGNATURE,
		})

	it("gives the client ONE PDF: the Approval letter first, then the sealed notarized copy", async () => {
		const { service, registry } = makeService()
		const sealed = await sealedPdf(3)
		registry.streamActNotarizedPdf.mockImplementation(async (...args: unknown[]) => {
			;(args[2] as { status: (n: number) => { send: (b: Buffer) => void } }).status(200).send(sealed)
		})
		state.selects = [[approvedRow()]]
		const { res, sent } = fakeRes()
		await service.streamReleasedCopy(CLIENT, "req-1", res, { download: true })
		const { PDFDocument } = await import("pdf-lib")
		const merged = await PDFDocument.load(sent.body!)
		expect(merged.getPageCount()).toBe(1 + 3) // approval letter (1 page here) + sealed (3)
		expect(sent.headers["Content-Type"]).toBe("application/pdf")
		expect(sent.headers["Content-Disposition"]).toContain("Approved-CTC-CTC-20261207-ABCDEF.pdf")
		expect(registry.streamActNotarizedPdf).toHaveBeenCalledTimes(1)
	})

	it("is just the Approval letter when no record copy was ticked", async () => {
		const { service, registry } = makeService()
		const row = approvedRow() as { release: { items: string[] } }
		row.release.items = ["enb_entry"]
		state.selects = [[row]]
		const { res, sent } = fakeRes()
		await service.streamReleasedCopy(CLIENT, "req-1", res)
		const { PDFDocument } = await import("pdf-lib")
		expect((await PDFDocument.load(sent.body!)).getPageCount()).toBe(1)
		expect(registry.streamActNotarizedPdf).not.toHaveBeenCalled()
	})

	it("emails the client the same merged PDF on approval", async () => {
		const { service, email, registry } = makeService()
		const sealed = await sealedPdf(2)
		registry.streamActNotarizedPdf.mockImplementation(async (...args: unknown[]) => {
			;(args[2] as { status: (n: number) => { send: (b: Buffer) => void } }).status(200).send(sealed)
		})
		const row = requestRow({
			status: "paid_awaiting_admin",
			enpDecision: "agreed",
			enpDecidedAt: new Date(),
			enpVerification: {
				commissionResult: "valid",
				recordResults: ["reflected"],
				releaseItems: ["notarized_document"],
				releaseOther: "",
			},
			paidAt: new Date(),
			enpSignature: ENP_SIGNATURE,
			enpSignedByUserId: "enp-1",
		})
		state.selects = [
			[row],
			[
				{ id: "client-1", email: "juan@example.com" },
				{ id: "enp-1", email: "maria@example.com" },
			],
		]
		state.updateBase = row
		await service.adminApprove(SUPER, { id: "req-1", modeOfRelease: "Email" })
		const calls = email.sendTransactional.mock.calls as unknown as Array<
			[string, string, unknown, { attachments: Array<{ filename: string; content: Buffer }> }]
		>
		const clientCall = calls.find(c => c[1] === "notarial_ctc_approved_client")!
		const enpCall = calls.find(c => c[1] === "notarial_ctc_approved_enp")!
		const { PDFDocument } = await import("pdf-lib")
		expect(clientCall[3].attachments[0]!.filename).toBe("Approved-CTC-CTC-20261207-ABCDEF.pdf")
		expect((await PDFDocument.load(clientCall[3].attachments[0]!.content)).getPageCount()).toBe(1 + 2)
		// The ENP keeps getting the letter alone.
		expect((await PDFDocument.load(enpCall[3].attachments[0]!.content)).getPageCount()).toBe(1)
	})
})

describe("NotarialRequestsService final approval gate", () => {
	it("lets only the super admin approve", async () => {
		const { service } = makeService()
		state.selects = [[requestRow({ status: "paid_awaiting_admin", enpDecision: "agreed" })]]
		await expect(
			service.adminApprove(ENP, { id: "req-1", modeOfRelease: "Email" })
		).rejects.toMatchObject({ code: "FORBIDDEN" })
		expect(state.updates).toEqual([])
	})

	it("refuses approval before the payment is confirmed", async () => {
		const { service } = makeService()
		state.selects = [[requestRow({ status: "enp_agreed_awaiting_payment", enpDecision: "agreed" })]]
		await expect(
			service.adminApprove(SUPER, { id: "req-1", modeOfRelease: "Email" })
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(state.updates).toEqual([])
	})

	it("approves a paid, agreed request and issues the Notice of Approval signed by the ENP", async () => {
		const { service, email } = makeService()
		const row = requestRow({
			status: "paid_awaiting_admin",
			enpDecision: "agreed",
			enpDecidedAt: new Date(),
			enpVerification: {
				commissionResult: "valid",
				recordResults: ["reflected"],
				releaseItems: ["notarized_document"],
				releaseOther: "",
			},
			paidAt: new Date(),
			enpSignature: ENP_SIGNATURE,
			enpSignedByUserId: "enp-1",
		})
		state.selects = [
			[row],
			[
				{ id: "client-1", email: "juan@example.com" },
				{ id: "enp-1", email: "maria@example.com" },
			],
		]
		state.updateBase = row
		await service.adminApprove(SUPER, { id: "req-1", modeOfRelease: "Email" })
		expect(state.updates[0]).toMatchObject({
			status: "approved_released",
			adminDecision: "approved",
		})
		// Signed by the ENP (their Agree signature), not by the approving super admin.
		const notices = state.updates[0]!.notices as {
			approval: { enpSignatory: { name: string; address: string; email: string } }
		}
		expect(notices.approval.enpSignatory).toEqual({
			name: "Atty. Maria Santos",
			address: "Legazpi City",
			email: "maria@example.com",
		})
		expect(state.updates[0]).not.toHaveProperty("adminSignature")
		expect(email.sendTransactional).toHaveBeenCalled()
	})

	it("debits 1 Qredit from the ENP on approval, records it, and shows it to the admin but not the client", async () => {
		const { service, tokens } = makeService()
		const row = requestRow({
			status: "paid_awaiting_admin",
			enpDecision: "agreed",
			enpDecidedAt: new Date(),
			feePhp: 750,
			enpVerification: {
				commissionResult: "valid",
				recordResults: [],
				releaseItems: ["notarized_document"],
				releaseOther: "",
			},
			paidAt: new Date(),
			enpSignature: ENP_SIGNATURE,
		})
		state.selects = [[row], []]
		state.updateBase = row
		const detail = await service.adminApprove(SUPER, { id: "req-1", modeOfRelease: "Email" })
		expect(tokens.chargeEnpNotarialRequestProcessing).toHaveBeenCalledTimes(1)
		expect(tokens.chargeEnpNotarialRequestProcessing).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "enp-1",
				requestId: "req-1",
				referenceNo: "CTC-20261207-ABCDEF",
				metadata: { source: "notarial_requests_ctc", outcome: "approved" },
			})
		)
		const notices = state.updates[0]!.notices as { qredit: { qredits: number; outcome: string } }
		expect(notices.qredit).toMatchObject({ qredits: 1, outcome: "approved" })
		const history = state.updates[0]!.history as Array<{ note: string | null }>
		expect(history.at(-1)?.note).toMatch(/1 Qredit debited from the ENP/)
		expect(detail.qredit).toMatchObject({ qredits: 1, outcome: "approved" })
		expect(detail.qredit?.chargedAt).toEqual(expect.any(String))

		state.selects = [
			[
				{
					...row,
					status: "approved_released",
					notices: state.updates[0]!.notices,
					history: state.updates[0]!.history,
				},
			],
		]
		const forClient = await service.get(CLIENT, "req-1")
		expect(forClient.qredit).toBeNull()
		expect(forClient.history.every(h => h.note === null)).toBe(true)
	})

	it("debits 1 Qredit from the ENP on decline too", async () => {
		const { service, tokens } = makeService()
		const row = requestRow({
			status: "enp_disagreed",
			enpDecision: "disagreed",
			enpReasons: ["no_matching_records"],
			enpDecidedAt: new Date(),
		})
		state.selects = [[row], []]
		state.updateBase = row
		const detail = await service.adminDecline(SUPER, {
			id: "req-1",
			explanation: "No matching record.",
		} as never)
		expect(tokens.chargeEnpNotarialRequestProcessing).toHaveBeenCalledTimes(1)
		expect(tokens.chargeEnpNotarialRequestProcessing).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: "enp-1",
				requestId: "req-1",
				metadata: { source: "notarial_requests_ctc", outcome: "declined" },
			})
		)
		expect(detail.qredit).toMatchObject({ qredits: 1, outcome: "declined" })
	})

	it("fails the admin action with a clear message when the ENP cannot cover the Qredit, saving nothing", async () => {
		const { service, tokens } = makeService()
		tokens.chargeEnpNotarialRequestProcessing.mockRejectedValue(
			Object.assign(new Error("charge refused"), { code: "BAD_REQUEST" })
		)
		state.selects = [
			[
				requestRow({
					status: "paid_awaiting_admin",
					enpDecision: "agreed",
					paidAt: new Date(),
				}),
			],
		]
		await expect(
			service.adminApprove(SUPER, { id: "req-1", modeOfRelease: "Email" })
		).rejects.toThrow("charge refused")
		expect(state.updates).toEqual([])
		// The refusal text handed to the Qredit service names the ENP and says nothing changed.
		const arg = tokens.chargeEnpNotarialRequestProcessing.mock.calls[0]![0] as {
			messages: { insufficient: string; postpaidLimit: string }
		}
		expect(arg.messages.insufficient).toMatch(/Atty\. Maria Santos does not have 1 Qredit/)
		expect(arg.messages.insufficient).toMatch(/request was not changed/)
		expect(arg.messages.postpaidLimit).toMatch(/postpaid Qredit limit/)
	})

	it("charges exactly once: a second final decision hits the status guard and the ledger key is the request id", async () => {
		const { service, tokens } = makeService()
		const row = requestRow({
			status: "enp_disagreed",
			enpDecision: "disagreed",
			enpReasons: ["no_matching_records"],
			enpDecidedAt: new Date(),
		})
		state.selects = [[row], []]
		state.updateBase = row
		await service.adminDecline(SUPER, { id: "req-1", explanation: "No." } as never)
		// The request is now declined; approving or declining it again is refused before any charge.
		state.updateBase = null
		state.selects = [[{ ...row, status: "declined" }], [{ ...row, status: "declined" }]]
		await expect(
			service.adminDecline(SUPER, { id: "req-1", explanation: "Again." } as never)
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		await expect(
			service.adminApprove(SUPER, { id: "req-1", modeOfRelease: "Email" })
		).rejects.toMatchObject({ code: "BAD_REQUEST" })
		expect(tokens.chargeEnpNotarialRequestProcessing).toHaveBeenCalledTimes(1)
	})

	it("lets the super admin decline a request the ENP disagreed with, using the ENP's reasons", async () => {
		const { service } = makeService()
		const row = requestRow({
			status: "enp_disagreed",
			enpDecision: "disagreed",
			enpReasons: ["no_matching_records"],
			enpDecidedAt: new Date(),
		})
		state.selects = [[row], []]
		state.updateBase = row
		await service.adminDecline(SUPER, {
			id: "req-1",
			explanation: "No matching record.",
		} as never)
		const notices = state.updates[0]!.notices as { denial: { reasons: string[] } }
		expect(notices.denial.reasons).toEqual(["no_matching_records"])
	})
})
