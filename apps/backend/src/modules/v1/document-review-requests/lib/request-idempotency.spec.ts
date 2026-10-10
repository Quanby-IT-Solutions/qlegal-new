import {
	findReplayedRequest,
	IDEMPOTENCY_INDEX,
	isIdempotencyKeyConflict,
	normalizeIdempotencyKey,
	type ReplayReader,
} from "./request-idempotency"

describe("request idempotency (CON-DEV-18)", () => {
	it("CONDEV18-T04 honours a real key and ignores anything else", () => {
		expect(normalizeIdempotencyKey("  abc-123  ")).toBe("abc-123")
		expect(normalizeIdempotencyKey(["first", "second"])).toBe("first")
		expect(normalizeIdempotencyKey("")).toBeNull()
		expect(normalizeIdempotencyKey("   ")).toBeNull()
		expect(normalizeIdempotencyKey(undefined)).toBeNull()
		expect(normalizeIdempotencyKey(42)).toBeNull()
		expect(normalizeIdempotencyKey("x".repeat(256))).toBeNull()
		expect(normalizeIdempotencyKey("x".repeat(255))).toBe("x".repeat(255))
	})

	it("CONDEV18-T05 a unique violation on the key index is a replay; anything else is not", () => {
		expect(isIdempotencyKeyConflict({ code: "23505", constraint: IDEMPOTENCY_INDEX })).toBe(true)
		// Drizzle wraps the driver's error.
		expect(
			isIdempotencyKeyConflict({ message: "query failed", cause: { code: "23505", constraint: IDEMPOTENCY_INDEX } })
		).toBe(true)
		expect(isIdempotencyKeyConflict({ code: "23505", constraint: "document_review_requests_pkey" })).toBe(false)
		expect(isIdempotencyKeyConflict({ code: "23503" })).toBe(false)
		expect(isIdempotencyKeyConflict(new Error("boom"))).toBe(false)
		expect(isIdempotencyKeyConflict(null)).toBe(false)
	})

	it("CONDEV18-T06 looks the original up by this client and this key, and not at all without a key", async () => {
		const row = { id: "review-1" }
		const calls: string[] = []
		const reader = {
			select: () => {
				calls.push("select")
				return {
					from: () => ({
						where: () => ({
							limit: async (n: number) => {
								calls.push(`limit ${n}`)
								return [row]
							},
						}),
					}),
				}
			},
		} as unknown as ReplayReader

		expect(await findReplayedRequest(reader, "client-1", null)).toBeNull()
		expect(calls).toEqual([])

		expect(await findReplayedRequest(reader, "client-1", "key-1")).toBe(row)
		expect(calls).toEqual(["select", "limit 1"])
	})
})
