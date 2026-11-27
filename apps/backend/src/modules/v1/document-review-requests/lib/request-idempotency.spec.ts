import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	findReplayedRequest,
	normalizeIdempotencyKey,
	type ReplayReader,
} from "./request-idempotency"

jest.mock("@/common/database/database.client", () => ({ db: {} }))

function fakeReader(rows: unknown[]): { reader: ReplayReader; calls: { selects: number } } {
	const calls = { selects: 0 }
	const chain = {
		from: () => chain,
		where: () => chain,
		limit: async () => rows,
	}
	const reader = {
		select: () => {
			calls.selects += 1
			return chain
		},
	} as unknown as ReplayReader
	return { reader, calls }
}

describe("normalizeIdempotencyKey", () => {
	it("keeps a trimmed key", () => {
		expect(normalizeIdempotencyKey("  abc-123  ")).toBe("abc-123")
	})

	it("reads the first value of a repeated header", () => {
		expect(normalizeIdempotencyKey(["first", "second"])).toBe("first")
	})

	it("ignores a missing, empty or non-string header", () => {
		expect(normalizeIdempotencyKey(undefined)).toBeNull()
		expect(normalizeIdempotencyKey("   ")).toBeNull()
		expect(normalizeIdempotencyKey(42)).toBeNull()
	})

	it("ignores a key longer than 255 characters", () => {
		expect(normalizeIdempotencyKey("k".repeat(255))).toBe("k".repeat(255))
		expect(normalizeIdempotencyKey("k".repeat(256))).toBeNull()
	})
})

describe("findReplayedRequest", () => {
	it("does not query without a key", async () => {
		const { reader, calls } = fakeReader([{ id: "r1" }])
		await expect(findReplayedRequest(reader, "u1", null)).resolves.toBeNull()
		expect(calls.selects).toBe(0)
	})

	it("returns the request already made under the key", async () => {
		const { reader } = fakeReader([{ id: "r1" }])
		await expect(findReplayedRequest(reader, "u1", "k1")).resolves.toEqual({ id: "r1" })
	})

	it("returns null when nothing was made under the key", async () => {
		const { reader } = fakeReader([])
		await expect(findReplayedRequest(reader, "u1", "k1")).resolves.toBeNull()
	})
})

describe("documentReviewRequest.create replay wiring", () => {
	const dir = join(__dirname, "..")
	const service = readFileSync(join(dir, "document-review-requests.service.ts"), "utf8")
	const controller = readFileSync(join(dir, "document-review-requests.controller.ts"), "utf8")
	const create = service.slice(
		service.indexOf("\tasync create("),
		service.indexOf("async sendQuote(")
	)

	it("answers a replay before any other gate", () => {
		const replay = create.indexOf("findReplayedRequest(db, ctx.userId, idempotencyKey)")
		expect(replay).toBeGreaterThan(0)
		expect(replay).toBeLessThan(create.indexOf("await assertNotarizeModuleEnabled()"))
		expect(replay).toBeLessThan(create.indexOf("assertUploadLocationVerified("))
	})

	it("ignores the key for DMS batch creates, which keep their own replay check", () => {
		expect(create).toContain(
			"const idempotencyKey = input.dmsBatchId ? null : (options?.idempotencyKey ?? null)"
		)
		expect(controller).toContain(
			"const idempotencyKey = input.dmsBatchId ? null : normalizeIdempotencyKey(key)"
		)
		expect(controller).toContain("...(idempotencyKey ? { idempotencyKey } : {}),")
	})

	it("stores the key and returns the original when a concurrent insert loses", () => {
		expect(create).toContain("\t\t\t\t\tidempotencyKey,\n")
		expect(create).toContain("findReplayedRequest(tx, ctx.userId, idempotencyKey)")
		expect(create).toContain("if (original) return { row: original, created: false }")
	})
})
