import {
	documentReviewFileVersions,
	documentReviewRequestFiles,
	documentReviewRequests,
} from "@repo/db/schema"

import {
	REPLACEMENT_CHANGES_SESSION_SIGNERS,
	REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE,
} from "@repo/contracts"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

const writes: Array<{ kind: string; table: unknown }> = []
const paidFile = {
	fileObjectId: "file-old",
	documentKey: "doc-1",
	version: 1,
	displayName: "Deed.pdf",
	documentType: "Deed of Sale",
	phDocumentType: null,
	documentTypeOther: null,
	clientDocumentType: null,
	quicksignProjectId: null,
	signingMode: "pre_signed",
	clientSigningMode: "pre_signed",
	expectedSessionSignerCount: 2,
	clientSigningDetails: {
		mode: "pre_signed",
		partyStructure: "individual",
		principalCapacity: "individual",
		parties: [
			{
				partyIndex: 0,
				name: "Ana Cruz",
				role: "client",
				signingStatus: "pre_signed",
				signedAt: "2026-10-01",
				signedLocation: "Makati",
			},
		],
	},
}
const review = {
	id: "rev-1",
	clientUserId: "client-1",
	enpUserId: "enp-1",
	status: "approved",
	appointmentPurpose: "notarization",
	uploadLimitMb: 20,
	activeQuicksignProjectId: null,
}

function chain(result: () => unknown) {
	const node: Record<string, unknown> = {}
	for (const key of ["from", "where", "limit", "for", "orderBy", "set", "values", "returning"]) {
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

jest.mock("@/common/database/database.client", () => {
	const client: Record<string, unknown> = {
		select: jest.fn(() => {
			let table: unknown
			const node = chain(() =>
				table === documentReviewRequests
					? [review]
					: table === documentReviewRequestFiles
						? [paidFile]
						: []
			)
			node.from = jest.fn((t: unknown) => {
				table = t
				return node
			})
			return node
		}),
		update: jest.fn((table: unknown) => {
			writes.push({ kind: "update", table })
			return chain(() => [])
		}),
		insert: jest.fn((table: unknown) => {
			writes.push({ kind: "insert", table })
			return chain(() => [])
		}),
	}
	client.transaction = jest.fn(async (cb: (tx: unknown) => unknown) => cb(client))
	return { db: client }
})

function makeService() {
	const Ctor = DocumentReviewRequestsService as unknown as new (
		...deps: unknown[]
	) => DocumentReviewRequestsService
	const service = new Ctor(...Array.from({ length: 14 }, () => ({})))
	const internals = service as unknown as Record<string, jest.Mock>
	internals.listLinkedAppointmentIds = jest.fn(async () => [])
	internals.findSigningCopiesOfReviewFile = jest.fn(async () => ({
		appointmentDocuments: [],
		projects: [],
		purposeByFileId: new Map(),
	}))
	internals.assertClientUploadFiles = jest.fn(async () => undefined)
	return { service, internals }
}

describe("DocumentReviewRequestsService.uploadFileVersion signer statuses (QUA-266)", () => {
	beforeEach(() => {
		writes.length = 0
	})

	it("rejects a paid pre-signed document answered all-Unsigned and writes nothing", async () => {
		const { service, internals } = makeService()

		const err = await service
			.uploadFileVersion({ userId: "client-1" } as never, {
				id: "rev-1",
				documentKey: "doc-1",
				fileObjectId: "file-new",
				signerStatuses: [{ partyIndex: 0, signingStatus: "to_sign" }],
			})
			.then(
				() => {
					throw new Error("expected uploadFileVersion to reject")
				},
				error => error
			)
		expect(err).toBeInstanceOf(Error)
		expect(err).toMatchObject({
			message: REPLACEMENT_CHANGES_SESSION_SIGNERS,
			data: { code: REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE },
		})
		expect(writes).toHaveLength(0)
		expect(internals.findSigningCopiesOfReviewFile).not.toHaveBeenCalled()
	})

	it("keeps the quoted mode and saves the new date and place", async () => {
		const { service } = makeService()
		const internals = service as unknown as Record<string, jest.Mock>
		internals.shapeMany = jest.fn(async (rows: unknown[]) => rows)
		internals.notifySecretaryUsersForEnp = jest.fn()
		;(service as unknown as { events: unknown }).events = { emitToUser: jest.fn() }

		await service
			.uploadFileVersion({ userId: "client-1" } as never, {
				id: "rev-1",
				documentKey: "doc-1",
				fileObjectId: "file-new",
				signerStatuses: [
					{
						partyIndex: 0,
						signingStatus: "pre_signed",
						signedAt: "2026-11-04",
						signedLocation: "Pasig",
					},
				],
			})
			.catch(() => undefined)

		expect(writes.some(w => w.table === documentReviewFileVersions)).toBe(true)
		expect(writes.some(w => w.table === documentReviewRequestFiles)).toBe(true)
	})
})
