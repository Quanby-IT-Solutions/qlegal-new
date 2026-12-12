/**
 * RON-237: a principal may request a Certified True Copy of the same record any number of times,
 * but only one request per record may be open. The server refuses a second one while the first is
 * open, naming it, both when the letter is prefilled and when it is submitted.
 */
import { SignedService } from "./signed.service"

jest.mock("@/config/env.config", () => {
	const exports = {
		__esModule: true,
		env: new Proxy({} as Record<string, unknown>, { get: () => undefined }),
	}
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

/** Queued results of `db.select()...limit()`, in call order. */
const limitResults: unknown[][] = []
jest.mock("@/common/database/database.client", () => {
	const chain: Record<string, unknown> = {}
	for (const key of ["from", "where", "orderBy", "innerJoin", "leftJoin"]) chain[key] = () => chain
	chain.limit = async () => limitResults.shift() ?? []
	return { db: { select: () => chain } }
})

const source = {
	act: {
		id: "act-1",
		enpUserId: "enp-1",
		executedAt: new Date("2026-11-10T02:00:00.000Z"),
		title: "Deed of Absolute Sale",
		parties: [],
	},
	entryNumber: "62-23-11-2026",
	documentFileId: "doc-1",
	documentDisplayName: "Deed",
	quicksignProjectId: null,
}

function makeService() {
	const registry = { resolveCtcSourceRecord: jest.fn(async () => source) }
	const documentReviews = { createCtcRequest: jest.fn() }
	const service = new SignedService(
		registry as never,
		{} as never,
		{} as never,
		{} as never,
		{} as never,
		documentReviews as never
	)
	return { service, registry, documentReviews }
}

const ctx = { userId: "client-1", role: "client" } as never
const ref = { appointmentId: "apt-1", documentFileId: "doc-1" }

beforeEach(() => {
	limitResults.length = 0
})

describe("RON-237: one open CTC per record", () => {
	it("refuses the prefill while a request on the record is open, naming it", async () => {
		const { service } = makeService()
		limitResults.push([{ referenceNo: "CTC-20261204-OPEN" }])
		await expect(service.getCtcRequestPrefill(ctx, ref as never)).rejects.toMatchObject({
			code: "CONFLICT",
			message: expect.stringContaining("CTC-20261204-OPEN"),
		})
	})

	it("refuses the submission while a request on the record is open, before creating one", async () => {
		const { service, documentReviews } = makeService()
		limitResults.push([{ identityStatus: "verified" }])
		limitResults.push([{ referenceNo: "CTC-20261204-OPEN" }])
		await expect(
			service.submitCtcRequest(ctx, { ...ref, letter: {}, supportingFiles: {} } as never)
		).rejects.toMatchObject({
			code: "CONFLICT",
			message: expect.stringMatching(/CTC-20261204-OPEN.*released, denied or cancelled/),
		})
		expect(documentReviews.createCtcRequest).not.toHaveBeenCalled()
	})

	it("lets the prefill through when every earlier request on the record is closed", async () => {
		const { service } = makeService()
		// The open-request query (closed stages and statuses are filtered in SQL) finds nothing,
		// so the record moves on to the copyability check (no QuickSign PDF here -> BAD_REQUEST).
		limitResults.push([])
		await expect(service.getCtcRequestPrefill(ctx, ref as never)).rejects.toMatchObject({
			code: "BAD_REQUEST",
		})
	})
})
