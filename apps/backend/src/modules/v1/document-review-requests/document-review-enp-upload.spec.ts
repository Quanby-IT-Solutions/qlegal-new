import {
	appointments,
	clientProfiles,
	documentReviewRequestFiles,
	documentReviewRequests,
	enpProfiles,
	fileObjects,
} from "@repo/db/schema"

import {
	assertSameFirmOrIndependent,
	firmSubOrgIdForEnpUser,
} from "@/modules/v1/sub-orgs/lib/firm-scope"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

type Row = Record<string, unknown>

const state: {
	selectByTable: Map<unknown, Row[]>
	inserts: Array<{ table: unknown; values: unknown }>
	updates: Array<{ table: unknown; values: Row }>
	deletes: unknown[]
	reviewRow: Row
} = { selectByTable: new Map(), inserts: [], updates: [], deletes: [], reviewRow: {} }

function chain(result: () => unknown, onFrom?: (table: unknown) => void) {
	const node: Record<string, unknown> = {}
	for (const key of ["where", "limit", "set", "returning", "orderBy", "innerJoin"]) {
		node[key] = jest.fn(() => node)
	}
	node.from = jest.fn((table: unknown) => {
		onFrom?.(table)
		return node
	})
	node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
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
		select: jest.fn(() => {
			let table: unknown
			return chain(
				() => state.selectByTable.get(table) ?? [],
				t => {
					table = t
				}
			)
		}),
		insert: jest.fn((table: unknown) => {
			let values: unknown
			const node = chain(() => {
				state.inserts.push({ table, values })
				return table === documentReviewRequests ? [{ ...state.reviewRow, ...(values as Row) }] : []
			})
			node.values = jest.fn((v: unknown) => {
				values = v
				return node
			})
			return node
		}),
		update: jest.fn((table: unknown) => {
			let values: Row = {}
			const node = chain(() => {
				state.updates.push({ table, values })
				return table === documentReviewRequests ? [{ ...state.reviewRow, ...values }] : []
			})
			node.set = jest.fn((v: Row) => {
				values = v
				return node
			})
			return node
		}),
		delete: jest.fn((table: unknown) =>
			chain(() => {
				state.deletes.push(table)
				return []
			})
		),
	},
}))

const mockKyc = jest.fn()
const mockGovId = jest.fn()
const mockCanUpload = jest.fn()

jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: (...args: unknown[]) => mockKyc(...args),
}))
jest.mock("../auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: (...args: unknown[]) => mockGovId(...args),
}))
jest.mock("../auth-profile/lib/assert-enp-commission-active", () => ({
	assertEnpCommissionAllowsNotarialActs: jest.fn(async () => ({ ok: true })),
}))
jest.mock("../platform-modules/lib/notarize-module", () => ({
	assertNotarizeModuleEnabled: jest.fn(async () => undefined),
}))
jest.mock("../secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(async () => true),
	secretaryCanViewForEnp: jest.fn(async () => false),
}))
jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	...jest.requireActual("@/modules/v1/sub-orgs/lib/firm-scope"),
	firmSubOrgIdForEnpUser: jest.fn(async () => null),
	assertSameFirmOrIndependent: jest.fn(async () => undefined),
	resolveEnpInitiatedPoolWorkspace: jest.fn(async () => null),
}))
jest.mock("./lib/enp-clients.js", () => ({
	listEnpClients: jest.fn(async () => []),
	enpCanUploadForClient: (...args: unknown[]) => mockCanUpload(...args),
}))

const enpCtx = { userId: "enp-1", activeContext: "personal" as const } as never
const enpFirmCtx = {
	userId: "enp-1",
	activeContext: "firm" as const,
	activeSubOrgId: "firm-ws-1",
} as never
const mockedFirmSubOrgIdForEnpUser = firmSubOrgIdForEnpUser as jest.MockedFunction<
	typeof firmSubOrgIdForEnpUser
>

const input = {
	clientUserId: "client-1",
	title: "Affidavit of loss",
	note: "Ready for signing",
	sessionMode: "remote" as const,
	documents: [
		{ fileObjectId: "file-1", displayName: "Affidavit.pdf" },
		{ fileObjectId: "file-1", displayName: "Affidavit.pdf" },
	],
	quoteProposedSlots: [],
	paymentChannel: "altpaynet" as const,
	lineItems: [
		{
			fileObjectId: "file-1",
			notarizationType: "jurat",
			feePhp: 500,
			edstCount: 1,
			edstAmountPhp: 30,
			edstAtcCode: "DS200",
		},
	],
}

function makeService() {
	const events = {
		emitToUser: jest.fn(),
		connectedUserIds: jest.fn(async () => new Set<string>()),
		onUserSocketConnected: jest.fn(),
	}
	const quoteEinvoice = { supersedeOpen: jest.fn(async () => undefined) }
	const quoteExternalPayment = { supersedeOpen: jest.fn(async () => undefined) }
	const quotePaymongo = { supersedeOpen: jest.fn(async () => undefined) }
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
	const internals = service as unknown as Record<
		| "userIsCertifiedEnp"
		| "assertClientUploadFiles"
		| "assertFreshEnpUploadsForClient"
		| "sendQuote"
		| "notifySecretaryUsersForEnp"
		| "shapeMany"
		| "releaseUploadToOpenPool",
		jest.Mock
	>
	internals.userIsCertifiedEnp = jest.fn(async () => true)
	internals.assertClientUploadFiles = jest.fn(async () => undefined)
	internals.assertFreshEnpUploadsForClient = jest.fn(async () => undefined)
	internals.sendQuote = jest.fn(async (_ctx: unknown, args: { id: string }) => ({
		id: args.id,
		status: "quote_sent",
	}))
	internals.notifySecretaryUsersForEnp = jest.fn()
	internals.shapeMany = jest.fn(async (rows: unknown[]) => rows)
	internals.releaseUploadToOpenPool = jest.fn()
	return { service, events, internals, quoteEinvoice, quoteExternalPayment }
}

beforeEach(() => {
	state.selectByTable = new Map()
	state.inserts = []
	state.updates = []
	state.deletes = []
	state.reviewRow = { id: "rev-new" }
	mockKyc.mockResolvedValue({ ok: true })
	mockGovId.mockResolvedValue({ ok: true })
	mockCanUpload.mockResolvedValue(true)
	mockedFirmSubOrgIdForEnpUser.mockResolvedValue(null)
})

describe("DocumentReviewRequestsService.createByEnpWithQuote", () => {
	it("creates an ENP-initiated pending request, attaches files once, and sends the quote", async () => {
		const { service, internals } = makeService()

		const result = await service.createByEnpWithQuote(enpCtx, input as never)

		const reviewInsert = state.inserts.find(i => i.table === documentReviewRequests)
		expect(reviewInsert?.values).toMatchObject({
			clientUserId: "client-1",
			enpUserId: "enp-1",
			workspaceSubOrgId: null,
			status: "pending",
			initiatedBy: "enp",
			appointmentPurpose: "notarization",
			title: "Affidavit of loss",
			note: "Ready for signing",
			notarizationType: "jurat",
		})
		const fileInsert = state.inserts.find(i => i.table === documentReviewRequestFiles)
		expect(fileInsert?.values).toEqual([
			expect.objectContaining({
				reviewRequestId: "rev-new",
				fileObjectId: "file-1",
				displayName: "Affidavit.pdf",
				sortOrder: 0,
				purposeOfNotarization: null,
				notarizationType: null,
			}),
		])
		expect(internals.assertClientUploadFiles).toHaveBeenCalledWith(
			"client-1",
			["file-1"],
			expect.objectContaining({ maxBytes: expect.any(Number) })
		)
		expect(internals.assertFreshEnpUploadsForClient).toHaveBeenCalledWith("enp-1", ["file-1"])
		expect(assertSameFirmOrIndependent).not.toHaveBeenCalled()
		expect(internals.sendQuote).toHaveBeenCalledWith(
			enpCtx,
			expect.objectContaining({
				id: "rev-new",
				paymentChannel: "altpaynet",
				lineItems: input.lineItems,
				secretaryName: "",
				secretaryPhone: "",
			})
		)
		// Client/ENP quote emails come from sendQuote → notifyQuoteSent.
		expect(result).toMatchObject({ id: "rev-new", status: "quote_sent" })
	})

	it("stamps personal activeSubOrgId when the ENP uploads from personal workspace", async () => {
		const { service } = makeService()
		mockedFirmSubOrgIdForEnpUser.mockResolvedValue("firm-ws-1")
		const personalCtx = {
			userId: "enp-1",
			activeContext: "personal" as const,
			activeSubOrgId: "enp-personal-ws",
		} as never

		await service.createByEnpWithQuote(personalCtx, input as never)

		const reviewInsert = state.inserts.find(i => i.table === documentReviewRequests)
		expect(reviewInsert?.values).toMatchObject({
			workspaceSubOrgId: "enp-personal-ws",
		})
		expect(mockedFirmSubOrgIdForEnpUser).not.toHaveBeenCalled()
	})

	it("stamps the firm workspace when the ENP uploads from firm context", async () => {
		const { service } = makeService()
		mockedFirmSubOrgIdForEnpUser.mockResolvedValue("firm-ws-fallback")

		await service.createByEnpWithQuote(enpFirmCtx, input as never)

		const reviewInsert = state.inserts.find(i => i.table === documentReviewRequests)
		expect(reviewInsert?.values).toMatchObject({
			workspaceSubOrgId: "firm-ws-1",
		})
		expect(mockedFirmSubOrgIdForEnpUser).not.toHaveBeenCalled()
	})

	it("falls back to firmSubOrgIdForEnpUser when firm context has no activeSubOrgId", async () => {
		const { service } = makeService()
		mockedFirmSubOrgIdForEnpUser.mockResolvedValue("firm-ws-fallback")
		const firmCtxNoSubOrg = {
			userId: "enp-1",
			activeContext: "firm" as const,
		} as never

		await service.createByEnpWithQuote(firmCtxNoSubOrg, input as never)

		const reviewInsert = state.inserts.find(i => i.table === documentReviewRequests)
		expect(reviewInsert?.values).toMatchObject({
			workspaceSubOrgId: "firm-ws-fallback",
		})
		expect(mockedFirmSubOrgIdForEnpUser).toHaveBeenCalledWith("enp-1")
	})

	it("persists Upload a Document metadata from the ENP on-behalf form", async () => {
		const { service } = makeService()
		const signingDetails = {
			mode: "live" as const,
			partyStructure: "individual" as const,
			principalCapacity: "individual" as const,
			parties: [
				{
					partyIndex: 0,
					name: "Client One",
					signingStatus: "to_sign" as const,
					signedAt: null,
					signedLocation: null,
				},
			],
		}

		await service.createByEnpWithQuote(enpCtx, {
			...input,
			documents: [
				{
					fileObjectId: "file-1",
					displayName: "Affidavit.pdf",
					documentType: "Affidavit of Loss",
					phDocumentType: "affidavit",
					purposeOfNotarization: "Insurance claim",
					notarizationType: "jurat",
					signingDetails,
				},
			],
		} as never)

		const fileInsert = state.inserts.find(i => i.table === documentReviewRequestFiles)
		expect(fileInsert?.values).toEqual([
			expect.objectContaining({
				fileObjectId: "file-1",
				documentType: "Affidavit of Loss",
				phDocumentType: "affidavit",
				clientDocumentType: "Affidavit of Loss",
				purposeOfNotarization: "Insurance claim",
				notarizationType: "jurat",
				clientSigningMode: "live",
				clientSigningDetails: expect.objectContaining({
					mode: "live",
					partyStructure: "individual",
				}),
			}),
		])
		const reviewInsert = state.inserts.find(i => i.table === documentReviewRequests)
		expect(reviewInsert?.values).toMatchObject({
			notarizationType: "jurat",
		})
	})

	it("refuses clients that are not registered client accounts", async () => {
		mockCanUpload.mockResolvedValue(false)
		const { service } = makeService()

		await expect(service.createByEnpWithQuote(enpCtx, input as never)).rejects.toThrow(
			"You can only upload for a registered client account"
		)
		expect(state.inserts).toHaveLength(0)
	})

	it("refuses uploading for yourself", async () => {
		const { service } = makeService()

		await expect(
			service.createByEnpWithQuote(enpCtx, { ...input, clientUserId: "enp-1" } as never)
		).rejects.toThrow("You cannot upload a document for yourself")
	})

	it("explains when the client is not notarizable yet", async () => {
		mockKyc.mockImplementation(async (_userId: string, role: string) =>
			role === "client" ? { ok: false, detail: "Identity verification is pending" } : { ok: true }
		)
		const { service } = makeService()

		await expect(service.createByEnpWithQuote(enpCtx, input as never)).rejects.toThrow(
			"This client cannot be notarized yet: Identity verification is pending"
		)
		expect(state.inserts).toHaveLength(0)
	})

	it("drops the draft and skips the email when the quote cannot be sent", async () => {
		const { service, internals } = makeService()
		internals.sendQuote.mockRejectedValue(new Error("Insufficient Qredits"))

		await expect(service.createByEnpWithQuote(enpCtx, input as never)).rejects.toThrow(
			"Insufficient Qredits"
		)
		expect(state.deletes).toEqual([documentReviewRequests])
		expect(internals.sendQuote).toHaveBeenCalled()
	})

	it("rejects non-ENPs", async () => {
		const { service, internals } = makeService()
		internals.userIsCertifiedEnp.mockResolvedValue(false)

		await expect(service.createByEnpWithQuote(enpCtx, input as never)).rejects.toThrow(
			"Only certified Electronic Notaries can upload documents for clients"
		)
	})
})

describe("DocumentReviewRequestsService.assertFreshEnpUploadsForClient", () => {
	function check(service: DocumentReviewRequestsService, fileIds: string[]) {
		const fn = (
			service as unknown as {
				assertFreshEnpUploadsForClient: (enpUserId: string, ids: string[]) => Promise<void>
			}
		).assertFreshEnpUploadsForClient
		return fn.call(service, "enp-1", fileIds)
	}

	function realService() {
		const { service } = makeService()
		delete (service as unknown as Record<string, unknown>).assertFreshEnpUploadsForClient
		return service
	}

	it("accepts files just uploaded under the ENP", async () => {
		state.selectByTable.set(enpProfiles, [{ subOrgId: "org-enp" }])
		state.selectByTable.set(fileObjects, [{ id: "file-1" }])
		await expect(check(realService(), ["file-1"])).resolves.toBeUndefined()
	})

	it("rejects client files that were not uploaded through the ENP", async () => {
		state.selectByTable.set(enpProfiles, [{ subOrgId: "org-enp" }])
		state.selectByTable.set(fileObjects, [])
		await expect(check(realService(), ["file-1"])).rejects.toThrow(
			"Upload the documents again from this dialog before sending"
		)
	})

	it("rejects files already attached to another request", async () => {
		state.selectByTable.set(enpProfiles, [{ subOrgId: "org-enp" }])
		state.selectByTable.set(fileObjects, [{ id: "file-1" }])
		state.selectByTable.set(documentReviewRequestFiles, [{ id: "file-1" }])
		await expect(check(realService(), ["file-1"])).rejects.toThrow(
			"A document is already attached to another request"
		)
	})
})

describe("declining an ENP-initiated quote", () => {
	const quotedRow = {
		id: "rev-1",
		clientUserId: "client-1",
		enpUserId: "enp-1",
		status: "quote_sent",
		initiatedBy: "enp",
		quoteAppointmentId: "appt-1",
	}

	it("closes the request, voids the payment links, and never reopens it to the pool", async () => {
		state.selectByTable.set(documentReviewRequests, [quotedRow])
		state.reviewRow = quotedRow
		const { service, events, internals, quoteEinvoice, quoteExternalPayment } = makeService()

		const result = await service.declineQuote({ userId: "client-1" } as never, {
			id: "rev-1",
			declineReason: "  Fee too high  ",
		})

		expect(internals.releaseUploadToOpenPool).not.toHaveBeenCalled()
		const apptUpdate = state.updates.find(u => u.table === appointments)
		expect(apptUpdate?.values).toMatchObject({ status: "cancelled", declineReason: "Fee too high" })
		expect(quoteEinvoice.supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "appt-1" },
			"Fee too high"
		)
		expect(quoteExternalPayment.supersedeOpen).toHaveBeenCalledWith("appt-1", "Fee too high")
		const reviewUpdate = state.updates.find(u => u.table === documentReviewRequests)
		expect(reviewUpdate?.values).toMatchObject({
			status: "declined",
			declineReason: "Fee too high",
		})
		const payload = { reviewRequestId: "rev-1", status: "declined" }
		expect(events.emitToUser).toHaveBeenCalledWith("client-1", "document-review:updated", payload)
		expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "document-review:updated", payload)
		expect(result).toMatchObject({ status: "declined" })
	})

	it("still releases client-initiated uploads back to the pool", async () => {
		const clientRow = { ...quotedRow, initiatedBy: "client" }
		state.selectByTable.set(documentReviewRequests, [clientRow])
		const { service, internals } = makeService()
		internals.releaseUploadToOpenPool.mockResolvedValue({ ...clientRow, status: "open" })

		await service.declineQuote({ userId: "client-1" } as never, {
			id: "rev-1",
			declineReason: "Changed my mind",
		})

		expect(internals.releaseUploadToOpenPool).toHaveBeenCalled()
		expect(state.updates.find(u => u.table === documentReviewRequests)).toBeUndefined()
	})

	it("closes a direct booking as declined instead of returning it to the pool", async () => {
		const clientRow = {
			...quotedRow,
			initiatedBy: "client",
			directEnpUserId: "enp-1",
		}
		state.selectByTable.set(documentReviewRequests, [clientRow])
		state.reviewRow = clientRow
		const { service, events, internals } = makeService()

		const result = await service.declineQuote({ userId: "client-1" } as never, {
			id: "rev-1",
			declineReason: "Changed my mind",
		})

		expect(internals.releaseUploadToOpenPool).not.toHaveBeenCalled()
		const reviewUpdate = state.updates.find(u => u.table === documentReviewRequests)
		expect(reviewUpdate?.values).toMatchObject({ status: "declined" })
		expect(reviewUpdate?.values).not.toHaveProperty("enpUserId")
		expect(reviewUpdate?.values).not.toHaveProperty("directEnpUserId")
		expect(events.emitToUser).toHaveBeenCalledWith(
			"client-1",
			"document-review:updated",
			expect.objectContaining({ status: "declined" })
		)
		expect(internals.notifySecretaryUsersForEnp).toHaveBeenCalledWith(
			"enp-1",
			"document-review:updated",
			expect.objectContaining({ status: "declined" })
		)
		expect(result).toMatchObject({ status: "declined" })
	})
})

describe("secretary createOnBehalfOfClient direct booking", () => {
	it("stamps client acceptance and the targeted ENP", async () => {
		state.selectByTable.set(clientProfiles, [{ userId: "client-1" }])
		state.selectByTable.set(enpProfiles, [
			{ userId: "enp-1", certificateStatus: "certified", kind: "enp" },
		])
		const { service } = makeService()

		await service.createOnBehalfOfClient(
			{ userId: "secretary-1" } as never,
			{
				clientUserId: "client-1",
				enpId: "enp-1",
				title: "Affidavit of loss",
				sessionMode: "remote",
				documents: [{ fileObjectId: "file-1", displayName: "Affidavit.pdf" }],
			} as never
		)

		expect(assertSameFirmOrIndependent).toHaveBeenCalledWith("client-1", "enp-1", {
			clientActiveContext: "firm",
		})
		const reviewInsert = state.inserts.find(insert => insert.table === documentReviewRequests)
		expect(reviewInsert?.values).toMatchObject({
			clientUserId: "client-1",
			enpUserId: "enp-1",
			status: "pending",
			directEnpUserId: "enp-1",
			clientAcceptedEnpAt: expect.any(Date),
		})
	})

	it("refuses a notarization booking aimed at a lawyer, and writes nothing", async () => {
		state.selectByTable.set(clientProfiles, [{ userId: "client-1" }])
		state.selectByTable.set(enpProfiles, [
			{ userId: "lawyer-1", certificateStatus: "certified", kind: "lawyer" },
		])
		const { service } = makeService()

		await expect(
			service.createOnBehalfOfClient(
				{ userId: "secretary-1" } as never,
				{
					clientUserId: "client-1",
					enpId: "lawyer-1",
					title: "Affidavit of loss",
					sessionMode: "remote",
					documents: [{ fileObjectId: "file-1", displayName: "Affidavit.pdf" }],
				} as never
			)
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringContaining("consultations only"),
		})

		expect(state.inserts.find(insert => insert.table === documentReviewRequests)).toBeUndefined()
	})

	it("marks a secretary booking as rejected on ENP decline instead of returning it to the pool", async () => {
		const row = {
			id: "rev-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			status: "pending",
			initiatedBy: "client",
			directEnpUserId: "enp-1",
			title: "Affidavit",
		}
		state.selectByTable.set(documentReviewRequests, [row])
		state.reviewRow = row
		const { service, internals } = makeService()

		const result = await service.reject({ userId: "enp-1" } as never, "rev-1", "Cannot proceed")

		expect(internals.releaseUploadToOpenPool).not.toHaveBeenCalled()
		const reviewUpdate = state.updates.find(update => update.table === documentReviewRequests)
		expect(reviewUpdate?.values).toMatchObject({ status: "rejected" })
		expect(result).toMatchObject({ status: "rejected" })
	})

	it("cancels a secretary booking when the client withdraws it", async () => {
		const row = {
			id: "rev-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			status: "pending",
			initiatedBy: "client",
			directEnpUserId: "enp-1",
			title: "Affidavit",
		}
		state.selectByTable.set(documentReviewRequests, [row])
		state.reviewRow = row
		const { service, internals } = makeService()

		const result = await service.cancel({ userId: "client-1" } as never, "rev-1")

		expect(internals.releaseUploadToOpenPool).not.toHaveBeenCalled()
		expect(
			state.updates.find(update => update.table === documentReviewRequests)?.values
		).toMatchObject({
			status: "cancelled",
		})
		expect(result).toMatchObject({ status: "cancelled" })
	})

	it("still returns an open-pool upload to the pool when the ENP rejects it", async () => {
		const row = {
			id: "rev-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			status: "pending",
			initiatedBy: "client",
			directEnpUserId: null,
			title: "Affidavit",
		}
		state.selectByTable.set(documentReviewRequests, [row])
		state.reviewRow = row
		const { service, internals } = makeService()
		internals.releaseUploadToOpenPool.mockResolvedValue({ ...row, status: "open" })

		await service.reject({ userId: "enp-1" } as never, "rev-1", "Not my matter")

		expect(internals.releaseUploadToOpenPool).toHaveBeenCalled()
	})
})
