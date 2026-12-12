import {
	documentReviewOffers,
	documentReviewRequestFiles,
	documentReviewRequests,
} from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

type ReviewRow = {
	id: string
	clientUserId: string
	enpUserId: string | null
	directEnpUserId: string | null
	status: string
	appointmentPurpose: string | null
	uploadLimitMb: number
}

const state: {
	review: ReviewRow | null
	updates: Array<{ table: unknown; values: Record<string, unknown> }>
	withdrawnOffers: Array<{ enpUserId: string }>
} = { review: null, updates: [], withdrawnOffers: [] }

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
				if (table === documentReviewRequests) return state.review ? [state.review] : []
				return []
			})
			node.set = jest.fn((v: Record<string, unknown>) => {
				values = v
				return node
			})
			return node
		}),
	},
}))

const signedDetails = {
	mode: "pre_signed",
	partyStructure: "multiple",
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
		{
			partyIndex: 1,
			name: "Ben Reyes",
			role: "client",
			signingStatus: "pre_signed",
			signedAt: "2026-10-02",
			signedLocation: "Pasig",
		},
	],
}

let files: Array<Record<string, unknown>> = []
function resetFiles() {
	files = [
		{ fileObjectId: "file-old", displayName: "Affidavit.pdf", clientSigningDetails: null },
		{ fileObjectId: "file-other", displayName: "ID.pdf", clientSigningDetails: null },
	]
}

function makeService() {
	const events = {
		emitToUser: jest.fn(),
		connectedUserIds: jest.fn(async () => new Set<string>()),
		onUserSocketConnected: jest.fn(),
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
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never
	)
	const internals = service as unknown as Record<string, jest.Mock>
	internals.loadOrderedReviewFiles = jest.fn(async () => files)
	internals.assertClientUploadFiles = jest.fn(async () => undefined)
	internals.shapeMany = jest.fn(async (rows: unknown[]) => rows)
	internals.notifySecretaryUsersForEnp = jest.fn()
	return { service, events, internals }
}

const clientCtx = { userId: "client-1" } as never

function review(overrides: Partial<ReviewRow> = {}): ReviewRow {
	return {
		id: "rev-1",
		clientUserId: "client-1",
		enpUserId: null,
		directEnpUserId: null,
		status: "open",
		appointmentPurpose: "notarization",
		uploadLimitMb: 20,
		...overrides,
	}
}

const input = {
	id: "rev-1",
	previousFileObjectId: "file-old",
	fileObjectId: "file-new",
	displayName: "Affidavit-v2.pdf",
	signerStatuses: [] as Array<{
		partyIndex: number
		signingStatus: "pre_signed" | "to_sign"
		signedAt?: string | null
		signedLocation?: string | null
	}>,
}

describe("DocumentReviewRequestsService.replaceFile", () => {
	beforeEach(() => {
		state.review = null
		state.updates = []
		state.withdrawnOffers = []
		resetFiles()
	})

	it("swaps the file while waiting for a notary and withdraws stale marketplace offers", async () => {
		state.review = review({ status: "open" })
		state.withdrawnOffers = [{ enpUserId: "enp-offer" }]
		const { service, events, internals } = makeService()

		await service.replaceFile(clientCtx, input)

		expect(internals.assertClientUploadFiles).toHaveBeenCalledWith(
			"client-1",
			["file-other", "file-new"],
			expect.objectContaining({ skipTotalSizeLimit: false })
		)
		const fileUpdate = state.updates.find(u => u.table === documentReviewRequestFiles)
		expect(fileUpdate?.values).toMatchObject({
			fileObjectId: "file-new",
			displayName: "Affidavit-v2.pdf",
			feePhp: null,
			notarizationType: null,
		})
		const reviewUpdate = state.updates.find(u => u.table === documentReviewRequests)
		expect(reviewUpdate?.values.offersOpenUntil).toBeInstanceOf(Date)
		expect(events.emitToUser).toHaveBeenCalledWith("enp-offer", "document-review:updated", {
			reviewRequestId: "rev-1",
			status: "open",
		})
	})

	it("does not restart the quote-send timer when replacing on a direct ENP booking", async () => {
		state.review = review({
			status: "pending",
			enpUserId: "enp-1",
			directEnpUserId: "enp-1",
		})
		state.withdrawnOffers = [{ enpUserId: "enp-1" }]
		const { service } = makeService()

		await service.replaceFile(clientCtx, input)

		const reviewUpdate = state.updates.find(u => u.table === documentReviewRequests)
		expect(reviewUpdate?.values.offersOpenUntil).toBeNull()
	})

	it("allows replacing after the ENP approves but before a quote, and notifies that ENP", async () => {
		state.review = review({ status: "pending", enpUserId: "enp-1" })
		const { service, events, internals } = makeService()

		await service.replaceFile(clientCtx, input)

		expect(state.updates.find(u => u.table === documentReviewRequestFiles)).toBeDefined()
		expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "document-review:updated", {
			reviewRequestId: "rev-1",
			status: "pending",
		})
		expect(internals.notifySecretaryUsersForEnp).toHaveBeenCalledWith(
			"enp-1",
			"document-review:updated",
			expect.anything()
		)
	})

	it.each(["quote_sent", "approved", "cancelled"])(
		"rejects replacement once status is %s",
		async status => {
			state.review = review({ status, enpUserId: "enp-1" })
			const { service } = makeService()

			await expect(service.replaceFile(clientCtx, input)).rejects.toThrow(
				"Documents can only be changed before the notary sends a quote"
			)
			expect(state.updates).toHaveLength(0)
		}
	)

	it("rejects other users", async () => {
		state.review = review({ clientUserId: "someone-else" })
		const { service } = makeService()

		await expect(service.replaceFile(clientCtx, input)).rejects.toThrow(
			"Only the client can change these documents"
		)
	})

	it("rejects a file that is not part of the upload", async () => {
		state.review = review()
		const { service } = makeService()

		await expect(
			service.replaceFile(clientCtx, { ...input, previousFileObjectId: "nope" })
		).rejects.toThrow("That document is not part of this upload")
	})

	it("rejects a replacement that is already attached", async () => {
		state.review = review()
		const { service } = makeService()

		await expect(
			service.replaceFile(clientCtx, { ...input, fileObjectId: "file-other" })
		).rejects.toThrow("That file is already attached to this upload")
	})
})

describe("DocumentReviewRequestsService.replaceFile signer statuses (QUA-266)", () => {
	beforeEach(() => {
		state.review = review()
		state.updates = []
		state.withdrawnOffers = []
		resetFiles()
		files[0] = { ...files[0], documentType: "Deed of Sale", clientSigningDetails: signedDetails }
	})

	it("rejects the replacement until every signer is confirmed", async () => {
		const { service } = makeService()

		await expect(
			service.replaceFile(clientCtx, {
				...input,
				signerStatuses: [{ partyIndex: 0, signingStatus: "to_sign" }],
			})
		).rejects.toThrow("Confirm whether each signer has already signed the new document.")
		expect(state.updates).toHaveLength(0)
	})

	it("requires the date and place for a pre-signed signer", async () => {
		const { service } = makeService()

		await expect(
			service.replaceFile(clientCtx, {
				...input,
				signerStatuses: [
					{ partyIndex: 0, signingStatus: "pre_signed", signedAt: null, signedLocation: "Makati" },
					{ partyIndex: 1, signingStatus: "to_sign" },
				],
			})
		).rejects.toThrow("Enter the date Ana Cruz signed the new document.")
	})

	it("saves only the new statuses and drops the old signing facts", async () => {
		const { service } = makeService()

		await service.replaceFile(clientCtx, {
			...input,
			signerStatuses: [
				{
					partyIndex: 0,
					signingStatus: "pre_signed",
					signedAt: "2026-11-04",
					signedLocation: "Quezon City",
				},
				{ partyIndex: 1, signingStatus: "to_sign" },
			],
		})

		const fileUpdate = state.updates.find(u => u.table === documentReviewRequestFiles)
		const details = fileUpdate?.values.clientSigningDetails as typeof signedDetails
		expect(fileUpdate?.values).toMatchObject({ signingMode: "pre_signed" })
		expect(details.parties).toEqual([
			expect.objectContaining({
				partyIndex: 0,
				signingStatus: "pre_signed",
				signedAt: "2026-11-04",
				signedLocation: "Quezon City",
			}),
			expect.objectContaining({
				partyIndex: 1,
				signingStatus: "to_sign",
				signedAt: null,
				signedLocation: null,
			}),
		])
	})

	it("marks the file live when every signer is unsigned", async () => {
		const { service } = makeService()

		await service.replaceFile(clientCtx, {
			...input,
			signerStatuses: [
				{ partyIndex: 0, signingStatus: "to_sign" },
				{ partyIndex: 1, signingStatus: "to_sign" },
			],
		})

		const fileUpdate = state.updates.find(u => u.table === documentReviewRequestFiles)
		expect(fileUpdate?.values).toMatchObject({ signingMode: "live", clientSigningMode: "live" })
		expect((fileUpdate?.values.clientSigningDetails as { mode: string }).mode).toBe("live")
	})

	it("rejects a missing answer list with the readable message", async () => {
		const { service } = makeService()
		const { signerStatuses: _omit, ...withoutStatuses } = input
		void _omit

		await expect(service.replaceFile(clientCtx, withoutStatuses)).rejects.toThrow(
			"Confirm whether each signer has already signed the new document."
		)
		expect(state.updates).toHaveLength(0)
	})

	it("gives a pre-signed file replaced as all-Unsigned two seats, on the file and the request", async () => {
		files[0] = {
			...files[0],
			signingMode: "pre_signed",
			expectedSessionSignerCount: 1,
			clientSigningDetails: {
				...signedDetails,
				partyStructure: "individual",
				parties: [signedDetails.parties[0]],
			},
		}
		files[1] = { ...files[1], signingMode: "live", expectedSessionSignerCount: 2 }
		const { service } = makeService()

		await service.replaceFile(clientCtx, {
			...input,
			signerStatuses: [{ partyIndex: 0, signingStatus: "to_sign" }],
		})

		const fileUpdate = state.updates.find(u => u.table === documentReviewRequestFiles)
		expect(fileUpdate?.values).toMatchObject({
			signingMode: "live",
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
		})
		const reviewUpdate = state.updates.find(u => u.table === documentReviewRequests)
		expect(reviewUpdate?.values).toMatchObject({
			signingMode: "live",
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
		})
	})

	it("forces Unsigned when replacing a Jurat signed during the session", async () => {
		files[0] = { ...files[0], notarizationType: "jurat" }
		const { service } = makeService()

		await expect(
			service.replaceFile(clientCtx, {
				...input,
				signerStatuses: [
					{
						partyIndex: 0,
						signingStatus: "pre_signed",
						signedAt: "2026-11-04",
						signedLocation: "QC",
					},
					{ partyIndex: 1, signingStatus: "to_sign" },
				],
			})
		).rejects.toThrow("every signer must be Unsigned")
	})
})
