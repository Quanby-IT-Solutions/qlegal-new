import { describe, expect, it } from "@jest/globals"

import {
	generateQsignDocumentPassword,
	protectQsignDocumentPassword,
	qsignDocumentPasswordMatches,
} from "./document-access-password"

jest.mock("@/config/env.config", () => ({
	env: { DATA_ENCRYPTION_KEY: "a".repeat(64) },
}))

describe("document-access-password", () => {
	it("rejects null or empty stored hashes without verifying", async () => {
		expect(await qsignDocumentPasswordMatches(null, "anything")).toBe(false)
		expect(await qsignDocumentPasswordMatches(undefined, "anything")).toBe(false)
		expect(await qsignDocumentPasswordMatches("", "anything")).toBe(false)
		expect(await qsignDocumentPasswordMatches("  ", "anything")).toBe(false)
	})

	it("matches a protected password and rejects a wrong candidate", async () => {
		const password = generateQsignDocumentPassword()
		const stored = await protectQsignDocumentPassword(password)
		expect(stored.passwordHash).toBeTruthy()
		expect(await qsignDocumentPasswordMatches(stored.passwordHash, password)).toBe(true)
		expect(await qsignDocumentPasswordMatches(stored.passwordHash, "not-the-password")).toBe(false)
	})
})
