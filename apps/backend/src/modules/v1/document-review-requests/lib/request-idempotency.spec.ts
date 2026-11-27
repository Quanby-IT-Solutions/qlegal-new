import { readFileSync } from "node:fs"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"

import {
	assertSameReplayedRequest,
	findReplayedRequest,
	idempotentRequestHash,
	MAX_KEY_LENGTH,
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

	it("refuses a key longer than 255 characters with 400 instead of dropping it", () => {
		expect(MAX_KEY_LENGTH).toBe(255)
		expect(normalizeIdempotencyKey("k".repeat(255))).toBe("k".repeat(255))
		let thrown: unknown
		try {
			normalizeIdempotencyKey("k".repeat(256))
		} catch (error) {
			thrown = error
		}
		expect(thrown).toBeInstanceOf(ORPCError)
		expect((thrown as ORPCError<string, unknown>).code).toBe("BAD_REQUEST")
		expect((thrown as ORPCError<string, unknown>).status).toBe(400)
	})

	it("measures the trimmed key", () => {
		expect(normalizeIdempotencyKey(` ${"k".repeat(255)} `)).toBe("k".repeat(255))
	})
})

describe("idempotentRequestHash", () => {
	it("does not change with key order or undefined members", () => {
		const a = { title: "Deed", documents: [{ fileObjectId: "f1", title: "A" }], note: undefined }
		const b = { documents: [{ title: "A", fileObjectId: "f1" }], title: "Deed" }
		expect(idempotentRequestHash(a)).toBe(idempotentRequestHash(b))
	})

	it("changes when the body does", () => {
		expect(idempotentRequestHash({ title: "Deed" })).not.toBe(
			idempotentRequestHash({ title: "Deed of sale" })
		)
		expect(idempotentRequestHash({ documents: [{ fileObjectId: "f1" }] })).not.toBe(
			idempotentRequestHash({ documents: [{ fileObjectId: "f2" }] })
		)
	})
})

describe("assertSameReplayedRequest", () => {
	const hash = idempotentRequestHash({ title: "Deed" })

	it("answers a replay of the same body", () => {
		expect(() => assertSameReplayedRequest({ idempotencyRequestHash: hash }, hash)).not.toThrow()
	})

	it("refuses the same key with a different body as 409", () => {
		let thrown: unknown
		try {
			assertSameReplayedRequest(
				{ idempotencyRequestHash: hash },
				idempotentRequestHash({ title: "Another" })
			)
		} catch (error) {
			thrown = error
		}
		expect(thrown).toBeInstanceOf(ORPCError)
		expect((thrown as ORPCError<string, unknown>).code).toBe("CONFLICT")
		expect((thrown as ORPCError<string, unknown>).status).toBe(409)
	})

	it("answers a row from before the hash column as a replay", () => {
		expect(() => assertSameReplayedRequest({ idempotencyRequestHash: null }, hash)).not.toThrow()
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

	it("binds the key to the body and refuses a different body on both replay paths", () => {
		expect(create).toContain(
			"const idempotencyRequestHash = idempotencyKey ? idempotentRequestHash(input) : null"
		)
		expect(create).toContain("\t\t\t\t\tidempotencyRequestHash,\n")
		expect(
			create.match(/assertSameReplayedRequest\((replayed|original), idempotencyRequestHash\)/g)
		).toHaveLength(2)
	})

	it("reads the key before anything else in the handler runs", () => {
		const read = controller.indexOf(
			"const idempotencyKey = input.dmsBatchId ? null : normalizeIdempotencyKey(key)"
		)
		expect(read).toBeGreaterThan(0)
		expect(read).toBeLessThan(controller.indexOf("resolveRmsHandoffUploadBypass({"))
	})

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
		expect(create).toContain("return { row: original, created: false }")
	})
})
