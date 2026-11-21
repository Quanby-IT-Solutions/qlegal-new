import { describe, expect, it } from "vitest"

import { EnpLedgerSignatureSchema } from "./registry.schema"

const LEDGER = "data:image/png;base64,ledger"

describe("EnpLedgerSignatureSchema", () => {
	it("defaults the resolved fields so older payloads still parse", () => {
		expect(
			EnpLedgerSignatureSchema.parse({
				imageData: LEDGER,
				updatedAt: "2026-11-21T13:00:00.000Z",
			})
		).toEqual({
			imageData: LEDGER,
			updatedAt: "2026-11-21T13:00:00.000Z",
			profileImageData: null,
			resolvedImageData: null,
			resolvedSource: null,
		})
	})

	it("accepts a profile fallback as the resolved export image", () => {
		expect(
			EnpLedgerSignatureSchema.parse({
				imageData: null,
				updatedAt: null,
				profileImageData: LEDGER,
				resolvedImageData: LEDGER,
				resolvedSource: "profile",
			})
		).toMatchObject({
			resolvedImageData: LEDGER,
			resolvedSource: "profile",
		})
	})
})
